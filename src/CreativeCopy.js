import React,{useEffect,useMemo,useRef,useState} from 'react';
import {View,Text,TextInput,TouchableOpacity,StyleSheet,Platform,Share} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as cloud from './cloud';
import {modeLabels,toneLabels,goalLabels,personalLabels,fieldLabels,fieldGroups,normalizeMode,creativeBrief,deterministicCopy,compatibleDrafts,draftStorageKey,mergeLate} from './creativeCopy.mjs';

const propId=p=>typeof p==='string'?p:p?.id||'';
const casefold=v=>String(v??'').trim().toLocaleLowerCase();
const wasInitial=(p,target)=>propId(p)===propId(target)&&!!propId(target);
const startForm={tone:'professional',goal:'promote',personalType:'owners',includePrice:true,includeZone:true,includeDetails:true,publicTitle:'',topic:'',agent:null,brand:null,confirmed:'',eventTitle:'',eventDate:'',eventTime:'',eventTimezone:'',eventLocation:'',rsvp:''};
function Button({label,run,active=false,disabled=false}){
 return <TouchableOpacity accessibilityRole="button" accessibilityState={{selected:active,disabled}} onPress={run} disabled={disabled} style={[s.button,active&&s.active,disabled&&s.disabled]}><Text style={s.label}>{label}</Text></TouchableOpacity>;
}
function Select({values,value,set,disabled=false}){
 return <View style={s.row}>{Object.entries(values).map(([v,label])=><Button key={v} label={label} run={()=>set(v)} active={v===value} disabled={disabled}/>)}</View>;
}
function Field({label,value,set,multi=false,max=200,placeholder,readonly=false,minHeight}){
 return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} onChangeText={set} value={value??''} editable={!readonly} placeholder={placeholder} placeholderTextColor="#a4a1ad"
  style={[s.input,multi&&s.multiline,minHeight&&{minHeight}]} multiline={multi} maxLength={max}/></View>;
}
function Panel({mode,brief,storageKey,propertyReady,propertyId,session}){
 const groups=fieldGroups[mode],allKeys=useMemo(()=>Object.values(groups).flat(),[groups]);
 const [selected,setSelected]=useState(Object.keys(groups)[0]),[stored,setStored]=useState({}),[variation,setVariation]=useState(0);
 const [instructions,setInstructions]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [replace,setReplace]=useState(null),[libraryBusy,setLibraryBusy]=useState(false);
 const edits=useRef({}),alive=useRef(true),lock=useRef(false),pending=useRef(Promise.resolve()),latest=useRef({}),context=JSON.stringify(brief);
 latest.current={context,instructions,stored};
 const fallback=useMemo(()=>deterministicCopy(brief,variation),[brief,variation]);
 const keys=groups[selected]??Object.values(groups)[0];
 const current=k=>stored[k]?.text??fallback[k]??'';
 const outputAllowed=mode!=='property'||propertyReady;
 useEffect(()=>{
  alive.current=true;
  AsyncStorage.getItem(storageKey).then(raw=>{if(alive.current)setStored(compatibleDrafts(raw,allKeys));})
   .catch(()=>{if(alive.current)setNotice('No pude abrir los borradores locales. Puedes generar texto nuevo.');})
   .finally(()=>{if(alive.current)setLoading(false)});
  return()=>{alive.current=false}
 },[storageKey,allKeys]);
 const persist=v=>{
  // Serialise saves across edits so re-opening does not restore an older draft.
  pending.current=pending.current.catch(()=>{}).then(()=>AsyncStorage.setItem(storageKey,JSON.stringify(v)));
  pending.current.catch(()=>{if(alive.current)setNotice('No pude guardar el borrador en este dispositivo. Copia el texto antes de salir.');});
  return pending.current;
 };
 const setPiece=(k,value)=>{
  edits.current[k]=(edits.current[k]??0)+1;
  const next={...latest.current.stored,[k]:{text:value,source:'manual'}};
  latest.current.stored=next;setStored(next);persist(next);
 };
 async function generate(targets){
  if(lock.current||loading||!outputAllowed)return;
  lock.current=true;setBusy(true);setReplace(null);setNotice('');
  const snapshot={...edits.current},ctxAtStart=context,insAtStart=instructions;
  const previous=Object.fromEntries(targets.filter(x=>stored[x]?.text).map(x=>[x,stored[x].text.slice(0,800)]));
  try{
   const url=(Platform.OS==='web'?'':'https://one.trazo.digital')+'/api/property-ai';
   const options={method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({mode:'creative_marketing',brief,fields:targets,instructions,previous})};
   if(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function')options.signal=AbortSignal.timeout(36000);
   const res=await fetch(url,options),data=await res.json();
   if(!res.ok||!data?.fields)throw Error(data?.error??'No se pudo consultar la IA');
   if(!alive.current)return;
   if(latest.current.context!==ctxAtStart||latest.current.instructions!==insAtStart){
    setNotice('Los datos cambiaron durante la generación; no se sustituyeron tus textos.');return;
   }
   const next=Object.fromEntries(targets.filter(k=>typeof data.fields[k]==='string'&&data.fields[k].trim()).map(k=>[k,{text:data.fields[k].slice(0,12000),source:'ai'}]));
   if(!Object.keys(next).length)throw Error('No hubo texto útil');
   const merged=mergeLate(latest.current.stored,edits.current,snapshot,next);
   const kept=Object.keys(next).some(k=>(edits.current[k]??0)!==(snapshot[k]??0));
   latest.current.stored=merged;setStored(merged);const saved=await persist(merged).then(()=>true,()=>false);
   if(alive.current&&saved)setNotice(kept?'Generado. Conservé lo que editaste mientras esperaba la respuesta.':'Textos generados. Verifica los datos antes de utilizarlos.');
  }catch(e){if(alive.current)setNotice('La IA no está disponible para esta solicitud. La plantilla determinista y tus textos guardados siguen disponibles.');}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 async function exportText(content){
  if(!content.trim())return;
  try{
   if(Platform.OS==='web'&&typeof globalThis.navigator?.clipboard?.writeText==='function'){
    await globalThis.navigator.clipboard.writeText(content);setNotice('Copiado al portapapeles.');
   }else if(Platform.OS==='web'){
    const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='trazo-guion.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);setNotice('Texto preparado para descargar.');
   }else await Share.share({title:'TRAZO ONE · Borrador',message:content});
  }catch(e){setNotice('No pude copiarlo. Puedes seleccionar el texto directamente en el editor.')}
 }
 const pack=keys.map(k=>fieldLabels[k]+'\n'+current(k)).join('\n\n');
 async function saveToLibrary(content, label){
  if(libraryBusy||!content.trim())return;
  if(content.length>12000){setNotice('La sección supera el tamaño de un registro. Guarda cada pieza por separado.');return;}
  setLibraryBusy(true);
  try{
   const category=mode==='personal'?'Marca personal':mode==='event'?'Eventos / Open House':'Inmuebles';
   const subject=mode==='event'?brief.invite?.title:mode==='property'?brief.property?.title:brief.topic;
   const title=[label,subject].filter(Boolean).join(' · ').slice(0,300);
   const result=await cloud.request('/rest/v1/marketing_creatives',session.access_token,'POST',{user_id:session.user.id,property_id:propertyId||null,kind:'post',title,category,purpose:'Textos y guiones',caption:content,paths:[]},{Prefer:'return=representation'});
   if(result?.length!==1)throw Error('No se confirmó el guardado.');
   setNotice('Copia guardada en Biblioteca. No se publicó ni envió.');
  }catch(e){setNotice(e.message||'No se guardó la copia.');}finally{setLibraryBusy(false);}
 }

 const requestGeneration=targets=>{
  if(targets.some(k=>stored[k]?.text))setReplace({type:'ai',targets});
  else generate(targets);
 };
 const useStarter=()=>{
  const keysToReset=replace.targets;const next={...latest.current.stored};
  for(const k of keysToReset){delete next[k];edits.current[k]=(edits.current[k]??0)+1;}
  latest.current.stored=next;setStored(next);persist(next);setReplace(null);setNotice('Plantilla recuperada para esta sección.');
 };
 return <View style={s.card}>
  <Text style={s.heading}>Textos y guiones editables</Text>
  <Text style={s.muted}>Las ediciones del borrador se guardan en este dispositivo. Usa «Guardar en Biblioteca» para conservar una copia privada disponible desde otros dispositivos. No se publica nada.</Text>
  {!outputAllowed&&<Text style={s.notice}>Selecciona un inmueble para generar contenido específico de la cartera.</Text>}
  <Select values={Object.fromEntries(Object.keys(groups).map(k=>[k,k]))} value={selected} set={v=>{setSelected(v);setReplace(null)}}/>
  {loading?<Text style={s.muted}>Cargando borradores…</Text>:outputAllowed&&<>
   <Field label="Indicaciones para IA (opcional)" value={instructions} set={setInstructions} multi max={500} placeholder="Ej.: lenguaje sencillo y un gancho en forma de pregunta. No añadas datos privados."/>
   <View style={s.row}>
    <Button label={busy?'Generando…':'Generar sección con IA'} run={()=>requestGeneration(keys)} active disabled={busy}/>
    <Button label="Variar plantilla" run={()=>{setVariation(x=>x+1);setNotice('Cambió la plantilla base. Tus ediciones se conservaron.');}} disabled={busy}/>
    <Button label={Platform.OS==='web'?'Copiar sección':'Compartir sección'} run={()=>exportText(pack)}/><Button label={libraryBusy?'Guardando…':'Guardar sección en Biblioteca'} disabled={libraryBusy} run={()=>saveToLibrary(pack,selected)}/>
    <Button label="Volver a la plantilla" run={()=>setReplace({type:'default',targets:keys})} disabled={busy||!keys.some(k=>stored[k])}/>
   </View>
   {replace&&<View style={s.inner}>
    <Text style={s.label}>{replace.type==='ai'?'¿Generar otra versión y reemplazar los borradores seleccionados?':'¿Sustituir tus ediciones de esta sección por la plantilla?'}</Text>
    <View style={s.row}><Button label="Confirmar" active run={replace.type==='ai'?()=>generate(replace.targets):useStarter}/><Button label="Cancelar" run={()=>setReplace(null)}/></View>
   </View>}
   {keys.map(k=><View key={k} style={s.inner}>
    <Text style={s.badge}>{stored[k]?.source==='ai'?'IA · revisar antes de usar':stored[k]?.source==='manual'?'Editado · guardado local':'Plantilla base · sin IA'}</Text>
    <Field label={fieldLabels[k]} value={current(k)} set={v=>setPiece(k,v)} multi max={12000} minHeight={['reel','tiktok','shorts','checklist'].includes(k)?240:100}/>
    <View style={s.row}><Button label={Platform.OS==='web'?'Copiar texto':'Compartir texto'} run={()=>exportText(current(k))}/><Button label="Generar solo este texto" run={()=>requestGeneration([k])} disabled={busy}/><Button label="Guardar pieza en Biblioteca" run={()=>saveToLibrary(current(k),fieldLabels[k])} disabled={libraryBusy}/></View>
   </View>)}
  </>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
 </View>;
}

export default function CreativeCopy({session,properties=[],initialProperty,initialMode}){
 const id=session?.user?.id;
 const [mode,setMode]=useState(normalizeMode(initialMode));
 const [selectedProp,setSelectedProp]=useState(propId(initialProperty));
 const [form,setForm]=useState(startForm),[query,setQuery]=useState(''),[profile,setProfile]=useState({});
 const update=k=>v=>setForm(o=>({...o,[k]:v}));
 const allProperties=Array.isArray(properties)?properties:[];
 const prop=allProperties.find(p=>p.id===selectedProp)??(typeof initialProperty==='object'&&wasInitial(initialProperty,selectedProp)?initialProperty:null);
 const propertyFound=!!prop;
 const shown=allProperties.filter(p=>casefold([p.title,p.area,p.city].filter(Boolean).join(' ')).includes(casefold(query))).slice(0,12);
 useEffect(()=>{setMode(normalizeMode(initialMode));setSelectedProp(propId(initialProperty));setQuery('');},[initialMode,propId(initialProperty)]);
 useEffect(()=>{
  let live=true;setProfile({});
  if(id&&session.access_token)cloud.getProfile(session).then(p=>{if(live)setProfile(p??{})}).catch(()=>{});
  return()=>{live=false};
 },[id,session?.access_token]);
 const brief=useMemo(()=>creativeBrief(mode,prop??{},form,profile),[mode,prop,form,profile]);
 // Each property and each personal category owns its draft set. Open House drafts also distinguish title/date/location.
 const eventKey=[String(form.eventTitle||'Open House').trim().toLowerCase(),form.eventDate,String(form.eventLocation).trim().toLowerCase()].join('|');
 const scope=mode==='property'?'property:'+selectedProp:mode==='event'?'event:'+selectedProp+':'+eventKey:'personal:'+form.personalType;
 const ownerKey=id?draftStorageKey(id,scope):null;
 if(!id)return <Text style={s.muted}>Inicia sesión para preparar y guardar tus guiones.</Text>;
 const field=(k,label,max=200,placeholder,multi=false)=><Field key={k} label={label} max={max} value={form[k]} set={update(k)} placeholder={placeholder} multi={multi}/>;
 return <View style={s.wrap}>
  <Text style={s.heading}>Contenidos · textos, anuncios y guiones</Text>
  <Text style={s.muted}>Crea piezas para redes, guiones verticales e invitaciones con datos públicos y revisados. No se conecta a Meta ni envía publicaciones.</Text>
  <Select values={modeLabels} value={mode} set={setMode}/>
  <View style={s.card}>
   <Text style={s.heading}>Datos confirmados</Text>
   {mode!=='personal'&&<>
    <Field label={mode==='event'?'Buscar inmueble vinculado (opcional)':'Buscar inmueble en cartera'} value={query} set={setQuery} placeholder="Nombre o zona"/>
    <View style={s.row}>{shown.map(p=><Button key={p.id} label={p.title??'Inmueble'} run={()=>{if(selectedProp!==p.id){setSelectedProp(p.id);update('publicTitle')('');}}} active={selectedProp===p.id}/>)}
    {mode==='event'&&selectedProp&&<Button label="Sin inmueble vinculado" run={()=>{setSelectedProp('');update('publicTitle')('');}}/>}</View>
    {prop&&<><Text style={s.muted}>Inmueble vinculado: {prop.title??prop.property_type??'Ficha seleccionada'}. El título interno y la dirección no se incluyen en el texto.</Text>
     {field('publicTitle','Título público opcional',110,'Ej.: Departamento de dos dormitorios')}
     <View style={s.row}>
      <Button label={'Zona · '+(form.includeZone?'incluir':'omitir')} active={form.includeZone} run={()=>update('includeZone')(!form.includeZone)}/>
      <Button label={'Precio · '+(form.includePrice?'incluir':'omitir')} active={form.includePrice} run={()=>update('includePrice')(!form.includePrice)}/>
      <Button label={'Características de ficha · '+(form.includeDetails?'incluir':'omitir')} active={form.includeDetails} run={()=>update('includeDetails')(!form.includeDetails)}/>
     </View></>}
   </>}
   {mode==='property'&&<><Text style={s.label}>Objetivo de la pieza</Text><Select values={goalLabels} value={form.goal} set={update('goal')}/></>}
   {mode==='personal'&&<><Text style={s.label}>Enfoque profesional</Text><Select values={personalLabels} value={form.personalType} set={update('personalType')}/>{field('topic','Tema de la pieza',160,'Ej.: Qué revisar antes de poner precio a una vivienda')}</>}
   {mode==='event'&&<>
    {field('eventTitle','Nombre público del Open House',110,'Open House')}
    {field('eventDate','Fecha (AAAA-MM-DD)',10,'2026-12-20')}
    {field('eventTime','Hora (HH:MM)',5,'16:00')}
    {field('eventTimezone','Zona horaria',80,'Ej.: hora de Asunción')}
    {field('eventLocation','Ubicación que autorizas publicar',180,'Solo indica datos de acceso que quieras hacer públicos.')}
    {field('rsvp','Cómo confirmar asistencia',150,'Ej.: mediante el formulario del anuncio')}
    {form.eventDate&&!brief.invite.day&&<Text style={s.notice}>La fecha no es válida y se omitirá del borrador.</Text>}
    {form.eventTime&&!brief.invite.time&&<Text style={s.notice}>La hora no es válida y se omitirá del borrador.</Text>}
   </>}
   <Text style={s.label}>Tono</Text><Select values={toneLabels} value={form.tone} set={update('tone')}/>
   <Field label="Nombre público (opcional)" max={100} value={form.agent??profile.display_name??''} set={update('agent')}/>
   <Field label="Marca pública (opcional)" max={100} value={form.brand??profile.brand_name??''} set={update('brand')}/>
   {field('confirmed','Detalles adicionales confirmados para publicar',400,'Ej.: características verificadas, experiencia profesional o instrucciones del evento. No pegues datos de terceros.',true)}
  </View>
  <Panel key={ownerKey} storageKey={ownerKey} mode={mode} brief={brief} propertyReady={propertyFound} propertyId={mode==='personal'?null:prop?.id} session={session}/>
 </View>;
}
const s=StyleSheet.create({wrap:{gap:10},row:{flexDirection:'row',flexWrap:'wrap',gap:7},card:{gap:10,padding:13,borderRadius:12,backgroundColor:'#1c1c23'},inner:{padding:10,borderRadius:9,gap:8,backgroundColor:'#23232c'},field:{gap:4},heading:{color:'#fff',fontWeight:'800',fontSize:16},label:{color:'#f7f5fa',fontSize:14},muted:{color:'#b9b7c3',fontSize:13},badge:{color:'#d2cefa',fontSize:12},notice:{color:'#ffc5d0',fontSize:14},input:{color:'#fff',backgroundColor:'#101013',padding:10,borderRadius:8,minHeight:42},multiline:{minHeight:70,textAlignVertical:'top'},button:{minHeight:42,paddingHorizontal:12,paddingVertical:10,backgroundColor:'#33333b',borderRadius:9,justifyContent:'center'},active:{backgroundColor:'#b51035'},disabled:{opacity:.5}});
