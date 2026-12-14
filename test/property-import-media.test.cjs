const assert=require('node:assert/strict');
const test=require('node:test');
const {listingGallery,issueGallery,readGallery,storeGallery}=require('../lib/property-import-media.cjs');
const {listingKey,processBatch}=require('../lib/property-batch.cjs');
const uid='421e21d1-346b-4adc-8269-6b13bac5140e',id='421e21d1-346b-4adc-8269-6b13bac5140a';
const source='https://portal.example/listing/1';
const images=['front','living','bedroom','garage'].map(x=>'https://images.example/'+x+'.jpg');
const secret='test key not used in production';
const response=(body,status=200)=>new Response(body===null?null:JSON.stringify(body),{status});

test('gallery selects photos from the matching property, not similar listings or banners',()=>{
 const structured=[{'@type':'RealEstateListing',url:source+'/related',image:'https://images.example/related.jpg'},
  {'@type':['RealEstateListing','Product'],url:source,image:[...images,images[0]]},
  {'@type':'Organization',url:source,image:'https://images.example/logo.jpg'}];
 assert.deepEqual(listingGallery(structured,source+'?utm_source=abc'),images);
 assert.deepEqual(listingGallery(structured,source+'/bad'),[]);
});
test('gallery selection is signed, time limited and scoped to the logged-in user',()=>{
 const ticket=issueGallery(secret,uid,[source],images,1000);
 assert.deepEqual(readGallery(secret,ticket,uid,1001).images,images);
 assert.equal(readGallery(secret,ticket,id,1001),null);
 assert.equal(readGallery(secret,ticket,uid,1000+15*60*1000),null);
 assert.equal(readGallery(secret,'A'+ticket.slice(1),uid,1001),null);
});
test('existing rows recover photos without creating or replacing their listing',async()=>{
 const row={id,title:'Ficha original',source_url:source};const key=listingKey(source);let count=0;let final;
 await processBatch([{url:source,key}],{known:[key],knownRows:new Map([[key,row]]),extract:async()=>({source_url:source,property:{title:'No cambia'}}),save:()=>assert.fail('Must not overwrite'),addPhotos:async received=>{assert.equal(received.title,'Ficha original');count++;return {saved:3};},onUpdate:(_,patch)=>{final=patch;}});
 assert.equal(count,1);assert.equal(final.state,'duplicate');assert.equal(final.photoResult.saved,3);
});
test('writes owned photos to private storage, reports inaccessible files, and does not duplicate on retry',async()=>{
 const gallery={images,sources:[listingKey(source)],referer:source};
 const assets=new Map(),storage=new Set();
 const api=async(path,opts={})=>{
  if(path.startsWith('/rest/v1/properties'))return response([{id,source_url:source}]);
  if(path.startsWith('/rest/v1/property_assets')&&opts.method==='POST'){
   const a=JSON.parse(opts.body);
   assert.equal(a.user_id,uid);assert.equal(a.property_id,id);assert.match(a.path,/\/import-[0-9a-f]{64}\.jpg$/);
   const result=assets.has(a.id)?[]:[a];assets.set(a.id,a);return response(result,201);
  }
  if(path.startsWith('/rest/v1/property_assets')){
   const match=[...assets.values()].filter(a=>path.includes('id=eq.'+a.id));return response(match);
  }
  assert.match(path,new RegExp('^/storage/v1/object/property-media/'+uid+'/'+id+'/'));
  assert.equal(opts.headers['x-upsert'],'false');assert.ok(Buffer.isBuffer(opts.body));storage.add(path);
  return response({},200);
 };
 const download=async(url)=>{const index=images.indexOf(url);if(index===2)throw Error('Bloqueo');return {body:Buffer.from([255,216,index,9,10])};};
 const args={api,uid,id,gallery,start:0,download};
 assert.deepEqual(await storeGallery(args),{saved:2,existing:0,failed:1,next:3});
 assert.deepEqual(await storeGallery({...args,start:3}),{saved:1,existing:0,failed:0,next:null});
 assert.deepEqual(await storeGallery(args),{saved:0,existing:2,failed:1,next:3});
 assert.equal(storage.size,3);assert.equal(assets.size,3);
 await assert.rejects(storeGallery({...args,gallery:{...gallery,sources:[listingKey(source+'/other')]}}),e=>e.status===403);
});
