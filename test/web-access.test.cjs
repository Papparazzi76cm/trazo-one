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
test('web routing does not proxy administrative auth paths or cache responses', ()=>{
 const paths=cfg.rewrites.filter(r=>r.source.startsWith('/backend/'));
 assert.deepEqual(paths.map(x=>[x.source,x.destination]),['/auth/v1/token','/auth/v1/signup','/auth/v1/logout','/auth/v1/user','/rest/v1/:path*'].map(route=>['/backend'+route,provider+route]));
 assert.ok(cfg.headers[0].headers.every(h=>h.value.includes('no-store')));
});
