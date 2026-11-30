import {featureItems,drawFeatureStrip,defaultFeatures} from './featureStrip';
const color=(v,f)=>/^#[0-9a-f]{6}$/i.test(v||'')?v:f;
const clean=v=>String(v??'').trim();
export const formats={flyer:{w:1080,h:1350,label:'Flyer 4:5'},story:{w:1080,h:1920,label:'Historia 9:16'},carousel:{w:1080,h:1080,label:'Carrusel 1:1'}};
async function image(url){const r=await fetch(url,{signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('No se pudo cargar una imagen');const obj=URL.createObjectURL(await r.blob());try{return await new Promise((ok,no)=>{const im=new Image(),t=setTimeout(()=>no(Error('Tiempo de imagen agotado')),15000);im.onload=()=>{clearTimeout(t);ok(im)};im.onerror=()=>{clearTimeout(t);no(Error('Imagen no compatible'))};im.src=obj})}finally{URL.revokeObjectURL(obj)}}
function fit(ctx,im,x,y,w,h,crop=false){const s=(crop?Math.max:Math.min)(w/im.width,h/im.height),iw=im.width*s,ih=im.height*s;ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.drawImage(im,x+(w-iw)/2,y+(h-ih)/2,iw,ih);ctx.restore()}
function lines(ctx,value,w,max=3){const out=[];let line='';for(const word of clean(value).split(/\s+/)){if(ctx.measureText((line+' '+word).trim()).width>w&&line){out.push(line);line=word}else line=(line+' '+word).trim()}if(line)out.push(line);if(out.length>max){out.length=max;out[max-1]=out[max-1].slice(0,-1)+'…'}return out.map(s=>{while(ctx.measureText(s).width>w&&s.length>1)s=s.slice(0,-2)+'…';return s})}
function write(ctx,t,x,y,w,size,fill,weight='400',max=2){ctx.font=weight+' '+size+'px Arial, sans-serif';ctx.fillStyle=fill;ctx.textBaseline='top';const a=lines(ctx,t,w,max);a.forEach((s,i)=>ctx.fillText(s,x,y+i*size*1.16));return a.length*size*1.16}
export async function renderMarketing({property:p,profile,kind,photoUrls,logoUrl,headline,cta,theme='editorial',showPrice=true,featureConfig=defaultFeatures,eventInfo='',onProgress=()=>{}}){
 const f=formats[kind];if(!f)throw Error('Formato no disponible');const primary=color(profile.brand_color,'#df1732'),dark=color(profile.brand_secondary,'#171717');const luminance=h=>{const a=h.slice(1).match(/../g).map(x=>parseInt(x,16));return a[0]*.299+a[1]*.587+a[2]*.114};const contrast=h=>luminance(h)>150?'#161616':'#ffffff';const images=[];let logo=null;
 if(logoUrl)logo=await image(logoUrl);
 for(let i=0;i<photoUrls.length;i++){onProgress('Cargando foto '+(i+1)+' de '+photoUrls.length);images.push(await image(photoUrls[i]))}
 const facts=featureItems(p,featureConfig);
 const price=p.price!=null&&p.price!==''?new Intl.NumberFormat('es-PY',{maximumFractionDigits:2}).format(Number(p.price))+' '+clean(p.currency):'';
 const brand=clean(profile.brand_name)||clean(profile.display_name),name=clean(profile.display_name),contact=[profile.phone,profile.business_email].filter(Boolean).join(' · ');
 const total=kind==='carousel'?Math.max(1,images.length):1,out=[];
 for(let i=0;i<total;i++){onProgress('Diseñando pieza '+(i+1)+' de '+total);const canvas=document.createElement('canvas');canvas.width=f.w;canvas.height=f.h;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas no disponible');const W=f.w,H=f.h,M=64,story=kind==='story',foot=story?H-270:H-192;ctx.fillStyle=theme==='contrast'?dark:'#fff';ctx.fillRect(0,0,W,H);
 const bg=theme==='contrast'?dark:'#ffffff',fg=contrast(bg),photoTop=story?200:126,photoBottom=story?H-850:H-570;ctx.fillStyle=primary;ctx.fillRect(0,0,W,12);write(ctx,brand,M,45,logo?720:W-2*M,35,fg,'700',1);if(logo)fit(ctx,logo,W-235,30,171,80);
 const photo=images[i];if(photo)fit(ctx,photo,0,photoTop,W,Math.max(320,photoBottom-photoTop),true);else{ctx.fillStyle=primary;ctx.fillRect(0,photoTop,W,Math.max(320,photoBottom-photoTop));write(ctx,headline||p.title,M,photoTop+65,W-2*M,story?80:60,contrast(primary),'700',3);}if(eventInfo){ctx.fillStyle=dark;ctx.fillRect(M,photoBottom-120,W-2*M,108);write(ctx,eventInfo,M+20,photoBottom-105,W-2*M-40,28,contrast(dark),'700',3)}
 if(kind==='carousel'){ctx.fillStyle=primary;ctx.fillRect(W-145,photoTop+24,120,55);write(ctx,(i+1)+' / '+total,W-125,photoTop+36,100,28,contrast(primary),'700',1)}
 let y=photoBottom+33;write(ctx,[p.operation,p.property_type,p.area||p.city].filter(Boolean).join(' · ').toUpperCase(),M,y,W-2*M,26,theme==='contrast'?fg:primary,'700',1);y+=42;
 y+=write(ctx,headline||p.title,M,y,W-2*M,story?65:48,fg,'700',2)+14;
 if(showPrice&&price)y+=write(ctx,price,M,y,W-2*M,story?62:47,theme==='contrast'?fg:primary,'700',1)+12;
 drawFeatureStrip(ctx,facts,featureConfig,M,y,W-2*M,Math.max(45,Math.min(90,foot-y-12)),fg,theme==='contrast'?fg:primary,theme==='contrast'?'#303038':'#f0f0f2');
 ctx.fillStyle=primary;ctx.fillRect(0,foot,W,H-foot);write(ctx,cta||'Agenda tu visita',M,foot+22,W-2*M,story?48:39,contrast(primary),'700',1);write(ctx,name,M,foot+85,W-2*M,30,contrast(primary),'700',1);write(ctx,contact,M,foot+130,W-2*M,25,contrast(primary),'400',2);
 const blob=await new Promise(ok=>canvas.toBlob(ok,'image/png'));if(!blob)throw Error('No se pudo exportar la imagen');out.push(blob);
 }return out;
}
