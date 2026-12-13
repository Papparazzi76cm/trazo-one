const {test}=require('node:test');
const assert=require('node:assert/strict');
const load=()=>import('../src/flyerModel.mjs');
test('sale and rent use matching real portfolio; capture and brand remain standalone',async()=>{
 const {flyerMode,portfolioForFlyer}=await load();
 const stock=[{operation:'Venta'},{operation:'Alquiler'},{operation:'Venta / Alquiler'},{operation:'arriendo'},{operation:'rent'},{operation:'sale'},{operation:'Otro'}];
 assert.deepEqual(portfolioForFlyer(stock,flyerMode('Flyers inmobiliarios','Venta')),[stock[0],stock[2],stock[5]]);
 assert.deepEqual(portfolioForFlyer(stock,flyerMode('Flyers inmobiliarios','Alquiler')),[stock[1],stock[2],stock[3],stock[4]]);
 assert.deepEqual(portfolioForFlyer(stock,flyerMode('Flyers inmobiliarios','Captación')),[]);
 assert.deepEqual(portfolioForFlyer(stock,flyerMode('Marca personal','Presentación profesional')),[]);
 assert.equal(portfolioForFlyer(stock,null),stock);
});
test('uses actual cover first with stable order and no duplicate ids; all selected photos survive gallery and carousel',async()=>{
 const {orderPortfolioPhotos,moveSelection,photoPages}=await load();
 const p=Array.from({length:16},(_,i)=>({id:String(i),path:'me/'+i}));
 const ordered=orderPortfolioPhotos([...p,p[3],{id:'missing'}],'8');
 assert.equal(ordered[0],p[8]);assert.equal(ordered.length,p.length);
 assert.deepEqual(moveSelection(ordered.map(x=>x.id),'8',1).slice(0,2),['0','8']);
 assert.deepEqual(photoPages(ordered,'flyer','mosaico').map(group=>group.length),[5,5,5,1]);
 assert.deepEqual(photoPages(ordered,'flyer','mosaico').flat(),ordered);
 assert.equal(photoPages(ordered,'carousel','editorial').length,16);
 assert.deepEqual(photoPages([],'flyer','mosaico'),[[]]);
});
test('crop positions clip reliably or letterbox with no unintended clipping',async()=>{
 const {photoPlacement}=await load();
 assert.deepEqual(photoPlacement(200,100,{x:10,y:20,w:100,h:100,focusX:1}),{x:-90,y:20,width:200,height:100});
 assert.deepEqual(photoPlacement(200,100,{x:10,y:20,w:100,h:100,fit:'contain',focusX:1}),{x:10,y:45,width:100,height:50});
 assert.equal(photoPlacement(0,100,{x:0,y:0,w:1,h:1}),null);
});
test('library writes group more than twelve files without dropping any output',async()=>{
 const {storageParts,GALLERY_LIMITS}=await load();
 const assets=Array.from({length:31},(_,i)=>'me/package-'+i+'.png');
 const parts=storageParts(assets);
 assert.deepEqual(parts.map(p=>p.length),[12,12,7]);assert.deepEqual(parts.flat(),assets);
 assert.deepEqual(storageParts(assets.slice(0,12)),[assets.slice(0,12)]);
 assert.deepEqual(storageParts([]),[[]]);
 assert.equal(GALLERY_LIMITS.record,12);
});
test('multi-piece download packs every PNG in one valid ZIP directory',async()=>{
 const {zipFlyerFiles}=await load();
 const f=(name,bytes)=>Object.assign(new Blob([Uint8Array.from(bytes)]),{name});
 const zip=await zipFlyerFiles([f('01.png',[1,2]),f('02.png',[5,8,2])]),bytes=new Uint8Array(await zip.arrayBuffer()),v=new DataView(bytes.buffer);
 const end=bytes.length-22;
 assert.equal(v.getUint32(0,true),0x04034b50);assert.equal(v.getUint32(end,true),0x06054b50);
 assert.equal(v.getUint16(end+10,true),2);
 const start=v.getUint32(end+16,true);
 assert.equal(v.getUint32(start,true),0x02014b50);assert.equal(v.getUint32(start+52,true),0x02014b50);
 assert.deepEqual([...bytes.slice(36,38)],[1,2]);
 assert.deepEqual([...bytes.slice(74,77)],[5,8,2]);
});
