import React,{useEffect,useMemo,useRef,useState} from 'react';
import {View,Text,TextInput,TouchableOpacity,StyleSheet,Linking,Share,Platform} from 'react-native';
import * as cloud from '../cloud';
import PropertyActivity from '../PropertyActivity';
import {
 CURRENCIES,OPERATIONS,PROPERTY_TYPES,FINANCING,URGENCY,PUBLICATION_LABEL,SHORTLIST_LABEL,DEMAND_LABEL,
 amount,normalizePortalUrl,portalNames,matchDemand,publicationAttention,listingExport,activityByOrigin
} from './distributionModel';

const e=encodeURIComponent;
const money=(n,c)=>n==null?'Sin dato':new Intl.NumberFormat('es-PY',{maximumFractionDigits:2}).format(Number(n))+' '+(c||'');
const countryText=code=>/^(es|españa|espana|spain)$/i.test(String(code||'').trim())?'España':/^(py|paraguay)$/i.test(String(code||'').trim())?'Paraguay':String(code||'Paraguay');
const asText=n=>n==null?'':String(n);
const scoped=(table,uid,filter='')=>table+'?user_id=eq.'+e(uid)+filter;
const resultRows=value=>{if(!Array.isArray(value))throw Error('No se pudo interpretar la respuesta.');return value;};
const confirmation=value=>{if(!Array.isArray(value)||value.length!==1)throw Error('No se confirmó el guardado. Actualiza antes de volver a intentarlo.');return value[0];};
const norm=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const message=err=>err?.message||'No se pudo completar la acción.';
const tabNames=['Publicaciones','Demanda y cruces','Visitas e informe'];
const blankPublication=channel=>({channel,status:'draft',target_url:'',external_ref:'',observed_price:'',observed_currency:'',note:''});
const blankDemand=(country,currency)=>({contact_id:null,label:'',operation:'Venta',property_type:'',country,areas:'',budget_min:'',budget_max:'',currency,bedrooms_min:'',area_min:'',financing:FINANCING[0],urgency:URGENCY[0],requirements:'',status:'active'});
const statusNote={draft:'No enviado al canal',ready:'Pendiente de publicar por el agente',published:'Comprobado por el agente; sin sincronización automática',price_pending:'Actualiza y confirma después en el canal',withdraw_pending:'Retira y confirma después en el canal',withdrawn:'Baja comprobada por el agente',rejected:'Revisar el motivo y preparar de nuevo'};
const step=(id)=>'&id=eq.'+e(id);

function Button({label,run,primary=false,disabled=false}) {
 return <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={run} style={[s.button,primary&&s.primary,disabled&&s.disabled]}><Text style={s.buttonText}>{label}</Text></TouchableOpacity>;
}
function Choices({choices,value,select,labels,disabled}){
 return <View style={s.wrap}>{choices.map(k=><Button key={k} label={labels?.[k]||k} run={()=>select(k)} primary={value===k} disabled={disabled}/>)}</View>;
}
function Field({label,value,change,numeric=false,multi=false,limit=120,disabled=false}){
 return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} editable={!disabled} value={asText(value)} onChangeText={change} maxLength={limit} keyboardType={numeric?'decimal-pad':'default'} multiline={multi} style={[s.input,multi&&s.area]}/></View>;
}
function Card({children}){return <View style={s.card}>{children}</View>;}

export default function Distribution({session,deal,contacts=[],properties=[],onChange}){
 const uid=session?.user?.id, token=session?.access_token, dealId=deal?.id;
 const property=properties.find(p=>p.id===deal?.property_id)||null;
 const propertyId=property?.id;
 const genericCountry=countryText(property?.country||deal?.country);
 const currency=CURRENCIES.includes(property?.currency)?property.currency:CURRENCIES.includes(deal?.currency)?deal.currency:'PYG';
 const [mode,setMode]=useState(tabNames[0]),[pubs,setPubs]=useState([]),[demands,setDemands]=useState([]),[short,setShort]=useState([]),[visits,setVisits]=useState([]);
 const [offers,setOffers]=useState([]),[visitTasks,setVisitTasks]=useState([]);
 const [publication,setPublication]=useState(null), [demand,setDemand]=useState(null),[shortDraft,setShortDraft]=useState(null);
 const [search,setSearch]=useState(''),[contactSearch,setContactSearch]=useState(''),[selectedDemand,setSelectedDemand]=useState(null),[demandScope,setDemandScope]=useState('Coincidencias');
 const [ownerReportOpen,setOwnerReportOpen]=useState(false),[exportOpen,setExportOpen]=useState(false),[confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false),[ready,setReady]=useState(false),[notice,setNotice]=useState('');
 const lock=useRef(false), nextRun=useRef(0);
 const req=(path,method='GET',body)=>cloud.request('/rest/v1/'+path,token,method,body,method==='GET'?undefined:{Prefer:'return=representation'});
 const onUserChange=async()=>{if(typeof onChange==='function'){try{await onChange()}catch{}}};

 async function load(){
  const run=++nextRun.current;
  if(!uid||!token)return;
  try {
   const [pv,dv,sv,vv,ov,tv]=await Promise.all([
    dealId?req(scoped('commercial_publications',uid,'&deal_id=eq.'+e(dealId)+'&order=updated_at.desc')):[],
    req(scoped('commercial_demands',uid,'&order=updated_at.desc&limit=250')),
    dealId?req(scoped('commercial_shortlist',uid,'&deal_id=eq.'+e(dealId)+'&order=updated_at.desc')):[],
    propertyId?req(scoped('property_visits',uid,'&property_id=eq.'+e(propertyId)+'&select=id,lead_id,status,visited_at,next_action&order=visited_at.desc&limit=40')):[],
    dealId?req(scoped('commercial_offers',uid,'&deal_id=eq.'+e(dealId)+'&select=id,offer_group,buyer_id&order=created_at.desc&limit=250')):[],
    dealId?req(scoped('commercial_tasks',uid,'&deal_id=eq.'+e(dealId)+'&select=id,title,due_at,done_at&done_at=is.null&order=due_at.asc')):[]
   ]);
   if(run!==nextRun.current)return;
   setPubs(resultRows(pv));setDemands(resultRows(dv));setShort(resultRows(sv));setVisits(resultRows(vv));setOffers(resultRows(ov));setVisitTasks(resultRows(tv));setReady(true);
  } catch(err){if(run===nextRun.current)setNotice('No se pudo cargar difusión: '+message(err));}
 }
 useEffect(()=>{
  setReady(false);setPubs([]);setDemands([]);setShort([]);setVisits([]);setOffers([]);setVisitTasks([]);setNotice('');
  setPublication(null);setDemand(null);setShortDraft(null);setConfirmed(false);setSelectedDemand(null);setSearch('');setOwnerReportOpen(false);setExportOpen(false);
  void load();return()=>{nextRun.current+=1;};
 },[uid,token,dealId,propertyId]);
 async function mutate(fn){
  if(lock.current)return;
  lock.current=true;setBusy(true);setNotice('');
  try{await fn();await onUserChange();}catch(err){setNotice(message(err));}
  finally{lock.current=false;setBusy(false);}
 }
 function changePublication(k,v){setPublication(f=>f?{...f,[k]:v}:null);}
 function changeDemand(k,v){setDemand(f=>f?{...f,[k]:v}:null);}
 function editPublication(row){
  setConfirmed(false);setNotice('');
  setPublication(row?{...row,observed_price:asText(row.observed_price),observed_currency:row.observed_currency||'',target_url:row.target_url||'',external_ref:row.external_ref||''}:blankPublication(portalNames(genericCountry)[0]));
 }
 function editDemand(row){
  setNotice('');setContactSearch('');
  setDemand(row?{...row,...Object.fromEntries(['budget_min','budget_max','bedrooms_min','area_min'].map(k=>[k,asText(row[k])]))}:blankDemand(genericCountry,currency));
 }
 function savePublication(){
  if(!publication||!dealId||!propertyId)return;
  const draft=publication;
  void mutate(async()=>{
   if(!draft.channel.trim())throw Error('Indica el canal.');
   if(!PUBLICATION_LABEL[draft.status])throw Error('Elige un estado válido.');
   if(pubs.some(x=>x.id!==draft.id&&x.channel.trim().toLowerCase()===draft.channel.trim().toLowerCase()))throw Error('Ya tienes ese canal en el expediente. Edita el registro existente.');
   const url=normalizePortalUrl(draft.target_url);
   if(draft.target_url.trim()&&!url)throw Error('Introduce un enlace HTTPS válido, sin credenciales.');
   const observed=amount(draft.observed_price);
   if(draft.observed_price.trim()&&(observed==null||!CURRENCIES.includes(draft.observed_currency)))throw Error('Revisa el importe y selecciona su moneda.');
   const requiresConfirmation=['published','withdrawn'].includes(draft.status);
   const recheck=requiresConfirmation&&(
    !draft.id||!draft.confirmed_at||pubs.find(x=>x.id===draft.id)?.status!==draft.status||
    (pubs.find(x=>x.id===draft.id)?.target_url||null)!==url||
    (pubs.find(x=>x.id===draft.id)?.external_ref||null)!==(draft.external_ref.trim()||null)||
    amount(pubs.find(x=>x.id===draft.id)?.observed_price)!==observed||
    (pubs.find(x=>x.id===draft.id)?.observed_currency||null)!==(observed==null?null:draft.observed_currency)
   );
   if(draft.status==='published'&&!url&&!draft.external_ref.trim())throw Error('Para registrar una publicación, indica su enlace o referencia externa.');
   if(recheck&&!confirmed)throw Error('Confirma que lo comprobaste en el canal; TRAZO ONE no publica ni retira el anuncio.');
   const values={channel:draft.channel.trim(),status:draft.status,target_url:url,external_ref:draft.external_ref.trim()||null,
    observed_price:observed,observed_currency:observed==null?null:draft.observed_currency,
    confirmed_at:recheck?new Date().toISOString():draft.confirmed_at||null,note:draft.note.trim(),updated_at:new Date().toISOString()};
   const saved=confirmation(await(req(draft.id?scoped('commercial_publications',uid,step(draft.id)+'&deal_id=eq.'+e(dealId)):'commercial_publications',
    draft.id?'PATCH':'POST',draft.id?values:{...values,user_id:uid,deal_id:dealId,property_id:propertyId})));
   setPubs(prev=>[saved,...prev.filter(p=>p.id!==saved.id)]);setPublication(null);setConfirmed(false);
   setNotice('Registro guardado. No se envió ningún cambio al portal.');
  });
 }
 function saveDemand(){
  if(!demand)return;
  const draft=demand;
  void mutate(async()=>{
   const low=amount(draft.budget_min), high=amount(draft.budget_max), beds=amount(draft.bedrooms_min), sqm=amount(draft.area_min);
   if(!draft.label.trim()||!draft.country.trim())throw Error('Indica nombre de la búsqueda y país.');
   if(high==null||high<=0||(draft.budget_min.trim()&&(low==null||low<=0||low>high)))throw Error('Revisa el rango de presupuesto. El máximo debe ser mayor que cero.');
   if(draft.bedrooms_min.trim()&&(beds==null||!Number.isInteger(beds)||beds>30))throw Error('Indica un mínimo válido de dormitorios entre 0 y 30.');
   if(draft.area_min.trim()&&(sqm==null||sqm<=0||sqm>99999999))throw Error('Revisa la superficie construida mínima.');
   const row={label:draft.label.trim(),contact_id:draft.contact_id||null,operation:draft.operation,property_type:draft.property_type||null,
    country:draft.country.trim(),areas:draft.areas.trim(),currency:draft.currency,budget_min:low,budget_max:high,bedrooms_min:beds,
    area_min:sqm,financing:draft.financing,urgency:draft.urgency,requirements:draft.requirements.trim(),status:draft.status,updated_at:new Date().toISOString()};
   const saved=confirmation(await req(draft.id?scoped('commercial_demands',uid,step(draft.id)):'commercial_demands',draft.id?'PATCH':'POST',draft.id?row:{...row,user_id:uid}));
   setDemands(prev=>[saved,...prev.filter(d=>d.id!==saved.id)]);setSelectedDemand(saved.id);setDemandScope('Todas');setDemand(null);setNotice('Búsqueda guardada.');
  });
 }
 function saveShort(){
  if(!shortDraft||!dealId||!propertyId)return;
  const draft=shortDraft;
  void mutate(async()=>{
   const candidate=demands.find(x=>x.id===draft.demand_id), matching=candidate&&matchDemand(candidate,property,deal?.country);
   if(!draft.id&&(!matching||matching.state==='excluded'))throw Error('Este inmueble no cumple los criterios de la búsqueda.');
   const values={status:draft.status,note:draft.note.trim(),updated_at:new Date().toISOString()};
   const saved=confirmation(await req(draft.id?scoped('commercial_shortlist',uid,step(draft.id)+'&deal_id=eq.'+e(dealId)):'commercial_shortlist',
    draft.id?'PATCH':'POST',draft.id?values:{...values,user_id:uid,deal_id:dealId,demand_id:draft.demand_id,property_id:propertyId}));
   setShort(prev=>[saved,...prev.filter(x=>x.id!==saved.id)]);setShortDraft(null);setNotice('Seguimiento guardado; no se envió ningún mensaje.');
  });
 }
 const taskTitle=v=>'Confirmar visita · '+v.id.slice(0,8);
 function stageReminder(visit){
  if(!dealId||!visit?.id||visit.status!=='Programada')return;
  void mutate(async()=>{
   const date=Date.parse(visit.visited_at);
   if(!Number.isFinite(date)||date<=Date.now())throw Error('Esta visita ya no es futura.');
   const duplicate=visitTasks.find(t=>!t.done_at&&t.title===taskTitle(visit));
   if(duplicate)throw Error('Ya hay una tarea pendiente en Hoy para esta visita.');
   const response=await req(scoped('commercial_tasks',uid,'&deal_id=eq.'+e(dealId)+'&title=eq.'+e(taskTitle(visit))+'&done_at=is.null&select=id,title,due_at,done_at&limit=1'));
   if(resultRows(response).length){setVisitTasks(previous=>[...previous,...response]);throw Error('Ya hay una tarea pendiente en Hoy para esta visita.');}
   const saved=confirmation(await req('commercial_tasks','POST',{user_id:uid,deal_id:dealId,title:taskTitle(visit),due_at:new Date(Math.max(Date.now(),date-24*60*60*1000)).toISOString()}));
   setVisitTasks(t=>[...t,saved]);setNotice('Recordatorio añadido a Hoy. No se envió ningún mensaje al comprador.');
  });
 }
 const originStats=useMemo(()=>activityByOrigin(visits,offers,contacts),[visits,offers,contacts]);
 async function shareListing(){
  if(!property)return;
  const summary=listingExport(property);
  if(!summary)return;
  try{
   if(Platform.OS==='web'){
    if(typeof navigator==='undefined'||!navigator.clipboard?.writeText){setExportOpen(true);setNotice('Copia los datos seleccionando el texto del anuncio.');return;}
    await navigator.clipboard.writeText(summary);setNotice('Texto copiado. Revisa y publícalo manualmente en el canal elegido.');
   }else{await Share.share({message:summary,title:'Ficha para portal'});}
  }catch{setExportOpen(true);setNotice('No se pudo copiar automáticamente. Selecciona el texto del anuncio.');}
 }
 const activeDemand=demands.find(x=>x.id===selectedDemand)||null;
 const matches=useMemo(()=>demands
  .map(d=>({d,m:matchDemand(d,property,deal?.country)}))
  .filter(({d,m})=>(!property||demandScope==='Todas'||(d.status==='active'&&m.state!=='excluded'))&&(!search.trim()||norm([d.label,d.areas,d.country,contacts.find(c=>c.id===d.contact_id)?.title].join(' ')).includes(norm(search)))),
 [demands,property,deal?.country,demandScope,contacts,search]);
 const activeInventory=useMemo(()=>activeDemand?properties
  .map(p=>({p,m:matchDemand(activeDemand,p,p.id===propertyId?deal?.country:undefined)}))
  .filter(({m})=>m.state!=='excluded').sort((a,b)=>(a.m.state==='review')-(b.m.state==='review')).slice(0,20):[],[activeDemand,properties,propertyId,deal?.country]);
 const contactList=contacts.filter(c=>norm([c.title,c.client_type].join(' ')).includes(norm(contactSearch))).slice(0,12);
 const protectedActions=busy||!ready;
 const tabs=dealId?tabNames:[tabNames[1]];
 function visibility(){
  if(!property)return <Text style={s.label}>Vincula un inmueble para habilitar las publicaciones, visitas e informes de este expediente.</Text>;
  return <Text style={s.label}>{property.title||deal?.title} · {property.status||'Estado sin indicar'} · {money(amount(property.price),property.currency)}</Text>;
 }
 if(!uid||!token)return null;
 return <View style={s.root}>
  <Text style={s.title}>Difusión y demanda</Text>
  <Choices choices={tabs} value={dealId?mode:tabNames[1]} select={next=>{setMode(next);setNotice('');}} disabled={busy}/>
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
  <Button label={ready?'Actualizar datos':'Cargar datos'} run={()=>{setNotice('');void load();}} disabled={busy}/>

  {dealId&&mode===tabNames[0]&&<Card>
   <Text style={s.heading}>Publicaciones por canal</Text>{visibility()}
   <Text style={s.label}>Modo asistido. Puedes preparar, abrir y registrar anuncios. TRAZO ONE no publica ni modifica portales por sí solo.</Text>
   {!!property&&<View style={s.wrap}>
    <Button label="+ Añadir canal" run={()=>editPublication(null)} primary disabled={protectedActions}/>
    <Button label={exportOpen?'Ocultar texto':'Ver texto para portal'} run={()=>setExportOpen(!exportOpen)} disabled={busy}/>
    <Button label={Platform.OS==='web'?'Copiar datos públicos':'Compartir borrador'} run={shareListing} disabled={busy}/>
   </View>}
   {exportOpen&&property&&<Text selectable style={s.preview}>{listingExport(property)||'Completa los datos de la ficha.'}</Text>}
   {publication&&<Card>
    <Text style={s.heading}>{publication.id?'Editar publicación':'Nuevo canal'}</Text>
    <Choices choices={portalNames(genericCountry)} value={publication.channel} select={v=>changePublication('channel',v)} disabled={busy}/>
    <Field label="Nombre del canal" value={publication.channel} change={v=>changePublication('channel',v)} limit={80} disabled={busy}/>
    <Choices choices={Object.keys(PUBLICATION_LABEL)} value={publication.status} labels={PUBLICATION_LABEL} select={v=>{changePublication('status',v);setConfirmed(false);}} disabled={busy}/>
    <Text style={s.label}>{statusNote[publication.status]}</Text>
    <Field label="Enlace HTTPS del anuncio o del panel" value={publication.target_url} change={v=>{changePublication('target_url',v);setConfirmed(false);}} limit={1500} disabled={busy}/>
    <Field label="Referencia externa" value={publication.external_ref} change={v=>{changePublication('external_ref',v);setConfirmed(false);}} disabled={busy}/>
    <Field label="Precio que viste publicado (opcional)" value={publication.observed_price} change={v=>{changePublication('observed_price',v);setConfirmed(false);}} numeric disabled={busy}/>
    <Choices choices={CURRENCIES} value={publication.observed_currency} select={v=>{changePublication('observed_currency',v);setConfirmed(false);}} disabled={busy}/>
    <Field label="Notas privadas, siguiente acción o motivo de rechazo" value={publication.note} change={v=>changePublication('note',v)} multi limit={1600} disabled={busy}/>
    {['published','withdrawn'].includes(publication.status)&&<Button label={confirmed?'Comprobación confirmada ✓':'He comprobado el estado en el canal'} run={()=>setConfirmed(!confirmed)} primary={confirmed} disabled={busy}/>}
    <View style={s.wrap}><Button label={busy?'Guardando…':'Guardar registro'} run={savePublication} primary disabled={protectedActions}/><Button label="Cancelar" run={()=>setPublication(null)} disabled={busy}/></View>
   </Card>}
   {ready&&!pubs.length&&<Text style={s.label}>Todavía no hay canales registrados.</Text>}
   {pubs.map(p=><Card key={p.id}><Text style={s.heading}>{p.channel}</Text>
    <Text style={s.label}>{PUBLICATION_LABEL[p.status]} · {money(p.observed_price,p.observed_currency)}</Text>
    {p.external_ref&&<Text style={s.label}>Referencia: {p.external_ref}</Text>}
    {p.confirmed_at&&<Text style={s.label}>Última constatación manual: {new Date(p.confirmed_at).toLocaleDateString('es-PY')}</Text>}
    {p.note&&<Text style={s.label}>{p.note}</Text>}
    {publicationAttention(p,property)&&<Text style={s.notice}>{publicationAttention(p,property)}</Text>}
    <View style={s.wrap}><Button label="Editar registro" run={()=>editPublication(p)} disabled={protectedActions||!property}/>
     {!!normalizePortalUrl(p.target_url)&&<Button label="Abrir canal" run={()=>Linking.openURL(normalizePortalUrl(p.target_url)).catch(err=>setNotice(message(err)))} disabled={busy}/>}
    </View>
   </Card>)}
  </Card>}

  {(!dealId||mode===tabNames[1])&&<Card>
   <Text style={s.heading}>Búsquedas de clientes y cruces</Text>
   <Text style={s.label}>Guarda varias búsquedas por contacto. Los cruces no convierten moneda: separan coincidencias, datos que faltan y exclusiones justificadas.</Text>
   {visibility()}
   <View style={s.wrap}><Button label="+ Nueva búsqueda" run={()=>editDemand(null)} primary disabled={protectedActions}/></View>
   {demand&&<Card>
    <Text style={s.heading}>{demand.id?'Editar búsqueda':'Nueva búsqueda'}</Text>
    <Field label="Nombre de la búsqueda" value={demand.label} change={v=>changeDemand('label',v)} disabled={busy}/>
    <Text style={s.label}>Contacto: {contacts.find(c=>c.id===demand.contact_id)?.title||'Sin vincular'}</Text>
    <Field label="Buscar contacto existente" value={contactSearch} change={setContactSearch} disabled={busy}/>
    <View style={s.wrap}><Button label="Sin vincular" run={()=>changeDemand('contact_id',null)} primary={!demand.contact_id} disabled={busy}/>{contactList.map(c=><Button key={c.id} label={String(c.title||'Contacto').slice(0,45)} run={()=>changeDemand('contact_id',c.id)} primary={demand.contact_id===c.id} disabled={busy}/>)}</View>
    <Choices choices={OPERATIONS} value={demand.operation} select={v=>changeDemand('operation',v)} disabled={busy}/>
    <Choices choices={['Cualquiera',...PROPERTY_TYPES]} value={demand.property_type||'Cualquiera'} select={v=>changeDemand('property_type',v==='Cualquiera'?'':v)} disabled={busy}/>
    <Choices choices={['Paraguay','España']} value={demand.country} select={v=>changeDemand('country',v)} disabled={busy}/>
    <Field label="País" value={demand.country} change={v=>changeDemand('country',v)} limit={80} disabled={busy}/>
    <Field label="Barrios o ciudades, separados por comas" value={demand.areas} change={v=>changeDemand('areas',v)} limit={240} disabled={busy}/>
    <Choices choices={CURRENCIES} value={demand.currency} select={v=>changeDemand('currency',v)} disabled={busy}/>
    <Field label="Presupuesto mínimo (opcional)" value={demand.budget_min} change={v=>changeDemand('budget_min',v)} numeric disabled={busy}/>
    <Field label="Presupuesto máximo" value={demand.budget_max} change={v=>changeDemand('budget_max',v)} numeric disabled={busy}/>
    <Field label="Mínimo de dormitorios (opcional)" value={demand.bedrooms_min} change={v=>changeDemand('bedrooms_min',v)} numeric disabled={busy}/>
    <Field label="Superficie construida mínima en m² (opcional)" value={demand.area_min} change={v=>changeDemand('area_min',v)} numeric disabled={busy}/>
    <Text style={s.label}>Financiación</Text><Choices choices={FINANCING} value={demand.financing} select={v=>changeDemand('financing',v)} disabled={busy}/>
    <Text style={s.label}>Urgencia</Text><Choices choices={URGENCY} value={demand.urgency} select={v=>changeDemand('urgency',v)} disabled={busy}/>
    <Choices choices={Object.keys(DEMAND_LABEL)} value={demand.status} select={v=>changeDemand('status',v)} labels={DEMAND_LABEL} disabled={busy}/>
    <Field label="Otros requisitos (se revisan a mano)" value={demand.requirements} change={v=>changeDemand('requirements',v)} limit={1200} multi disabled={busy}/>
    <View style={s.wrap}><Button label={busy?'Guardando…':'Guardar búsqueda'} run={saveDemand} primary disabled={protectedActions}/><Button label="Cancelar" run={()=>setDemand(null)} disabled={busy}/></View>
   </Card>}
   <Field label="Buscar búsquedas / contactos" value={search} change={setSearch} disabled={busy}/>
   {property&&<Choices choices={['Coincidencias','Todas']} value={demandScope} select={setDemandScope} disabled={busy}/>}
   {ready&&!matches.length&&<Text style={s.label}>{property?'No hay coincidencias registradas. Consulta «Todas» para ver los motivos de exclusión.':'Todavía no hay búsquedas registradas.'}</Text>}
   {matches.map(({d,m})=>{
    const tracked=short.find(x=>x.demand_id===d.id&&x.property_id===propertyId);
    return <Card key={d.id}><Text style={s.heading}>{d.label}</Text>
     <Text style={s.label}>{contacts.find(c=>c.id===d.contact_id)?.title||'Sin referencia de contacto'} · {DEMAND_LABEL[d.status]} · {money(d.budget_max,d.currency)} máx. · {d.urgency}</Text>
     {!!property&&<><Text style={s.label}>{m.state==='match'?'Coincide':m.state==='review'?'Revisar':'No coincide'}{m.reasons.length?' · '+m.reasons.join(' · '):''}</Text>
     {!!m.review.length&&<Text style={s.notice}>{m.review.join(' · ')}</Text>}{!!m.excluded.length&&<Text style={s.label}>{m.excluded.join(' · ')}</Text>}</>}
     {!!tracked&&<Text style={s.label}>{SHORTLIST_LABEL[tracked.status]}{tracked.note?' · '+tracked.note:''}</Text>}
     <View style={s.wrap}><Button label="Editar" run={()=>editDemand(d)} disabled={protectedActions}/>
      <Button label={selectedDemand===d.id?'Ocultar cartera compatible':'Ver cartera compatible'} run={()=>setSelectedDemand(selectedDemand===d.id?null:d.id)} disabled={busy}/>
      {!!property&&(tracked||m.state!=='excluded')&&<Button label={tracked?'Editar seguimiento':'Preseleccionar para esta búsqueda'} run={()=>setShortDraft(tracked||{demand_id:d.id,status:'shortlisted',note:''})} disabled={protectedActions}/>}
     </View>
     {selectedDemand===d.id&&<View style={s.field}><Text style={s.label}>Hasta 20 inmuebles de la cartera, ordenados por coincidencia.</Text>
      {!activeInventory.length&&<Text style={s.label}>No se encontraron candidatos comprobables.</Text>}
      {activeInventory.map(({p,m:q})=><Text key={p.id} style={s.label}>{p.title} · {money(amount(p.price),p.currency)} · {q.state==='match'?'Coincide':q.review.join(' · ')}</Text>)}
     </View>}
     {shortDraft?.demand_id===d.id&&<Card>
      <Choices choices={Object.keys(SHORTLIST_LABEL)} value={shortDraft.status} labels={SHORTLIST_LABEL} select={v=>setShortDraft(f=>({...f,status:v}))} disabled={busy}/>
      <Field label="Nota privada de presentación o respuesta" value={shortDraft.note} change={v=>setShortDraft(f=>({...f,note:v}))} limit={1200} multi disabled={busy}/>
      <View style={s.wrap}><Button label="Guardar seguimiento" run={saveShort} primary disabled={protectedActions}/><Button label="Cancelar" run={()=>setShortDraft(null)} disabled={busy}/></View>
     </Card>}
    </Card>;
   })}
  </Card>}

  {dealId&&mode===tabNames[2]&&<Card>
   <Text style={s.heading}>Visitas registradas e informe</Text>{visibility()}
   <Text style={s.label}>Esta vista lee las visitas ya registradas en el CRM. No crea ni cambia citas en Calendar. Para registrar una visita manual, abre Clientes y elige su ficha.</Text>
   {property&&ready&&<Text style={s.label}>{visits.length?visits.filter(v=>v.status==='Programada').length+' programadas · '+visits.filter(v=>v.status==='Realizada').length+' realizadas (últimas '+visits.length+')':'No hay visitas registradas para este inmueble.'}</Text>}
   {!!originStats.length&&<Card><Text style={s.heading}>Visitas y ofertas por origen del contacto</Text>
    <Text style={s.label}>Origen guardado en cada ficha. No equivale a atribución de campaña. Muestra las visitas recientes realizadas y una cuenta por negociación, sin sumar versiones.</Text>
    {originStats.map(row=><Text key={row.source} style={s.label}>{row.source} · {row.visits} visitas · {row.offers} ofertas</Text>)}
   </Card>}
   {visits.slice(0,20).map(v=><View key={v.id} style={s.visit}><Text style={s.label}>{v.status} · {new Date(v.visited_at).toLocaleString('es-PY')}</Text>
    <Text style={s.label}>{contacts.find(c=>c.id===v.lead_id)?.title||'Sin contacto asociado'}{v.next_action?' · '+v.next_action:''}</Text>
    {v.status==='Programada'&&Date.parse(v.visited_at)>Date.now()&&<Button label={visitTasks.some(t=>t.title===taskTitle(v))?'Recordatorio ya en Hoy':'Crear recordatorio en Hoy'} run={()=>stageReminder(v)} disabled={protectedActions||visitTasks.some(t=>t.title===taskTitle(v))}/>}</View>)}
   {property&&<Button label={ownerReportOpen?'Cerrar actividad e informe':'Abrir actividad e informe al propietario'} run={()=>setOwnerReportOpen(p=>!p)} primary disabled={busy}/>}
   {ownerReportOpen&&property&&<PropertyActivity key={property.id} session={session} property={property}/>}
  </Card>}
 </View>;
}

const s=StyleSheet.create({
 root:{gap:10},title:{color:'#fff',fontSize:19,fontWeight:'800'},heading:{color:'#fff',fontSize:16,fontWeight:'800'},
 label:{color:'#dddde6',fontSize:13,lineHeight:19},notice:{color:'#ffdc9b',fontSize:13,lineHeight:19},
 card:{backgroundColor:'#1a1a1f',borderColor:'#34343c',borderWidth:1,borderRadius:12,padding:12,gap:9},
 field:{gap:4},wrap:{flexDirection:'row',flexWrap:'wrap',gap:6},
 button:{backgroundColor:'#33333b',paddingHorizontal:11,paddingVertical:10,borderRadius:8,alignSelf:'flex-start'},
 primary:{backgroundColor:'#c71135'},disabled:{opacity:.5},buttonText:{color:'#fff',fontSize:13,fontWeight:'700'},
 input:{backgroundColor:'#111117',borderColor:'#3d3d47',borderWidth:1,color:'#fff',padding:9,borderRadius:7},
 area:{minHeight:62,textAlignVertical:'top'},preview:{backgroundColor:'#101015',borderRadius:8,padding:10,color:'#fff',lineHeight:20},
 visit:{backgroundColor:'#111117',padding:8,borderRadius:7,gap:3}
});
