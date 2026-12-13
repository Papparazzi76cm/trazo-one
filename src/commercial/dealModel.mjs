export const stages=[['captacion','Captación'],['valoracion','Valoración'],['encargo','Encargo'],['comercializacion','Comercialización'],['negociacion','Negociación'],['reserva','Reserva'],['cierre','Cierre en curso'],['cerrado','Cerrado'],['perdido','Perdido']];
export const countries=[['PY','Paraguay','America/Asuncion'],['ES','España','Europe/Madrid']];
export const currencies=['PYG','USD','EUR'];
export const terminal=stage=>['cerrado','perdido'].includes(stage);
export const zoneFor=country=>countries.find(x=>x[0]===country)?.[2]||countries[0][2];
export const stageLabel=stage=>stages.find(x=>x[0]===stage)?.[1]||stage;
const formatter=zone=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const localInput=(value,zone)=>value?formatter(zone).format(new Date(value)).replace(' ','T'):'';
export const localDay=(value,zone)=>localInput(value,zone).slice(0,10);
export function parseDateTime(value,zone){
 const text=String(value||'').trim().replace(' ','T');
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text))throw Error('Indica fecha y hora como AAAA-MM-DD HH:MM.');
 const from=Date.parse(text+'Z');
 if(!Number.isFinite(from)||new Date(from).toISOString().slice(0,16)!==text)throw Error('La fecha o la hora no es válida.');
 const offsets=new Set([-36,-12,0,12,36].map(h=>{
  const sample=from+h*3600000;
  return Date.parse(localInput(sample,zone)+'Z')-sample;
 }));
 const matches=[...offsets].map(offset=>from-offset).filter(at=>localInput(at,zone)===text).sort((a,b)=>a-b);
 if(!matches.length)throw Error('Esa hora no existe en la zona horaria del expediente.');
 if(matches.length>1)throw Error('Esa hora se repite por el cambio horario. Elige otra hora.');
 return new Date(matches[0]).toISOString();
}
const searchKey=(s='')=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function matchesDeal(d,owner,property,q){
 const hay=searchKey([d.title,d.reference,d.stage,stageLabel(d.stage),owner?.title,owner?.phone,owner?.email,property?.title,property?.address,property?.city].filter(Boolean).join(' '));
 return searchKey(q).split(/\s+/).every(word=>hay.includes(word)||(/^[+\d-]+$/.test(word)&&hay.replace(/\D/g,'').includes(word.replace(/\D/g,''))));
}
export function localActionGroups(rows,tasks=[],now=new Date(),limit=5){
 const out={overdue:[],today:[],upcoming:[]}; const live=rows.filter(d=>!d.archived_at&&!terminal(d.stage));
 const index=new Map(live.map(d=>[d.id,d]));
 const items=live.map(d=>({kind:'next',id:d.id,dealId:d.id,label:d.next_action,time:d.next_action_at,deal:d}));
 tasks.filter(t=>!t.done_at&&index.has(t.deal_id)).forEach(t=>items.push({kind:'task',id:t.id,dealId:t.deal_id,label:t.title,time:t.due_at,deal:index.get(t.deal_id)}));
 for(const item of items.filter(x=>x.time).sort((a,b)=>new Date(a.time)-new Date(b.time))){
  const zone=zoneFor(item.deal.country), day=localDay(item.time,zone), current=localDay(now,zone);
  out[day<current||new Date(item.time)<now?'overdue':day===current?'today':'upcoming'].push(item);
 }
 out.upcoming=out.upcoming.slice(0,limit);return out;
}
export function dealReminders(deals,mandates,offers,visits,now=new Date()){
 const active=deals.filter(d=>!d.archived_at&&!terminal(d.stage)), byDeal=new Map(active.map(d=>[d.id,d])), byProperty=new Map();
 for(const d of active)if(d.property_id&&!byProperty.has(d.property_id))byProperty.set(d.property_id,d);
 const horizon=new Date(+now+7*86400000),latest=new Map(),rows=[];
 for(const m of [...mandates].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))) {
  if(!latest.has(m.deal_id))latest.set(m.deal_id,m);
 }
 for(const m of latest.values()){
  const d=byDeal.get(m.deal_id);
  if(!d||!m.end_on||!['activo','propuesto','vencido'].includes(m.status))continue;
  const zone=zoneFor(m.country||d.country), limit=localDay(horizon,zone);
  if(m.end_on<=limit)rows.push({id:'m'+m.deal_id,dealId:d.id,section:'capture',label:(m.end_on<localDay(now,zone)?'Encargo vencido':'Vence encargo')+' · '+d.title,date:m.end_on});
 }
 for(const o of offers){
  const d=byDeal.get(o.deal_id);
  if(d&&o.status==='open'&&o.expires_at&&new Date(o.expires_at)<=horizon){
   const expired=new Date(o.expires_at)<now;
   rows.push({id:'o'+o.id,dealId:d.id,section:'closing',label:(expired?'Oferta vencida':'Vence oferta')+' · '+d.title,date:localInput(o.expires_at,zoneFor(d.country)).replace('T',' ')});
  }
 }
 for(const v of visits){
  const d=byProperty.get(v.property_id);
  if(d&&v.status==='Programada'&&v.visited_at&&new Date(v.visited_at)<=horizon){
    rows.push({id:'v'+v.id,dealId:d.id,section:'activity',label:(new Date(v.visited_at)<now?'Visita por registrar':'Visita programada')+' · '+d.title,date:localInput(v.visited_at,zoneFor(d.country)).replace('T',' ')});
  }
 }
 return rows.sort((a,b)=>a.date.localeCompare(b.date));
}
