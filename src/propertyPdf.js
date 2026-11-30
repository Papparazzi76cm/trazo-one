import {jsPDF} from 'jspdf';
import * as cloud from './cloud';
const clean=v=>String(v??'').trim();
const color=(v,f)=>/^#[0-9a-f]{6}$/i.test(v||'')?v:f;
async function picture(url){if(!url)return null;const r=await fetch(url);if(!r.ok)throw Error('Imagen no disponible');const blob=await r.blob(),obj=URL.createObjectURL(blob);try{const im=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=obj});const c=document.createElement('canvas'),scale=Math.min(1,1600/Math.max(im.width,im.height));c.width=Math.max(1,Math.round(im.width*scale));c.height=Math.max(1,Math.round(im.height*scale));c.getContext('2d').drawImage(im,0,0,c.width,c.height);return {data:c.toDataURL('image/png'),w:c.width,h:c.height}}finally{URL.revokeObjectURL(obj)}}
export async function propertyPdf(session,p,assets,{includeAddress=false,share=false,returnBlob=false}={}){
 const profile=await cloud.getProfile(session);if(!profile?.display_name)throw Error('Completa primero tu perfil profesional');
 const number=clean(profile.phone).replace(/[^0-9]/g,'').replace(/^00/,'');if(!/^[1-9][0-9]{7,14}$/.test(number)||! /^(\+|00)/.test(clean(profile.phone)))throw Error('Configura tu teléfono comercial con prefijo internacional (+595, +34…) para activar los botones de contacto');
 const doc=new jsPDF({unit:'mm',format:'a4',compress:true});const primary=color(profile.brand_color,'#DF1732'),secondary=color(profile.brand_secondary,'#151515');const ref=p.id.slice(0,8).toUpperCase(),title=clean(p.title)||'Inmueble';let y=0;const warnings=[];
 let logo=null,portrait=null;for(const [k,path] of [['logo',profile.logo_path],['portrait',profile.photo_path]]){if(!path)continue;try{const im=await picture(await cloud.brandImageUrl(session,path));if(k==='logo')logo=im;else portrait=im}catch{warnings.push(k==='logo'?'logotipo':'foto profesional')}}
 const photos=[];for(const a of assets.filter(x=>x.kind==='photo')){try{if(!a.url)throw Error('Sin enlace');photos.push(await picture(a.url))}catch{warnings.push(a.name||'fotografía')}}
 function fit(im,x,yy,w,h){const s=Math.min(w/im.w,h/im.h),iw=im.w*s,ih=im.h*s;doc.addImage(im.data,'PNG',x+(w-iw)/2,yy+(h-ih)/2,iw,ih,undefined,'FAST')}
 function header(){doc.setFillColor(primary);doc.rect(0,0,210,4,'F');doc.setFont('helvetica','bold');doc.setTextColor('#202020');doc.setFontSize(11);doc.text(doc.splitTextToSize(clean(profile.brand_name)||clean(profile.display_name),135).slice(0,2),15,16);if(logo)fit(logo,156,8,39,16);doc.setDrawColor('#dddddd');doc.line(15,27,195,27);y=34}
 function page(){doc.addPage();header()}
 function space(h){if(y+h>270)page()}
 function paragraph(t,size=10,bold=false){if(!clean(t))return;doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor('#202020');const lines=doc.splitTextToSize(clean(t),180),step=size*.43+1.4;for(const line of lines){space(step);doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor('#202020');doc.text(line,15,y);y+=step}y+=3}
 function section(t){space(15);doc.setTextColor(primary);doc.setFont('helvetica','bold');doc.setFontSize(13);doc.text(t,15,y);y+=9}
 function button(label,url,x,yy,w){doc.setFillColor(secondary);doc.roundedRect(x,yy,w,12,2,2,'F');const rgb=secondary.slice(1).match(/../g).map(x=>parseInt(x,16));doc.setTextColor(rgb[0]*.299+rgb[1]*.587+rgb[2]*.114>150?'#111111':'#FFFFFF');doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text(label,x+w/2,yy+7.5,{align:'center'});doc.link(x,yy,w,12,{url})}
 header();paragraph(title,23,true);paragraph([p.operation,p.property_type,p.status].filter(Boolean).join(' · '),11);if(p.price!==null&&p.price!==undefined&&p.price!=='')paragraph(new Intl.NumberFormat('es-PY',{maximumFractionDigits:2}).format(Number(p.price))+' '+clean(p.currency),19,true);
 paragraph([includeAddress?p.address:null,p.area,p.city,p.department,p.country].filter(Boolean).join(' · '),11);
 if(photos.length){space(95);fit(photos[0],15,y,180,90);y+=97}
 section('Características');const facts=[['Superficie construida',p.built_area,' m²'],['Terreno',p.land_area,' m²'],['Dormitorios',p.bedrooms,''],['Baños',p.bathrooms,''],['Estacionamientos',p.parking,'']].filter(([,v])=>v!==null&&v!==undefined&&v!=='');for(const [k,v,u] of facts)paragraph(k+': '+v+u,11);if(clean(p.features))paragraph(p.features);if(clean(p.description)){section('Descripción');paragraph(p.description)}
 if(photos.length>1){page();section('Galería fotográfica');for(let i=1;i<photos.length;i+=2){space(66);fit(photos[i],15,y,87,60);if(photos[i+1])fit(photos[i+1],108,y,87,60);y+=66}}
 space(65);section('Tu asesor inmobiliario');if(portrait){fit(portrait,160,y-5,35,35)}paragraph(profile.display_name,14,true);paragraph([profile.job_title,profile.brand_name].filter(Boolean).join(' · '));paragraph([profile.phone,profile.business_email,profile.website].filter(Boolean).join(' · '));space(27);
 const message=kind=>'Hola, me interesa '+title+' (ref. '+ref+'). '+kind;
 button('Solicitar visita','https://wa.me/'+number+'?text='+encodeURIComponent(message('Quisiera concertar una visita.')),15,y,87);
 button('Proponer oferta','https://wa.me/'+number+'?text='+encodeURIComponent(message('Quisiera presentar una oferta por este inmueble.')),108,y,87);y+=19;
 for(let i=1;i<=doc.getNumberOfPages();i++){doc.setPage(i);doc.setDrawColor('#dddddd');doc.line(15,280,195,280);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor('#666666');doc.text('Ref. '+ref+'  |  Información sujeta a disponibilidad',15,286);doc.text(i+' / '+doc.getNumberOfPages(),195,286,{align:'right'})}
 const filename='Ficha-'+ref+'.pdf';if(returnBlob)return {blob:doc.output('blob'),filename,warnings};if(share&&typeof navigator!=='undefined'&&navigator.share&&typeof File!=='undefined'){const file=new File([doc.output('blob')],filename,{type:'application/pdf'});if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title});return warnings}}doc.save(filename);return warnings;
}
