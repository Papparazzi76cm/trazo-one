import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Platform,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import * as cloud from './cloud';
import {MAX_FILE_BYTES,MAX_LINKS,batchId,csvText,listingKey,processBatch,readLinks} from '../lib/property-batch.cjs';
import {wordParts,wordText} from '../lib/property-batch-word.cjs';

const states={pending:'Pendiente',running:'Importando…',created:'Ficha creada',duplicate:'Ya está en Cartera',failed:'No se pudo importar'};
const s=StyleSheet.create({
 card:{backgroundColor:'#1b1b20',padding:16,borderRadius:16,gap:12},
 title:{color:'#fff',fontWeight:'800',fontSize:18},
 text:{color:'#dedee4',fontSize:14,lineHeight:20},
 small:{color:'#b8b8c2',fontSize:12,lineHeight:17},
 input:{backgroundColor:'#101013',color:'#fff',borderRadius:10,padding:12,minHeight:120,textAlignVertical:'top'},
 row:{flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'center'},
 item:{backgroundColor:'#242429',borderRadius:10,padding:12,gap:5},
 button:{backgroundColor:'#303038',padding:12,borderRadius:10,minHeight:44,justifyContent:'center'},
 primary:{backgroundColor:'#df1732'},off:{opacity:0.55},error:{color:'#ff9ba5'},ok:{color:'#a9e3bc'},
});
function Button({label,action,primary=false,disabled=false}){
 return <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={action} style={[s.button,primary&&s.primary,disabled&&s.off]}><Text style={s.text}>{label}</Text></TouchableOpacity>;
}
async function extractListing(url,token,withPhotos){
 let response;
 try{response=await fetch('/api/property-import',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({url,...(withPhotos?{mode:'batch'}:{})}),signal:AbortSignal.timeout(60000)});}
 catch{throw Error('No se pudo leer el enlace. Comprueba tu conexión e inténtalo de nuevo.');}
 const result=await response.json().catch(()=>({}));
 if(!response.ok||!result.property){
  const message=response.status===429?'Se alcanzó el límite diario de importación. Las fichas creadas se conservan.':
    response.status===401?'Tu sesión ha caducado. Vuelve a entrar para continuar.':
    result.error||'El portal no devolvió una ficha accesible.';
  throw Object.assign(Error(message),{status:response.status});
 }
 return result;
}

export default function PropertyBatchImport({session,onRemember,onReload,onView,onClose}){
 const [text,setText]=useState(''),[fileName,setFileName]=useState(''),[entries,setEntries]=useState(null);
 const [info,setInfo]=useState(''),[notice,setNotice]=useState(''),[reading,setReading]=useState(false);
 const [withPhotos,setWithPhotos]=useState(true);
 const [running,setRunning]=useState(false),[pausing,setPausing]=useState(false);
 const live=useRef(false),active=useRef(false),stop=useRef(false),currentSession=useRef(session);
 currentSession.current=session;
 useEffect(()=>{live.current=true;return()=>{live.current=false;stop.current=true}},[]);
 const known=useRef(null);
 const uid=session.user.id;
 const request=(path,method,body,extra)=>cloud.request('/rest/v1/'+path,currentSession.current.access_token,method,body,extra);

 async function readFile(file){
  if(!file||reading||active.current)return;
  setReading(true);setNotice('');
  try{
   if(file.size>MAX_FILE_BYTES)throw Error('El archivo supera 5 MB. Separa los enlaces en varios archivos.');
   const isWord=/\.docx$/i.test(file.name);
   if(!isWord&&!/\.csv$/i.test(file.name))throw Error('Selecciona un CSV o un Word .docx. Si es un Word antiguo, guárdalo como .docx.');
   const bytes=await file.arrayBuffer();
   let data;
   if(isWord)data=wordText(await wordParts(bytes));
   else{
    let raw;
    try{raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
    catch{raw=new TextDecoder('windows-1252').decode(bytes);}
    if(new Uint8Array(bytes,0,Math.min(2,bytes.byteLength)).join(',')==='255,254')raw=new TextDecoder('utf-16le').decode(bytes);
    data=csvText(raw);
   }
   if(!live.current)return;
   setFileName(file.name);setText(data.slice(0,MAX_FILE_BYTES));prepare(data);
  }catch(e){if(live.current)setNotice(e instanceof RangeError?'El archivo no se pudo leer.':e.message);}
  finally{if(live.current)setReading(false);}
 }
 function prepare(value){
  const parsed=readLinks(value);
  setNotice('');setInfo('');
  if(!parsed.urls.length){setEntries(null);setNotice('No encontré enlaces HTTP o HTTPS de anuncios. Pégalos completos, uno por línea.');return;}
  if(parsed.urls.length>MAX_LINKS){setEntries(null);setNotice('Encontré '+parsed.urls.length+' enlaces distintos. El máximo es '+MAX_LINKS+' por lote; divide el archivo o edita la lista.');return;}
  setEntries(parsed.urls.map(v=>({...v,state:'pending'})));
  setInfo([parsed.duplicates?parsed.duplicates+' repetidos omitidos':'',parsed.invalid?parsed.invalid+' enlaces no válidos omitidos':''].filter(Boolean).join(' · '));
 }
 async function start(target){
  if(active.current||!target.length)return;
  active.current=true;stop.current=false;setPausing(false);setRunning(true);setNotice('');
  let created=0;
  try{
   // Reload user-owned URL metadata, including listings created in another tab.
   const links=new Map(known.current||[]);
   for(let offset=0;!stop.current;offset+=500){
    const records=await request('properties?select=id,source_url,title&user_id=eq.'+encodeURIComponent(uid)+'&source_url=not.is.null&order=id.asc&limit=500&offset='+offset);
    if(!Array.isArray(records))throw Error('No se pudo comprobar la Cartera antes de importar.');
    for(const row of records){const key=listingKey(row.source_url);if(key&&!links.has(key))links.set(key,row);}
    if(records.length<500)break;
   }
   known.current=links;
   const paused=await processBatch(target,{
    known:links.keys(),knownRows:links,stopping:()=>stop.current,cancelled:()=>!live.current||currentSession.current.user.id!==uid,
    extract:url=>extractListing(url,currentSession.current.access_token,withPhotos),
    addPhotos:withPhotos?async(row,result,cancelled)=>{
     const totals={saved:0,existing:0,failed:0};
     if(!result.photoTicket)return {...totals,empty:true};
     let start=0;
     while(start!==null){
      if(cancelled())break;
      try{
       const r=await fetch('/api/property-import',{method:'POST',headers:{Authorization:'Bearer '+currentSession.current.access_token,'Content-Type':'application/json'},body:JSON.stringify({mode:'batch-media',ticket:result.photoTicket,propertyId:row.id,start}),signal:AbortSignal.timeout(60000)});
       const group=await r.json().catch(()=>({}));
       if(!r.ok||!Number.isInteger(group.saved)||!Number.isInteger(group.existing)||!Number.isInteger(group.failed)||(group.next!==null&&group.next!==start+3))throw Error(group.error||'No se pudo completar la galería.');
       totals.saved+=group.saved;totals.existing+=group.existing;totals.failed+=group.failed;start=group.next;
      }catch(e){
       totals.failed+=Math.max(1,(result.photos?.length||0)-start);
       totals.error=e.message;break;
      }
     }
     return totals;
    }:null,
    save:async (row,key)=>{
     const id=await batchId(uid,key);
     if(!live.current||currentSession.current.user.id!==uid)throw Error('Lote pausado.');
     let inserted;
     try{
      inserted=await request('properties?on_conflict=id','POST',{...row,id,user_id:uid,updated_at:new Date().toISOString()},{Prefer:'resolution=ignore-duplicates,return=representation'});
     }catch{}
     // A write may have succeeded before a connection failure. Check the
     // deterministic ID without overwriting a pre-existing listing.
     const rows=inserted?.length===1?inserted:await request('properties?id=eq.'+id+'&user_id=eq.'+encodeURIComponent(uid));
     if(rows?.length!==1)throw Error('No se pudo confirmar el guardado. Puedes reintentar sin duplicar la ficha.');
     return {created:inserted?.length===1,row:rows[0]};
    },
    onUpdate:(item,patch)=>{
     if(!live.current)return;
     if(patch.state==='created'&&!patch.photoResult){
      created++;onRemember(patch.row);
     }
     if(['created','duplicate'].includes(patch.state)&&patch.row){
      links.set(item.key,patch.row);links.set(listingKey(patch.row.source_url),patch.row);
     }
     setEntries(prev=>prev.map(x=>x.key===item.key?{...x,...patch}:x));
    },
   });
   if(live.current){
    if(paused)setNotice(paused);
    else if(stop.current)setNotice('Importación pausada. Las fichas ya guardadas se conservan.');
    if(created)await onReload().catch(()=>{});
   }
  }catch(e){if(live.current)setNotice(e.message);}
  finally{active.current=false;if(live.current){setRunning(false);setPausing(false);}}
 }
 const pending=entries?.filter(x=>x.state==='pending')||[], failed=entries?.filter(x=>x.state==='failed')||[], mediaFailed=entries?.filter(x=>x.photoResult?.failed||x.photoResult?.empty)||[];
 const count=k=>entries?.filter(x=>x.state===k).length||0;
 return <View style={s.card}>
  <Text accessibilityRole="header" style={s.title}>Importar inmuebles en lote</Text>
  <Text style={s.text}>Hasta 30 enlaces de anuncios individuales. ONE crea una ficha privada por anuncio legible, sin publicar nada.</Text>
  {!entries&&<>
   <Text style={s.small}>Sube un CSV o un Word (.docx), o pega un enlace por línea. El archivo se lee en tu dispositivo.</Text>
   {Platform.OS==='web'&&React.createElement('input',{type:'file',accept:'.csv,.docx,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document','aria-label':'Archivo CSV o Word',disabled:reading,onChange:e=>{const f=e.target.files?.[0];e.target.value='';readFile(f);},style:{color:'#fff',maxWidth:'100%',fontSize:14}})}
   {reading?<ActivityIndicator accessibilityLabel="Leyendo archivo"/>:null}
   {!!fileName&&<Text style={s.small}>{fileName}</Text>}
   <TextInput value={text} onChangeText={setText} accessibilityLabel="Enlaces de anuncios" multiline autoCorrect={false} autoCapitalize="none" style={s.input} placeholder={'https://…\nhttps://…'} placeholderTextColor="#a1a1aa"/>
   <Button label="Revisar enlaces" primary disabled={reading||!text.trim()} action={()=>prepare(text)}/>
  </>}
  {entries&&<>
   <Text accessibilityLiveRegion="polite" style={s.text}>{entries.length} enlaces · {count('created')} creadas · {count('duplicate')} existentes · {failed.length} con error · {pending.length+count('running')} pendientes</Text>
   {!!info&&<Text style={s.small}>{info}</Text>}
   <TouchableOpacity accessibilityRole="checkbox" accessibilityLabel="Importar fotos del anuncio" aria-checked={withPhotos} accessibilityState={{checked:withPhotos,disabled:running}} disabled={running} onPress={()=>setWithPhotos(v=>!v)} style={s.button}><Text style={s.text}>{withPhotos?'✓ ':''}Importar fotos del anuncio</Text></TouchableOpacity>
   <Text style={s.small}>Usa solo fotos que tengas permiso de incorporar. Si la ficha ya existe, se conserva y solo se completa su galería. Mantén esta pantalla abierta durante el lote.</Text>
   <View style={s.row}>
    {running?<Button label={pausing?'Pausando…':'Pausar'} disabled={pausing} action={()=>{stop.current=true;setPausing(true);}}/>:
     <>
      {!!pending.length&&<Button label={'Importar '+pending.length+' '+(pending.length===1?'anuncio':'anuncios')} primary action={()=>start(pending)}/>}
      {!!failed.length&&<Button label={'Reintentar '+failed.length+' '+(failed.length===1?'error':'errores')} action={()=>start(failed)}/>}
       {!!mediaFailed.length&&withPhotos&&<Button label="Reintentar fotos pendientes" action={()=>start(mediaFailed)}/>}
      <Button label="Editar lista"  action={()=>{setEntries(null);setNotice('');}}/>
     </>}
   </View>
  </>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={[s.text,s.error]}>{notice}</Text>}
  {entries?.map((e,i)=><View key={e.key} style={s.item}>
   <Text style={[s.text,e.state==='created'&&s.ok]}>{i+1}. {e.row?.title||states[e.state]}</Text>
   {!!e.row&&<Text style={s.small}>{states[e.state]}</Text>}
   <Text selectable numberOfLines={2} style={s.small}>{e.url}</Text>
   {!!e.error&&<Text style={[s.small,s.error]}>{e.error}</Text>}
   {e.photoRunning&&<Text style={s.small}>Guardando fotos…</Text>}
   {e.photoResult?.empty&&<Text style={s.small}>El portal no entregó fotos utilizables.</Text>}
   {e.photoResult&&!e.photoResult.empty&&<Text style={s.small}>{e.photoResult.saved} {e.photoResult.saved===1?'foto añadida':'fotos añadidas'} · {e.photoResult.existing} {e.photoResult.existing===1?'ya guardada':'ya guardadas'}{e.photoResult.failed?' · '+e.photoResult.failed+(e.photoResult.failed===1?' pendiente':' pendientes'):''}{e.photoResult.error?' · '+e.photoResult.error:''}</Text>}
   {e.row&&!running&&<Button label="Ver ficha" action={()=>onView(e.row)}/>}
  </View>)}
  <Button label="Cerrar importador" disabled={running||reading} action={onClose}/>
 </View>;
}
