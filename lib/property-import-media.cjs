const {createHash,createHmac,timingSafeEqual}=require('node:crypto');
const {listingKey,listingUrl}=require('./property-batch.cjs');
const MAX_PHOTOS=25, GROUP_SIZE=3;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function listingGallery(structured,url){
 const key=listingKey(url);if(!key)return [];
 const galleries=[];
 for(const root of structured){
  if(!root||typeof root!=='object')continue;
  const items=Array.isArray(root)?root:[root,...(Array.isArray(root['@graph'])?root['@graph']:[])];
  for(const item of items){
   if(!item||![item['@type']].flat().includes('RealEstateListing'))continue;
   if(listingKey(item.url)!==key)continue;
   galleries.push(...[item.image||[]].flat().map(x=>typeof x==='string'?x:x?.contentUrl||x?.url).map(listingUrl).filter(Boolean));
  }
 }
 return [...new Set(galleries)].slice(0,MAX_PHOTOS);
}

const sign=(secret,value)=>createHmac('sha256',createHmac('sha256',secret).update('trazo-one/property-import/gallery/v1').digest()).update(value).digest();
function issueGallery(secret,uid,urls,photos,now=Date.now()){
 if(!secret||!uuid.test(uid)||!photos.length)return null;
 const sources=[...new Set(urls.map(listingKey).filter(Boolean))],referer=listingUrl(urls[0]);
 const images=[...new Set(photos.map(listingUrl).filter(Boolean))].slice(0,MAX_PHOTOS);
 if(!sources.length||!images.length)return null;
 const payload=Buffer.from(JSON.stringify({uid,sources,referer,images,exp:now+15*60*1000})).toString('base64url');
 return payload+'.'+sign(secret,payload).toString('base64url');
}
function readGallery(secret,token,uid,now=Date.now()){
 if(!secret||typeof token!=='string'||token.length>120000||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token))return null;
 const [payload,mac]=token.split('.');
 const presented=Buffer.from(mac,'base64url'),expected=sign(secret,payload);
 if(presented.length!==expected.length||!timingSafeEqual(expected,presented))return null;
 try{
  const data=JSON.parse(Buffer.from(payload,'base64url'));
  return data.uid===uid&&data.exp>now&&data.images.length<=MAX_PHOTOS?data:null;
 }catch{return null}
}
function imageType(b){
 if(b[0]===255&&b[1]===216)return ['image/jpeg','jpg'];
 if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return ['image/png','png'];
 if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return ['image/webp','webp'];
 throw Error('Formato de foto no compatible');
}

function portalImageMirror(url,referer){
 try{
  const page=new URL(referer), image=new URL(url);
  if(!/(^|\.)infocasas\.com\.py$/i.test(page.hostname)||image.hostname!=='cdn1.infocasas.com.uy'||!/^\/repo\/img\/[0-9a-f]{24,64}\.(?:jpg|jpeg|png|webp)$/i.test(image.pathname))return url;
  image.hostname='cdn2.infocasas.com.uy';
  return image.href;
 }catch{return url;}
}
async function storeGallery({api,uid,id,gallery,start,download}){
 if(typeof id!=='string'||!uuid.test(id)||!Number.isInteger(start)||start<0||start>=gallery.images.length||start%GROUP_SIZE!==0){
  throw Object.assign(Error('Solicitud de fotos no válida'),{status:400});
 }
 const result=await api('/rest/v1/properties?select=id,source_url&id=eq.'+id+'&user_id=eq.'+uid);
 if(!result.ok)throw Object.assign(Error('No se pudo verificar la ficha'),{status:result.status===401?401:503});
 const rows=await result.json(),property=rows[0];
 if(!property||!gallery.sources.includes(listingKey(property.source_url)))throw Object.assign(Error('La galería no corresponde a esta ficha'),{status:403});

 const slice=gallery.images.slice(start,start+GROUP_SIZE);
 const photos=await Promise.all(slice.map(async (url,index)=>{
  try{
   const mirror=portalImageMirror(url,gallery.referer);
   const get=target=>download(target,8*1024*1024,0,gallery.referer);
   const file=await get(mirror).catch(e=>{if(mirror===url)throw e;return get(url);}),body=file.body;
   const [mime,ext]=imageType(body);
   const content=createHash('sha256').update(body).digest('hex');
   const path=uid+'/'+id+'/import-'+content+'.'+ext;
   const hex=createHash('sha256').update('property-import-photo-v1:'+path).digest('hex');
   const asset=[hex.slice(0,8),hex.slice(8,12),'8'+hex.slice(13,16),'a'+hex.slice(17,20),hex.slice(20,32)].join('-');
   const storage='/storage/v1/object/property-media/'+path;
   const existing=await api('/rest/v1/property_assets?select=id&id=eq.'+asset+'&property_id=eq.'+id+'&user_id=eq.'+uid);
   if(!existing.ok)throw Error('No se pudo comprobar la galería guardada');
   if((await existing.json()).length)return {state:'existing'};
   const upload=await api(storage,{method:'POST',headers:{'Content-Type':mime,'x-upsert':'false'},body});
   if(!upload.ok){
    if(![400,409].includes(upload.status))throw Error('No se pudo guardar la foto');
    const check=await api('/storage/v1/object/authenticated/property-media/'+path,{method:'HEAD'});
    if(!check.ok)throw Error('No se pudo guardar la foto');
   }
   const saved=await api('/rest/v1/property_assets?on_conflict=id',{method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=representation'},body:JSON.stringify({id:asset,user_id:uid,property_id:id,kind:'photo',path,mime,name:'Foto importada '+(start+index+1)})});
   if(!saved.ok)throw Error('No se pudo vincular la foto');
   return {state:(await saved.json()).length?'saved':'existing'};
  }catch{return {state:'failed'}}
 }));
 return {saved:photos.filter(x=>x.state==='saved').length,existing:photos.filter(x=>x.state==='existing').length,failed:photos.filter(x=>x.state==='failed').length,next:start+GROUP_SIZE<gallery.images.length?start+GROUP_SIZE:null};
}
module.exports={listingGallery,issueGallery,readGallery,storeGallery};
