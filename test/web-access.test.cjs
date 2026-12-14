const { test } = require('node:test');
const assert = require('node:assert/strict');
const cfg = require('../vercel.json');
const provider='https://ujdddpoxzckebuxwhiak.supabase.co';
async function fixture(t, host, response){
 const original=Object.getOwnPropertyDescriptor(globalThis,'location');
 if(host) Object.defineProperty(globalThis,'location',{ configurable:true,value:{protocol:'https:',hostname:host} });
 else delete globalThis.location;
 t.after(()=>{if(original)Object.defineProperty(globalThis,'location',original);else delete globalThis.location;});
 const calls=[];
 t.mock.method(globalThis,'fetch',async (...args)=>{calls.push(args);return response?.()??Response.json({user:{id:'fixture'}});});
 return {cloud:await import('../src/cloud.js'),calls};
}
test('web login and initial data stay on one origin without sending cookies', async t=>{
 const {cloud,calls}=await fixture(t,'one.trazo.digital');
 await cloud.login('fixture@example.test','fixture');
 await cloud.user('fixture-token');
 await cloud.request('/rest/v1/leads?select=id','fixture-token');
 assert.deepEqual(calls.map(x=>x[0]),['/backend/auth/v1/token?grant_type=password','/backend/auth/v1/user','/backend/rest/v1/leads?select=id']);
 assert.ok(calls.every(x=>x[1].credentials==='omit'));
 assert.equal(calls[1][1].headers.Authorization,'Bearer fixture-token');
});
test('Vercel previews use the same gateway as production', async t=>{
 const {cloud,calls}=await fixture(t,'trazo-example12-trazodigital.vercel.app');
 await cloud.login('fixture@example.test','fixture');
 assert.equal(calls[0][0],'/backend/auth/v1/token?grant_type=password');
 assert.equal(calls[0][1].credentials,'same-origin');
 assert.equal(calls[0][1].redirect,'error');
});
test('native and unrecognized hosts keep the existing provider URL', async t=>{
 const {cloud,calls}=await fixture(t,'unrelated.example');
 await cloud.login('fixture@example.test','fixture');
 delete globalThis.location;
 await cloud.user('fixture-token');
 assert.deepEqual(calls.map(x=>x[0]),[provider+'/auth/v1/token?grant_type=password',provider+'/auth/v1/user']);
});
test('provider validation stays visible instead of being treated as a network failure', async t=>{
 const {cloud}=await fixture(t,'one.trazo.digital',()=>Response.json({msg:'Invalid login credentials'},{status:400}));
 await assert.rejects(cloud.login('fixture@example.test','fixture'),/Invalid login credentials/);
});
test('gateway routes preserve provider paths and strip preview session cookies upstream', ()=>{
 const paths=cfg.routes.filter(r=>r.src?.startsWith('^/backend/'));
 for(const path of ['/auth/v1/token','/auth/v1/signup','/auth/v1/logout','/auth/v1/user','/rest/v1/leads']){
  const route=paths.find(r=>new RegExp(r.src).test('/backend'+path));
  assert.equal(('/backend'+path).replace(new RegExp(route.src),route.dest),provider+path);
  assert.ok(Object.values(route.headers).every(value=>value.includes('no-store')));
  assert.ok(route.transforms.some(t=>t.type==='request.headers'&&t.op==='delete'&&t.target.key==='cookie'));
 }
 assert.ok(!paths.some(r=>new RegExp(r.src).test('/backend/auth/v1/admin/users')));
 for(const page of ['inicio','privacidad','terminos','datos']){
  assert.equal(cfg.routes.find(r=>r.src==='^/'+page+'$').dest,'/'+page+'.html');
 }
 assert.deepEqual(cfg.routes.at(-1),{handle:'filesystem'});
});
test('scope the private evidence upload and signing gateway to its dedicated bucket', async t=>{
 const {cloud}=await fixture(t,'one.trazo.digital');
 assert.equal(cloud.backendUrl('/storage/v1/object/commercial-evidence/test/deal/file.pdf'),'/backend/storage/v1/object/commercial-evidence/test/deal/file.pdf');
 assert.equal(cloud.backendUrl('/storage/v1/object/sign/commercial-evidence/test/deal/file.pdf'),'/backend/storage/v1/object/sign/commercial-evidence/test/deal/file.pdf');
 assert.equal(cloud.backendUrl('/storage/v1/object/one-media/test/photo.jpg'),provider+'/storage/v1/object/one-media/test/photo.jpg');
});
test('private marketing asset gateway never forwards session cookies upstream',async t=>{
 const {cloud,calls}=await fixture(t,'one.trazo.digital');
 const path='/storage/v1/object/sign/marketing-media/fixture/demo.png';
 await cloud.request(path,'fixture','POST',{expiresIn:60});
 assert.equal(calls[0][0],'/backend'+path);
 assert.equal(calls[0][1].credentials,'omit');
 for(const route of cfg.routes.filter(r=>r.src?.startsWith('^/backend/storage/')&&r.src.includes('marketing-media'))){
  assert.ok(route.transforms.some(x=>x.type==='request.headers'&&x.op==='delete'&&x.target.key==='cookie'));
  assert.ok(route.headers['Cache-Control'].includes('no-store'));
 }
});
test('private brand PDFs use same-origin binary upload and authenticated reads',async t=>{
 const uid='11111111-1111-4111-8111-111111111111';
 const bytes=Buffer.from('%PDF-1.7\nSynthetic fixture\n%%EOF');
 const file=new File([bytes],'Manual.pdf',{type:'application/pdf'});
 const sequence=[
  new Response('{}',{status:200}),
  Response.json([{id:'synthetic'}],{status:201}),
  new Response(bytes,{headers:{'Content-Type':'application/pdf'}}),
  Response.json([{id:'synthetic'}]),
  new Response('{}',{status:200}),
 ];
 const {cloud,calls}=await fixture(t,'one.trazo.digital',()=>sequence.shift());
 const {addDocument,readPdf,removeDocument}=await import('../src/brandDocuments.js');
 const session={user:{id:uid},access_token:'fixture-token'};
 const doc=await addDocument(session,{kind:'manual',file});
 assert.equal(doc.id,'synthetic');
 assert.equal(calls[0][1].body,file);
 assert.equal(calls[0][1].method,'POST');
 assert.equal(calls[0][1].headers['Content-Type'],'application/pdf');
 const stored=JSON.parse(calls[1][1].body);
 assert.equal(stored.title,'Manual');
 assert.equal(calls[0][0],'/backend/storage/v1/object/brand-documents/'+stored.path);
 assert.deepEqual(Buffer.from(await readPdf(session,stored.path)),bytes);
 assert.equal(calls[2][0],'/backend/storage/v1/object/authenticated/brand-documents/'+stored.path);
 await removeDocument(session,{id:doc.id,path:stored.path});
 assert.equal(calls[4][0],'/backend/storage/v1/object/brand-documents');
 assert.deepEqual(JSON.parse(calls[4][1].body),{prefixes:[stored.path]});
 assert.ok(calls.every(([,v])=>v.headers.Authorization==='Bearer fixture-token'&&v.credentials==='omit'&&v.redirect==='error'));
 assert.equal(cloud.usesWebGateway('/storage/v1/object/public/brand-documents/'+stored.path),false);
 const routes=cfg.routes.filter(r=>r.src?.startsWith('^/backend/storage/')&&r.src.includes('brand-documents'));
 for(const [index,method] of [[0,'POST'],[2,'GET'],[4,'DELETE']]){
  const request=calls[index][0];
  const route=routes.find(r=>new RegExp(r.src).test(request)&&r.methods.includes(method));
  assert.ok(route);
  assert.equal(request.replace(new RegExp(route.src),route.dest),provider+request.slice('/backend'.length));
  assert.ok(Object.values(route.headers).every(x=>x.includes('no-store')));
  assert.ok(['cookie','x-vercel-protection-bypass','x-vercel-trusted-oidc-idp-token'].every(k=>route.transforms.some(x=>x.op==='delete'&&x.target.key===k)));
 }
 assert.ok(!routes.some(r=>new RegExp(r.src).test('/backend/storage/v1/object/public/brand-documents/'+stored.path)));
});
