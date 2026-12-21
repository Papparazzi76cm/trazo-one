const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('../lib/showcase-model.cjs'),{render}=require('../lib/showcase-html.cjs'),handler=require('../lib/property-showcase.cjs');
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',p='33333333-3333-4333-8333-333333333333',f='44444444-4444-4444-8444-444444444444',d='55555555-5555-4555-8555-555555555555';
const property={id:p,user_id:a,title:'Casa en Calle privada 42',description:'En Calle privada 42. Buen estado.',operation:'Venta',property_type:'Casa',status:'Disponible',area:'Centro',city:'Asunción',address:'Calle privada 42',price:500000,currency:'USD',bedrooms:3,detail:'NO MOSTRAR',owner_id:b,cover_asset_id:f};
const profile={display_name:'Agente de prueba',brand_name:'Marca propia',job_title:'Asesora',brand_color:'#224466',brand_secondary:'#101014',brand_tertiary:'#FFFFFF',business_email:'ventas@example.test',phone:'+59512345555',logo_path:a+'/brand/logo-01.png'};
const assets=[{id:d,path:a+'/'+p+'/plano.pdf',kind:'document',name:'Plano'},{id:f,path:a+'/'+p+'/foto.webp',kind:'photo',name:'Portada'}];
test('approved identity persists and public fields remain explicitly controlled',()=>{
 const s=M.prepareSnapshot(property,profile,{font_family:'Georgia',font_secondary:'Arial'},assets,{planId:d});
 assert.deepEqual(s.brand.colors,['#224466','#101014','#FFFFFF']);assert.equal(s.brand.font,'Georgia');assert.equal(s.logoPath,profile.logo_path);
 assert.ok(!JSON.stringify(s).includes(property.address));assert.ok(!JSON.stringify(s).includes('NO MOSTRAR'));assert.equal(s.brand.phone,'');assert.equal(s.price,null);assert.equal(s.planPath,assets[0].path);
 const o=M.prepareSnapshot(property,profile,{},assets,{showAddress:true,showPrice:true,showPhone:true,showEmail:true});assert.equal(o.address,property.address);assert.equal(o.price,500000);assert.equal(o.brand.email,profile.business_email);assert.equal(o.planPath,'');
});
test('brand defaults and URLs avoid unsupported fonts, media schemes and cross-account paths',()=>{
 const v=M.publicView({photoPaths:[assets[1].path,b+'/'+p+'/photo.webp',a+'/'+p+'/../secret.png'],logoPath:b+'/brand/logo-01.png',planPath:a+'/'+b+'/plan.pdf',brand:{colors:['bad','invalid','bar'],font:'x;body{}'},videoUrl:'javascript:alert(1)'},a,p);
 assert.deepEqual(v.brand.colors,M.DEFAULT_BRAND);assert.equal(v.photoPaths.length,1);assert.equal(v.logoPath,'');assert.equal(v.planPath,'');assert.equal(v.videoUrl,'');assert.equal(M.font(v.brand.font),'Arial, sans-serif');
 assert.equal(M.video('https://youtu.be/AbC124x12_0'), 'https://www.youtube.com/watch?v=AbC124x12_0');
 assert.equal(M.video('https://youtube.com.example.net/watch?v=AbC124x12_0'),'');assert.throws(()=>M.cleanOptions({videoUrl:'http://vimeo.com/92458268'}));
});
test('public template escapes text, uses the selected page cover and prevents unsafe URLs',()=>{
 const v=M.publicView({title:'<script>alert(1)</script>',brand:profile,description:'Casa & patio',area:'Centro',city:'Asunción'},a,p);
 const html=render(v,{photos:['/inmueble/escaparate-123/media/foto-1','https://trap.example/a'],logo:'javascript:alert(1)'},{slug:'escaparate-123'});
 assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('property="og:image"'));assert.ok(!html.includes('trap.example'));assert.ok(!html.includes('javascript:'));assert.ok(html.includes('ubicación orientativa'));
});
function response(){
 const headers={};
 return {headers,code:200,body:null,setHeader(k,v){headers[k]=v;},status(c){this.code=c;return this;},json(v){this.body=v;return this;},send(v){this.body=v;return this;},end(){return this;}};
}
const json=(payload,status=200)=>Response.json(payload,{status});
function mock(t,{existing=null,status='Disponible'}={}){
 const row=existing;const writes=[],calls=[];
 t.mock.method(globalThis,'fetch',async(address,options={})=>{
  const u=new URL(address), path=u.pathname, method=options.method||'GET';calls.push([path,u.search,method]);
  if(path==='/auth/v1/user')return json({id:a});
  if(path.endsWith('/properties'))return json([{...property,status}]);
  if(path.endsWith('/profiles'))return json([profile]);
  if(path.endsWith('/brand_preferences'))return json([{font_family:'Georgia'}]);
  if(path.endsWith('/property_assets'))return json(assets);
  if(path.endsWith('/property_showcases')&&method==='GET')return json(row?[row]:[]);
  if(path.endsWith('/property_showcases')&&['POST','PATCH'].includes(method)){writes.push(JSON.parse(options.body));return json([{property_id:p}]);}
  if(path.startsWith('/storage/v1/object/sign/')){
   const root=path.replace('/storage/v1','');
   if(JSON.parse(options.body).paths)return json(JSON.parse(options.body).paths.map(path=>({path,signedURL:root+'/'+path+'?token=short'})));
   return json({signedURL:root+'?token=short'});
  }
  throw Error('unexpected '+path);
 });return {writes,calls};
}
test('saving draft is private; publish needs explicit approval and keeps stable URL',async t=>{
 const prev={draft:{},published_at:'2026-01-01',slug:'inmueble-4e8d65602b2d491d8cfd545145d6fa9b'};
 const {writes}=mock(t,{existing:prev}),req={method:'POST',headers:{authorization:'Bearer fixture'},query:{showcase:'manage'}};
 let r=response();await handler({...req,body:{action:'save',propertyId:p,options:{title:'Borrador'}}},r);assert.equal(r.code,200);assert.ok(!Object.hasOwn(writes[0],'published_snapshot'));
 r=response();await handler({...req,body:{action:'publish',propertyId:p}},r);assert.equal(r.code,400);assert.equal(writes.length,1);
 r=response();await handler({...req,body:Buffer.from(JSON.stringify({action:'publish',propertyId:p,confirm:true,options:{title:'Confirmado',showLogo:true}}))},r);assert.equal(r.code,200);assert.match(r.body.url,/inmueble-4e8d65602b2d491d8cfd545145d6fa9b$/);assert.equal(writes[1].published_snapshot.title,'Confirmado');
 r=response();await handler({...req,body:{action:'withdraw',propertyId:p}},r);assert.equal(r.code,200);assert.equal(writes[2].published_snapshot,null);assert.equal(writes[2].published_at,null);
});
test('public route renders only published snapshot and validates media ownership',async t=>{
 const previous=process.env.SUPABASE_SHOWCASE_SERVICE_KEY;process.env.SUPABASE_SHOWCASE_SERVICE_KEY='sb_secret_fixture';
 t.after(()=>previous===undefined?delete process.env.SUPABASE_SHOWCASE_SERVICE_KEY:process.env.SUPABASE_SHOWCASE_SERVICE_KEY=previous);
 const snapshot=M.prepareSnapshot(property,profile,{},assets,{title:'Ficha publicada'});
 const row={property_id:p,user_id:a,published_snapshot:{...snapshot,photoPaths:[assets[1].path,b+'/'+p+'/stolen.jpg']},draft:{title:'borrador secreto'}};
 const {writes}=mock(t,{existing:row});
 const req={method:'GET',headers:{},query:{showcase:'view',slug:'inmueble-4e8d65602b2d491d8cfd545145d6fa9b'}};
 let r=response();await handler(req,r);assert.equal(r.code,200);assert.ok(r.body.includes('Ficha publicada'));assert.ok(!r.body.includes('borrador secreto'));assert.ok(!r.body.includes('stolen.jpg'));assert.equal(r.headers['Cache-Control'],'private, no-store');assert.equal(writes.length,0);
 r=response();await handler({...req,query:{...req.query,showcase:'media',slot:'foto-1'}},r);assert.equal(r.code,302);assert.match(r.headers.Location,/^https:\/\/ujdddpoxzckebuxwhiak\.supabase\.co\/storage\/v1\/object\/sign\/property-media\//);
 r=response();await handler({...req,query:{...req.query,showcase:'media',slot:'foto-2'}},r);assert.equal(r.code,404);
});
test('anonymous management is rejected before looking up any property record',async t=>{
 const {calls}=mock(t);
 const r=response();await handler({method:'POST',headers:{},query:{showcase:'manage'},body:{action:'read',propertyId:p}},r);
 assert.equal(r.code,401);assert.equal(calls.length,0);
});
test('an unpublished or inactive property does not expose a snapshot or asset',async t=>{
 const previous=process.env.SUPABASE_SHOWCASE_SERVICE_KEY;process.env.SUPABASE_SHOWCASE_SERVICE_KEY='sb_secret_fixture';
 t.after(()=>previous===undefined?delete process.env.SUPABASE_SHOWCASE_SERVICE_KEY:process.env.SUPABASE_SHOWCASE_SERVICE_KEY=previous);
 mock(t,{status:'Vendido',existing:{property_id:p,user_id:a,published_snapshot:M.prepareSnapshot(property,profile,{},assets,{title:'Antes'})}});
 const r=response();await handler({method:'GET',headers:{},query:{showcase:'view',slug:'inmueble-4e8d65602b2d491d8cfd545145d6fa9b'}},r);
 assert.equal(r.code,404);assert.ok(!r.body.includes('Antes'));
});
test('authorized YouTube and Vimeo videos embed without turning other sites into arbitrary frames',()=>{
 const make=videoUrl=>M.publicView({title:'Vídeo de prueba',videoUrl,brand:{}},a,p);
 const live=render(make('https://youtu.be/AbC124x12_0'),{},{slug:'inmueble-4e8d65602b2d491d8cfd545145d6fa9b'});
 assert.match(live,/<iframe[^>]+https:\/\/www.youtube-nocookie.com\/embed\/AbC124x12_0/);
 assert.doesNotMatch(render(make('https://canva.link/a123'),{},{}),/<iframe/);
 assert.doesNotMatch(render(make('https://vimeo.com/9123456'),{},{preview:true}),/<iframe/);
});

test('new and previously saved draft URLs use stable independent identifiers',async t=>{
 const row={draft:{},published_at:null,slug:'legacy-placeholder-0000'};
 const {writes}=mock(t,{existing:row});
 const req={method:'POST',headers:{authorization:'Bearer fixture'},query:{showcase:'manage'}};
 let r=response();await handler({...req,body:{action:'save',propertyId:p,options:{showAddress:false}}},r);
 const opaque=writes[0].slug;assert.ok(M.SLUG.test(opaque));assert.notEqual(opaque,M.makeSlug());assert.equal(r.body.url,null);
 Object.assign(row,writes[0]);
 r=response();await handler({...req,body:{action:'publish',propertyId:p,confirm:true,options:{showAddress:false}}},r);
 assert.equal(r.code,200);assert.equal(r.body.url,'https://one.trazo.digital/inmueble/'+opaque);
 assert.ok(!Object.hasOwn(writes[1],'slug'));assert.equal(writes[1].published_snapshot.address,'');
 const html=render(writes[1].published_snapshot,{photos:['/inmueble/'+opaque+'/media/foto-1']},{slug:opaque});
 assert.match(html,new RegExp('property="og:url" content="https://one.trazo.digital/inmueble/'+opaque+'"'));
 assert.match(html,new RegExp('/inmueble/'+opaque+'/media/foto-1'));
 assert.ok(!html.includes(property.address));
});
test('public routing rejects a non-opaque identifier before querying data',async t=>{
 const {calls}=mock(t);const r=response();
 await handler({method:'GET',headers:{},query:{showcase:'view',slug:'legacy-placeholder-0000'}},r);
 assert.equal(r.code,404);assert.equal(calls.length,0);
});

test('blank optional asset links never fall back to the login page',()=>{
 const v=M.publicView({title:'Inmueble sin plano',city:'Asunción',brand:{}},a,p);
 for(const blank of ['', '   ', undefined, null]){
  const html=render(v,{photos:[blank],logo:blank,plan:blank},{slug:'inmueble-4e8d65602b2d491d8cfd545145d6fa9b'});
  assert.doesNotMatch(html,/Abrir plano en PDF|og:image|<img/);
  assert.match(html,/<h2>Ubicación<\/h2>/);
 }
});

test('the approved plan opens in a new tab and its signed route works without a session',async t=>{
 const key=process.env.SUPABASE_SHOWCASE_SERVICE_KEY;process.env.SUPABASE_SHOWCASE_SERVICE_KEY='sb_secret_fixture';
 t.after(()=>key===undefined?delete process.env.SUPABASE_SHOWCASE_SERVICE_KEY:process.env.SUPABASE_SHOWCASE_SERVICE_KEY=key);
 const slug='inmueble-4e8d65602b2d491d8cfd545145d6fa9b';
 const published=M.prepareSnapshot(property,profile,{},assets,{planId:d});
 const row={property_id:p,user_id:a,published_snapshot:published};
 const {calls}=mock(t,{existing:row});
 const req={method:'GET',headers:{},query:{showcase:'view',slug}};
 let r=response();await handler(req,r);
 assert.match(r.body,new RegExp('/inmueble/'+slug+'/media/plano" target="_blank" rel="noopener noreferrer">Abrir plano en PDF'));
 assert.match(r.body,/<h2>Plano y ubicación<\/h2>/);
 r=response();await handler({...req,query:{showcase:'media',slug,slot:'plano'}},r);
 assert.equal(r.code,302);
 assert.match(r.headers.Location,/\/storage\/v1\/object\/sign\/property-media\/.+\/plano\.pdf\?token=/);
 row.published_snapshot={...published,planPath:''};
 const priorSigns=calls.filter(([path])=>path.includes('/object/sign/')).length;
 r=response();await handler({...req,query:{showcase:'media',slug,slot:'plano'}},r);
 assert.equal(r.code,404);
 assert.equal(calls.filter(([path])=>path.includes('/object/sign/')).length,priorSigns);
});

test('a photo can be published as a separate image plan; ownership and legacy PDFs still apply',async t=>{
 const key=process.env.SUPABASE_SHOWCASE_SERVICE_KEY;process.env.SUPABASE_SHOWCASE_SERVICE_KEY='sb_secret_fixture';
 t.after(()=>key===undefined?delete process.env.SUPABASE_SHOWCASE_SERVICE_KEY:process.env.SUPABASE_SHOWCASE_SERVICE_KEY=key);
 const slug='inmueble-4e8d65602b2d491d8cfd545145d6fa9b';
 const jpg={id:'66666666-6666-4666-8666-666666666666',path:a+'/'+p+'/plano.jpg',kind:'photo',name:'Plano'};
 const available=[...assets,jpg];
 const snapshot=M.prepareSnapshot(property,profile,{},available,{planId:jpg.id,photoIds:[f]});
 assert.deepEqual(snapshot.photoPaths,[assets[1].path]);
 assert.equal(snapshot.planPath,jpg.path);
 assert.equal(snapshot.planType,'image');
 assert.equal(M.publicView({planType:'pdf',planPath:jpg.path},a,p).planType,'image');
 assert.equal(M.publicView({planPath:assets[0].path},a,p).planType,'pdf');
 for(const path of [b+'/'+p+'/plano.jpg',a+'/'+b+'/plano.jpg',a+'/'+p+'/../plano.jpg',a+'/'+p+'/plano.svg']){
  assert.equal(M.publicView({planPath:path,planType:'image'},a,p).planPath,'');
 }
 const row={property_id:p,user_id:a,slug,published_at:'2026-12-01',published_snapshot:snapshot};
 mock(t,{existing:row});
 const req={method:'GET',headers:{},query:{showcase:'view',slug}};
 let r=response();await handler(req,r);
 assert.match(r.body,new RegExp('<img src="https://one.trazo.digital/inmueble/'+slug+'/media/plano" alt="Plano del inmueble"'));
 assert.match(r.body,/Abrir imagen del plano/);
 assert.doesNotMatch(r.body,/Abrir plano en PDF/);
 r=response();await handler({...req,query:{...req.query,showcase:'media',slot:'plano'}},r);
 assert.equal(r.code,302);
 assert.match(r.headers.Location,/\/plano\.jpg\?token=/);
});

test('the same published image can also stay in the gallery without a duplicate signing request',async t=>{
 const slug='inmueble-4e8d65602b2d491d8cfd545145d6fa9b';
 const row={property_id:p,user_id:a,slug,published_at:'2026-12-01',draft:{}};
 const {writes}=mock(t,{existing:row});
 // Underlying storage behavior: repeated paths return only one result.
 const outer=globalThis.fetch;
 t.mock.method(globalThis,'fetch',async(address,options={})=>{
  if(new URL(address).pathname==='/storage/v1/object/sign/property-media'&&typeof options.body==='string'){
   const body=JSON.parse(options.body);
   assert.deepEqual(body.paths,[assets[1].path]);
  }
  return outer(address,options);
 });
 const req={method:'POST',headers:{authorization:'Bearer fixture'},query:{showcase:'manage'},body:{action:'publish',propertyId:p,confirm:true,options:{photoIds:[f],planId:f}}};
 const r=response();await handler(req,r);
 assert.equal(r.code,200);
 assert.equal(writes[0].published_snapshot.planType,'image');
 assert.equal(writes[0].published_snapshot.planPath,writes[0].published_snapshot.photoPaths[0]);
 const missing=response();await handler({...req,body:{...req.body,options:{photoIds:[f],planId:'66666666-6666-4666-8666-666666666666'}}},missing);
 assert.equal(missing.code,400);
 assert.equal(writes.length,1);
});

test('read restores a saved draft and the same published URL after reopening',async t=>{
 const slug='inmueble-4e8d65602b2d491d8cfd545145d6fa9b';
 const existing={slug,draft:{title:'Landing persistente',photoIds:[f],showPrice:true},published_at:'2026-12-20T12:00:00Z'};
 const {writes}=mock(t,{existing});const req={method:'POST',headers:{authorization:'Bearer fixture'},query:{showcase:'manage'},body:{action:'read',propertyId:p}};
 const r=response();await handler(req,r);assert.equal(r.code,200);assert.equal(r.body.hasDraft,true);assert.equal(r.body.draft.title,'Landing persistente');assert.equal(r.body.draft.showPrice,true);assert.equal(r.body.url,'https://one.trazo.digital/inmueble/'+slug);assert.equal(writes.length,0);
});
test('new property is not marked saved until a draft is persisted',async t=>{
 const {writes}=mock(t);const req={method:'POST',headers:{authorization:'Bearer fixture'},query:{showcase:'manage'}};
 let r=response();await handler({...req,body:{action:'read',propertyId:p}},r);assert.equal(r.body.hasDraft,false);assert.equal(r.body.url,null);
 r=response();await handler({...req,body:{action:'save',propertyId:p,options:{title:'Nuevo borrador'}}},r);assert.equal(r.code,200);assert.equal(r.body.url,null);assert.equal(writes[0].draft.title,'Nuevo borrador');assert.equal(writes[0].published_snapshot,undefined);
});
test('portfolio metadata opens only published active properties and preserves a draft',()=>{
 const {fromRows,publicUrl,isLink}=require('../lib/showcase-list.cjs');
 const slug='inmueble-4e8d65602b2d491d8cfd545145d6fa9b',items=fromRows([{property_id:p,slug,published_at:'2026-12-20'},{property_id:f,slug,published_at:null},{property_id:b,slug:'https://evil.example'}]);
 assert.equal(publicUrl(items[p],'Disponible'),'https://one.trazo.digital/inmueble/'+slug);assert.equal(publicUrl(items[p],'Reservado'),'https://one.trazo.digital/inmueble/'+slug);assert.equal(publicUrl(items[p],'Vendido'),null);assert.equal(publicUrl(items[f],'Disponible'),null);assert.equal(items[f].saved,true);assert.equal(items[b],undefined);assert.equal(isLink('https://one.trazo.digital/inmueble/'+slug+'/extra'),false);
});

test('public property pilot panel only shares explicit public facts and safe visit action',()=>{
 const V=require('../lib/showcase-voice.cjs');
 const snapshot=M.prepareSnapshot(property,profile,{},assets,{voiceEnabled:true,showPrice:false,showEmail:true});
 const plain=V.panel(snapshot,{status:'Disponible',bookingUrl:'https://one.trazo.digital/api/visit-booking?token='+p});
 assert.match(plain,/¡Hola! Estoy aquí/);assert.match(plain,/Reservar visita/);assert.ok(!plain.includes('ElevenLabsClient'));assert.ok(!plain.includes('unpkg.com'));
 const preview=V.panel(snapshot,{preview:true});assert.ok(!preview.includes('unpkg.com'));
 const live=V.panel(snapshot,{voiceLive:true,bookingUrl:'https://one.trazo.digital/api/visit-booking?token='+p,status:'Disponible'});
 assert.match(live,/data-booking="sí"/);assert.match(live,/one-floating-voice/);assert.ok(live.includes('agent_1001macewzjjf568n0s6dcyz0b6n'));assert.ok(!V.facts(snapshot,'Disponible').includes(profile.business_email));assert.ok(!V.facts(snapshot,'Disponible').includes(property.address));assert.ok(!V.facts(snapshot,'Disponible').includes('500000'));
 assert.ok(!V.panel(snapshot,{voiceLive:true,bookingUrl:'https://evil.example/visit'}).includes('evil.example'));
 assert.ok(V.csp("default-src 'none'").includes('livekit.rtc.elevenlabs.io'));
});
test('existing owner landings show the voice hand directly and other accounts stay out of the pilot',async t=>{
 const old=process.env.ONE_DEMO_CALENDAR_UID,oldKey=process.env.SUPABASE_SHOWCASE_SERVICE_KEY;process.env.ONE_DEMO_CALENDAR_UID=a;process.env.SUPABASE_SHOWCASE_SERVICE_KEY='sb_secret_fixture';
 t.after(()=>{old===undefined?delete process.env.ONE_DEMO_CALENDAR_UID:process.env.ONE_DEMO_CALENDAR_UID=old;oldKey===undefined?delete process.env.SUPABASE_SHOWCASE_SERVICE_KEY:process.env.SUPABASE_SHOWCASE_SERVICE_KEY=oldKey});
 const snapshot=M.prepareSnapshot(property,profile,{},assets,{showEmail:true});delete snapshot.voiceEnabled;
 const prev={property_id:p,user_id:a,published_snapshot:snapshot};const {writes}=mock(t,{existing:prev}),req={method:'GET',headers:{},query:{showcase:'view',slug:'inmueble-4e8d65602b2d491d8cfd545145d6fa9b'}};
 let x=response();await handler(req,x);assert.equal(x.code,200);assert.match(x.body,/¡Hola! Estoy aquí/);assert.ok(x.body.includes('unpkg.com'));assert.equal(writes.length,0);
 x=response();await handler({...req,query:{...req.query,prueba:'voz'}},x);assert.equal(x.code,200);assert.ok(x.body.includes('agent_1001macewzjjf568n0s6dcyz0b6n'));assert.match(x.headers['Permissions-Policy'],/microphone/);assert.equal(writes.length,0);process.env.ONE_DEMO_CALENDAR_UID=b; x=response();await handler(req,x);assert.equal(x.code,200);assert.ok(!x.body.includes('unpkg.com'));assert.equal(writes.length,0);
});
