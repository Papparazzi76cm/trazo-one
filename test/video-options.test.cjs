const {test}=require('node:test');
const assert=require('node:assert/strict');
const m=import('../src/videoOptions.mjs');
test('auto uses a supported container and explicit MP4 never silently substitutes WebM',async()=>{
 const {pickVideoMime}=await m;
 const chrome=v=>v.startsWith('video/webm');
 assert.equal(pickVideoMime('auto',chrome),'video/webm;codecs=vp9,opus');
 assert.equal(pickVideoMime('mp4',chrome),null);
 assert.equal(pickVideoMime('webm',chrome,false),'video/webm;codecs=vp9');
});
test('photo assets retain complete stable order with cover first, and order can be changed',async()=>{
 const {orderedVideoAssets,moveVideoScene}=await m;
 const all=Array.from({length:32},(_,i)=>({id:String(i)}));
 const list=orderedVideoAssets([...all,all[0]],'10');
 assert.equal(list.length,32);
 assert.deepEqual(list.slice(0,3).map(a=>a.id),['10','0','1']);
 assert.deepEqual(moveVideoScene(['a','b','c'],1,1),['a','c','b']);
 assert.deepEqual(moveVideoScene(['a','b'],0,-1),['a','b']);
});
test('personal clips do not need a property, and extension follows the actual encoded MIME',async()=>{
 const {defaultVideoTitle,videoFilename}=await m;
 assert.equal(defaultVideoTitle('personal','',undefined,{display_name:'Carlos',brand_name:'Trazo'}),'Trazo');
 assert.equal(defaultVideoTitle('property','Titular',{title:'Original'},{brand_name:'Trazo'}),'Titular');
 assert.equal(videoFilename('Venta en Asunción!','video/webm'),'Video-Venta-en-Asuncion.webm');
 assert.equal(videoFilename('/\0','video/mp4'),'Video-TRAZO-ONE.mp4');
});
