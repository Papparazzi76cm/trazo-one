const MAX_LINKS=30, MAX_FILE_BYTES=5*1024*1024;

function listingUrl(value){
 if(typeof value!=='string'||value.length>2500||!/^https?:\/\//i.test(value))return null;
 try{
  const u=new URL(value);
  if(u.username||u.password||u.port||!u.hostname.includes('.')||/\.(?:local|localhost|internal)$/i.test(u.hostname)||u.href.length>2500)return null;
  u.hash='';return u.href;
 }catch{return null}
}

function listingKey(value){
 const url=listingUrl(value);if(!url)return null;
 const u=new URL(url);
 for(const key of [...u.searchParams.keys()])if(/^(utm_[a-z0-9_]+|fbclid|gclid|dclid|msclkid|igshid|_ga)$/i.test(key))u.searchParams.delete(key);
 u.searchParams.sort();
 return u.host+u.pathname.replace(/\/+$/,'')+u.search;
}

function readLinks(value){
 const urls=[],seen=new Set();let duplicates=0,invalid=0;
 for(const match of String(value).matchAll(/https?:\/\/[^\s<>"'\u2018\u2019\u201c\u201d|;]+/gi)){
  // Support CSV without quoting and plain links surrounded by punctuation.
  const part=match[0].split(/,(?=https?:\/\/)/i);
  for(let raw of part){
   raw=raw.replace(/[,.\]}]+$/,'');
   while(raw.endsWith(')')&&(raw.match(/\)/g)?.length||0)>(raw.match(/\(/g)?.length||0))raw=raw.slice(0,-1);
   const url=listingUrl(raw),key=listingKey(url);
   if(!key){invalid++;continue}
   if(seen.has(key)){duplicates++;continue}
   seen.add(key);urls.push({url,key});
  }
 }
 return {urls,duplicates,invalid};
}

function csvText(text){
 // Read quoted CSV cells (including multiline values, escapes and Excel's
 // sep= directive). Guess the delimiter from the first nonempty record.
 const input=String(text).replace(/^\uFEFF/,'');
 const directive=input.match(/^sep=([,;\t])\r?\n/i);
 const source=directive?input.slice(directive[0].length):input.trimStart();
 const counts={',':0,';':0,'\t':0};let quoted=false;
 for(const c of source){
  if(c==='"')quoted=!quoted;
  else if(!quoted&&(c==='\n'||c==='\r'))break;
  else if(!quoted&&c in counts)counts[c]++;
 }
 const separator=directive?.[1]||Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
 const cells=[];let cell='';quoted=false;
 for(let i=0;i<source.length;i++){
  const c=source[i];
  if(c==='"'&&quoted&&source[i+1]==='"'){cell+='"';i++;}
  else if(c==='"'&&(quoted||!cell.trim()))quoted=!quoted;
  else if(!quoted&&(c===separator||c==='\n'||c==='\r')){cells.push(cell);cell='';}
  else cell+=c;
 }
 if(quoted)throw Error('El CSV tiene una celda con comillas sin cerrar.');
 cells.push(cell);
 return cells.join('\n');
}

function listingRow(property,source){
 const value=k=>typeof property?.[k]==='string'?property[k].trim():'';
 const field=(k,len=300)=>value(k).slice(0,len)||null;
 const number=(k,min,max,integer=false)=>{
  const raw=value(k);
  if(!/^-?\d+(?:[.,]\d+)?$/.test(raw))return null;
  const n=Number(raw.replace(',','.'));
  return Number.isFinite(n)&&n>=min&&n<=max&&(!integer||Number.isInteger(n))?n:null;
 };
 const operation=['Venta','Alquiler'].includes(value('operation'))?value('operation'):null;
 const currency=['PYG','USD','EUR'].includes(value('currency'))?value('currency'):null;
 const title=field('title')||[field('property_type')||'Inmueble',operation,field('area')||field('address')].filter(Boolean).join(' · ');
 if(!field('title')&&!['property_type','description','address','area'].some(k=>value(k)))throw Error('No se encontraron datos suficientes para crear una ficha.');
 return {title,property_type:field('property_type'),operation,status:'Disponible',done:false,
  price:number('price',0,1e15),currency,address:field('address'),area:field('area'),city:field('city'),department:field('department'),country:field('country'),
  latitude:number('latitude',-90,90),longitude:number('longitude',-180,180),built_area:number('built_area',0,1e9),land_area:number('land_area',0,1e12),
  bedrooms:number('bedrooms',0,10000,true),bathrooms:number('bathrooms',0,10000,true),parking:number('parking',0,10000,true),
  features:field('features',20000),description:field('description',20000),source_url:source};
}

// A stable ID avoids double-inserts if the connection drops after a write,
// if this batch is retried or if two tabs process the same resolved URL.
async function batchId(uid,key){
 const digest=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode('one-property-batch-v1:'+uid+'\n'+key));
 const b=new Uint8Array(digest,0,16);
 b[6]=(b[6]&15)|128;b[8]=(b[8]&63)|128;
 const h=Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
 return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}

async function processBatch(entries,{extract,save,known=[],knownRows=new Map(),addPhotos,onUpdate=()=>{},stopping=()=>false,cancelled=()=>false}){
 const seen=new Set(known), rows=new Map(knownRows);
 for(const item of entries){
  if(stopping()||cancelled())break;
  const previous=rows.get(item.key);
  if(seen.has(item.key)&&(!addPhotos||!previous)){onUpdate(item,{state:'duplicate',photoResult:null});continue}
  onUpdate(item,{state:'running',error:null,photoResult:null});
  try{
   const result=await extract(item.url);
   if(cancelled()){onUpdate(item,{state:'pending'});break}
   const source=listingUrl(result.source_url);
   if(!source)throw Error('El portal no devolvió un enlace de anuncio válido.');
   const key=listingKey(source), found=previous||rows.get(key);
   if(!found&&seen.has(key)){
    seen.add(item.key);onUpdate(item,{state:'duplicate'});continue;
   }
   const written=found?{created:false,row:found}:await save(listingRow(result.property,source),key);
   seen.add(key);seen.add(item.key);
   rows.set(key,written.row);rows.set(item.key,written.row);
   const state=written.created?'created':'duplicate';
   if(addPhotos&&!cancelled()){
    onUpdate(item,{state,row:written.row,photoRunning:true});
    let photoResult;
    try{photoResult=await addPhotos(written.row,result,cancelled);}
    catch(e){photoResult={saved:0,existing:0,failed:1,error:String(e?.message||'No se pudieron guardar las fotos.').slice(0,200)};}
    onUpdate(item,{state,row:written.row,photoRunning:false,photoResult});
   }else onUpdate(item,{state,row:written.row});
  }catch(e){
   if(cancelled()){onUpdate(item,{state:'pending'});break}
   if(e?.status===429||e?.status===401){
    onUpdate(item,{state:'pending',error:e.message});
    return e.message;
   }
   onUpdate(item,{state:'failed',error:String(e?.message||'No se pudo importar la ficha.').slice(0,240)});
  }
 }
 return null;
}

module.exports={MAX_LINKS,MAX_FILE_BYTES,listingUrl,listingKey,readLinks,csvText,listingRow,batchId,processBatch};
