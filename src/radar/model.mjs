import {markets} from './markets.mjs';
export const stages={new:'Por contactar',contact:'Contactado',response:'Respondió',visit:'Visita / valoración',proposal:'Propuesta enviada',won:'Captado',closed:'Descartado'};
export const types=['Casa','Departamento'];
export const currencies=['EUR','USD','ARS','BOB','CLP','COP','CRC','CUP','DOP','GTQ','HNL','MXN','NIO','PAB','PEN','PYG','SVC','UYU','VES','UF'];
export const norm=x=>String(x??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const str=(x,max)=>String(x??'').trim().slice(0,max);
export const cityToday=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
export function domain(raw){
 const s=String(raw||'').trim();let u;
 try{u=new URL(s.includes('://')?s:'https://'+s)}catch{throw Error('Indica el dominio público de un portal inmobiliario.')}
 const h=u.hostname.toLowerCase().replace(/^www\./,'');
 if(u.protocol!=='https:'||u.port||u.username||u.password||h.length>200||!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,30}$/.test(h)||/\.(?:local|test|internal|onion|example|invalid)$/.test(h))throw Error('Indica el dominio HTTPS de un portal público.');
 return h;
}
export function listingUrl(raw){
 let u;try{u=new URL(String(raw||'').trim())}catch{throw Error('Pega el enlace de una ficha individual.')}
 domain(u.href);
 const path=u.pathname.replace(/\/$/,'');
 if(!path||/[<>]/.test(path))throw Error('El enlace debe abrir un anuncio, no la portada de un portal.');
 const query=new URLSearchParams(u.search);for(const k of Array.from(query.keys()))if(!/^(?:id|adid|listingid|propertyid|inmueble|codigo|cod)$/i.test(k))query.delete(k);query.sort();
 const url='https://'+u.hostname.toLowerCase()+path+(query.size?'?'+query.toString():'');
 if(url.length>900)throw Error('El enlace es demasiado largo.');
 return url;
}
export const portal=raw=>{try{return domain(raw)}catch{return 'Portal'}};
export const dedupKey=url=>url.replace(/^https:\/\/www\./,'https://');
export const due=(row,today)=>!!row.followup_date&&row.followup_date<=today&&!['closed','won'].includes(row.stage);
const locality=/\b(?:luque|fernando de la mora|lambare|capiata|san lorenzo|villa elisa|nemby|mariano roque alonso|ciudad del este|limpio|san antonio|itaugua|aregua|nueva italia|villeta|ypane|guarambare|ypacarai|j augusto saldivar)\b/i;
export const outsideAsuncion=(country,city,...fields)=>country==='PY'&&norm(city)==='asuncion'&&fields.some(x=>locality.test(norm(x)));
export function normalizeDate(x){
 const d=String(x||'').trim();if(!d)return null;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||d<'1900-01-01'||d>'2200-01-01')throw Error('Escribe la fecha como AAAA-MM-DD.');
 const parsed=new Date(d+'T00:00:00Z');
 if(Number.isNaN(+parsed)||parsed.toISOString().slice(0,10)!==d)throw Error('La fecha indicada no existe.');
 return d;
}
export function publicationLabel(value,today=cityToday()){
 let d;try{d=normalizeDate(value);}catch{}
 if(!d||d>today)return 'Fecha de publicación no disponible';
 const [y,m,a]=d.split('-');
 const days=Math.round((Date.parse(today+'T00:00:00Z')-Date.parse(d+'T00:00:00Z'))/86400000);
 return 'Publicado el '+a+'/'+m+'/'+y+' · '+(days===0?'hoy':days===1?'hace 1 día':'hace '+days+' días');
}
function num(raw,label,{max=9999999999999,min=1,integer=false}={}){
 let val=String(raw??'').trim();if(!val)return null;
 if(/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(val)&&label==='precio')val=val.replace(/\./g,'').replace(',','.');
 else if(/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(val)&&label==='precio')val=val.replace(/,/g,'');
 else val=val.replace(',','.');
 if(!/^\d+(\.\d{1,2})?$/.test(val)||Number(val)<min||Number(val)>max||(integer&&!Number.isInteger(Number(val))))throw Error('Revisa el campo '+label+'.');
 return Number(val);
}
export function cleanListing(form){
 const source_url=listingUrl(form.source_url),title=str(form.title,150),neighborhood=str(form.neighborhood,90)||'Barrio por confirmar',city=str(form.city,90);
 if(!title||!markets[form.country]||city.length<2)throw Error('Completa título, país, ciudad y enlace.');
 if(outsideAsuncion(form.country,city,neighborhood,title))throw Error('El anuncio no corresponde a Asunción capital.');
 if(!types.includes(form.property_type)||!currencies.includes(form.currency))throw Error('Revisa el tipo de vivienda o la moneda.');
 const owner_evidence=str(form.owner_evidence,80);
 if(owner_evidence.length<4)throw Error('Confirma que el anuncio es de un particular.');
 return {source_url,title,neighborhood,property_type:form.property_type,owner_evidence,country:form.country,city,currency:form.currency,price:num(form.price,'precio',{min:.01}),bedrooms:num(form.bedrooms,'dormitorios',{min:0,max:100,integer:true}),bathrooms:num(form.bathrooms,'baños',{min:0,max:100,integer:true}),area:num(form.area,'superficie',{min:.01,max:99999999})};
}
export function followup(row,form,now=new Date().toISOString()){
 const stage=form.stage;if(!Object.hasOwn(stages,stage))throw Error('Indica una etapa válida.');
 const history=Array.isArray(row.history)?row.history.filter(h=>typeof h?.date==='string'&&typeof h?.text==='string'):[];
 if(row.stage!==stage)history.unshift({date:now,text:'Etapa: '+stages[row.stage]+' → '+stages[stage]});
 if(str(form.event,170))history.unshift({date:now,text:str(form.event,170)});
 return {stage,followup_date:normalizeDate(form.followup_date),next_action:str(form.next_action,200),notes:str(form.notes,4000),history:history.slice(0,20),revision:row.revision+1,updated_at:now};
}
export function filterRows(rows,f,today){
 return rows.filter(r=>(!f.query||norm(r.title+' '+r.neighborhood+' '+r.city+' '+markets[r.country]?.name).includes(norm(f.query)))&&(!f.type||f.type===r.property_type)&&(!f.portal||f.portal===portal(r.source_url))&&(!f.country||f.country===r.country)&&(!f.stage||f.stage===r.stage)&&(!f.due||due(r,today))).sort((a,b)=>Number(due(b,today))-Number(due(a,today))||(b.listing_date||'').localeCompare(a.listing_date||'')||a.title.localeCompare(b.title,'es'));
}
export function csvExport(rows){
 const columns=['Vivienda','País','Ciudad','Barrio','Tipo','Portal','Anunciante','Moneda','Precio','Dormitorios','Baños','m2','Fecha de publicación','Etapa','Fecha','Siguiente acción','Notas','URL'];
 const data=rows.map(r=>[r.title,markets[r.country].name,r.city,r.neighborhood,r.property_type,portal(r.source_url),r.owner_evidence,r.currency,r.price,r.bedrooms,r.bathrooms,r.area,r.listing_date,stages[r.stage],r.followup_date,r.next_action,r.notes,r.source_url]);
 const cell=v=>{let s=String(v??'');if(/^\s*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
 return '\ufeff'+[columns,...data].map(line=>line.map(cell).join(';')).join('\r\n');
}
