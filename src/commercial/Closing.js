import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,TouchableOpacity,StyleSheet,Platform,Share} from 'react-native';
import * as cloud from '../cloud';
import {currencies,dateIsValid,localDay,localExpiry,parseMinor,formatMinor,minorToEntry,percentageFee,asCsv} from './closingMoney.mjs';

const statusText={open:'Abierta',accepted:'Aceptada',rejected:'Rechazada',withdrawn:'Retirada',superseded:'Versionada'};
const actionText={reserve:'Registrar reserva',close:'Registrar cierre',handover:'Registrar entrega',aftercare:'Planificar posventa'};
const docText={pending:'Pendiente',requested:'Solicitado',received:'Recibido',reviewed:'Revisado',attested:'Firmado fuera de ONE',not_applicable:'No aplica'};
const paymentText={cash:'Al contado',finance:'Financiación',mixed:'Mixto',other:'Otro'};
const eventText={offer_recorded:'Oferta registrada',counteroffer_recorded:'Contraoferta registrada',offer_accepted:'Oferta aceptada',offer_rejected:'Oferta rechazada',offer_withdrawn:'Oferta retirada',fee:'Honorarios actualizados',fee_received:'Cobro registrado',reserve:'Reserva registrada',close:'Cierre registrado',handover:'Entrega registrada',aftercare:'Posventa planificada',...Object.fromEntries(Object.keys(docText).map(x=>['document_'+x,'Documento · '+docText[x]]))};
const panels=['Ofertas','Documentos','Cierre','Honorarios'];
const defaultCurrency=deal=>currencies.includes(deal?.currency)?deal.currency:'PYG';
const offerBlank=deal=>({buyer:'',currency:defaultCurrency(deal),direction:'buyer',amount:'',payment:'cash',terms:'',expires:localDay(),clock:'18:00',previous:null});
const docBlank=()=>({title:'',required:true,status:'pending',evidence:'',signatory:'',attested_on:localDay()});
const getReason=e=>typeof e?.message==='string'?e.message:'No se pudo completar la operación.';
const fetchTables=['commercial_offers','commercial_close_case','commercial_close_documents','commercial_fee_payments','commercial_close_events'];
const emptyData={offers:[],closing:null,docs:[],payments:[],events:[]};
const docTemplates = country => /^(es|esp|españa)$/i.test(String(country??''))?
 ['Identidad y representación','Título de propiedad y cargas','Documentación de la finca','Preparación del contrato','Evidencia de firma','Entrega de llaves']:
 ['Identidad y representación','Título y antecedentes','Documentación del inmueble','Preparación con escribanía','Evidencia de firma','Entrega de llaves'];

function Button({label,run,active=false,danger=false,disabled=false}){
 return <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled}} onPress={run} disabled={disabled} style={[s.button,active&&s.active,danger&&s.danger,disabled&&s.disabled]}><Text style={s.label}>{label}</Text></TouchableOpacity>;
}
function Field({label,value,set,multi=false,keyboardType='default',maxLength=4000}){
 return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} style={[s.input,multi&&s.multiline]} maxLength={maxLength} value={value??''} onChangeText={set} multiline={multi} keyboardType={keyboardType} placeholderTextColor="#a1a1ac"/></View>;
}
function Choice({choices,value,set,disabled}){
 return <View style={s.row}>{Object.entries(choices).map(([v,label])=><Button key={v} label={label} run={()=>set(v)} active={v===value} disabled={disabled}/>)}</View>;
}
const currencyChoices=Object.fromEntries(currencies.map(v=>[v,v]));
const showTime=value=>new Date(value).toLocaleString();
const expired=o=>o.status==='open'&&Date.parse(o.expires_at)<=Date.now();

export default function Closing({session,deal,contacts=[],properties=[],onChange}){
 const [panel,setPanel]=useState('Ofertas'),[data,setData]=useState(emptyData);
 const [offer,setOffer]=useState(null),[doc,setDoc]=useState(null),[milestone,setMilestone]=useState(null),[fee,setFee]=useState(null),[payment,setPayment]=useState(null);
 const [buyerSearch,setBuyerSearch]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[confirm,setConfirm]=useState(null);
 const owner=session?.user?.id,token=session?.access_token,id=deal?.id;
 const current=useRef(id); current.current=id;
 const lock=useRef(false);
 const req=(path,method='GET',body)=>cloud.request('/rest/v1/'+path,token,method,body);
 const rpc=(name,body)=>req('rpc/'+name,'POST',{p_deal:id,...body});
 const read=async()=>{
  if(!id||!owner||!token)return emptyData;
  const filter='?select=*&deal_id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(owner);
  const [offers,cases,docs,payments,events]=await Promise.all(fetchTables.map((t,i)=>req(t+filter+(i===1?'':'&order=created_at.'+(i===2?'asc':'desc')))));
  return {offers,closing:cases[0]??null,docs,payments,events};
 };
 useEffect(()=>{
  let live=true; setData(emptyData);setLoading(true);setNotice('');setOffer(null);setDoc(null);setMilestone(null);setFee(null);setPayment(null);setConfirm(null);setPanel('Ofertas');setBuyerSearch('');
  read().then(v=>{if(live)setData(v)}).catch(e=>{if(live)setNotice(getReason(e))}).finally(()=>{if(live)setLoading(false)});
  return()=>{live=false};
 },[id,owner,token]);
 async function perform(task,success,dismiss){
  if(lock.current)return;
  lock.current=true;setBusy(true);setNotice('');
  let saved=false;
  try{
   await task();saved=true;
   if(current.current!==id)return;
   dismiss?.();setConfirm(null);
   setData(await read());setNotice(success);
   Promise.resolve().then(()=>onChange?.()).catch(()=>{});
  }catch(e){if(current.current===id)setNotice(saved?'Guardado. No se pudo actualizar la vista: '+getReason(e):getReason(e))}
  finally{lock.current=false;setBusy(false)}
 }
 async function reload(){
  if(lock.current)return;
  setLoading(true);setNotice('');
  try{const v=await read();if(current.current===id)setData(v)}catch(e){if(current.current===id)setNotice(getReason(e))}finally{if(current.current===id)setLoading(false)}
 }
 const recordOffer=()=>perform(async()=>{
  if(!offer.buyer)throw Error('Elige el comprador existente del expediente.');
  const amount=parseMinor(offer.amount,offer.currency);
  if(amount<=0n)throw Error('Introduce un importe positivo.');
  const expires=localExpiry(offer.expires,offer.clock);
  if(Date.parse(expires)<=Date.now())throw Error('El vencimiento debe ser futuro.');
  return rpc('commercial_record_offer',{p_buyer:offer.buyer,p_previous:offer.previous,p_direction:offer.direction,p_currency:offer.currency,p_amount_minor:amount.toString(),p_payment:offer.payment,p_terms:offer.terms.trim(),p_expires:expires});
 },'Oferta guardada con su versión.',()=>setOffer(null));
 const saveDoc=()=>perform(()=>{
  if(!doc.title.trim())throw Error('Indica el nombre del documento.');
  if(doc.status==='attested'&&(!dateIsValid(doc.attested_on)||!doc.signatory.trim()||!doc.evidence.trim()))throw Error('Registra firmante, fecha real y evidencia.');
  return rpc('commercial_record_close_document',{p_id:doc.id??null,p_title:doc.title.trim(),p_required:doc.required,p_status:doc.status,p_evidence:doc.evidence.trim(),p_signatory:doc.signatory.trim(),p_attested_on:doc.status==='attested'?doc.attested_on:null});
 },'Documento actualizado.',()=>setDoc(null));
 const saveMilestone=()=>perform(()=>{
  if(!dateIsValid(milestone.date)||!milestone.evidence.trim())throw Error('Indica fecha válida y referencia.');
  return rpc('commercial_record_close',{p_action:milestone.action,p_date:milestone.date,p_evidence:milestone.evidence.trim(),p_currency:null,p_amount_minor:null});
 },'Hito actualizado. La ficha pública del inmueble no se modificó.',()=>setMilestone(null));
 const saveFee=()=>perform(()=>{
  const amount=parseMinor(fee.amount,fee.currency);
  return rpc('commercial_record_close',{p_action:'fee',p_date:null,p_evidence:fee.notes.trim(),p_currency:fee.currency,p_amount_minor:amount.toString()});
 },'Honorarios guardados.',()=>setFee(null));
 const savePayment=()=>perform(()=>{
  if(!dateIsValid(payment.date))throw Error('Introduce fecha válida de cobro.');
  const amount=parseMinor(payment.amount,data.closing.currency);
  return rpc('commercial_record_fee_payment',{p_amount_minor:amount.toString(),p_received_on:payment.date,p_reference:payment.ref.trim()});
 },'Cobro externo registrado. ONE no ha procesado ningún pago.',()=>setPayment(null));
 const showOfferForm=o=>{
  setBuyerSearch('');setNotice('');
  setOffer(o?{...offerBlank(deal),buyer:o.buyer_id,previous:o.id,currency:o.currency,amount:minorToEntry(o.amount_minor,o.currency),payment:o.payment_method,direction:o.direction==='buyer'?'seller':'buyer',terms:o.terms,buyerName:o.buyer_name}:offerBlank(deal));
 };
 const patch=(setter,key)=>(value)=>setter(v=>({...v,[key]:value}));
 const confirmOffer=(o,status)=>setConfirm({label:status==='accepted'?'Registrar aceptación de esta versión':status==='withdrawn'?'Registrar retirada de esta versión':'Registrar rechazo de esta versión',note:'El registro es interno. No envía avisos ni cambia el estado del inmueble.',run:()=>perform(()=>rpc('commercial_decide_offer',{p_offer:o.id,p_status:status}),'Decisión registrada.')});
 const startMilestone=action=>setMilestone({action,date:localDay(),evidence:''});
 const exportLedger=async(kind='honorarios')=>{
  try{
   const c=data.closing, feeCurrency=c?.currency??defaultCurrency(deal);
   const p=data.payments.map(x=>['Cobro',x.received_on,x.reference,minorToEntry(x.amount_minor,x.currency),x.currency]);
   const rows=[['Registro','Fecha','Referencia','Importe','Moneda'],
    ...(kind==='expediente'?[
     ['Expediente','',deal.title,'',''],['Reserva',c?.reserved_on,c?.reservation_evidence,'',''],
     ['Cierre',c?.closed_on,c?.closing_evidence,'',''],['Entrega',c?.handed_over_on,c?.handover_notes,'',''],
     ['Posventa',c?.aftercare_on,c?.aftercare_notes,'',''],
     ...data.offers.map(x=>['Oferta v'+x.version,x.expires_at,[x.buyer_name,statusText[x.status],x.terms].join(' · '),minorToEntry(x.amount_minor,x.currency),x.currency]),
     ...data.docs.map(x=>['Documento',x.attested_on,[x.title,docText[x.status],x.signatory,x.evidence].filter(Boolean).join(' · '),'',''])
    ]:[]),
    ['Honorarios','',c?.fee_notes,c?.fee_minor==null?'':minorToEntry(c.fee_minor,feeCurrency),feeCurrency],
    ...p];
   const content=asCsv(rows);
   if(Platform.OS==='web'){
    const url=URL.createObjectURL(new Blob(['\ufeff'+content],{type:'text/csv;charset=utf-8'}));
    const a=window.document.createElement('a');a.href=url;a.download='trazo-'+kind+'-'+id+'.csv';window.document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);
   }else await Share.share({title:'TRAZO ONE · '+kind,message:content});
  }catch(e){setNotice(getReason(e))}
 };
 if(!id)return <Text style={s.muted}>Abre un expediente comercial para registrar la negociación y el cierre.</Text>;
 const c=data.closing,accepted=data.offers.find(o=>o.status==='accepted'),allContacts=Array.isArray(contacts)?contacts:[];
 const shownBuyers=allContacts.filter(x=>x.id&&String(x.title??x.name??'').toLocaleLowerCase().includes(buyerSearch.trim().toLocaleLowerCase())).slice(0,12);
 const collected=data.payments.reduce((sum,x)=>sum+BigInt(x.amount_minor),0n);
 const balance=c?.fee_minor==null?null:BigInt(c.fee_minor)-collected;
 const requiredPending=data.docs.filter(x=>x.required&&!['reviewed','attested'].includes(x.status));
 const btn=(label,run,active=false,disabled=busy)=> <Button label={label} run={run} active={active} disabled={disabled}/>;
 const fld=(label,value,set,opt={})=><Field label={label} value={value} set={set} {...opt}/>;
 return <View style={s.wrap}>
  <Text style={s.title}>Negociación, documentos y cierre</Text>
  <Choice choices={Object.fromEntries(panels.map(x=>[x,x]))} value={panel} set={v=>{setPanel(v);setConfirm(null)}} disabled={busy}/>
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
  {loading?<Text style={s.muted}>Cargando expediente…</Text>:<>
   {btn('Actualizar datos',reload,false,busy)}
   {confirm&&<View style={s.card}><Text style={s.title}>{confirm.label}</Text><Text style={s.muted}>{confirm.note}</Text><View style={s.row}>{btn('Confirmar',confirm.run,true)}{btn('Cancelar',()=>setConfirm(null))}</View></View>}
   {panel==='Ofertas'&&<>
    <Text style={s.muted}>Cada contraoferta conserva la versión anterior. Los vencimientos usan la hora del dispositivo.</Text>
    {btn('Registrar nueva oferta',()=>showOfferForm(null),true,busy||!!accepted)}
    {offer&&<View style={s.card}>
     <Text style={s.title}>{offer.previous?'Nueva versión de la oferta':'Nueva oferta'}</Text>
     {offer.previous?<Text style={s.label}>Comprador: {offer.buyerName}</Text>:<>
       {fld('Buscar comprador en clientes',buyerSearch,setBuyerSearch,{maxLength:180})}
       {!shownBuyers.length&&<Text style={s.muted}>Añade primero el comprador en Clientes, o cambia la búsqueda.</Text>}
       <View style={s.row}>{shownBuyers.map(x=><Button key={x.id} label={x.title??x.name??'Contacto'} run={()=>patch(setOffer,'buyer')(x.id)} active={x.id===offer.buyer} disabled={busy}/>)}</View>
      </>}
     <Choice choices={{buyer:'Oferta del comprador',seller:'Propuesta del vendedor'}} value={offer.direction} set={patch(setOffer,'direction')} disabled={busy}/>
     <Choice choices={currencyChoices} value={offer.currency} set={patch(setOffer,'currency')} disabled={busy}/>
     {fld('Importe sin separador de miles',offer.amount,patch(setOffer,'amount'),{keyboardType:'decimal-pad',maxLength:20})}
     <Choice choices={paymentText} value={offer.payment} set={patch(setOffer,'payment')} disabled={busy}/>
     {fld('Condiciones, financiación y contingencias',offer.terms,patch(setOffer,'terms'),{multi:true})}
     {fld('Vencimiento (AAAA-MM-DD)',offer.expires,patch(setOffer,'expires'),{maxLength:10})}
     {fld('Hora local (HH:MM)',offer.clock,patch(setOffer,'clock'),{maxLength:5})}
     <View style={s.row}>{btn('Guardar versión',recordOffer,true)}{btn('Cancelar',()=>setOffer(null))}</View>
    </View>}
    {!data.offers.length&&<Text style={s.muted}>Todavía no hay ofertas.</Text>}
    {data.offers.map(o=><View key={o.id} style={s.card}>
     <Text style={s.title}>{o.buyer_name} · v{o.version}</Text>
     <Text style={s.label}>{formatMinor(o.amount_minor,o.currency)} · {expired(o)?'Vencida':statusText[o.status]} · {o.direction==='seller'?'Propuesta del vendedor':'Oferta del comprador'}</Text>
     <Text style={s.muted}>{paymentText[o.payment_method]} · Vence {showTime(o.expires_at)}</Text>
     {!!o.terms&&<Text style={s.label}>{o.terms}</Text>}
     <View style={s.row}>{o.status==='open'&&(!accepted)&&<>{btn('Contraoferta',()=>showOfferForm(o))}{btn('Registrar aceptación',()=>confirmOffer(o,'accepted'),true,busy||expired(o))}{btn('Rechazar',()=>confirmOffer(o,'rejected'))}{btn('Retirar',()=>confirmOffer(o,'withdrawn'))}</>}
     {o.status==='accepted'&&!c?.reserved_on&&!c?.closed_on&&btn('Retirar aceptación',()=>confirmOffer(o,'withdrawn'))}</View>
    </View>)}
   </>}
   {panel==='Documentos'&&<>
    <Text style={s.muted}>Lista de control privada. «Firmado fuera de ONE» documenta una firma ya realizada; no firma ni verifica su validez. Guarda aquí referencias de evidencias, no claves ni enlaces públicos.</Text>
    {btn('Añadir documento',()=>setDoc(docBlank()),true)}
    <View style={s.row}>{docTemplates(deal.country).map(label=><Button key={label} label={label} run={()=>setDoc({...docBlank(),title:label})} disabled={busy||data.docs.some(d=>d.title.toLocaleLowerCase()===label.toLocaleLowerCase())}/>)}</View>
    {doc&&<View style={s.card}>
     {fld('Documento',doc.title,patch(setDoc,'title'),{maxLength:160})}
     {btn(doc.required?'Obligatorio · sí':'Obligatorio · no',()=>patch(setDoc,'required')(!doc.required),doc.required)}
     <Choice choices={docText} value={doc.status} set={patch(setDoc,'status')} disabled={busy}/>
     {fld('Referencia privada / notas de verificación',doc.evidence,patch(setDoc,'evidence'),{multi:true,maxLength:2000})}
     {doc.status==='attested'&&<>{fld('Firmante',doc.signatory,patch(setDoc,'signatory'),{maxLength:180})}{fld('Fecha de firma externa',doc.attested_on,patch(setDoc,'attested_on'),{maxLength:10})}</>}
     <View style={s.row}>{btn('Guardar documento',saveDoc,true)}{btn('Cancelar',()=>setDoc(null))}</View>
    </View>}
    {data.docs.map(d=><View key={d.id} style={s.card}><Text style={s.title}>{d.title}</Text><Text style={s.label}>{docText[d.status]} · {d.required?'Obligatorio':'Opcional'}</Text>
     {!!d.evidence&&<Text style={s.muted}>{d.evidence}</Text>}{d.attested_on&&<Text style={s.muted}>{d.attested_on} · {d.signatory}</Text>}{btn('Actualizar documento',()=>setDoc({...docBlank(),...d,attested_on:d.attested_on??localDay()}))}</View>)}
   </>}
   {panel==='Cierre'&&<>
    <Text style={s.muted}>La aceptación, la reserva, el cierre y la entrega son hitos distintos. Registrar un hito no modifica el estado público del inmueble.</Text>
    <View style={s.card}><Text style={s.label}>Aceptación: {accepted?accepted.buyer_name+' · '+formatMinor(accepted.amount_minor,accepted.currency):'Pendiente'}</Text><Text style={s.label}>Reserva: {c?.reserved_on??'Sin registrar'}</Text><Text style={s.label}>Cierre: {c?.closed_on??'Sin registrar'}</Text><Text style={s.label}>Entrega: {c?.handed_over_on??'Sin registrar'}</Text><Text style={s.label}>Posventa: {c?.aftercare_on??'Sin planificar'}</Text><Text style={s.muted}>Documentos obligatorios pendientes: {requiredPending.length}. La lista no sustituye la revisión profesional.</Text>
     <View style={s.row}>{btn('Registrar reserva',()=>startMilestone('reserve'),false,busy||!accepted||!!c?.reserved_on||!!c?.closed_on)}{btn('Registrar cierre',()=>startMilestone('close'),true,busy||!accepted||!!c?.closed_on||requiredPending.length>0)}{btn('Registrar entrega',()=>startMilestone('handover'),false,busy||!c?.closed_on||!!c?.handed_over_on)}{btn('Planificar posventa',()=>startMilestone('aftercare'),false,busy||!c?.closed_on)}</View>
    </View>
    {milestone&&<View style={s.card}>
     <Text style={s.title}>{actionText[milestone.action]}</Text>
     {fld('Fecha (AAAA-MM-DD)',milestone.date,patch(setMilestone,'date'),{maxLength:10})}
     {fld('Referencia o evidencia del hito',milestone.evidence,patch(setMilestone,'evidence'),{multi:true,maxLength:2000})}
     <View style={s.row}>{btn('Revisar y confirmar',()=>setConfirm({label:actionText[milestone.action],note:'Constará en el historial privado del expediente, sin enviar avisos.',run:saveMilestone}),true)}{btn('Cancelar',()=>{setMilestone(null);setConfirm(null)})}</View>
    </View>}
    {btn('Exportar expediente CSV',()=>exportLedger('expediente'))}
    <Text style={s.title}>Historial de negociación y cierre</Text>
    {data.events.slice(0,35).map(ev=><View key={ev.id} style={s.card}><Text style={s.label}>{eventText[ev.kind]??ev.kind} · {showTime(ev.created_at)}</Text>{!!ev.detail&&<Text style={s.muted}>{ev.detail}</Text>}</View>)}
   </>}
   {panel==='Honorarios'&&<>
    <View style={s.card}><Text style={s.label}>Acordados: {formatMinor(c?.fee_minor,c?.currency)}</Text><Text style={s.label}>Devengo: {c?.closed_on?'Cierre registrado; confirmar según encargo':'Sin cierre registrado'}</Text><Text style={s.label}>Cobrado: {c?.currency?formatMinor(collected,c.currency):'Sin registrar'}</Text><Text style={s.label}>Saldo: {formatMinor(balance,c?.currency)}</Text>
     <Text style={s.muted}>Contabiliza únicamente cobros ya realizados. No procesa pagos, no calcula impuestos y no emite facturas.</Text><View style={s.row}>{btn(c?.fee_minor==null?'Configurar honorarios':'Editar honorarios',()=>setFee({currency:c?.currency??defaultCurrency(deal),amount:c?.fee_minor==null?'':minorToEntry(c.fee_minor,c.currency),notes:c?.fee_notes??'',base:'',pct:''}),true)}{btn('Registrar cobro recibido',()=>setPayment({amount:'',date:localDay(),ref:''}),false,busy||balance==null||balance<=0n)}{btn('Exportar honorarios CSV',()=>exportLedger())}</View>
    </View>
    {fee&&<View style={s.card}>
     <Choice choices={currencyChoices} value={fee.currency} set={patch(setFee,'currency')} disabled={busy||collected>0n}/>
     {fld('Honorarios acordados (importe fijo)',fee.amount,patch(setFee,'amount'),{keyboardType:'decimal-pad',maxLength:20})}
     {fld('Base opcional para calcular porcentaje',fee.base,patch(setFee,'base'),{keyboardType:'decimal-pad',maxLength:20})}
     {fld('Porcentaje opcional',fee.pct,patch(setFee,'pct'),{keyboardType:'decimal-pad',maxLength:6})}
     {btn('Calcular y usar el importe',()=>{try{patch(setFee,'amount')(percentageFee(fee.base,fee.currency,fee.pct));setNotice('Importe calculado. Revísalo antes de guardar.')}catch(e){setNotice(getReason(e))}})}
     {fld('Referencia del encargo, reparto o fiscalidad',fee.notes,patch(setFee,'notes'),{multi:true,maxLength:2000})}
     <View style={s.row}>{btn('Guardar honorarios',saveFee,true)}{btn('Cancelar',()=>setFee(null))}</View>
    </View>}
    {payment&&<View style={s.card}>
     {fld('Importe cobrado en '+c.currency,payment.amount,patch(setPayment,'amount'),{keyboardType:'decimal-pad',maxLength:20})}
     {fld('Fecha de cobro (AAAA-MM-DD)',payment.date,patch(setPayment,'date'),{maxLength:10})}
     {fld('Referencia única del comprobante',payment.ref,patch(setPayment,'ref'),{maxLength:180})}
     <View style={s.row}>{btn('Revisar registro',()=>setConfirm({label:'Registrar un cobro ya recibido',note:'Comprueba importe, fecha y referencia. No se hará ningún cobro ni se enviarán notificaciones.',run:savePayment}),true)}{btn('Cancelar',()=>{setPayment(null);setConfirm(null)})}</View>
    </View>}
    {data.payments.map(x=><View key={x.id} style={s.card}><Text style={s.title}>{formatMinor(x.amount_minor,x.currency)}</Text><Text style={s.muted}>{x.received_on} · {x.reference}</Text></View>)}
   </>}
  </>}
 </View>;
}
const s=StyleSheet.create({wrap:{gap:10},row:{flexDirection:'row',flexWrap:'wrap',gap:7},card:{gap:9,padding:13,borderRadius:12,backgroundColor:'#1c1c23'},field:{gap:4},title:{color:'#fff',fontWeight:'800',fontSize:16},label:{color:'#f7f5fa',fontSize:14},muted:{color:'#b9b7c3',fontSize:13},notice:{color:'#ffc5d0',fontSize:14},input:{color:'#fff',backgroundColor:'#101013',padding:10,borderRadius:8,minHeight:42},multiline:{minHeight:70,textAlignVertical:'top'},button:{minHeight:42,paddingHorizontal:12,paddingVertical:10,backgroundColor:'#33333b',borderRadius:9,justifyContent:'center'},active:{backgroundColor:'#b51035'},danger:{backgroundColor:'#6e2339'},disabled:{opacity:.5}});
