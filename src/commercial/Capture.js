import React,{useEffect,useMemo,useRef,useState} from 'react';
import {View,Text,TextInput,Pressable,StyleSheet,Platform,Share,Linking} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as cloud from '../cloud';
import {decimal,validDate,sourceURL,valuation,captureDraftKey,captureDraftFields} from './captureMath.mjs';

const currencyKeys=['PYG','USD','EUR'];
const areas={construida:'Construida',util:'Útil',terreno:'Terreno'};
const statuses={borrador:'Borrador',propuesto:'Propuesto',activo:'Activo',vencido:'Vencido',renovado:'Renovado',cancelado:'Cancelado'};
const types={pendiente:'Pendiente',exclusivo:'Exclusivo',no_exclusivo:'No exclusivo'};
const docsByCountry={
 PY:{authorized:'Titularidad y facultades del firmante',identity:'Identificación de titulares y copropietarios',registry:'Documentación registral y catastral',terms:'Condiciones del encargo revisadas',signed:'Encargo y autorización guardados en la cartera'},
 ES:{authorized:'Titularidad y facultades del firmante',identity:'Identificación de titulares y copropietarios',registry:'Documentación registral y catastral',terms:'Condiciones y documentación comercial revisadas',signed:'Encargo y autorización guardados en la cartera'},
};
const asCountry=c=>['ES','ESPAÑA','SPAIN'].includes(String(c||'').trim().toUpperCase())?'ES':'PY';
const defaults=d=>({country:asCountry(d.country),status:'borrador',exclusivity:'pendiente',start_on:'',end_on:'',initial_price:'',currency:currencyKeys.includes(d.currency)?d.currency:'PYG',fee_basis:'',fee_value:'',coowner_ids:[],authorization_notes:'',checklist:{},strategy:'',next_step:d.next_action||'',subject_area:'',area_basis:'construida'});
const freshComp=(currency,basis)=>({title:'',location:'',observed_on:'',source_url:'',price_amount:'',price_type:'oferta',currency,area:'',area_basis:basis,adjustment_percent:'0',adjustment_reason:'',excluded_reason:''});
const idString=id=>encodeURIComponent(String(id??''));
const blank=(v,limit)=>String(v??'').trim().slice(0,limit);
const titleOf=x=>x?.title||x?.name||x?.full_name||x?.display_name||'Sin nombre';
const titleText='Completa propietario, inmueble y próxima acción en el expediente antes de guardar el encargo.';
const shortDate=d=>String(d||'').slice(0,10);
function localDay(country) {
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:country==='ES'?'Europe/Madrid':'America/Asuncion',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const date=Object.fromEntries(parts.map(({type,value})=>[type,value]));
 return date.year+'-'+date.month+'-'+date.day;
}
function Money(value,c){
 try{return new Intl.NumberFormat(c==='EUR'?'es-ES':'es-PY',{style:'currency',currency:c,maximumFractionDigits:c==='PYG'?0:2}).format(value);}
 catch{return String(Math.round(value*100)/100)+' '+c;}
}
const rowsOf=v=>Array.isArray(v)?v:[];
function Btn({label,onPress,selected,disabled}){return <Pressable accessibilityRole="button" accessibilityState={{selected:!!selected,disabled:!!disabled}} onPress={onPress} disabled={disabled} style={[s.btn,selected&&s.selected,disabled&&s.disabled]}><Text style={s.btnText}>{label}</Text></Pressable>;}
function Field({label,value,onChange,keyboardType,maxLength=220,multiline=false,placeholder}){return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} value={String(value??'')} onChangeText={onChange} autoCapitalize={keyboardType==='url'?'none':'sentences'} keyboardType={keyboardType} placeholderTextColor="#A4A4AB" placeholder={placeholder} maxLength={maxLength} multiline={multiline} style={[s.input,multiline&&s.multiline]}/></View>;}
function Choices({choices,value,onChange}){const pairs=Array.isArray(choices)?choices.map(x=>[x,x]):Object.entries(choices);return <View style={s.row}>{pairs.map(([k,label])=><Btn key={k} label={label} selected={value===k} onPress={()=>onChange(k)}/>)}</View>;}
function formNumber(value,label,{required=false,min=0,max=1e15,exclusive=false}={}){
 if(String(value??'').trim()===''&&!required)return null;
 const n=decimal(value);
 if(!Number.isFinite(n)||(exclusive?n<=min:n<min)||n>max)throw Error(label+' no válido. Usa números sin separadores de miles.');
 const rounded=Math.round(n*100)/100;
 if(exclusive&&rounded<=min)throw Error(label+' no válido: la precisión máxima es de dos decimales.');
 return rounded;
}
function readable(m){
 return {...m,start_on:m.start_on||'',end_on:m.end_on||'',initial_price:m.initial_price??'',fee_basis:m.fee_basis||'',fee_value:m.fee_value??'',coowner_ids:m.coowner_ids||[],checklist:m.checklist||{},subject_area:m.subject_area??''};
}
function summaryLines(deal,m,report){
 const lines=[
  'Expediente: '+blank(deal.title,180),
  'Mercado: '+(m.country==='ES'?'España':'Paraguay')+' · '+m.currency+' · superficie '+areas[m.area_basis].toLowerCase(),
  'Superficie del inmueble: '+(m.subject_area?m.subject_area+' m²':'sin indicar'),
  'Método: precio observado / m² × (1 + ajuste). Banda P25 a P75 y referencia mediana, multiplicadas por la superficie objetivo. Mínimo: tres fuentes compatibles por tipo.',
 ];
 for(const [kind,label] of [['oferta','Precios anunciados'],['cierre','Cierres documentados externamente por el agente']]){
  const g=report[kind]; lines.push('',label+': '+g.sample.length+' comparable(s) compatible(s).');
  lines.push(g.band?'Banda '+Money(g.band.low,m.currency)+' a '+Money(g.band.high,m.currency)+'; referencia '+Money(g.band.center,m.currency)+'.':'No se calcula banda: faltan tres comparables compatibles o superficie objetivo.');
  for(const x of g.sample){
   lines.push('• '+x.title+' / '+x.location+' / '+x.observed_on+' / '+Money(x.price_amount,x.currency)+' / '+x.area+' m² / '+Money(x.adjustedUnit,x.currency)+'/m² ajustado.');
   if(Number(x.adjustment_percent))lines.push('  Ajuste '+x.adjustment_percent+'%: '+x.adjustment_reason);
   lines.push('  Fuente: '+x.source_url);
  }
 }
 if(report.excluded.length){
  lines.push('','Descartes (motivo):');
  report.excluded.forEach(({row,reason})=>lines.push('• '+row.title+': '+reason));
 }
 lines.push('','Propuesta de captación','Precio inicial: '+(m.initial_price?Money(m.initial_price,m.currency):'pendiente de revisión'),
  'Honorarios: '+(m.fee_basis==='porcentaje'?m.fee_value+' %':m.fee_basis==='fijo'?Money(m.fee_value,m.currency):'pendientes de revisión'),
  'Estrategia: '+(m.strategy||'por completar'),'Siguiente paso: '+(m.next_step||'por definir'),
  '', 'Estimación orientativa, no tasación certificada. Los anuncios no equivalen a compraventas. TRAZO ONE no verifica por sí mismo el precio real de cierre.');
 return lines;
}
async function exportPDF(deal,m,report){
 const {jsPDF}=await import('jspdf');const pdf=new jsPDF();let y=21;
 pdf.setTextColor('#c71135');pdf.setFontSize(19);pdf.text('TRAZO ONE',14,y);y+=10;
 pdf.setTextColor('#222228');pdf.setFontSize(14);pdf.text('Análisis de mercado y propuesta',14,y);y+=9;pdf.setFontSize(10);
 for(const line of summaryLines(deal,m,report)){
  const wrapped=pdf.splitTextToSize(line||' ',181);
  for(const part of wrapped){if(y>278){pdf.addPage();y=19;}pdf.text(String(part),14,y);y+=5.2;}
 }
 const fileName='ACM-'+String(deal.id).slice(0,8)+'.pdf';
 pdf.save(fileName);
}

export default function Capture({session,deal,contacts=[],properties=[],onChange}){
 const uid=session?.user?.id, token=session?.access_token, dealId=deal?.id;
 const initial=useMemo(()=>defaults(deal||{}),[dealId,deal?.country,deal?.currency]);
 const [m,setM]=useState(initial),[comparables,setComparables]=useState([]),[versions,setVersions]=useState([]),[draft,setDraft]=useState(()=>freshComp(initial.currency,initial.area_basis));
 const [busy,setBusy]=useState(true),[error,setError]=useState(null),[notice,setNotice]=useState(''),[coQuery,setCoQuery]=useState('');
 const [tab,setTab]=useState('mandato'),[formOpen,setFormOpen]=useState(false),[hasLocalDraft,setHasLocalDraft]=useState(false);
 const localKey=captureDraftKey(uid,dealId);
 const mounted=useRef(false), intent=useRef(0), locked=useRef(false);
 const route=(table,query)=>'/rest/v1/'+table+(query?'?'+query:'');
 const req=(table,q,method='GET',body)=>cloud.request(route(table,q),token,method,body,method==='GET'?{}:{Prefer:'return=representation'});
 const criteria=useMemo(()=>({currency:m.currency,basis:m.area_basis,subjectArea:decimal(m.subject_area)}),[m.currency,m.area_basis,m.subject_area]);
 const report=useMemo(()=>valuation(comparables,criteria),[comparables,criteria]);
 const property=properties.find(x=>x.id===deal?.property_id);
 const owner=contacts.find(x=>x.id===deal?.owner_id);
 const change=(k,v)=>setM(prior=>({...prior,[k]:v}));
 const changeDraft=(k,v)=>setDraft(prior=>({...prior,[k]:v}));
 const query='user_id=eq.'+idString(uid)+'&deal_id=eq.'+idString(dealId);
 async function load(){
  const ticket=++intent.current;
  setBusy(true);setError(null);
  try{
   const [ms,cs]=await Promise.all([req('commercial_mandates',query+'&order=created_at.desc,id.desc&limit=100'),req('commercial_comparables',query+'&archived_at=is.null&order=created_at.desc,id.desc&limit=250')]);
   if(!mounted.current||ticket!==intent.current)return;
   setVersions(rowsOf(ms));setComparables(rowsOf(cs));
   if(ms?.length)setM(readable(ms[0]));else setM(initial);
  }catch(e){if(mounted.current&&ticket===intent.current)setError(e.message||'No se pudo cargar captación.');}
  finally{if(mounted.current&&ticket===intent.current)setBusy(false);}
 }
 useEffect(()=>{
  mounted.current=true;locked.current=false;
  setM(initial);setComparables([]);setVersions([]);setDraft(freshComp(initial.currency,initial.area_basis));
  setCoQuery('');setError(null);setNotice('');setFormOpen(false);setTab('mandato');
  if(dealId&&uid&&token)load();else setBusy(false);
  return ()=>{mounted.current=false;intent.current++;};
 },[dealId,uid,initial]);
 useEffect(()=>{
  let current=true;setHasLocalDraft(false);
  if(localKey)AsyncStorage.getItem(localKey).then(v=>{if(current)setHasLocalDraft(!!v);}).catch(()=>{});
  return ()=>{current=false;};
 },[localKey]);
 async function mutate(fn){
  if(locked.current||!dealId||!uid||!token)return;
  locked.current=true;const ticket=intent.current;setBusy(true);setNotice('');setError(null);
  try{await fn(()=>mounted.current&&ticket===intent.current);}
  catch(e){if(mounted.current&&ticket===intent.current)setError(e.message||'No se pudo guardar.');}
  finally{locked.current=false;if(mounted.current&&ticket===intent.current)setBusy(false);}
 }
 async function draftAction(action){return mutate(async active=>{
  if(!localKey)throw Error('No se pudo identificar el expediente para el borrador local.');
  if(action==='write'){
   await AsyncStorage.setItem(localKey,JSON.stringify(captureDraftFields(m)));
   if(active()){setHasLocalDraft(true);setNotice('Campos básicos guardados en este dispositivo. Aún no se han enviado al CRM.');}
  }else if(action==='restore'){
   const data=await AsyncStorage.getItem(localKey);
   if(!data){if(active())setHasLocalDraft(false);throw Error('No hay borrador local para este expediente.');}
   const restored=captureDraftFields(JSON.parse(data));
   if(active()){setM(prior=>({...prior,...restored}));setNotice('Borrador local restaurado en el formulario. Todavía no se ha guardado en el CRM.');}
  }else{
   await AsyncStorage.removeItem(localKey);
   if(active()){setHasLocalDraft(false);setNotice('Copia local descartada. La versión guardada en el CRM no cambia.');}
  }
 });}
 async function saveMandate(){return mutate(async active=>{
  if(!deal.owner_id||!deal.property_id||!String(deal.next_action||'').trim())throw Error(titleText);
  const startOn=blank(m.start_on,10),endOn=blank(m.end_on,10);
  if((startOn&&!validDate(startOn))||(endOn&&!validDate(endOn))||(startOn&&endOn&&endOn<startOn))throw Error('Revisa las fechas del encargo (AAAA-MM-DD).');
  if(['activo','renovado'].includes(m.status)&&(!startOn||!endOn||m.exclusivity==='pendiente'))throw Error('Un encargo activo o renovado necesita vigencia, exclusividad definida y documentación revisada.');
  if(['activo','renovado'].includes(m.status)&&(!m.checklist?.authorized||!m.checklist?.signed))throw Error('Marca como revisadas la titularidad/facultades y el encargo archivado antes de activarlo.');
  const subject=formNumber(m.subject_area,'Superficie objetivo',{min:0,exclusive:true,max:9999999999});
  const price=formNumber(m.initial_price,'Precio inicial',{min:0,exclusive:true});
  const fee=m.fee_basis?formNumber(m.fee_value,'Honorarios',{required:true,max:m.fee_basis==='porcentaje'?100:1e15}):null;
  const coowners=[...new Set(m.coowner_ids)].filter(x=>contacts.some(c=>c.id===x)&&x!==deal.owner_id).slice(0,20);
  const row={user_id:uid,deal_id:dealId,country:m.country,status:m.status,exclusivity:m.exclusivity,start_on:startOn||null,end_on:endOn||null,
   initial_price:price,currency:m.currency,fee_basis:m.fee_basis||null,fee_value:fee,coowner_ids:coowners,
   authorization_notes:blank(m.authorization_notes,1500),checklist:m.checklist,strategy:blank(m.strategy,2000),next_step:blank(m.next_step,300),subject_area:subject,area_basis:m.area_basis};
  const data=await req('commercial_mandates','','POST',row);
  if(data?.length!==1)throw Error('No se confirmó el guardado del encargo.');
  let cleared=true;
  if(localKey)try{await AsyncStorage.removeItem(localKey);}catch{cleared=false;}
  if(active()){setVersions(prev=>[data[0],...prev]);setM(readable(data[0]));
   if(cleared)setHasLocalDraft(false);
   setNotice(cleared?'Versión guardada. El historial anterior sigue disponible.':'Versión guardada en el CRM. No se pudo borrar el borrador local; puedes descartarlo manualmente.');
   Promise.resolve().then(()=>onChange?.()).catch(()=>{});}
 });}
 async function saveComparable(){return mutate(async active=>{
  const url=sourceURL(draft.source_url), title=blank(draft.title,180), location=blank(draft.location,220);
  if(!title||!location||!url||!validDate(draft.observed_on))throw Error('Indica referencia, zona, fecha AAAA-MM-DD y un enlace público válido a la fuente.');
  if(draft.observed_on>localDay(m.country))throw Error('La fecha de observación no puede ser futura.');
  const price=formNumber(draft.price_amount,'Precio',{required:true,min:0,exclusive:true}),
   area=formNumber(draft.area,'Superficie',{required:true,min:0,exclusive:true,max:9999999999}),
   adjustment=formNumber(draft.adjustment_percent,'Ajuste',{min:-50,max:50})??0;
  if(adjustment&&!draft.adjustment_reason.trim())throw Error('Explica qué justifica el ajuste.');
  const row={user_id:uid,deal_id:dealId,title,location,source_url:url,observed_on:draft.observed_on,price_type:draft.price_type,
   price_amount:price,currency:draft.currency,area,area_basis:draft.area_basis,adjustment_percent:adjustment,
   adjustment_reason:blank(draft.adjustment_reason,600),excluded_reason:blank(draft.excluded_reason,600)};
  const data=await req('commercial_comparables',draft.id?query+'&id=eq.'+idString(draft.id):'',draft.id?'PATCH':'POST',row);
  if(data?.length!==1)throw Error('No se confirmó el guardado del comparable.');
  if(active()){setComparables(prev=>[data[0],...prev.filter(x=>x.id!==data[0].id)]);setDraft(freshComp(m.currency,m.area_basis));setFormOpen(false);setNotice('Comparable guardado.');}
 });}
 async function archiveComparable(id){return mutate(async active=>{
  const data=await req('commercial_comparables',query+'&id=eq.'+idString(id),'PATCH',{archived_at:new Date().toISOString()});
  if(data?.length!==1)throw Error('No se confirmó el archivo del comparable.');
  if(active()){setComparables(p=>p.filter(x=>x.id!==id));setNotice('Comparable archivado sin borrar su registro.');}
 });}
 async function output(){return mutate(async active=>{
  if(Platform.OS==='web')await exportPDF(deal,m,report);
  else await Share.share({title:'ACM · '+deal.title,message:summaryLines(deal,m,report).join('\n')});
  if(active())setNotice(Platform.OS==='web'?'Informe PDF generado.':'Resumen preparado para compartir.');
 });}
 const rowFor=(group,title)=> <View style={s.card}>
  <Text style={s.heading}>{title} · {group.sample.length}</Text>
  <Text style={s.label}>{group.band?'Banda: '+Money(group.band.low,m.currency)+' a '+Money(group.band.high,m.currency)+' · Referencia: '+Money(group.band.center,m.currency):'Sin banda: se necesitan al menos tres comparables compatibles y superficie objetivo.'}</Text>
  {group.median!==null&&<Text style={s.label}>Mediana ajustada: {Money(group.median,m.currency)}/m²</Text>}
 </View>;
 if(!dealId)return <View style={s.card}><Text style={s.label}>Selecciona un expediente para preparar su encargo y análisis de mercado.</Text></View>;
 return <View style={s.panel}>
  <Text style={s.section}>Captación y análisis de mercado</Text>
  <Text style={s.label}>Inmueble: {property?titleOf(property):'sin ficha vinculada'} · Titular: {owner?titleOf(owner):'sin contacto vinculado'}</Text>
  <Choices choices={{mandato:'Encargo',acm:'ACM y propuesta'}} value={tab} onChange={setTab}/>
  <Text accessibilityLiveRegion="polite" style={s.error}>{error||''}</Text>
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.good}>{notice}</Text>}
  {busy&&<Text accessibilityLiveRegion="polite" style={s.label}>Procesando…</Text>}
  {error&&versions.length===0&&comparables.length===0&&<Btn label="Volver a cargar" disabled={busy} onPress={load}/>}
  {tab==='mandato'?<View style={s.card}>
   <Text style={s.heading}>Mandato del propietario</Text>
   <Text style={s.label}>Borrador en este dispositivo: guarda solo datos básicos del encargo, sin titulares, importes, notas ni documentos.</Text>
   <View style={s.row}><Btn label="Guardar borrador en este dispositivo" onPress={()=>draftAction('write')} disabled={busy||!localKey}/>
   {hasLocalDraft&&<><Btn label="Restaurar borrador local" onPress={()=>draftAction('restore')} disabled={busy}/><Btn label="Descartar borrador local" onPress={()=>draftAction('discard')} disabled={busy}/></>}</View>
   {!!m.end_on&&validDate(m.end_on)&&m.end_on<localDay(m.country)&&['activo','renovado'].includes(m.status)&&<Text style={s.error}>La fecha de vigencia ya pasó. Revisa el encargo y registra su vencimiento o renovación.</Text>}
   <Choices choices={{PY:'Paraguay',ES:'España'}} value={m.country} onChange={v=>change('country',v)}/>
   <Text style={s.label}>Estado del encargo</Text><Choices choices={statuses} value={m.status} onChange={v=>change('status',v)}/>
   <Text style={s.label}>Tipo de encargo</Text><Choices choices={types} value={m.exclusivity} onChange={v=>change('exclusivity',v)}/>
   <View style={s.row}><Field label="Inicio (AAAA-MM-DD)" value={m.start_on} onChange={v=>change('start_on',v)} maxLength={10}/><Field label="Vencimiento (AAAA-MM-DD)" value={m.end_on} onChange={v=>change('end_on',v)} maxLength={10}/></View>
   <Text style={s.label}>Copropietarios vinculados ({m.coowner_ids.length}/20)</Text>
   <Field label="Buscar contacto" value={coQuery} onChange={setCoQuery} placeholder="Nombre del copropietario"/>
   <View style={s.row}>{contacts.filter(x=>x.id!==deal.owner_id&&(m.coowner_ids.includes(x.id)||(coQuery.trim()&&titleOf(x).toLowerCase().includes(coQuery.trim().toLowerCase())))).slice(0,24).map(x=><Btn key={x.id} label={titleOf(x)} selected={m.coowner_ids.includes(x.id)} onPress={()=>change('coowner_ids',m.coowner_ids.includes(x.id)?m.coowner_ids.filter(id=>id!==x.id):[...m.coowner_ids,x.id].slice(0,20))}/>)}</View>
   <Field label="Facultades, autorización y notas internas" value={m.authorization_notes} onChange={v=>change('authorization_notes',v)} multiline maxLength={1500}/>
   <Text style={s.label}>Control interno de documentos (no sustituye la revisión local)</Text>
   {Object.entries(docsByCountry[m.country]||docsByCountry.PY).map(([id,label])=><Btn key={id} label={(m.checklist?.[id]?'Revisado · ':'Pendiente · ')+label} selected={!!m.checklist?.[id]} onPress={()=>change('checklist',{...m.checklist,[id]:!m.checklist?.[id]})}/>)}
   <Text style={s.label}>Los archivos firmados y de identidad se guardan en la ficha del inmueble o en el expediente documental; esta lista solo registra su revisión.</Text>
   <Btn label="Guardar nueva versión" onPress={saveMandate} disabled={busy}/>
   {versions.length>0&&<Text style={s.label}>Historial de encargo ({versions.length}). Selecciona una revisión para copiar sus datos al formulario sin modificar la anterior.</Text>}
   {versions.slice(0,10).map(ver=><Btn key={ver.id} label={(statuses[ver.status]||ver.status)+' · '+shortDate(ver.created_at)+(ver.end_on?' · vence '+ver.end_on:'')} onPress={()=>{setM(readable(ver));setNotice('Revisión cargada en el formulario. Guardarla crea una nueva versión.');}}/>)}
  </View>:<>
   <View style={s.card}>
    <Text style={s.heading}>Base de valoración</Text>
    <Choices choices={currencyKeys} value={m.currency} onChange={v=>change('currency',v)}/>
    <Choices choices={areas} value={m.area_basis} onChange={v=>change('area_basis',v)}/>
    <View style={s.row}><Field label="Superficie objetivo (m²)" keyboardType="decimal-pad" value={m.subject_area} onChange={v=>change('subject_area',v)}/><Field label="Precio inicial de captación" keyboardType="decimal-pad" value={m.initial_price} onChange={v=>change('initial_price',v)}/></View>
    <Choices choices={{'':'Honorarios por definir',porcentaje:'Porcentaje',fijo:'Importe fijo'}} value={m.fee_basis} onChange={v=>change('fee_basis',v)}/>
    {!!m.fee_basis&&<Field label={m.fee_basis==='porcentaje'?'Porcentaje de honorarios':'Honorarios en '+m.currency} keyboardType="decimal-pad" value={m.fee_value} onChange={v=>change('fee_value',v)}/>}
    <Field label="Estrategia para el propietario" value={m.strategy} onChange={v=>change('strategy',v)} multiline maxLength={2000}/>
    <Field label="Siguiente paso propuesto" value={m.next_step} onChange={v=>change('next_step',v)} maxLength={300}/>
    <Btn label="Guardar propuesta y base de valoración" onPress={saveMandate} disabled={busy}/>
   </View>
   <View style={s.row}>{rowFor(report.oferta,'Precios anunciados')}{rowFor(report.cierre,'Precios de cierre aportados')}</View>
   <Text style={s.label}>El sistema separa oferta y cierre y no convierte monedas ni tipos de superficie. Banda P25–P75 de precios ajustados por m². No es una tasación certificada.</Text>
   {report.excluded.length>0&&<Text style={s.label}>Fuera de la banda: {report.excluded.map(({row,reason})=>row.title+' ('+reason+')').join(' · ')}</Text>}
   <View style={s.row}><Btn label="Añadir comparable" onPress={()=>{setDraft(freshComp(m.currency,m.area_basis));setFormOpen(true);}}/><Btn label={Platform.OS==='web'?'Descargar informe PDF':'Compartir resumen de valoración'} onPress={output} disabled={busy}/></View>
   {formOpen&&<View style={s.card}>
    <Text style={s.heading}>{draft.id?'Editar comparable':'Nuevo comparable'}</Text>
    <Field label="Referencia o título" value={draft.title} onChange={v=>changeDraft('title',v)} maxLength={180}/>
    <Field label="Zona / ubicación" value={draft.location} onChange={v=>changeDraft('location',v)}/>
    <Field label="Fuente pública o enlace de referencia" value={draft.source_url} onChange={v=>changeDraft('source_url',v)} keyboardType="url" maxLength={1000}/>
    <Field label="Fecha observada (AAAA-MM-DD)" value={draft.observed_on} onChange={v=>changeDraft('observed_on',v)} maxLength={10}/>
    <Choices choices={{oferta:'Anuncio / oferta',cierre:'Cierre documentado'}} value={draft.price_type} onChange={v=>changeDraft('price_type',v)}/>
    {draft.price_type==='cierre'&&<Text style={s.label}>Úsalo solo si la fuente respalda el precio de cierre. No asumas que una propiedad retirada se vendió al precio anunciado.</Text>}
    <Choices choices={currencyKeys} value={draft.currency} onChange={v=>changeDraft('currency',v)}/>
    <Choices choices={areas} value={draft.area_basis} onChange={v=>changeDraft('area_basis',v)}/>
    <View style={s.row}><Field label="Precio observado" value={draft.price_amount} onChange={v=>changeDraft('price_amount',v)} keyboardType="decimal-pad"/><Field label="Superficie (m²)" value={draft.area} onChange={v=>changeDraft('area',v)} keyboardType="decimal-pad"/></View>
    <Field label="Ajuste porcentual (-50 a 50)" value={draft.adjustment_percent} onChange={v=>changeDraft('adjustment_percent',v)} keyboardType="numbers-and-punctuation"/>
    <Field label="Motivo del ajuste" value={draft.adjustment_reason} onChange={v=>changeDraft('adjustment_reason',v)} multiline maxLength={600}/>
    <Field label="Motivo para excluir de la muestra (opcional)" value={draft.excluded_reason} onChange={v=>changeDraft('excluded_reason',v)} multiline maxLength={600}/>
    <View style={s.row}><Btn label="Guardar comparable" onPress={saveComparable} disabled={busy}/><Btn label="Cerrar formulario" onPress={()=>setFormOpen(false)} disabled={busy}/></View>
   </View>}
   {comparables.slice(0,40).map(x=><View key={x.id} style={s.card}><Text style={s.heading}>{x.title}</Text>
    <Text style={s.label}>{x.location} · {x.observed_on} · {Money(x.price_amount,x.currency)} · {x.area} m² · {x.price_type==='cierre'?'cierre aportado':'anuncio'}</Text>
    <View style={s.row}><Btn label="Ver fuente" onPress={()=>{const url=sourceURL(x.source_url);if(url)Linking.openURL(url).catch(()=>setError('No se pudo abrir la fuente.'));}}/>
    <Btn label="Editar" onPress={()=>{setDraft(x);setFormOpen(true);}} disabled={busy}/>
    <Btn label="Archivar" onPress={()=>archiveComparable(x.id)} disabled={busy}/></View></View>)}
  </>}
 </View>;
}
const s=StyleSheet.create({
 panel:{gap:10,paddingVertical:8},card:{gap:8,padding:12,backgroundColor:'#1C1C24',borderRadius:10,borderWidth:1,borderColor:'#353543',minWidth:155,flexGrow:1},
 section:{fontSize:20,fontWeight:'800',color:'#F7F7FA'},heading:{fontSize:16,fontWeight:'700',color:'#F7F7FA'},label:{fontSize:13,color:'#D1D1D8',lineHeight:19},
 row:{flexDirection:'row',flexWrap:'wrap',gap:8},field:{gap:4,flexGrow:1,minWidth:145},
 input:{minHeight:46,backgroundColor:'#15151C',borderWidth:1,borderColor:'#454553',borderRadius:8,paddingHorizontal:10,paddingVertical:9,color:'#FAFAFC'},
 multiline:{minHeight:74,textAlignVertical:'top'},btn:{backgroundColor:'#2C2C38',borderRadius:8,paddingHorizontal:11,paddingVertical:10,justifyContent:'center',borderWidth:1,borderColor:'#4D4D5C',minHeight:43},
 selected:{backgroundColor:'#A60F31',borderColor:'#E0526D'},disabled:{opacity:.5},btnText:{fontSize:13,color:'#F7F7FA',fontWeight:'700'},error:{color:'#FFB1BE'},good:{color:'#9EE5B8'},
});
