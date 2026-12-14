const test=require('node:test');
const assert=require('node:assert/strict');
const {deflateRawSync}=require('node:zlib');
const {MAX_LINKS,listingKey,readLinks,csvText,batchId,listingRow,processBatch}=require('../lib/property-batch.cjs');
const {wordParts,CONTENT,RELS}=require('../lib/property-batch-word.cjs');

const href=i=>'https://inmuebles.example/propiedad/'+i;
const result=url=>({source_url:url,property:{title:'Casa de prueba',operation:'Venta',price:'100000',currency:'USD',built_area:'106.5'}});
const selection=n=>readLinks(Array.from({length:n},(_,i)=>href(i)).join('\n')).urls;

test('CSV comma, semicolon, tab and escaped/quoted multiline cells',()=>{
 const files=[
  'url,title\r\n'+href(1)+',Casa\r\n"'+href(2)+'?tags=a,b","Terraza, ""vista abierta"""',
  '\uFEFFsep=;\r\nNombre;URL\r\nCasa;'+href(1)+'\r\n"Casa\nbonita";'+href(2)+'?tags=a,b',
  'URL\tNombre\n'+href(1)+'\tCasa\n'+href(2)+'?tags=a,b\tTerreno',
 ];
 for(const file of files)assert.deepEqual(readLinks(csvText(file)).urls.map(x=>x.url),[href(1),href(2)+'?tags=a,b']);
 assert.throws(()=>csvText('url,nota\n'+href(1)+',"sin cierre'),/comillas/);
});
test('removes campaign tracking from duplicate keys but retains listing parameters',()=>{
 const input=[href(1)+'?utm_source=news#photos','http://inmuebles.example/propiedad/1/?fbclid=123',href(1)+'?id=20',href(1)+'?id=21','https://user:pass@inmuebles.example/a','https://localhost/a'].join('\n');
 const x=readLinks(input);
 assert.equal(x.urls.length,3);assert.equal(x.duplicates,1);assert.equal(x.invalid,2);
 assert.equal(listingKey(href(1)+'?z=2&id=20'),listingKey(href(1)+'?id=20&z=2'));
 assert.equal(selection(MAX_LINKS+1).length,31,'never silently drops over-limit entries');
});
test('validates numeric fields and preserves missing operation/currency/price as null',()=>{
 const row=listingRow({title:' Casa ',price:'no consta',built_area:'87,5',bedrooms:'2.2',latitude:'-25.3',longitude:'181',source_url:'otro',owner_id:'otro'},href(2));
 assert.equal(row.title,'Casa');assert.equal(row.price,null);assert.equal(row.currency,null);assert.equal(row.operation,null);
 assert.equal(row.built_area,87.5);assert.equal(row.bedrooms,null);assert.equal(row.latitude,-25.3);
 assert.equal(row.longitude,null);assert.equal(row.source_url,href(2));assert.equal(row.owner_id,undefined);
 assert.throws(()=>listingRow({},href(2)),/datos suficientes/);
});
test('deterministic IDs are scoped to the current account and canonical source',async()=>{
 const id=await batchId('user-a',listingKey(href(2)));
 assert.match(id,/^[a-f0-9]{8}-[a-f0-9]{4}-8[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
 assert.equal(id,await batchId('user-a',listingKey(href(2)+'?fbclid=1')));
 assert.notEqual(id,await batchId('user-b',listingKey(href(2))));
});
test('creates 30 items separately and handles failure and duplicates without losing saved items',async()=>{
 const urls=selection(30),state=new Map(),saved=[];
 assert.equal(await processBatch(urls,{extract:async url=>result(url),save:async row=>{saved.push(row);return {created:true,row};},onUpdate:(e,p)=>state.set(e.key,p.state)}),null);
 assert.equal(saved.length,30);
 assert.equal(state.get(urls[29].key),'created');
 let calls=0;
 await processBatch(urls,{known:[urls[0].key],extract:async url=>{
  calls++;if(url===href(1))throw Error('Bloqueo del portal');
  return result(url===href(3)?href(2):url);
 },save:async row=>({created:true,row}),onUpdate:(e,p)=>state.set(e.key,p.state)});
 assert.equal(state.get(urls[0].key),'duplicate');assert.equal(state.get(urls[1].key),'failed');
 assert.equal(state.get(urls[3].key),'duplicate');assert.equal(state.get(urls[29].key),'created');assert.equal(calls,29);
});
test('pausing after one item and shared quota leave the rest unprocessed',async()=>{
 let stop=false,num=0;
 const urls=selection(4),state=new Map();
 await processBatch(urls,{extract:async url=>{num++;stop=true;return result(url);},
 save:async row=>({created:true,row}),stopping:()=>stop,onUpdate:(e,p)=>state.set(e.key,p.state)});
 assert.equal(num,1);assert.equal(state.get(urls[0].key),'created');
 const quota=await processBatch(urls.slice(1),{extract:async ()=>{throw Object.assign(Error('Cuota'),{status:429})},
 save:async()=>assert.fail(),onUpdate:(e,p)=>state.set(e.key,p.state)});
 assert.equal(quota,'Cuota');assert.equal(state.get(urls[1].key),'pending');assert.equal(state.has(urls[2].key),false);
});
function zip(entries,method=8,declared){
 let offset=0;const local=[],central=[];
 for(const [name,value] of Object.entries(entries)){
  const fn=Buffer.from(name),raw=Buffer.from(value),data=method===8?deflateRawSync(raw):raw;
  const header=Buffer.alloc(30),dir=Buffer.alloc(46),size=declared??raw.length;
  header.writeUInt32LE(0x04034b50);header.writeUInt16LE(method,8);header.writeUInt32LE(data.length,18);header.writeUInt32LE(size,22);header.writeUInt16LE(fn.length,26);
  dir.writeUInt32LE(0x02014b50);dir.writeUInt16LE(method,10);dir.writeUInt32LE(data.length,20);dir.writeUInt32LE(size,24);dir.writeUInt16LE(fn.length,28);dir.writeUInt32LE(offset,42);
  local.push(header,fn,data);central.push(dir,fn);offset+=header.length+fn.length+data.length;
 }
 const cd=Buffer.concat(central),end=Buffer.alloc(22),n=Object.keys(entries).length;
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(n,8);end.writeUInt16LE(n,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);
 return Uint8Array.from(Buffer.concat([...local,cd,end])).buffer;
}
test('reads only deflated or stored Word document and its relationships',async()=>{
 const parts={[CONTENT]:'<document/>',[RELS]:'<Relationships/>'};
 for(const method of [0,8])assert.deepEqual(await wordParts(zip({...parts,'media/picture.png':'ignored'},method)),parts);
 await assert.rejects(wordParts(zip({'not-word.xml':'x'})),/\.docx/);
 await assert.rejects(wordParts(zip(parts,8,2)),/\.docx/);
 await assert.rejects(wordParts(zip(parts,8,8*1024*1024)),/\.docx/);
});
