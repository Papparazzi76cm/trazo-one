// Read just the Word document and its relationships. Don't render or execute
// content, extract files to disk, or follow links while inspecting the upload.
const MAX_XML=3*1024*1024, CONTENT='word/document.xml', RELS='word/_rels/document.xml.rels';
async function wordParts(buffer){
 const d=new DataView(buffer), b=new Uint8Array(buffer), decoder=new TextDecoder();
 const fail=()=>{throw Error('No se pudo leer el Word. Guárdalo de nuevo como .docx.');};
 const u16=i=>{if(i<0||i+2>b.length)fail();return d.getUint16(i,true)};
 const u32=i=>{if(i<0||i+4>b.length)fail();return d.getUint32(i,true)};
 let end=b.length-22;
 while(end>=Math.max(0,b.length-65557)&&(u32(end)!==0x06054b50||end+22+u16(end+20)!==b.length))end--;
 if(end<0||end<Math.max(0,b.length-65557)||u16(end+4)||u16(end+6))fail();
 const count=u16(end+10), offset=u32(end+16), stop=offset+u32(end+12);
 if(count>4000||stop>end)fail();
 const parts={};
 let p=offset;
 for(let i=0;i<count;i++){
  if(p+46>stop||u32(p)!==0x02014b50)fail();
  const flag=u16(p+8),method=u16(p+10),compressed=u32(p+20),size=u32(p+24),len=u16(p+28),local=u32(p+42);
  const next=p+46+len+u16(p+30)+u16(p+32);
  if(next>stop)fail();
  const name=decoder.decode(b.subarray(p+46,p+46+len));
  p=next;
  if(name!==CONTENT&&name!==RELS)continue;
  if(name in parts||flag&1||size>MAX_XML||local+30>offset||u32(local)!==0x04034b50)fail();
  const data=local+30+u16(local+26)+u16(local+28);
  if(data+compressed>offset)fail();
  const bytes=b.subarray(data,data+compressed);
  if(method===0&&compressed===size){parts[name]=decoder.decode(bytes);continue;}
  if(method!==8)fail();
  if(typeof DecompressionStream!=='function')throw Error('Este navegador no puede abrir Word. Copia los enlaces y pégalos en el cuadro.');
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  let total=0,text='';
  try{
   while(true){
    const {value,done}=await stream.read();if(done)break;
    total+=value.byteLength;
    if(total>size||total>MAX_XML)fail();
    text+=decoder.decode(value,{stream:true});
   }
   if(total!==size)fail();
   parts[name]=text+decoder.decode();
  }finally{await stream.cancel().catch(()=>{});}
 }
 if(!parts[CONTENT])fail();
 return parts;
}

function wordText(parts){
 const parse=text=>{
  if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('El archivo Word no es compatible.');
  const doc=new DOMParser().parseFromString(text,'application/xml');
  if(doc.getElementsByTagNameNS('*','parsererror').length)throw Error('El archivo Word no se pudo leer.');
  return doc;
 };
 const doc=parse(parts[CONTENT]), rels=parts[RELS]?parse(parts[RELS]):null;
 const targets=new Map();
 for(const rel of rels?.getElementsByTagNameNS('*','Relationship')||[]){
  if(rel.getAttribute('TargetMode')==='External'&&rel.getAttribute('Type')?.endsWith('/hyperlink'))targets.set(rel.getAttribute('Id'),rel.getAttribute('Target'));
 }
 const lines=[];
 for(const p of doc.getElementsByTagNameNS('*','p')){
  const parts=[];
  for(const node of p.getElementsByTagNameNS('*','*')){
   if(node.localName==='t'||node.localName==='instrText')parts.push(node.textContent);
   if(['tab','br','cr'].includes(node.localName))parts.push(' ');
   if(node.localName==='hyperlink'){
    const id=Array.from(node.attributes).find(a=>a.localName==='id')?.value;
    if(id&&targets.has(id))lines.push(targets.get(id));
   }
  }
  lines.push(parts.join(''));
 }
 return lines.join('\n');
}
module.exports={wordParts,wordText,CONTENT,RELS};
