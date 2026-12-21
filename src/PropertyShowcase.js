import React,{useEffect,useRef,useState} from 'react';
import {Image,Linking,Platform,Pressable,Share,StyleSheet,Text,TextInput,View} from 'react-native';
const ORIGIN='https://one.trazo.digital';
const {isLink}=require('../lib/showcase-list.cjs');
const modeLabel={price:'Mostrar precio',address:'Mostrar dirección exacta',phone:'Mostrar teléfono profesional',email:'Mostrar correo profesional',logo:'Mostrar logotipo'};
const keyToOption={price:'showPrice',address:'showAddress',phone:'showPhone',email:'showEmail',logo:'showLogo'};
const btn=(title,onPress,{primary=false,disabled=false,selected}={})=><Pressable accessibilityRole="button" accessibilityState={{disabled,...(selected===undefined?{}:{selected})}} disabled={disabled} onPress={onPress} style={[s.button,primary&&s.primary,disabled&&s.disabled]}><Text style={s.buttonText}>{title}</Text></Pressable>;
export default function PropertyShowcase({session,property,mediaAssets=[],onSaved,openRequest=0}){
 const [open,setOpen]=useState(false),[info,setInfo]=useState(null),[options,setOptions]=useState(null),[preview,setPreview]=useState(null),[reviewed,setReviewed]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState(false),[decision,setDecision]=useState(null),[expanded,setExpanded]=useState(false),[planExpanded,setPlanExpanded]=useState(false);
 const locked=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false};},[]);
 const propertyId=property?.id;
 const dirty=JSON.stringify(options)!==reviewed;
 const allowed=['Disponible','Reservado'].includes(info?.status||property.status);
 const photos=(info?.assets||[]).filter(x=>x.kind==='photo'),plans=(info?.assets||[]).filter(x=>x.kind==='document');
 const selected=options?.photoIds??photos.slice(0,24).map(x=>x.id);
 const thumbs=new Map(mediaAssets.filter(a=>a.kind==='photo'&&a.property_id===propertyId&&a.url).map(a=>[a.id,a.url]));
 const selectedPlan=info?.assets?.find(a=>a.id===options?.planId);
 async function api(action,payload={}){
  const base=Platform.OS==='web'?'':ORIGIN;
  const r=await fetch(base+'/api/ecard?showcase=manage',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({propertyId,action,...payload}),...(typeof globalThis.AbortSignal?.timeout==='function'?{signal:AbortSignal.timeout(24000)}:{})});
  const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.error||'No se pudo consultar el escaparate.');return data;
 }
 async function run(fn){
  if(locked.current)return;locked.current=true;setBusy(true);setError(false);setNotice('');
  try{await fn();}catch(e){if(alive.current){setError(true);setNotice(e.message||'No se pudo completar.');}}
  finally{locked.current=false;if(alive.current)setBusy(false);}
 }
 function change(k,v){setOptions(prev=>({...prev,[k]:v}));setDecision(null);}
 function saveInfo(result){
  if(!alive.current)return;
  const entry={saved:true,url:result.url??null,publishedAt:result.publishedAt??null};
  setInfo(v=>({...v,hasDraft:true,url:entry.url,publishedAt:entry.publishedAt}));
  onSaved?.(propertyId,entry);
 }
 async function renderPreview(next,persist=false){
  const p=await api('preview',{options:next});
  if(persist){const saved=await api('save',{options:next});saveInfo(saved);}
  if(!alive.current)return;
  setPreview(p);setReviewed(JSON.stringify(next));setDecision(null);
  if(p.notice)setNotice(p.notice);else if(persist)setNotice('Vista previa guardada como borrador privado.');
 }
 async function readConfig(){
  const cfg=await api('read');if(!alive.current)return null;
  setInfo(cfg);setOptions(cfg.draft);
  onSaved?.(propertyId,cfg.hasDraft?{saved:true,url:cfg.url,publishedAt:cfg.publishedAt}:null);
  return cfg;
 }
 function load(){setOpen(true);return run(async()=>{
  const cfg=await readConfig();if(!cfg)return;
  if(['Disponible','Reservado'].includes(cfg.status))await renderPreview(cfg.draft,!cfg.hasDraft);
 });}
 useEffect(()=>{
  if(!propertyId)return;
  if(openRequest)load();else run(readConfig);
 },[propertyId,session.access_token,openRequest]);
 if(!propertyId)return null;
 function togglePhoto(id){
  if(selected.includes(id))change('photoIds',selected.filter(v=>v!==id));
  else if(selected.length>=24){setNotice('Puedes mostrar hasta 24 fotografías por escaparate.');}
  else change('photoIds',[...selected,id]);
 }
 const field=(k,caption,multi=false,maxLength=350)=><View style={s.field}><Text style={s.label}>{caption}</Text><TextInput accessibilityLabel={caption} value={options[k]||''} editable={!busy} placeholder={k==='videoUrl'?'https://…':undefined} placeholderTextColor="#a1a1aa" onChangeText={v=>change(k,v)} style={[s.input,multi&&s.multi]} multiline={multi} maxLength={maxLength} autoCapitalize={k==='videoUrl'?'none':'sentences'}/></View>;
 async function share(){
  if(!isLink(info?.url))throw Error('Publica primero el escaparate.');
  if(Platform.OS==='web'){
   if(globalThis.navigator?.share){try{await navigator.share({title:options?.title||property.title,url:info.url});return;}catch(e){if(e.name==='AbortError')return;}}
   if(globalThis.navigator?.clipboard){await navigator.clipboard.writeText(info.url);setNotice('Enlace copiado.');return;}
   throw Error('Selecciona el enlace visible para copiarlo.');
  }
  await Share.share({title:options?.title||property.title,message:info.url});
 }
 return <View style={s.panel}><Text style={s.heading}>Escaparate ONE</Text><Text style={s.text}>Una página para este inmueble con tu identidad profesional. No se publica al generar.</Text>
 {!open&&<><Text style={s.text}>{info?.hasDraft?(isLink(info.url)?'Landing publicada · guardada en este inmueble.':'Borrador de landing guardado.'):'Crea y guarda una landing privada antes de publicarla.'}</Text><View style={s.row}>{isLink(info?.url)&&btn('Ver landing',()=>run(()=>Linking.openURL(info.url)),{primary:true,disabled:busy})}{btn(info?.hasDraft?'Editar landing':'Generar landing',load,{primary:!isLink(info?.url),disabled:busy})}</View></>}
 {open&&<><View style={s.row}>{btn('Cerrar editor',()=>{setOpen(false);setDecision(null);},{disabled:busy})}{!info&&btn('Volver a cargar',load,{disabled:busy})}</View>
 {options&&info&&<>
 <Text style={s.text}>{info.ownerHasProfile?'Marca tomada del Centro de Identidad y del perfil guardado.':'Guarda tu nombre en Perfil profesional antes de publicar.'}</Text>
 {allowed&&<>
 {field('title','Título público',false,160)}
 {field('description','Descripción pública',true,2400)}
 <View style={s.row}>{Object.keys(modeLabel).map(name=>{const k=keyToOption[name],disabled=busy||name==='logo'&&!info.canLogo||name==='phone'&&!info.canPhone||name==='email'&&!info.canEmail;return <View key={name}>{btn((options[k]?'✓ ':'')+modeLabel[name],()=>change(k,!options[k]),{disabled,selected:!!options[k]})}</View>})}</View>
 {btn((options.voiceEnabled?'✓ ':'')+'Mostrar botón flotante de información y visitas',()=>change('voiceEnabled',!options.voiceEnabled),{disabled:busy,selected:!!options.voiceEnabled})}
 {options.voiceEnabled&&<Text style={s.text}>La página mostrará la manita «Hola, estoy aquí». La conversación IA utiliza solo datos públicos; la voz está en modo de prueba para la cuenta administradora. Las visitas se confirman desde el formulario de reservas, si tienes Calendar conectado.</Text>}
 {options.showAddress&&<Text style={s.alert}>La dirección quedará visible para cualquiera que tenga el enlace.</Text>}
 <Text style={s.label}>Galería · {selected.length} fotos. La primera será la portada.</Text>
 <View style={s.row}>{btn(expanded?'Ocultar selector':'Elegir fotos y portada',()=>setExpanded(!expanded),{disabled:busy})}{btn('Usar portada y galería de Cartera',()=>change('photoIds',null),{disabled:busy})}</View>
 {expanded&&<View style={s.row}>{photos.map((a,i)=><View key={a.id} style={s.option}><Text style={s.text}>{a.name||'Foto '+(i+1)}</Text>{btn(selected.includes(a.id)?'Quitar foto':'Incluir foto',()=>togglePhoto(a.id),{disabled:busy,selected:selected.includes(a.id)})}{selected.includes(a.id)&&btn(selected[0]===a.id?'Portada actual':'Usar como portada',()=>change('photoIds',[a.id,...selected.filter(x=>x!==a.id)]),{disabled:busy||selected[0]===a.id})}</View>)}</View>}
 <Text style={s.label}>Plano (imagen o PDF, opcional)</Text>
 <Text style={s.text}>Marca una imagen de la ficha o selecciona un PDF autorizado. Solo se publica el plano que elijas.</Text>
 {!!selectedPlan&&<Text style={s.text}>Plano seleccionado: {selectedPlan.name||(selectedPlan.kind==='photo'?'Imagen':'PDF')}</Text>}
 <View style={s.row}>
 {btn('Sin plano',()=>change('planId',''),{disabled:busy,selected:!options.planId})}
 {!!photos.length&&btn(planExpanded?'Ocultar imágenes':'Elegir imagen como plano',()=>setPlanExpanded(v=>!v),{disabled:busy})}
 {plans.map((a,i)=><View key={a.id}>{btn(a.name||'PDF '+(i+1),()=>change('planId',a.id),{disabled:busy,selected:options.planId===a.id})}</View>)}
 </View>
 {planExpanded&&<View style={s.row}>{photos.map((a,i)=><View key={a.id} style={[s.option,{width:138}]}>
 {!!thumbs.get(a.id)&&<Image source={{uri:thumbs.get(a.id)}} style={{width:'100%',height:82,backgroundColor:'#19191d'}} resizeMode="contain"/>}
 <Text style={s.text} numberOfLines={2}>{a.name||'Foto '+(i+1)}</Text>
 {btn(options.planId===a.id?'✓ Plano seleccionado':'Marcar como plano',()=>change('planId',a.id),{disabled:busy,selected:options.planId===a.id})}
 </View>)}</View>}
 {field('videoUrl','Enlace al vídeo (YouTube, Vimeo o Canva)',false,600)}
 <View style={s.row}>
 {btn('Mejorar textos con IA',()=>run(async()=>{const r=await api('propose',{options});if(!alive.current)return;setOptions(r.options);if(r.usedAi){setReviewed('');setDecision(null);setNotice('Revisa el texto propuesto y vuelve a generar la vista previa.');}else setNotice('La IA no estuvo disponible. Se conservaron los textos actuales.');}),{disabled:busy})}
 {btn('Actualizar vista previa',()=>run(()=>renderPreview(options,true)),{primary:true,disabled:busy})}
 {btn('Guardar borrador',()=>run(async()=>{const r=await api('save',{options});saveInfo(r);if(alive.current)setNotice('Borrador guardado de forma privada.');}),{disabled:busy})}
 </View>
 {!!preview&&(Platform.OS==='web'?React.createElement('iframe',{title:'Vista previa privada del escaparate',sandbox:'',referrerPolicy:'no-referrer',srcDoc:preview.html,style:{width:'100%',height:620,border:'1px solid #444',borderRadius:10,backgroundColor:'#fff'}}):
 <View style={[s.nativePreview,{backgroundColor:preview.summary.brand.colors[1]}]}>{preview.summary.cover&&<Image source={{uri:preview.summary.cover}} style={{width:'100%',height:170}}/>}{preview.summary.logo&&<Image source={{uri:preview.summary.logo}} style={{width:110,height:55,backgroundColor:'#fff'}} resizeMode="contain"/>}<Text style={s.heading}>{preview.summary.title}</Text><Text style={s.text}>{[preview.summary.brand.company,preview.summary.area].filter(Boolean).join(' · ')}</Text><Text style={s.text}>{preview.summary.description}</Text><Text style={s.text}>Vista previa móvil simplificada · {preview.summary.photoCount} fotos.</Text></View>)}
 {dirty&&<Text style={s.text}>Actualiza la vista previa antes de publicar estos ajustes.</Text>}
 {btn(info.url?'Publicar actualización':'Publicar escaparate',()=>setDecision('publish'),{primary:true,disabled:busy||dirty||!preview||!selected.length||!info.ownerHasProfile})}
 </>}
 {!allowed&&<Text style={s.alert}>El inmueble ya no está disponible o reservado. El dominio no muestra su escaparate al público.</Text>}
 {isLink(info.url)&&<><Text style={s.label}>Enlace publicado</Text><Text selectable style={s.text}>{info.url}</Text><View style={s.row}>{btn('Abrir página',()=>run(()=>Linking.openURL(info.url)),{disabled:busy})}{btn('Compartir enlace',()=>run(share),{primary:true,disabled:busy})}{info.voicePilot&&btn('Probar asistente',()=>run(()=>Linking.openURL(info.url+'?prueba=voz')),{disabled:busy})}{btn('Retirar página',()=>setDecision('withdraw'),{disabled:busy})}</View></>}
 {decision&&<View style={s.confirm}><Text style={s.label}>{decision==='publish'?'Cualquier persona con el enlace podrá ver la información y los archivos seleccionados. ¿Confirmas la publicación?':'Al retirar este escaparate, el enlace dejará de mostrar el inmueble. Podrás volver a publicarlo con la misma dirección.'}</Text><View style={s.row}>{btn(decision==='publish'?'Confirmar publicación':'Confirmar retirada',()=>run(async()=>{
  const r=await api(decision,{options,confirm:true});if(!alive.current)return;
  saveInfo(r);setDecision(null);
  if(decision==='publish'&&allowed&&property.status==='Disponible'){try{await fetch((Platform.OS==='web'?'':ORIGIN)+'/api/visit-booking',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action:'link',propertyId})});}catch{}}
  setNotice(decision==='publish'?'Escaparate publicado. Ya puedes compartir el enlace.':'Escaparate retirado. El borrador se conserva.');
 }),{primary:true,disabled:busy})}{btn('Cancelar',()=>setDecision(null),{disabled:busy})}</View></View>}
 </>}</>}
 {busy&&<Text style={s.text}>Preparando…</Text>}{!!notice&&<Text accessibilityLiveRegion="polite" style={error?s.alert:s.text}>{notice}</Text>}
 </View>;
}
const s=StyleSheet.create({panel:{backgroundColor:'#19191f',borderColor:'#3c3b46',borderRadius:13,borderWidth:1,padding:12,gap:11},heading:{color:'#fff',fontSize:18,fontWeight:'800'},text:{color:'#e4e3e9',lineHeight:20},label:{color:'#fff',fontWeight:'700'},alert:{color:'#ffadba',lineHeight:20},field:{gap:6},input:{color:'#fff',backgroundColor:'#121217',borderColor:'#3c3b46',borderWidth:1,borderRadius:8,minHeight:44,padding:10},multi:{minHeight:99,textAlignVertical:'top'},row:{flexDirection:'row',flexWrap:'wrap',gap:7},button:{backgroundColor:'#303038',padding:10,borderRadius:8,alignSelf:'flex-start',minHeight:42,justifyContent:'center'},buttonText:{color:'#fff',fontWeight:'700'},primary:{backgroundColor:'#cd1839'},disabled:{opacity:.43},option:{gap:4,padding:8,borderRadius:8,borderWidth:1,borderColor:'#40404a',maxWidth:220},confirm:{backgroundColor:'#34202a',padding:10,borderRadius:8,gap:9},nativePreview:{padding:12,borderRadius:9,gap:7}});
