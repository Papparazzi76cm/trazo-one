import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import Capture from './Capture';
import Distribution from './Distribution';
import Closing from './Closing';
import Evidence from './Evidence';
import PropertyActivity from '../PropertyActivity';
import {records,saved} from './dealApi';
import {countries,currencies,dealReminders,localActionGroups,localInput,matchesDeal,parseDateTime,stageLabel,stages,terminal,zoneFor} from './dealModel.mjs';

const empty={title:'',owner_id:null,property_id:null,reference:'',country:'PY',currency:'PYG',stage:'captacion',next_action:'',next_action_at:'',summary:''};
const sections=[['summary','Expediente'],['capture','Captación y ACM'],['distribute','Difusión y demanda'],['activity','Visitas e informe'],['closing','Ofertas y cierre'],['evidence','Documentos']];
const colors={bg:'#18181e',panel:'#202028',border:'#383844',text:'#fff',muted:'#b7b7c3',red:'#dd1740'};
const Button=({title,onPress,selected=false,disabled=false})=><Pressable accessibilityRole="button" accessibilityState={{disabled,...(selected?{selected:true}:{})}} disabled={disabled} onPress={onPress} style={[st.button,selected&&st.selected,disabled&&st.disabled]}><Text style={st.buttonText}>{title}</Text></Pressable>;
function Field({label,value,onChangeText,maxLength=250,multiline=false,placeholder}){
 return <View style={st.field}><Text style={st.label}>{label}</Text><TextInput accessibilityLabel={label} placeholder={placeholder} placeholderTextColor={colors.muted} style={[st.input,multiline&&{minHeight:70}]} multiline={multiline} maxLength={maxLength} value={value??''} onChangeText={onChangeText} autoCapitalize={placeholder?.includes('AAAA')?'none':'sentences'}/></View>;
}
function SelectMine({label,rows,value,onChange,disabled}){
 const [q,setQ]=useState(''),[open,setOpen]=useState(false);
 const chosen=rows.find(x=>x.id===value);
 const visible=rows.filter(x=>[x.title,x.phone,x.address].some(s=>s&&String(s).toLowerCase().includes(q.trim().toLowerCase()))).slice(0,12);
 return <View style={st.field}><Text style={st.label}>{label}</Text><View style={st.row}><Button title={chosen?.title||'Seleccionar'} onPress={()=>setOpen(!open)} disabled={disabled}/>{value&&<Button title="Desvincular" onPress={()=>{onChange(null);setQ('');setOpen(false)}} disabled={disabled}/>}</View>{open&&<><Field label={'Buscar '+label.toLowerCase()} value={q} onChangeText={setQ}/><View style={st.row}>{visible.map(r=><Button key={r.id} title={r.title||'Sin nombre'} onPress={()=>{onChange(r.id);setQ('');setOpen(false)}} disabled={disabled}/>)}</View>{!visible.length&&<Text style={st.muted}>No hay coincidencias. Puedes darlo de alta en Clientes o Cartera.</Text>}</>}</View>;
}
export default function DealDesk({session,contacts=[],properties=[],mode='desk',openId=null,onOpen,onHome,initialSection='summary'}){
 const [deals,setDeals]=useState([]),[tasks,setTasks]=useState([]),[events,setEvents]=useState([]),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[note,setNote]=useState(''),[draft,setDraft]=useState(null),[query,setQuery]=useState(''),[section,setSection]=useState(initialSection),[filter,setFilter]=useState('Activos'),[local,setLocal]=useState(openId),[taskText,setTaskText]=useState(''),[taskDate,setTaskDate]=useState(''),[archiveConfirm,setArchiveConfirm]=useState(false),[clock,setClock]=useState(()=>new Date());
 const [signals,setSignals]=useState([[],[],[]]),[signalsIssue,setSignalsIssue]=useState(false);
 const lock=useRef(false),generation=useRef(0),life=useRef(true);
 const uid=session.user.id, deal=deals.find(x=>x.id===local), owner=contacts.find(x=>x.id===deal?.owner_id),property=properties.find(x=>x.id===deal?.property_id);
 const zones=zoneFor(deal?.country);
 const filtered=deals.filter(d=>(filter==='Archivados'?!!d.archived_at:!d.archived_at&&(filter==='Todos'||!terminal(d.stage)))&&matchesDeal(d,contacts.find(x=>x.id===d.owner_id),properties.find(x=>x.id===d.property_id),query));
 const groups=useMemo(()=>localActionGroups(deals,tasks,clock),[deals,tasks,clock]);
 const reminders=useMemo(()=>dealReminders(deals,...signals,clock),[deals,signals,clock]);
 useEffect(()=>{const t=setInterval(()=>setClock(new Date()),60000);return()=>clearInterval(t)},[]);
 useEffect(()=>{setLocal(openId);setSection(initialSection);setDraft(null);},[openId,initialSection]);
 async function refresh(){
  const rev=++generation.current;
  try{
   const [ds,ts]=await Promise.all([records(session,'commercial_deals','select=*&order=updated_at.desc'),records(session,'commercial_tasks','select=*&done_at=is.null&order=due_at.asc')]);
   if(life.current&&rev===generation.current){setDeals(ds);setTasks(ts);setError('');}
   if(mode==='home'){
    const results=await Promise.allSettled([
     records(session,'commercial_mandates','select=deal_id,country,status,end_on,created_at&order=created_at.desc'),
     records(session,'commercial_offers','select=id,deal_id,status,expires_at&status=eq.open&order=expires_at.asc'),
     records(session,'property_visits','select=id,property_id,visited_at,status&status=eq.Programada&order=visited_at.asc')
    ]);
    if(life.current&&rev===generation.current){setSignals(results.map(x=>x.status==='fulfilled'?x.value:[]));setSignalsIssue(results.some(x=>x.status==='rejected'));}
   }
  }catch(e){if(life.current&&rev===generation.current)setError(e.message||'No se pudieron cargar los expedientes.');}
  finally{if(life.current&&rev===generation.current)setLoading(false);}
 }
 useEffect(()=>{life.current=true;setLoading(true);refresh();return()=>{life.current=false;generation.current++;};},[uid,session.access_token,mode]);
 useEffect(()=>{
  let active=true;setEvents([]);
  if(deal) records(session,'commercial_events','deal_id=eq.'+encodeURIComponent(deal.id)+'&select=*&order=created_at.desc&limit=100').then(rows=>{if(active)setEvents(rows)}).catch(e=>{if(active)setError(e.message)});
  return()=>{active=false;};
 },[deal?.id,deal?.updated_at,session.access_token]);
 function open(id,part='summary'){setDraft(null);setLocal(id);setSection(part);setArchiveConfirm(false);setNote('');setTaskText('');setTaskDate('');if(mode==='home')onOpen(id,part);}
 async function action(fn){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{await fn();}catch(e){setError(e.message||'No se pudo completar la acción.');}finally{lock.current=false;if(life.current)setBusy(false);}
 }
 const init=(d)=>{setDraft(d?{...d,next_action_at:localInput(d.next_action_at,zoneFor(d.country)).replace('T',' ')}:{...empty});setError('');};
 const edit=(key,value)=>setDraft(d=>({...d,[key]:value}));
 async function save(){
  await action(async()=>{
   if(!draft.title.trim())throw Error('Escribe un nombre de expediente.');
   if(!terminal(draft.stage)&&!draft.next_action.trim())throw Error('Indica el próximo paso para una operación activa.');
   if(draft.next_action.trim()&&!draft.next_action_at.trim())throw Error('Indica fecha y hora para el próximo paso.');
   const v=await saved(session,'commercial_deals',draft.id,{
    title:draft.title.trim(),reference:draft.reference?.trim()||null,owner_id:draft.owner_id||null,property_id:draft.property_id||null,
    country:draft.country,currency:draft.currency,stage:draft.stage,next_action:draft.next_action.trim()||null,
    next_action_at:draft.next_action.trim()?parseDateTime(draft.next_action_at,zoneFor(draft.country)):null,summary:draft.summary?.trim()||null
   });
   await refresh();open(v.id,section);
  });
 }
 async function pushNote(){
  await action(async()=>{if(!note.trim())throw Error('Escribe una nota.');const v=await saved(session,'commercial_events',null,{deal_id:deal.id,kind:'nota',detail:note.trim()});setEvents(x=>[v,...x]);setNote('');});
 }
 async function addTask(){
  await action(async()=>{if(!taskText.trim())throw Error('Escribe el asunto de la tarea.');const v=await saved(session,'commercial_tasks',null,{deal_id:deal.id,title:taskText.trim(),due_at:parseDateTime(taskDate,zones)});setTasks(x=>[...x,v]);setTaskText('');setTaskDate('');});
 }
 async function finishTask(id){await action(async()=>{await saved(session,'commercial_tasks',id,{done_at:new Date().toISOString()});await refresh();});}
 const status=error?<Text accessibilityRole="alert" style={st.error}>{error}</Text>:null;
 if(mode==='home')return <View style={st.panel}><Text style={st.title}>Hoy · Expedientes</Text>{loading?<ActivityIndicator color={colors.red}/>:status||<><Text style={st.muted}>{groups.overdue.length} vencidas · {groups.today.length} para hoy</Text>
 {[[groups.overdue,'Vencidas'],[groups.today,'Hoy'],[groups.upcoming,'Próximas']].map(([items,label])=>items.length>0&&<View key={label} style={st.field}><Text style={st.label}>{label}</Text>{items.slice(0,5).map(x=><Button key={x.kind+x.id} title={x.label+' · '+x.deal.title} onPress={()=>open(x.dealId)}/>)}</View>)}
 {!Object.values(groups).some(x=>x.length)&&<Text style={st.muted}>No hay acciones programadas en tus expedientes.</Text>}
 {reminders.length>0&&<View style={st.field}><Text style={st.label}>Encargos, ofertas y visitas · próximos 7 días y vencidos</Text>{reminders.slice(0,8).map(x=><Button key={x.id} title={x.label+' · '+x.date} onPress={()=>open(x.dealId,x.section)}/>)}</View>}
 {signalsIssue&&<Text style={st.muted}>No se pudieron comprobar todos los encargos, ofertas y visitas.</Text>}</>}<View style={st.row}><Button title="Abrir expedientes" onPress={()=>onOpen(null,'summary')} selected/><Button title="Actualizar" onPress={refresh} disabled={loading}/></View></View>;
 const workspace={session,deal,contacts,properties,onChange:refresh};
 return <View style={st.panel}><Text style={st.title}>{deal&&!draft?deal.title:'Expedientes comerciales'}</Text>
 {status}
 {loading?<ActivityIndicator color={colors.red}/>:null}
 <View style={st.row}>{onHome&&<Button title="Ir a Hoy" onPress={onHome}/>}
 {deal&&!draft&&<Button title="Volver a la lista" onPress={()=>open(null)}/>}
 {!draft&&!deal&&<><Button title="Nuevo expediente" onPress={()=>init()} selected/><Button title="Actualizar" onPress={refresh}/></>}
 {deal&&!draft&&!deal.archived_at&&<Button title="Editar expediente" onPress={()=>init(deal)}/>}
 </View>
 {draft?<><Text style={st.muted}>Vincula un propietario y un inmueble existentes. Puedes completarlos más adelante.</Text><Field label="Nombre del expediente" value={draft.title} onChangeText={v=>edit('title',v)} maxLength={160}/><Field label="Referencia interna" value={draft.reference} onChangeText={v=>edit('reference',v)} maxLength={60}/>
 <SelectMine label="Propietario" rows={contacts} value={draft.owner_id} onChange={v=>edit('owner_id',v)} disabled={busy}/>
 <SelectMine label="Inmueble" rows={properties} value={draft.property_id} onChange={v=>{edit('property_id',v);const p=properties.find(x=>x.id===v);if(p){if(!draft.owner_id&&p.owner_id)edit('owner_id',p.owner_id);if(currencies.includes(p.currency))edit('currency',p.currency);if(!draft.title.trim())edit('title',p.title.slice(0,160));}}} disabled={busy}/>
 <Text style={st.label}>País · zona horaria</Text><View style={st.row}>{countries.map(([id,text])=><Button key={id} title={text} selected={draft.country===id} onPress={()=>edit('country',id)} disabled={busy}/>)}</View>
 <Text style={st.label}>Moneda</Text><View style={st.row}>{currencies.map(id=><Button key={id} title={id} selected={draft.currency===id} onPress={()=>edit('currency',id)} disabled={busy}/>)}</View>
 <Text style={st.label}>Etapa de la operación</Text><View style={st.row}>{stages.map(([id,text])=><Button key={id} title={text} selected={id===draft.stage} onPress={()=>edit('stage',id)} disabled={busy}/>)}</View>
 <Field label="Próximo paso" value={draft.next_action} onChangeText={v=>edit('next_action',v)} maxLength={220}/><Field label={'Fecha y hora · '+zoneFor(draft.country)} placeholder="AAAA-MM-DD HH:MM" value={draft.next_action_at} onChangeText={v=>edit('next_action_at',v)} maxLength={16}/>
 <Field label="Contexto interno" value={draft.summary} onChangeText={v=>edit('summary',v)} maxLength={2500} multiline/>
 <View style={st.row}><Button title={busy?'Guardando…':'Guardar expediente'} onPress={save} selected disabled={busy}/><Button title="Cancelar" onPress={()=>setDraft(null)} disabled={busy}/></View></>
 :deal?<><Text style={st.muted}>{stageLabel(deal.stage)} · {deal.currency}{deal.reference?' · '+deal.reference:''}{deal.archived_at?' · Archivado':''}</Text>
 <View style={st.row}>{sections.map(([key,title])=><Button key={key} title={title} selected={key===section} onPress={()=>setSection(key)}/>)}</View>
 {deal.archived_at&&<View style={st.field}><Text style={st.muted}>Restaura el expediente para seguir trabajando.</Text><Button title="Restaurar expediente" onPress={()=>action(async()=>{await saved(session,'commercial_deals',deal.id,{archived_at:null});await refresh();})} disabled={busy}/></View>}
 {!deal.archived_at&&section==='capture'&&<Capture key={deal.id} {...workspace}/>}
 {!deal.archived_at&&section==='distribute'&&<Distribution key={deal.id} {...workspace}/>}
 {!deal.archived_at&&section==='closing'&&<Closing key={deal.id} {...workspace}/>}
 {!deal.archived_at&&section==='evidence'&&<Evidence key={deal.id} {...workspace}/>}
 {!deal.archived_at&&section==='activity'&&(property?<PropertyActivity key={property.id} session={session} property={property}/>:<Text style={st.muted}>Vincula un inmueble para consultar sus visitas e informes.</Text>)}
 {section==='summary'&&<>
 <Text style={st.muted}>Propietario: {owner?.title||'Sin vincular'} · Inmueble: {property?.title||'Sin vincular'}</Text>
 {deal.summary&&<Text style={st.muted}>{deal.summary}</Text>}
 <Text style={st.label}>Próximo paso</Text><Text style={st.muted}>{deal.next_action?deal.next_action+' · '+localInput(deal.next_action_at,zones).replace('T',' '):'Sin próximo paso'}</Text>
 <Text style={st.label}>Tareas adicionales</Text>{tasks.filter(x=>x.deal_id===deal.id).map(t=><View key={t.id} style={st.field}><Text style={st.muted}>{t.title} · {localInput(t.due_at,zones).replace('T',' ')}</Text>{!deal.archived_at&&<Button title="Marcar hecha" onPress={()=>finishTask(t.id)} disabled={busy}/>}</View>)}
 {!deal.archived_at&&<><Field label="Nueva tarea" value={taskText} onChangeText={setTaskText} maxLength={180}/><Field label="Vencimiento de tarea" placeholder="AAAA-MM-DD HH:MM" value={taskDate} onChangeText={setTaskDate} maxLength={16}/><Button title="Guardar tarea" onPress={addTask} disabled={busy}/></>}
 <Text style={st.label}>Historial</Text>{events.map(e=><View style={st.event} key={e.id}><Text style={st.muted}>{localInput(e.created_at,zones).replace('T',' ')} · {e.detail}</Text></View>)}
 {!deal.archived_at&&<><Field label="Nota interna" value={note} onChangeText={setNote} maxLength={1600} multiline/><Button title="Añadir al historial" onPress={pushNote} disabled={busy}/>
 {archiveConfirm?<View style={st.row}><Button title="Confirmar archivo (reversible)" onPress={()=>action(async()=>{await saved(session,'commercial_deals',deal.id,{archived_at:new Date().toISOString()});await refresh();setArchiveConfirm(false);})} disabled={busy}/><Button title="Cancelar" onPress={()=>setArchiveConfirm(false)} disabled={busy}/></View>:<Button title="Archivar sin borrar" onPress={()=>setArchiveConfirm(true)} disabled={busy}/>}</>}
 </>}
 </>:<>
 {mode==='desk'&&initialSection==='capture'&&<Text style={st.muted}>Elige o crea un expediente y abre «Captación y ACM».</Text>}
 <Field label="Buscar por expediente, propietario o inmueble" value={query} onChangeText={setQuery}/>
 <View style={st.row}>{['Activos','Todos','Archivados'].map(x=><Button title={x} selected={x===filter} key={x} onPress={()=>setFilter(x)}/>)}</View>
 {filtered.map(d=><Button key={d.id} title={d.title+' · '+stageLabel(d.stage)} onPress={()=>open(d.id,initialSection)}/>)}
 {!loading&&!filtered.length&&<Text style={st.muted}>No se encontraron expedientes.</Text>}
 </>}</View>;
}
const st=StyleSheet.create({panel:{backgroundColor:colors.bg,padding:15,borderRadius:14,borderWidth:1,borderColor:colors.border,gap:11},title:{fontSize:21,fontWeight:'800',color:colors.text},row:{flexDirection:'row',flexWrap:'wrap',gap:7},field:{gap:6},label:{fontSize:14,fontWeight:'700',color:colors.text},button:{paddingHorizontal:11,paddingVertical:10,minHeight:40,justifyContent:'center',borderRadius:9,borderColor:colors.border,borderWidth:1,backgroundColor:colors.panel,alignSelf:'flex-start'},selected:{backgroundColor:colors.red,borderColor:colors.red},disabled:{opacity:.55},buttonText:{color:colors.text,fontWeight:'700',fontSize:13},muted:{color:colors.muted,fontSize:13,lineHeight:20},input:{backgroundColor:'#111116',color:colors.text,borderColor:colors.border,borderWidth:1,padding:9,borderRadius:8,minHeight:41},error:{color:'#ff9eac',fontWeight:'700'},event:{borderLeftWidth:2,borderLeftColor:colors.red,paddingLeft:9,paddingVertical:4}});
