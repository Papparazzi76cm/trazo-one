const crypto=require('node:crypto');
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const SLUG=/^inmueble-[a-f0-9]{32}$/;
const ACTIVE=['Disponible','Reservado'];
const DEFAULT_BRAND=['#E51C39','#17171C','#FFFFFF'];
const FONTS={'arial':'Arial, sans-serif','helvetica':'Helvetica, Arial, sans-serif','calibri':'Calibri, Arial, sans-serif','georgia':'Georgia, serif','times new roman':'"Times New Roman", serif','verdana':'Verdana, sans-serif','tahoma':'Tahoma, sans-serif','courier new':'"Courier New", monospace','trebuchet ms':'"Trebuchet MS", sans-serif'};
const str=(v,n)=>typeof v==='string'?v.replace(/\u0000/g,'').trim().slice(0,n):'';
const own=(o,k)=>o&&Object.prototype.hasOwnProperty.call(o,k);
const email=v=>/^[^\s@<>?&]{1,85}@[^\s@<>?&]{1,110}\.[a-z]{2,20}$/i.test(v||'')?v:'';
const phone=v=>{const s=String(v??'').trim().replace(/[\s()-]/g,'');return /^\+?[0-9]{7,16}$/.test(s)?s:'';};
const hex=(c,d)=>/^#[0-9a-f]{6}$/i.test(c||'')?c.toUpperCase():d;
const numeric=(v,cap=9999999999999)=>v!==null&&v!==''&&typeof v!=='boolean'&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=cap?Number(v):null;
const unique=xs=>[...new Set(xs)];
function url(v){
 try{const u=new URL(String(v||'').trim());if(u.protocol!=='https:'||u.port||u.username||u.password||String(v).length>600)return null;return u;}catch{return null;}
}
function video(v){
 const u=url(v);if(!u)return '';
 const h=u.hostname;
 if(['www.youtube.com','youtube.com','m.youtube.com'].includes(h)){
  const id=u.searchParams.get('v')||((u.pathname.match(/^\/(?:shorts|embed)\/([^/]+)\/?$/)||[])[1]);return /^[a-zA-Z0-9_-]{11}$/.test(id||'')?'https://www.youtube.com/watch?v='+id:'';
 }
 if(h==='youtu.be'){const id=u.pathname.slice(1).replace(/\/$/,'');return /^[a-zA-Z0-9_-]{11}$/.test(id)?'https://www.youtube.com/watch?v='+id:'';}
 if(['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(h)){
  const id=(u.pathname.match(/^\/(?:video\/)?([0-9]{4,15})\/?$/)||[])[1];return id?'https://vimeo.com/'+id:'';
 }
 if(['canva.com','www.canva.com','canva.link','www.canva.link'].includes(h)&&/^\/(?:design\/[^/]+(?:\/[^/]+)*|[a-zA-Z0-9_-]+)\/?$/.test(u.pathname))return u.href;
 return '';
}
function makeSlug(){return 'inmueble-'+crypto.randomBytes(16).toString('hex');}
function cleanOptions(o){
 const source=o&&typeof o==='object'&&!Array.isArray(o)?o:{};
 const clip=str(source.videoUrl,600), safeVideo=video(clip);
 if(clip&&!safeVideo)throw Error('Usa un enlace válido de YouTube, Vimeo o Canva.');
 const photos=Array.isArray(source.photoIds)?unique(source.photoIds.filter(x=>UUID.test(x||''))).slice(0,24):null;
 return {
  title:str(source.title,160),description:str(source.description,2400),showPrice:source.showPrice===true,showAddress:source.showAddress===true,
  showPhone:source.showPhone===true,showEmail:source.showEmail===true,showLogo:source.showLogo!==false,voiceEnabled:source.voiceEnabled===true,
  planId:UUID.test(source.planId||'')?source.planId:'',photoIds:photos,videoUrl:safeVideo
 };
}
function exactAddress(raw,address,include){
 if(include||!address||address.length<5)return raw;
 const safe=address.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 return raw.replace(new RegExp(safe,'gi'),'la ubicación prevista');
}
function assetPaths(uid,pid,photos,coverId,options){
 const clean=(x,type)=>x&&UUID.test(x.id||'')&&x.kind===type&&validPath(uid,pid,x.path,type==='photo'?'image':'plan');
 const all=photos.filter(x=>clean(x,'photo'));
 const first=all.find(x=>x.id===coverId);
 const source=first?[first,...all.filter(x=>x!==first)]:all;
 const selected=options.photoIds===null?source.slice(0,24):options.photoIds.map(id=>all.find(x=>x.id===id)).filter(Boolean);
 const plan=photos.find(x=>x.id===options.planId&&(clean(x,'document')||clean(x,'photo')));
 return {...planMedia(uid,pid,plan?.path),photoPaths:selected.map(x=>x.path)};
}
function validPath(uid,pid,path,kind){
 if(!UUID.test(uid||'')||!UUID.test(pid||'')||typeof path!=='string')return false;
 const prefix=kind==='logo'?uid+'/brand/':uid+'/'+pid+'/';
 const filename=path.startsWith(prefix)?path.slice(prefix.length):'';
 if(kind==='logo')return /^[a-z0-9_-]+\.(?:png|jpe?g|webp)$/i.test(filename);
 return kind==='plan'?/^[a-z0-9_-]+\.pdf$/i.test(filename):/^[a-z0-9_-]+\.(?:png|jpe?g|webp)$/i.test(filename);
}
function planMedia(uid,pid,path){
 const planType=validPath(uid,pid,path,'plan')?'pdf':validPath(uid,pid,path,'image')?'image':'';
 return {planPath:planType?path:'',planType};
}
function prepareSnapshot(p,profile,prefs,assets,o){
 const x=cleanOptions(o), address=str(p.address,250), fix=(v,n)=>exactAddress(str(v,n),address,x.showAddress);
 const media=assetPaths(p.user_id,p.id,assets,p.cover_asset_id,x);
 const amount=numeric(p.price),currency=['USD','PYG','EUR'].includes(p.currency)?p.currency:null;
 return {voiceEnabled:x.voiceEnabled,title:fix(x.title||p.title,160)||'Inmueble',description:fix(own(o,'description')?x.description:p.description,2400),
  operation:['Venta','Alquiler'].includes(p.operation)?p.operation:'',type:fix(p.property_type,75),area:fix(p.area,100),city:fix(p.city,100),region:fix(p.department,100),country:fix(p.country,70),
  address:x.showAddress?address:'', price:x.showPrice&&currency?amount:null,currency:x.showPrice&&amount!==null?currency:null,
  features:fix(p.features,450),built:numeric(p.built_area,99999999),land:numeric(p.land_area,99999999),bedrooms:numeric(p.bedrooms,999),bathrooms:numeric(p.bathrooms,999),parking:numeric(p.parking,999),
  brand:{name:str(profile.display_name,100),company:str(profile.brand_name,110),role:str(profile.job_title,90),
   colors:[hex(profile.brand_color,DEFAULT_BRAND[0]),hex(profile.brand_secondary,DEFAULT_BRAND[1]),hex(profile.brand_tertiary,DEFAULT_BRAND[2])],
   font:str(prefs.font_family,65),secondFont:str(prefs.font_secondary,65),
   email:x.showEmail?email(str(profile.business_email,200)):'',phone:x.showPhone?phone(profile.phone):''},
  ...media,logoPath:x.showLogo&&validPath(p.user_id,p.id,profile.logo_path,'logo')?profile.logo_path:'',videoUrl:x.videoUrl};
}
// Treat stored snapshots as untrusted: the account may edit its own rows directly via PostgREST.
function publicView(d,uid,pid){
 d=d&&typeof d==='object'?d:{};const b=d.brand||{},currency=['USD','PYG','EUR'].includes(d.currency)?d.currency:null;
 const clean={voiceEnabled:d.voiceEnabled===true,title:str(d.title,160)||'Inmueble',description:str(d.description,2400),operation:['Venta','Alquiler'].includes(d.operation)?d.operation:'',type:str(d.type,75),area:str(d.area,100),city:str(d.city,100),region:str(d.region,100),country:str(d.country,70),address:str(d.address,250),price:currency?numeric(d.price):null,currency,features:str(d.features,450),built:numeric(d.built,99999999),land:numeric(d.land,99999999),bedrooms:numeric(d.bedrooms,999),bathrooms:numeric(d.bathrooms,999),parking:numeric(d.parking,999),
  brand:{name:str(b.name,100),company:str(b.company,110),role:str(b.role,90),colors:DEFAULT_BRAND.map((v,i)=>hex(Array.isArray(b.colors)?b.colors[i]:null,v)),font:str(b.font,65),secondFont:str(b.secondFont,65),email:email(b.email),phone:phone(b.phone)},videoUrl:video(d.videoUrl)};
 const paths=Array.isArray(d.photoPaths)?unique(d.photoPaths.filter(v=>validPath(uid,pid,v,'image'))).slice(0,24):[];
 const logo=validPath(uid,pid,d.logoPath,'logo')?d.logoPath:'';
 return {...clean,photoPaths:paths,logoPath:logo,...planMedia(uid,pid,d.planPath)};
}
const font=(v,d='Arial, sans-serif')=>FONTS[str(v,70).toLowerCase()]||d;
module.exports={UUID,SLUG,ACTIVE,DEFAULT_BRAND,str,video,makeSlug,cleanOptions,prepareSnapshot,validPath,publicView,font,assetPaths};

