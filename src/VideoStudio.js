import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TouchableOpacity,Image,Platform,StyleSheet,Linking,Share} from 'react-native';
import StudioPropertyGrid from './StudioPropertyGrid';
import SmartInput from './SmartInput';
import * as cloud from './cloud';
import {createVideoAudio,makeVideo,videoFormats} from './videoEngine';
import {defaultVideoTitle,moveVideoScene,orderedVideoAssets,pickVideoMime,videoFilename} from './videoOptions.mjs';

const BASE='https://ujdddpoxzckebuxwhiak.supabase.co';
const MAX=12, PAGE=80, SIZE=20*1024*1024;
const labels={auto:'Automático',mp4:'MP4',webm:'WebM'};
const home='https://one.trazo.digital/';
function supports(choice,music){
 return typeof MediaRecorder!=='undefined'&&typeof MediaRecorder.isTypeSupported==='function'&&Boolean(pickVideoMime(choice,type=>MediaRecorder.isTypeSupported(type),music));
}
function actionLabel(mode){return mode==='personal'?'Hablemos de tu próximo inmueble':'Agenda tu visita';}

export default function VideoStudio({session,properties=[],initialProperty=null}){
 const [mode,setMode]=useState('property'),[id,setId]=useState(initialProperty||''),[query,setQuery]=useState(''),[propertyPhotos,setPropertyPhotos]=useState([]),[personalPhotos,setPersonalPhotos]=useState([]),[selected,setSelected]=useState([]);
 const [format,setFormat]=useState('9:16'),[fileType,setFileType]=useState('auto'),[duration,setDuration]=useState(20),[motion,setMotion]=useState('Marcado'),[music,setMusic]=useState(true),[showPrice,setShowPrice]=useState(true),[showContact,setShowContact]=useState(false),[headline,setHeadline]=useState(''),[cta,setCta]=useState(actionLabel('property'));
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[profile,setProfile]=useState(null),[progress,setProgress]=useState(0),[msg,setMsg]=useState(''),[result,setResult]=useState(null),[showAll,setShowAll]=useState(false);
 const controller=useRef(null),resultRef=useRef(null),fileInput=useRef(null),cameraInput=useRef(null),localUrls=useRef(new Set()),live=useRef(true);
 const p=properties.find(x=>x.id===id),token=session.access_token,uid=session.user.id,photos=mode==='personal'?personalPhotos:propertyPhotos;
 const report=value=>{if(live.current)setMsg(value);};

 function clearResult(){
  if(resultRef.current){URL.revokeObjectURL(resultRef.current);resultRef.current=null;}
  setResult(null);
 }
 async function sign(bucket,path){
  if(typeof path!=='string'||!path.startsWith(uid+'/'))throw Error('Archivo fuera de tu cuenta.');
  const url='/storage/v1/object/sign/'+bucket+'/'+path.split('/').map(encodeURIComponent).join('/');
  const r=await cloud.request(url,token,'POST',{expiresIn:1200});
  if(!r?.signedURL)throw Error('No se pudo acceder a la fotografía.');
  const value=r.signedURL;
  return value.startsWith('https://')?value:BASE+(value.startsWith('/storage/v1')?'':'/storage/v1')+value;
 }
 useEffect(()=>{
  live.current=true;
  const urls=localUrls.current;
  return()=>{live.current=false;controller.current?.abort();if(resultRef.current){URL.revokeObjectURL(resultRef.current);resultRef.current=null;}for(const u of urls)URL.revokeObjectURL(u);urls.clear();};
 },[]);
 useEffect(()=>{
  let active=true;
  cloud.getProfile(session).then(row=>{if(active)setProfile(row)}).catch(()=>{});
  return()=>{active=false;};
 },[uid,token]);
 useEffect(()=>{
  let active=true;
  setPropertyPhotos([]);setShowAll(false);
  if(mode!=='property'||!id)return()=>{active=false;};
  setSelected([]);setLoading(true);
  async function load(){
   try{
    const rows=[];
    for(let offset=0;;offset+=PAGE){
     const purchased=await cloud.request('/rest/v1/property_assets?property_id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(uid)+'&kind=eq.photo&select=id,path,name,created_at&order=created_at.asc,id.asc&limit='+PAGE+'&offset='+offset,token);
     if(!active)return;
     if(!Array.isArray(purchased))throw Error('No se pudieron leer las fotografías.');
     rows.push(...purchased);
     if(purchased.length<PAGE)break;
    }
    const ordered=orderedVideoAssets(rows,p?.cover_asset_id);
    setPropertyPhotos(ordered);
    setSelected(ordered.slice(0,Math.min(6,MAX)).map(a=>a.id));
    if(!ordered.length)report('Este inmueble aún no tiene fotografías.');
    for(let i=0;i<ordered.length;i+=8){
     const group=await Promise.all(ordered.slice(i,i+8).map(async a=>{try{return {...a,url:await sign('property-media',a.path)};}catch{return {...a,noThumbnail:true};}}));
     if(!active)return;
     const byId=new Map(group.map(a=>[a.id,a]));
     setPropertyPhotos(prev=>prev.map(a=>byId.get(a.id)||a));
    }
   }catch(e){if(active)report(e.message);}
   finally{if(active)setLoading(false);}
  }
  void load();
  return()=>{active=false;};
 },[uid,token,id,mode,p?.cover_asset_id]);

 const btn=(t,fn,active=false,disabled=false)=><TouchableOpacity accessibilityRole="button" disabled={busy||disabled} onPress={fn} style={[s.button,active&&s.active,(busy||disabled)&&s.disabled]}><Text style={s.label}>{t}</Text></TouchableOpacity>;
 function setSource(next){if(mode===next)return;clearResult();setLoading(false);setMode(next);setId('');setQuery('');setSelected(next==='personal'?personalPhotos.slice(0,MAX).map(a=>a.id):[]);setHeadline('');setCta(actionLabel(next));report('');}
 function selectProperty(value){if(value===id)return;clearResult();setId(value);setHeadline('');report('');}
 function toggle(a){setSelected(v=>{if(v.includes(a.id))return v.filter(x=>x!==a.id);if(v.length>=MAX)return v;return [...v,a.id];});}
 function addLocal(event){
  const files=Array.from(event.target.files||[]), added=[];
  for(const file of files.slice(0,Math.max(0,MAX-personalPhotos.length))){
   if(file.size>SIZE||!(/^(image\/(jpeg|png|webp|gif|avif|heic|heif))$/i.test(file.type)||(!file.type&&/\.(jpe?g|png|webp|gif|avif|hei[cf])$/i.test(file.name))))continue;
   const url=URL.createObjectURL(file);localUrls.current.add(url);
   added.push({id:url,url,name:file.name,source:'local'});
  }
  event.target.value='';
  if(added.length){setPersonalPhotos(v=>[...v,...added]);setSelected(v=>[...v,...added.map(a=>a.id)].slice(0,MAX));}
  report(files.length===added.length?'':('Se añadieron '+added.length+' fotos. Límite: 12, 20 MB por foto, en un formato de imagen compatible.'));
 }
 async function addPortrait(){
  if(personalPhotos.some(a=>a.id==='profile-portrait')||personalPhotos.length>=MAX||!profile?.photo_path)return;
  try{
   const url=await sign('one-media',profile.photo_path);
   if(!live.current)return;
   setPersonalPhotos(v=>v.some(a=>a.id==='profile-portrait')||v.length>=MAX?v:[...v,{id:'profile-portrait',url,name:'Retrato profesional',path:profile.photo_path,source:'profile'}]);
   setSelected(v=>v.includes('profile-portrait')||v.length>=MAX?v:[...v,'profile-portrait']);
  }catch(e){report(e.message);}
 }
 function removePersonal(a){
  setPersonalPhotos(v=>v.filter(x=>x.id!==a.id));setSelected(v=>v.filter(x=>x!==a.id));
  if(a.source==='local'){URL.revokeObjectURL(a.url);localUrls.current.delete(a.url);}
 }
 async function generate(){
  if(controller.current||!selected.length||(mode==='property'&&!p))return;
  const audio=music?createVideoAudio():null;
  const abort=new AbortController();controller.current=abort;
  setBusy(true);setProgress(0);report('Preparando vídeo…');
  const current=selected.map(k=>photos.find(a=>a.id===k)).filter(Boolean);
  try{
   const account=profile||await cloud.getProfile(session);
   if(!account?.display_name)throw Error('Completa tu nombre profesional en Perfil.');
   if(!current.length)throw Error('Selecciona al menos una fotografía.');
   const warnings=[];
   const urls=await Promise.all(current.map(a=>mode==='property'?sign('property-media',a.path):a.source==='profile'?sign('one-media',a.path):a.url));
   let logoUrl=null;
   if(account.logo_path){try{logoUrl=await sign('one-media',account.logo_path);}catch{warnings.push('No pude abrir el logotipo. Usé el nombre de marca.');}}
   if(abort.signal.aborted)throw Error('Exportación cancelada.');
   const title=defaultVideoTitle(mode,headline,p,account);
   const blob=await makeVideo({urls,profile:account,property:p,mode,format,fileType,duration,motion,music,showPrice,showContact,headline,cta,logoUrl,audioContext:audio,signal:abort.signal,onWarning:m=>warnings.push(m),onProgress:(m,v)=>{report(m);if(live.current)setProgress(v);}});
   if(!live.current||abort.signal.aborted)return;
   clearResult();
   const url=URL.createObjectURL(blob);
   resultRef.current=url;
   setResult({url,blob,title,filename:videoFilename(title,blob.type),format,duration});
   report(['Vídeo listo para descargar o compartir.',...warnings].join(' '));
  }catch(e){report(abort.signal.aborted?'Exportación cancelada.':e.message);}
  finally{
   if(audio&&audio.state!=='closed')await audio.close().catch(()=>{});
   controller.current=null;
   if(live.current)setBusy(false);
  }
 }
 function download(){
  const a=document.createElement('a');a.href=result.url;a.download=result.filename;a.rel='noopener';document.body.appendChild(a);a.click();a.remove();
  report('Descarga solicitada. Revisa las descargas del navegador.');
 }
 async function exportVideo(share=false){
  if(!result)return;
  try{
   if(!share){download();return;}
   if(typeof File==='function'&&navigator.share){
    const file=new File([result.blob],result.filename,{type:result.blob.type});
    if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:result.title});return;}
   }
   report('Este navegador no puede compartir el archivo directamente. Usa «Descargar vídeo» y adjúntalo desde tu dispositivo.');
  }catch(e){if(e.name!=='AbortError')report('No se pudo compartir. Puedes descargar el archivo.');}
 }
 async function shareBrief(){
  const summary=['TRAZO ONE · Brief de vídeo',profile?.display_name&&'Marca: '+(profile.brand_name||profile.display_name),'Formato recomendado: vertical 9:16','Preparar fotos propias, titular, llamada a la acción y datos profesionales opcionales.','Renderiza el vídeo en '+home].filter(Boolean).join('\n');
  try{await Share.share({message:summary,title:'Brief de vídeo'});}catch(e){report(e.message);}
 }
 if(Platform.OS!=='web')return <View style={s.panel}><Text style={s.heading}>Video Studio</Text><Text style={s.label}>El montaje de fotos y el archivo de vídeo se crean en la versión web. Puedes abrirla en un navegador compatible o compartir un brief de texto.</Text>
  <View style={s.row}>{btn('Abrir TRAZO ONE web',()=>Linking.openURL(home).catch(e=>report(e.message)),true)}{btn('Compartir brief de texto',shareBrief)}</View>{!!msg&&<Text style={s.label}>{msg}</Text>}</View>;
 const visible=showAll||mode==='personal'?photos:photos.slice(0,24);
 const canEdit=mode==='personal'||!!p;
 return <View style={s.panel}>
  <Text style={s.heading}>Video Studio</Text>
  <Text style={s.label}>Monta un vídeo con tus fotografías reales. El renderizado se realiza en este navegador; no se publica ni se sube a una plataforma. Mantén la pestaña visible.</Text>
  <View style={s.row}>{btn('Inmueble',()=>setSource('property'),mode==='property')}{btn('Marca personal',()=>setSource('personal'),mode==='personal')}</View>
  {mode==='property'?<><SmartInput session={session} value={query} onChangeText={setQuery} placeholder="Buscar inmueble"/><StudioPropertyGrid session={session} properties={properties} query={query} selectedId={id} disabled={busy} onSelect={selectProperty}/></>:
  <><Text style={s.label}>Añade fotos propias desde la galería o la cámara. También puedes usar el retrato que tengas guardado en Perfil.</Text>
   {React.createElement('input',{ref:fileInput,type:'file',multiple:true,accept:'image/*',onChange:addLocal,'aria-label':'Añadir fotografías de marca',style:{display:'none'}})}
   {React.createElement('input',{ref:cameraInput,type:'file',accept:'image/*',capture:'environment',onChange:addLocal,'aria-label':'Tomar fotografía para el vídeo',style:{display:'none'}})}
   <View style={s.row}>{btn('Añadir fotos',()=>fileInput.current?.click(),true,personalPhotos.length>=MAX)}{btn('Tomar o elegir foto',()=>cameraInput.current?.click(),false,personalPhotos.length>=MAX)}{profile?.photo_path&&btn('Añadir mi retrato',addPortrait,false,personalPhotos.length>=MAX||personalPhotos.some(a=>a.id==='profile-portrait'))}</View>
  </>}
  {canEdit&&<>
   <Text style={s.heading}>Fotografías · {selected.length}/{MAX} escenas</Text>
   {loading&&<Text style={s.label}>Cargando miniaturas… Ya puedes ordenar las fotos descubiertas.</Text>}
   {!!photos.length&&<View style={s.row}>
    {btn('Seleccionar primeras 12',()=>setSelected(photos.slice(0,MAX).map(a=>a.id)))}
    {btn('Vaciar selección',()=>setSelected([]))}
   </View>}
   <View style={s.row}>{visible.map((a,i)=>{
    const checked=selected.includes(a.id),title=a.name||('Foto '+(i+1));
    return <View key={a.id} style={[s.tile,checked&&s.chosen]}>
     <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${checked?'Quitar de la selección':'Seleccionar'} ${title}`} accessibilityState={{selected:checked}} disabled={busy||(!checked&&selected.length>=MAX)} onPress={()=>toggle(a)}>
      {a.url?<Image source={{uri:a.url}} style={s.image} resizeMode="cover"/>:<View style={s.placeholder}><Text style={s.label}>{a.noThumbnail?'Sin miniatura':'Cargando foto…'}</Text></View>}
      <Text style={s.tileText} numberOfLines={2}>{checked?'✓ '+(selected.indexOf(a.id)+1)+' · ':''}{title}{mode==='property'&&a.id===p?.cover_asset_id?' · Portada':''}</Text>
     </TouchableOpacity>
     {mode==='personal'&&btn('Quitar foto',()=>removePersonal(a))}
    </View>;
   })}</View>
   {mode==='property'&&photos.length>24&&btn(showAll?'Mostrar primeras 24':'Mostrar todas ('+photos.length+')',()=>setShowAll(v=>!v))}
   {!!selected.length&&<><Text style={s.label}>Orden de escenas</Text>{selected.map((a,i)=><View key={a} style={[s.row,s.scene]}><Text style={[s.label,s.sceneName]} numberOfLines={1}>{i+1}. {photos.find(ph=>ph.id===a)?.name||'Foto'}</Text>{btn('Subir',()=>setSelected(v=>moveVideoScene(v,i,-1)),false,i===0)}{btn('Bajar',()=>setSelected(v=>moveVideoScene(v,i,1)),false,i===selected.length-1)}</View>)}</>}
   <Text style={s.label}>Proporción</Text><View style={s.row}>{videoFormats.map(f=><View key={f}>{btn(f,()=>setFormat(f),format===f)}</View>)}</View>
   <Text style={s.label}>Duración</Text><View style={s.row}>{[10,15,20,30].map(d=><View key={d}>{btn(d+' s',()=>setDuration(d),duration===d)}</View>)}</View>
   <Text style={s.label}>Movimiento</Text><View style={s.row}>{['Suave','Marcado'].map(m=><View key={m}>{btn(m,()=>setMotion(m),motion===m)}</View>)}</View>
   <Text style={s.label}>Tipo de archivo</Text><View style={s.row}>{Object.keys(labels).map(f=><View key={f}>{btn(labels[f],()=>setFileType(f),fileType===f,!supports(f,music))}</View>)}</View>
   <Text style={s.label}>Si MP4 no está disponible en este navegador, elige WebM o Automático.</Text>
   <View style={s.row}>{btn(music?'✓ Música instrumental':'Sin música',()=>{setMusic(v=>!v);setFileType('auto');},music)}
    {mode==='property'&&btn(showPrice?'✓ Mostrar precio':'Precio oculto',()=>setShowPrice(v=>!v),showPrice)}
    {btn(showContact?'✓ Mostrar contacto':'Contacto oculto',()=>setShowContact(v=>!v),showContact)}
   </View>
   <SmartInput session={session} value={headline} onChangeText={v=>setHeadline(String(v).slice(0,120))} placeholder="Titular (opcional)"/>
   <SmartInput session={session} value={cta} onChangeText={v=>setCta(String(v).slice(0,90))} placeholder="Llamada a la acción"/>
   {btn('Generar vídeo',generate,true,!selected.length||!supports(fileType,music))}
   {!supports('auto',music)&&<Text style={s.label}>Este navegador no ofrece un formato de grabación compatible.</Text>}
  </>}
  {busy&&<><Text style={s.label}>{progress}%</Text><View style={s.track}><View style={[s.fill,{width:progress+'%'}]}/></View><TouchableOpacity accessibilityRole="button" style={s.button} onPress={()=>controller.current?.abort()}><Text style={s.label}>Cancelar generación</Text></TouchableOpacity></>}
  {!!msg&&<Text accessibilityLiveRegion="polite" style={s.label}>{msg}</Text>}
  {result&&<>
   {React.createElement('video',{src:result.url,controls:true,playsInline:true,style:{width:'100%',maxHeight:480,background:'#000'}})}
   <Text style={s.label}>{result.format} · {result.duration} s · {result.blob.type.includes('mp4')?'MP4':'WebM'} · {(result.blob.size/1048576).toFixed(1)} MB</Text>
   <View style={s.row}>{btn('Descargar vídeo',()=>exportVideo(false),true)}{btn('Compartir vídeo',()=>exportVideo(true))}{btn('Cerrar resultado',clearResult)}</View>
  </>}
 </View>;
}

const s=StyleSheet.create({panel:{padding:15,backgroundColor:'#1b1b20',borderRadius:15,gap:10},heading:{color:'#fff',fontWeight:'800',fontSize:18},label:{color:'#eee',fontSize:14},row:{flexDirection:'row',flexWrap:'wrap',gap:8},button:{backgroundColor:'#303038',padding:11,borderRadius:9,alignSelf:'flex-start'},active:{backgroundColor:'#df1732'},disabled:{opacity:.5},tile:{width:'46%',borderWidth:2,borderColor:'#444',borderRadius:9,overflow:'hidden',gap:4},chosen:{borderColor:'#df1732'},image:{height:101,width:'100%'},placeholder:{height:101,alignItems:'center',justifyContent:'center',backgroundColor:'#242429'},tileText:{color:'#eee',padding:6,fontSize:13},scene:{alignItems:'center'},sceneName:{flex:1,minWidth:95},track:{height:8,backgroundColor:'#444',borderRadius:5},fill:{height:8,backgroundColor:'#df1732',borderRadius:5}});
