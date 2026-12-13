import {featureItems,drawFeatureStrip,defaultFeatures} from './featureStrip';
import {visualFormats,defaultFormat,layouts,photoPages,photoPlacement,GALLERY_LIMITS} from './flyerModel.mjs';

const color=(value,fallback)=>/^#[0-9a-f]{6}$/i.test(value||'')?value:fallback;
const clean=value=>String(value??'').trim();
export const formats={flyer:visualFormats.portrait,story:visualFormats.story,carousel:visualFormats.square};
const contrast=hex=>{const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16));return r*.299+g*.587+b*.114>150?'#161616':'#fff';};
async function image(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('No se pudo cargar una imagen');
 const object=URL.createObjectURL(await r.blob());
 try{return await new Promise((ok,no)=>{
  const im=new Image(),timer=setTimeout(()=>no(Error('Tiempo de imagen agotado')),15000);
  im.onload=()=>{clearTimeout(timer);ok(im);};im.onerror=()=>{clearTimeout(timer);no(Error('Imagen no compatible'));}; im.src=object;
 });}finally{URL.revokeObjectURL(object);}
}
function fit(ctx,im,box,settings={}){
 const x=photoPlacement(im.width,im.height,{...box,...settings});
 if(!x)return;
 ctx.save();ctx.beginPath();ctx.rect(box.x,box.y,box.w,box.h);ctx.clip();ctx.drawImage(im,x.x,x.y,x.width,x.height);ctx.restore();
}
function lines(ctx,value,w,max){
 const out=[];let line='';
 for(const word of clean(value).split(/\s+/)){
  if(ctx.measureText((line+' '+word).trim()).width>w&&line){out.push(line);line=word;}else line=(line+' '+word).trim();
 }
 if(line)out.push(line);
 if(out.length>max){out.length=max;out[max-1]=out[max-1].replace(/\s+$/,'')+'…';}
 return out.map(word=>{while(ctx.measureText(word).width>w&&word.length>1)word=word.slice(0,-2)+'…';return word;});
}
function write(ctx,value,x,y,width,size,fill,{weight='400',max=2,align='left'}={}){
 if(!clean(value)||width<=0)return 0;
 ctx.save();ctx.font=weight+' '+size+'px Arial, sans-serif';ctx.fillStyle=fill;ctx.textBaseline='top';ctx.textAlign=align;
 const ls=lines(ctx,value,width,max),anchor=align==='center'?x+width/2:align==='right'?x+width:x;
 ls.forEach((v,i)=>ctx.fillText(v,anchor,y+i*size*1.14));ctx.restore();return ls.length*size*1.14;
}
function mosaicBoxes(count,x,y,w,h){
 if(count<=1)return [{x,y,w,h}];
 const gap=Math.min(w,h)*.014;
 if(count===2)return [{x,y,w:w*.61-gap,h},{x:x+w*.61,y,w:w*.39,h}];
 const hero=w*.57, right=w-hero-gap, columns=count>=4?2:1, cellW=(right-gap*(columns-1))/columns, cellH=(h-gap)/2;
 return [{x,y,w:hero,h},...Array.from({length:count-1},(_,i)=>({x:x+hero+gap+(i%columns)*(cellW+gap),y:y+Math.floor(i/columns)*(cellH+gap),w:cellW,h:cellH}))];
}
function priceText(p){
 if(p.price==null||p.price===''||!Number.isFinite(Number(p.price)))return '';
 return new Intl.NumberFormat(p.currency==='EUR'?'es-ES':'es-PY',{maximumFractionDigits:2}).format(Number(p.price))+' '+clean(p.currency);
}
export async function renderMarketing({
 property:p={},profile={},kind,photoUrls=[],photos,logoUrl,headline,subtitle='',location='',showLocation=true,cta,
 theme='editorial',layout='editorial',format,headingAlign='left',showPrice=true,featureConfig=defaultFeatures,eventInfo='',
 onProgress=()=>{},previewOnly=false,pageCountOverride
}){
 const f=visualFormats[format||defaultFormat[kind]];
 if(!formats[kind]||!f||!layouts[layout])throw Error('Formato o diseño no disponible');
 const primary=color(profile.brand_color,'#df1732'),dark=color(profile.brand_secondary,'#171717'),accent=color(profile.brand_tertiary,'#fff');
 const brand=clean(profile.brand_name)||clean(profile.display_name), name=clean(profile.display_name);
 const contact=[profile.phone,profile.business_email].map(clean).filter(Boolean).join(' · ');
 const title=clean(headline)||clean(p.title)||name||brand, facts=featureItems(p,featureConfig),price=priceText(p);
 const media=(photos||photoUrls.map(url=>({url}))).filter(x=>x?.url);
 let pages=photoPages(media,kind,layout);
 const pageCount=pageCountOverride||pages.length;
 if(previewOnly)pages=pages.slice(0,1);
 let logo=null;
 if(logoUrl)logo=await image(logoUrl);
 const out=[];let totalBytes=0;
 if(!previewOnly&&pageCount>GALLERY_LIMITS.renderPages)throw Error('Demasiadas piezas en una sola generación. Divide la selección.');
 for(let i=0;i<pages.length;i++){
  const page=pages[i],size=previewOnly ? .56 : 1;
  onProgress('Diseñando '+(previewOnly?'vista previa':'pieza '+(i+1)+' de '+pageCount)+'…');
  const canvas=document.createElement('canvas');canvas.width=Math.round(f.w*size);canvas.height=Math.round(f.h*size);
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas no disponible');ctx.scale(size,size);
  const W=f.w,H=f.h,landscape=W>H,tall=H>1500,M=Math.round(W*(landscape ? .039 : .055));
  const bg=theme==='contrast'?dark:'#fff',fg=contrast(bg),onPrimary=contrast(primary);
  const header=Math.round(H*(landscape ? .12 : tall ? .095 : .1)), footer=Math.round(H*(landscape ? .185 : tall ? .139 : .155));
  const F=H-footer, photoY=header, hasPhotos=page.length>0, impact=layout==='impacto';
  const pictureH=hasPhotos?Math.round(H*(landscape ? .39 : tall ? .51 : .44)):Math.round(H*.35);
  ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);ctx.fillStyle=primary;ctx.fillRect(0,0,W,landscape?7:11);
  write(ctx,brand,M,header*.35,W-2*M-(logo?160:0),landscape?24:35,fg,{weight:'700',max:1});
  if(logo)fit(ctx,logo,{x:W-M-150,y:header*.16,w:150,h:header*.68},{fit:'contain'});
  if(hasPhotos){
   ctx.fillStyle=theme==='contrast'?dark:'#e5e5ea';ctx.fillRect(0,photoY,W,pictureH);
   const boxes=mosaicBoxes(layout==='mosaico'?page.length:1,0,photoY,W,pictureH);
   for(let j=0;j<page.length;j++){
    const a=page[j],im=await image(a.url);
    fit(ctx,im,boxes[j],{fit:a.fit||'cover',focusX:a.focusX,focusY:a.focusY});
   }
   if(impact){
    const gradient=ctx.createLinearGradient(0,photoY+pictureH*.46,0,photoY+pictureH);
    gradient.addColorStop(0,'rgba(0,0,0,0)');gradient.addColorStop(1,'rgba(0,0,0,.84)');
    ctx.fillStyle=gradient;ctx.fillRect(0,photoY+pictureH*.46,W,pictureH*.54);
    const n=landscape?43:tall?72:57,maskHeight=n*2.35;
    write(ctx,title,M,photoY+pictureH-maskHeight-(landscape?2:14),W-2*M,n,'#fff',{weight:'700',align:headingAlign});
   }
  }else{
   ctx.fillStyle=primary;ctx.fillRect(0,photoY,W,pictureH);
   ctx.strokeStyle=accent;ctx.lineWidth=landscape?3:5;ctx.beginPath();ctx.moveTo(M,photoY+pictureH*.18);ctx.lineTo(M+W*.15,photoY+pictureH*.18);ctx.stroke();
   write(ctx,title,M,photoY+pictureH*.28,W-2*M,landscape?45:tall?76:65,onPrimary,{weight:'700',align:headingAlign,max:2});
  }
  if(pageCount>1){
   const badgeW=landscape?90:118,badgeH=landscape?32:47,x=W-badgeW-M;
   ctx.fillStyle=dark;ctx.fillRect(x,photoY+12,badgeW,badgeH);
   write(ctx,(i+1)+' / '+pageCount,x+5,photoY+19,badgeW-10,landscape?16:24,contrast(dark),{weight:'700',align:'center',max:1});
  }
  let y=photoY+pictureH+(landscape?11:24);
  const place=showLocation?(clean(location)||[p.area,p.city].map(clean).filter(Boolean).filter((x,j,a)=>a.indexOf(x)===j).join(', ')):'';
  const meta=[p.operation,p.property_type,place].map(clean).filter(Boolean).join(' · ');
  function add(text,preferred,paint,opts){
   if(!clean(text)||F-y<17)return;
   const limit=Math.min(opts?.max||1,Math.floor((F-y-4)/(preferred*1.14)));
   if(limit<1){const shrinking=Math.min(preferred,Math.floor((F-y-4)/1.14));if(shrinking<15)return;y+=write(ctx,text,M,y,W-2*M,shrinking,paint,{...opts,max:1})+4;}
   else y+=write(ctx,text,M,y,W-2*M,preferred,paint,{...opts,max:limit})+(landscape?6:11);
  }
  add(meta.toUpperCase(),landscape?18:26,theme==='contrast'?fg:primary,{weight:'700',align:headingAlign});
  if(hasPhotos&&!impact)add(title,landscape?37:tall?67:48,fg,{weight:'700',max:2,align:headingAlign});
  if(showPrice&&price)add(price,landscape?29:tall?61:45,theme==='contrast'?fg:primary,{weight:'700',align:headingAlign});
  add([subtitle,eventInfo].map(clean).filter(Boolean).join(' · '),landscape?20:tall?33:27,fg,{max:2,align:headingAlign});
  if(facts.length&&F-y>42)drawFeatureStrip(ctx,facts,featureConfig,M,y,W-2*M,Math.min(90,F-y-6),fg,theme==='contrast'?fg:primary,theme==='contrast'?'#303038':'#f0f0f2');
  ctx.fillStyle=primary;ctx.fillRect(0,F,W,footer);
  write(ctx,cta||'Conversemos',M,F+footer*.13,W-2*M,landscape?29:tall?49:39,onPrimary,{weight:'700',max:1});
  write(ctx,name,M,F+footer*.49,W-2*M,landscape?20:30,onPrimary,{weight:'700',max:1});
  if(contact)write(ctx,contact,M,F+footer*.75,W-2*M,landscape?15:23,onPrimary,{max:1});
  const blob=await new Promise(ok=>canvas.toBlob(ok,'image/png'));if(!blob)throw Error('No se pudo exportar la imagen');
  totalBytes+=blob.size;
  if(!previewOnly&&totalBytes>GALLERY_LIMITS.renderBytes)throw Error('El material supera el tamaño total de 96 MB para una generación. Divide la selección.');
  out.push(blob);
 }
 return out;
}
