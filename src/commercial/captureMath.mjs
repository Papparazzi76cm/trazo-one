export function decimal(value) {
 const raw=String(value??'').trim();
 if(!/^-?\d+(?:[.,]\d+)?$/.test(raw))return NaN;
 return Number(raw.replace(',','.'));
}
export function validDate(value) {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;
 const d=new Date(value+'T00:00:00Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
export function sourceURL(raw) {
 try { const u=new URL(String(raw).trim()); return ['http:','https:'].includes(u.protocol)&&u.hostname&&u.hostname.includes('.')&&!u.username&&!u.password&&u.href.length<=1000?u.href:null; }
 catch { return null; }
}
const q=(xs,f)=>{const index=(xs.length-1)*f,lo=Math.floor(index);return xs[lo]+(xs[Math.ceil(index)]-xs[lo])*(index-lo);};
export function valuation(rows,{currency,basis,subjectArea}) {
 const eligible=[], excluded=[], seen=new Set();
 const recent=[...rows].filter(row=>!row.archived_at).sort((a,b)=>String(b.observed_on||'').localeCompare(String(a.observed_on||'')));
 for(const row of recent){
  let reason=String(row.excluded_reason||'').trim();
  const link=sourceURL(row.source_url), raw=Number(row.price_amount)/Number(row.area);
  if(!reason&&!link)reason='Fuente inválida';
  if(!reason&&row.currency!==currency)reason='Otra moneda';
  if(!reason&&row.area_basis!==basis)reason='Superficie no comparable';
  if(!reason&&(!Number.isFinite(raw)||raw<=0))reason='Precio o superficie inválidos';
  const adjustment=Number(row.adjustment_percent??0);
  if(!reason&&(!Number.isFinite(adjustment)||Math.abs(adjustment)>50||(adjustment!==0&&!String(row.adjustment_reason||'').trim())))reason='Ajuste inválido';
  if(!reason&&!['oferta','cierre'].includes(row.price_type))reason='Tipo de precio inválido';
  let key;
  if(link&&row.price_type){
   const url=new URL(link); url.hash='';
   for(const name of [...url.searchParams.keys()])if(/^utm_|^(fbclid|gclid)$/i.test(name))url.searchParams.delete(name);
   url.searchParams.sort(); key=url.href+'|'+row.price_type;
  }
  if(!reason&&seen.has(key))reason='Fuente duplicada en esta muestra';
  if(reason){excluded.push({row,reason});continue;}
  seen.add(key); eligible.push({...row,adjustedUnit:raw*(1+adjustment/100)});
 }
 const report=kind=>{
  const sample=eligible.filter(x=>x.price_type===kind), xs=sample.map(x=>x.adjustedUnit).sort((a,b)=>a-b);
  if(!xs.length)return {sample,min:null,max:null,median:null,band:null};
  const area=Number(subjectArea), usable=xs.length>=3&&area>0&&Number.isFinite(area);
  return {sample,min:xs[0],max:xs.at(-1),median:q(xs,.5),band:usable?{low:q(xs,.25)*area,center:q(xs,.5)*area,high:q(xs,.75)*area}:null};
 };
 return {excluded,oferta:report('oferta'),cierre:report('cierre')};
}
const draftChoices={
 country:['PY','ES'],status:['borrador','propuesto','activo','vencido','renovado','cancelado'],
 exclusivity:['pendiente','exclusivo','no_exclusivo'],currency:['PYG','USD','EUR'],
 area_basis:['construida','util','terreno']
};
export function captureDraftKey(userId,dealId) {
 const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
 if(!uuid.test(String(userId??''))||!uuid.test(String(dealId??'')))return null;
 return 'trazo:capture:mandate:v1:'+userId.toLowerCase()+':'+dealId.toLowerCase();
}
export function captureDraftFields(input) {
 if(!input||typeof input!=='object'||Array.isArray(input))return {};
 const out={};
 for(const [key,allowed] of Object.entries(draftChoices))if(allowed.includes(input[key]))out[key]=input[key];
 for(const key of ['start_on','end_on']){
  const value=input[key];
  if(typeof value==='string'&&value.length<=10&&/^[0-9-]*$/.test(value))out[key]=value;
 }
 for(const key of ['subject_area']){
  const value=input[key];
  if(typeof value==='number'||typeof value==='string'){
   const raw=String(value);
   if(raw.length<=19&&/^\d*(?:[.,]\d*)?$/.test(raw))out[key]=raw;
  }
 }
 return out;
}
