import React,{useEffect,useRef,useState} from 'react';
import {Platform,Linking,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import {request} from './cloud';
import {csvRows,formatColumns} from './connections/csv.mjs';

const providers={executive:'RE/MAX Executive',cumbre:'RE/MAX Cumbre',other:'Otro CRM'};
const statusText={new:'Listo',duplicate:'Duplicado (se omite)',title:'Revisa el nombre',email:'Correo inválido',phone:'Teléfono inválido',contact:'Falta correo o teléfono',address:'Falta una dirección válida',operation:'Indica Venta o Alquiler',currency:'Usa PYG, USD o EUR',price:'Revisa el precio y la moneda'};
const formatName={contact:'Clientes',property:'Inmuebles'};

export default function Connections({session,onReload,onBack}) {
 const [demoInfo,setDemoInfo]=useState(null),[demoBusy,setDemoBusy]=useState(false),[demoNotice,setDemoNotice]=useState('');
 const isDemoOwner=['info@trazo.digital','mariscalimagen@gmail.com'].includes(String(session.user.email||'').toLowerCase());
 async function demoCall(action){
  setDemoBusy(true);setDemoNotice('');
  try{
   const r=await fetch('https://one.trazo.digital/api/visit-booking?action='+action,{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:'{}'});
   const j=await r.json();if(!r.ok)throw Error(j.error||'No se pudo conectar el calendario.');
   if(j.url){if(Platform.OS==='web')window.location.assign(j.url);else Linking.openURL(j.url);}
   else setDemoInfo(j);
  }catch(e){setDemoNotice(e.message||'No se pudo conectar el calendario.');}finally{setDemoBusy(false);}
 }
 useEffect(()=>{if(isDemoOwner)demoCall('demo-calendar-status')},[session.user.id]);
 const [requests,setRequests]=useState([]),[scopes,setScopes]=useState({}),[inbox,setInbox]=useState([]),[outbox,setOutbox]=useState([]);
 const [provider,setProvider]=useState('executive'),[office,setOffice]=useState(''),[remove,setRemove]=useState(null),[activity,setActivity]=useState(null);
 const [mode,setMode]=useState('agency'),[kind,setKind]=useState('contact'),[contents,setContents]=useState(''),[review,setReview]=useState(null),[selection,setSelection]=useState({});
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[loaded,setLoaded]=useState(false);
 const lock=useRef(false),fileInput=useRef(null);const token=session.access_token;
 const api=(path,method='GET',body)=>request('/rest/v1/'+path,token,method,body,method==='POST'?{Prefer:'return=representation'}:{});
 const rpc=(name,body={})=>api('rpc/'+name,'POST',body);
 async function reload(){
  const [r,g,i,o]=await Promise.all([
   api('one_crm_requests?select=id,provider,office,created_at&order=created_at.desc'),
   rpc('one_crm_status'),
   api('one_crm_inbox?select=request_id,kind,external_id,title,email,phone,address,price,currency,operation&order=title&limit=100'),
   api('one_crm_outbox?select=id,request_id,status,activity_kind&order=occurred_at.desc&limit=100')
  ]);
  setRequests(r);setScopes(Object.fromEntries(g.map(x=>[x.request_id,x.scopes])));setInbox(i);setOutbox(o);setLoaded(true);
 }
 async function run(fn){
  if(lock.current)return;lock.current=true;setBusy(true);setNotice('');
  try{await fn();}catch(e){setNotice(e.message||'No se pudo completar la operación.');}
  finally{lock.current=false;setBusy(false);}
 }
 useEffect(()=>{run(reload);},[session.user.id]);
 const btn=(label,fn,primary=false,disabled=false)=><TouchableOpacity accessibilityRole="button" disabled={busy||disabled} onPress={fn} style={[s.button,primary&&s.primary,(busy||disabled)&&s.disabled]}><Text style={s.btn}>{label}</Text></TouchableOpacity>;
 const setRaw=x=>{setContents(x);setReview(null);setSelection({});};
 async function loadFile(e){
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  await run(async()=>{if(file.size>480000)throw Error('El CSV es demasiado grande. Divide el archivo en lotes.');const text=await file.text();if(text.includes('\uFFFD'))throw Error('Vuelve a guardar el CSV con codificación UTF-8.');setRaw(text);});
 }
 const selectedCount=Object.values(selection).filter(Boolean).length;
 return <View style={s.base}>
  <View style={s.row}>{btn('Volver a Más',onBack)}{btn('CRM de agencia',()=>setMode('agency'),mode==='agency')}{btn('Importar CSV',()=>setMode('csv'),mode==='csv')}</View>
  {isDemoOwner&&<View style={s.card}><Text style={s.title}>Calendario comercial de ONE · Google Meet</Text><Text style={s.copy}>Conecta el calendario de demostraciones del equipo comercial. Es una conexión independiente de tus reservas de visitas.</Text><Text style={s.copy}>{demoInfo?.connected?'✓ Calendario comercial conectado':'Pendiente de autorizar: carlos.mariscal.c76@gmail.com'}</Text><TouchableOpacity accessibilityRole="button" disabled={demoBusy} onPress={()=>demoCall('demo-calendar-connect')} style={[s.button,s.primary,demoBusy&&s.disabled]}><Text style={s.btn}>{demoInfo?.connected?'Volver a autorizar Google':'Conectar calendario comercial'}</Text></TouchableOpacity>{btn('Comprobar conexión',()=>demoCall('demo-calendar-status'),false,demoBusy)}{!!demoNotice&&<Text style={s.feedback}>{demoNotice}</Text>}</View>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.feedback}>{notice}</Text>}
  {mode==='agency'?<>
   <View style={s.card}><Text style={s.title}>Solo lo que autorice tu oficina</Text>
    <Text style={s.copy}>Guarda una solicitud en ONE. No se envía al CRM de la agencia ni se transfieren datos. Para activar la conexión, un administrador autorizado debe validar tu cuenta y qué registros puedes ver o compartir.</Text>
    {!loaded?btn('Recargar conexiones',()=>run(reload)): <>
    <View style={s.row}>{Object.entries(providers).map(([v,label])=><View key={v}>{btn(label,()=>setProvider(v),provider===v)}</View>)}</View>
    {provider==='other'&&<TextInput accessibilityLabel="Nombre del CRM u oficina" placeholder="Nombre del CRM u oficina" placeholderTextColor="#a1a1aa" style={s.input} value={office} maxLength={120} onChangeText={setOffice} editable={!busy}/>}
    {requests.some(x=>x.provider===provider&&(provider!=='other'||x.office.trim().toLowerCase()===office.trim().toLowerCase()))?<Text style={s.copy}>Ya tienes una solicitud para este CRM.</Text>:
      btn('Guardar solicitud',()=>run(async()=>{await api('one_crm_requests','POST',{provider,office:provider==='other'?office.trim():providers[provider]});await reload();setNotice('Solicitud guardada en ONE. No se ha conectado ningún CRM.');}),true,provider==='other'&&!office.trim())}
    </>}
   </View>
   {requests.map(r=>{
    const granted=scopes[r.id]||[],records=inbox.filter(x=>x.request_id===r.id),pending=outbox.filter(x=>x.request_id===r.id&&x.status==='queued').length;
    return <View style={s.card} key={r.id}>
     <Text style={s.title}>{r.office}</Text><Text style={s.copy}>{scopes[r.id]?'Acceso autorizado':'Pendiente de autorización'}</Text>
     {scopes[r.id]&&<>
      <Text style={s.copy}>{granted.map(k=>({contact:'Contactos asignados',property:'Inmuebles autorizados',activity:'Registro de actividad'}[k])).join(' · ')}</Text>
      {!!pending&&<Text style={s.copy}>{pending} actividades en cola (aún no enviadas)</Text>}
      <Text style={s.copy}>{records.length?'Vista de registros autorizados (hasta 100)':'Aún no hay registros disponibles.'} No se copian al CRM personal.</Text>
      {records.map(x=>{
       const key=JSON.stringify([r.id,x.kind,x.external_id]);
       return <View style={s.entry} key={key}><Text style={s.title}>{x.title}</Text><Text style={s.copy}>{[formatName[x.kind],x.email,x.phone,x.address,x.price==null?null:[x.currency,x.price].filter(Boolean).join(' '),x.operation].filter(Boolean).join(' · ')}</Text>
       {granted.includes('activity')&&(activity?.key===key?<View style={s.row}>
        {btn('Confirmar cola',()=>run(async()=>{await rpc('one_crm_share_activity',{p_request:r.id,p_entity_kind:x.kind,p_entity_id:x.external_id,p_activity:activity.type,p_when:activity.when});setActivity(null);await reload();setNotice('Actividad en cola. Aún no se ha enviado.');}),true)}
        {btn('Cancelar',()=>setActivity(null))}
       </View>:<View style={s.row}>{btn('Preparar visita realizada',()=>setActivity({key,type:'visit',when:new Date().toISOString()}))}{btn('Preparar seguimiento realizado',()=>setActivity({key,type:'follow_up',when:new Date().toISOString()}))}</View>)}</View>;
      })}
     </>}
     {remove===r.id?<><Text style={s.copy}>Esto retira el acceso y elimina la bandeja de esta conexión en ONE. No borra tus clientes ni tu cartera propia.</Text><View style={s.row}>{btn('Confirmar retirada',()=>run(async()=>{await api('one_crm_requests?id=eq.'+encodeURIComponent(r.id),'DELETE');await reload();setRemove(null);setNotice('Solicitud o acceso retirado en ONE.');}),true)}{btn('Cancelar',()=>setRemove(null))}</View></>:btn(scopes[r.id]?'Desconectar':'Retirar solicitud',()=>setRemove(r.id))}
    </View>;
   })}
  </>:<View style={s.card}>
   <Text style={s.title}>Importa una copia a tu ONE</Text>
   <Text style={s.copy}>Usa solo datos que tengas permiso de conservar. Es una importación manual: no escribe en el CRM original ni se sincroniza. En Excel, exporta a CSV UTF-8.</Text>
   <View style={s.row}>{Object.entries(formatName).map(([v,label])=><View key={v}>{btn(label,()=>{setKind(v);setRaw('');},kind===v)}</View>)}</View>
   <Text style={s.copy}>Columnas: {formatColumns[kind].join(', ')}. Máximo 200 filas. No uses separador de miles en el precio.</Text>
   {Platform.OS==='web'&&<View>{React.createElement('input',{type:'file',accept:'.csv,.tsv,text/csv,text/tab-separated-values',style:{display:'none'},ref:fileInput,onChange:loadFile})}{btn('Elegir archivo CSV',()=>fileInput.current?.click())}</View>}
   <TextInput value={contents} onChangeText={setRaw} editable={!busy} maxLength={120000} multiline autoCorrect={false} autoCapitalize="none" style={[s.input,s.csv]} accessibilityLabel="Pegar contenido CSV" placeholder="O pega aquí el contenido del CSV" placeholderTextColor="#a1a1aa"/>
   {btn('Ver vista previa',()=>run(async()=>{const rows=csvRows(contents,kind);const data=await rpc('one_crm_import',{p_kind:kind,p_rows:rows,p_preview:true});setReview({rows,results:data.rows});setSelection(Object.fromEntries(data.rows.filter(x=>x.status==='new').map(x=>[x.line,true])));}),true,!contents.trim())}
   {review&&<>
    <Text style={s.title}>{selectedCount} seleccionados · {review.results.filter(x=>x.status==='duplicate').length} duplicados</Text>
    {review.results.map(({line,status})=><TouchableOpacity accessibilityRole="checkbox" accessibilityState={{checked:!!selection[line],disabled:status!=='new'||busy}} disabled={status!=='new'||busy} key={line} style={s.entry} onPress={()=>setSelection(p=>({...p,[line]:!p[line]}))}><Text style={s.title}>{status==='new'?(selection[line]?'☑ ':'☐ '):''}{review.rows[line-1].title||'Sin nombre'}</Text><Text style={s.copy}>Registro {line} · {statusText[status]||status}</Text></TouchableOpacity>)}
    {btn('Confirmar importación en ONE',()=>run(async()=>{
      const rows=review.results.filter(x=>selection[x.line]&&x.status==='new').map(x=>review.rows[x.line-1]);
      const data=await rpc('one_crm_import',{p_kind:kind,p_rows:rows,p_preview:false});
      setRaw(''); const summary='Importados: '+data.imported+'. Omitidos: '+(rows.length-data.imported)+'.';
      try{await onReload();setNotice(summary);}catch{setNotice(summary+' Vuelve a abrir la app para actualizar las listas.');}
    }),true,!selectedCount)}
   </>}
  </View>}
 </View>;
}
const s=StyleSheet.create({
 base:{gap:14},row:{flexDirection:'row',flexWrap:'wrap',gap:8},card:{backgroundColor:'#1b1b20',borderRadius:18,padding:16,gap:12,borderWidth:1,borderColor:'#303036'},
 title:{color:'#fff',fontWeight:'700',fontSize:16},copy:{color:'#b9b9c3',lineHeight:21},feedback:{color:'#ffd5de',padding:10,backgroundColor:'#301c24',borderRadius:10},
 button:{backgroundColor:'#34343c',borderRadius:10,minHeight:44,padding:12,justifyContent:'center',alignItems:'center'},primary:{backgroundColor:'#be1936'},disabled:{opacity:.5},btn:{color:'#fff',fontWeight:'700',fontSize:13},
 input:{backgroundColor:'#111114',color:'#fff',padding:12,borderRadius:10},csv:{minHeight:100,textAlignVertical:'top'},entry:{padding:10,borderRadius:10,backgroundColor:'#24242b',gap:7}
});
