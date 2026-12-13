const shape=/^\d{4}-\d{2}-\d{2}$/;
function dateStamp(s){
 if(!shape.test(s))throw Error('Usa AAAA-MM-DD en las fechas.');
 const x=Date.parse(s+'T00:00:00Z');
 if(!Number.isFinite(x)||new Date(x).toISOString().slice(0,10)!==s)throw Error('La fecha no existe.');
 return x;
}
export function proposedBudget({budget='',budgetType='daily',currency='PYG',days='7',starts='',ends=''}={}){
 if(!['PYG','USD','EUR'].includes(currency)||!['daily','total'].includes(budgetType))throw Error('Moneda o tipo de presupuesto no válido.');
 let num=Number(days);
 if(starts||ends){
  if(!starts||!ends)throw Error('Completa las dos fechas del calendario.');
  num=(dateStamp(ends)-dateStamp(starts))/86400000+1;
 }
 if(!Number.isInteger(num)||num<1||num>365)throw Error('Elige un periodo de 1 a 365 días.');
 const raw=String(budget).trim().replace(',','.');
 if(!raw)return {days:num,amount:null,total:null,daily:null};
 const units=currency==='PYG'?1:100;
 if(!new RegExp(units===1?'^\\d{1,10}$':'^\\d{1,10}(?:\\.\\d{1,2})?$').test(raw))throw Error(units===1?'En PYG usa un importe entero, sin separadores.':'Usa hasta dos decimales, sin separadores de miles.');
 const amount=Math.round(Number(raw)*units);
 if(amount<=0)throw Error('El presupuesto debe ser mayor que cero.');
 const total=budgetType==='daily'?amount*num:amount;
 return {days:num,amount:amount/units,total:total/units,daily:(budgetType==='daily'?amount:Math.round(amount/num))/units};
}
export function buildCampaignDraft({p,goal,brand,showPrice}={}){
 const label=p?.title||'Servicio inmobiliario';
 const place=[p?.area,p?.city].filter(Boolean).join(', ');
 const visible=showPrice&&p?.price!=null&&String(p.price).trim()!==''&&p.currency ? ` · ${p.price} ${p.currency}` : '';
 const capture=goal==='Captación de propietarios';
 const endings=capture?['Solicita una conversación.','Conoce el proceso de comercialización.','Pide una evaluación inicial.']:['Solicita la ficha.','Pide más información.','Consulta disponibilidad.'];
 return ['Presentación directa','Ubicación y contexto','Próximo paso'].map((angle,i)=>({angle,headline:capture?'¿Quieres vender tu inmueble?':label,description:place||brand||'',cta:capture?'Pedir información':'Más información',primary:capture?[`¿Estás pensando en vender? ${endings[i]}`,`Prepara tu inmueble para salir al mercado. ${endings[i]}`,`Organiza la venta de tu propiedad paso a paso. ${endings[i]}`][i]:[`${label}${visible}. ${endings[i]}`,`${label}${place?' en '+place:''}${visible}. ${endings[i]}`,`Conoce ${label}${visible}. ${endings[i]}`][i]}));
}
