const assert=require('node:assert/strict');
const {test}=require('node:test');
const handler=require('../api/photo-ai');
const styles=require('../lib/photo-staging-styles.json');
const user='40c08703-2070-4567-991b-aaba74174a29';
const assetId='7d92e03e-1248-4f98-87d3-fdb3290cf489';
const jpeg=Buffer.from([255,216,255,217]);

async function request(t,body,{owns=true,enabled=true,quota=true,authorized=true}={}){
 const real=global.fetch, secret=process.env.OPENAI_API_KEY, calls=[];
 const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
 process.env.OPENAI_API_KEY='test-placeholder-only';
 global.fetch=async(url,opts)=>{
   calls.push({url,opts});
   if(url.endsWith('/auth/v1/user'))return json({id:user});
   if(url.includes('/photo_entitlements?'))return json([{enabled,daily_limit:5}]);
   if(url.includes('/rest/v1/property_assets?')){
     assert.match(url,new RegExp('user_id=eq\\.'+user));
     return json([{path:(owns?user:'other-user')+'/room.jpg'}]);
   }
   if(url.includes('/storage/v1/object/authenticated/'))return new Response(jpeg);
   if(url.includes('/rpc/reserve_photo_ai'))return json(quota);
   assert.equal(url,'https://api.openai.com/v1/images/edits');
   assert.equal(opts.body.get('image').type,'image/jpeg');
   return json({data:[{b64_json:jpeg.toString('base64')}]});
 };
 const res={code:200,status(code){this.code=code;return this},setHeader(){},json(value){this.payload=value;return this},send(value){this.payload=value;return this}};
 try{
   await handler({method:'POST',headers:{authorization:authorized?'Bearer test':''},body:{assetId,...body}},res);
   return {res,calls,prompt:calls.find(({url})=>url.endsWith('/v1/images/edits'))?.opts.body.get('prompt')};
 }finally{
   global.fetch=real;
   if(secret===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=secret;
 }
}

test('all six selected styles produce different, limited staging instructions',async t=>{
 assert.equal(Object.keys(styles).length,6);
 const prompts=new Set();
 for(const [stagingStyle,style] of Object.entries(styles)){
   const {res,prompt}=await request(t,{mode:'staging',stagingStyle});
   assert.equal(res.code,200);
   assert.deepEqual(res.payload,jpeg);
   assert.ok(prompt.includes(style.prompt));
   assert.match(prompt,/No tapes, ocultes ni retoques desperfectos/);
   assert.match(prompt,/Conserva muebles y decoración existentes/);
   assert.doesNotMatch(prompt,/No hagas home staging/);
   prompts.add(prompt);
 }
 assert.equal(prompts.size,6);
});

test('invalid styles stop before reading a photograph, reserving quota or calling OpenAI',async t=>{
 for(const stagingStyle of [undefined,'','unlisted','constructor','__proto__',['modern'],{toString:'modern'}]){
   const {res,calls}=await request(t,{mode:'staging',stagingStyle});
   assert.equal(res.code,400);
   assert.equal(calls.length,2);
 }
});

test('staging still requires a session, Premium access, ownership and remaining quota',async t=>{
 const body={mode:'staging',stagingStyle:'modern'};
 for(const [options,status] of [[{authorized:false},401],[{enabled:false},403],[{owns:false},404],[{quota:false},429]]){
   const {res,prompt}=await request(t,body,options);
   assert.equal(res.code,status);
   assert.equal(prompt,undefined);
 }
});

test('regular edits still explicitly prohibit staging and disregard decorative input',async t=>{
 const {res,prompt}=await request(t,{mode:'commercial',intensity:'intensive',stagingStyle:'nordic'});
 assert.equal(res.code,200);
 assert.match(prompt,/No hagas home staging/);
 assert.doesNotMatch(prompt,/escandinavos/);
});

const rooms=require('../lib/photo-staging-rooms.json');

test('all specified interiors and exteriors reach the provider with their own instructions and the chosen style',async t=>{
 assert.deepEqual(rooms.map(group=>[group.label,group.rooms.length]),[['Interiores',9],['Exteriores',4]]);
 const seen=new Set();
 for(const group of rooms){
   for(const room of group.rooms){
     const {res,prompt}=await request(t,{mode:'staging',stagingStyle:'nordic',roomType:room.id});
     assert.equal(res.code,200);
     assert.ok(prompt.includes('('+group.label+'): '+room.label+'.'));
     assert.ok(prompt.includes(room.prompt));
     assert.ok(prompt.includes(styles.nordic.prompt));
     assert.match(prompt,/no la transformes ni cambies su uso/);
     seen.add(prompt);
   }
 }
 assert.equal(seen.size,13);
});

test('unknown or malformed room types cannot enter prompts or consume a request',async t=>{
 for(const roomType of [null,'','turn it into a kitchen','constructor',['kitchen'],{id:'kitchen'}]){
   const {res,calls}=await request(t,{mode:'staging',stagingStyle:'nordic',roomType});
   assert.equal(res.code,400);
   assert.equal(calls.length,2);
 }
});

test('non-staging edits ignore room type and remain faithful',async t=>{
 const {res,prompt}=await request(t,{mode:'quality',intensity:'conservative',roomType:'kitchen'});
 assert.equal(res.code,200);
 assert.match(prompt,/No hagas home staging/);
 assert.doesNotMatch(prompt,/Espacio de referencia/);
});
