import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TouchableOpacity,TextInput,Platform,StyleSheet,Linking,Share} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import SmartInput from './SmartInput';
import * as cloud from './cloud';
import {validCanva,canvaResults,canvaFormats,canvaStarterFolders} from './marketing/canvaLinks.mjs';
export {validCanva};
const BASE='https://ujdddpoxzckebuxwhiak.supabase.co',KEY='sb_publishable_DHkTZHUcaNZ6f1qSrFccZQ_67yC6Jai';
export const marketingCategories=['Inmuebles','Flyers inmobiliarios','Anuncios Meta','Marca personal','Eventos / Open House','Biblioteca'];
const extensions={'image/jpeg':'.jpg','image/png':'.png'};
export default function CanvaLibrary({session,onSaved=()=>{},category='Biblioteca',standalone=false,propertyId=null}){
 const [title,setTitle]=useState(''),[url,setUrl]=useState(''),[group,setGroup]=useState(category),[caption,setCaption]=useState(''),[format,setFormat]=useState(canvaFormats[0]),[files,setFiles]=useState([]),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[rows,setRows]=useState([]),[query,setQuery]=useState(''),[which,setWhich]=useState('Todas'),[editing,setEditing]=useState(null);
 const lock=useRef(false),uid=session.user.id,token=session.access_token,headers={apikey:KEY,Authorization:'Bearer '+token},req=(p,m='GET',b,e)=>cloud.request('/rest/v1/'+p,token,m,b,e);
 const btn=(t,fn,a=false)=><TouchableOpacity accessibilityRole="button" disabled={busy} onPress={fn} style={[s.button,a&&s.active]}><Text style={s.label}>{t}</Text></TouchableOpacity>;
 useEffect(()=>{setGroup(marketingCategories.includes(category)?category:'Biblioteca');},[category]);
 useEffect(()=>{if(!standalone)return;let live=true;req('marketing_creatives?user_id=eq.'+uid+'&or=(canva_url.not.is.null,kind.eq.import)&order=created_at.desc&limit=250').then(v=>{if(live)setRows(v)}).catch(e=>{if(live)setMsg(e.message)});return()=>{live=false};},[uid,token,standalone]);
 const reset=()=>{setTitle('');setUrl('');setCaption('');setFiles([]);setFormat(canvaFormats[0]);setEditing(null);};
 async function pick(){const r=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsMultipleSelection:true,selectionLimit:12,quality:1});if(!r.canceled)setFiles(r.assets.slice(0,12).map((a,i)=>({name:a.fileName||'Imagen '+(i+1),type:a.mimeType||'image/jpeg',size:a.fileSize,uri:a.uri})));};
 async function open(raw){try{const url=validCanva(raw);if(!url)throw Error('Añade el enlace de Canva.');await Linking.openURL(url);}catch(e){setMsg(e.message);}}
 async function shareLink(row){try{const u=validCanva(row.canva_url);if(!u)return;if(Platform.OS==='web'&&navigator.clipboard)await navigator.clipboard.writeText(u);else if(Platform.OS!=='web')await Share.share({title:row.title,message:u});else throw Error('Usa Abrir en Canva y copia el enlace desde el navegador.');}catch(e){setMsg(e.message);}}
 async function save(){
  if(lock.current)return;lock.current=true;setBusy(true);setMsg('');
  const paths=[];let registered=false;
  try{
   if(!title.trim())throw Error('Indica un nombre para el diseño.');
   const link=validCanva(url);
   if(!link&&!files.length&&!(editing?.paths||[]).length)throw Error('Añade un enlace Canva o selecciona imágenes.');
   if((editing?.paths?.length||0)+files.length>12)throw Error('Puedes guardar hasta 12 imágenes por recurso.');
   for(const f of files){
    if(!extensions[f.type]||f.size>10485760)throw Error('Solo PNG o JPG de hasta 10 MB por archivo.');
    const body=f.file||await (await fetch(f.uri)).arrayBuffer();
    const length=f.size??body.byteLength;if(!length||length>10485760)throw Error('La imagen está vacía o supera 10 MB.');
    const path=uid+'/canva-'+Date.now()+'-'+Math.random().toString(36).slice(2)+extensions[f.type];
    const target='/storage/v1/object/marketing-media/'+path;
    const r=await fetch(cloud.backendUrl(target),{...cloud.backendFetchOptions(target),method:'POST',headers:{...headers,'Content-Type':f.type},body});
    if(!r.ok)throw Error('No se pudo importar '+f.name+' (HTTP '+r.status+').');
    paths.push(path);
   }
   const data={title:title.trim().slice(0,300),category:group,purpose:format,caption:caption.slice(0,12000),canva_url:link,paths:[...(editing?.paths||[]),...paths]};
   const next=editing?await req('marketing_creatives?id=eq.'+editing.id+'&user_id=eq.'+uid,'PATCH',data,{Prefer:'return=representation'}):await req('marketing_creatives','POST',{...data,user_id:uid,property_id:propertyId,kind:link?'canva':'import'},{Prefer:'return=representation'});
   if(next?.length!==1)throw Error('No se confirmó el diseño.');
   registered=true;onSaved(next[0]);setRows(old=>[next[0],...old.filter(r=>r.id!==next[0].id)]);reset();setMsg('Recurso guardado en tu biblioteca privada.');
  }catch(e){
   if(paths.length&&!registered){try{const existing=await req('marketing_creatives?user_id=eq.'+uid+'&select=paths');const used=new Set(existing.flatMap(r=>r.paths||[]));const unused=paths.filter(x=>!used.has(x));if(unused.length){const target='/storage/v1/object/marketing-media';await fetch(cloud.backendUrl(target),{...cloud.backendFetchOptions(target),method:'DELETE',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({prefixes:unused})});}}catch{}}
   setMsg(e.message||'No se pudo guardar.');
  }finally{lock.current=false;setBusy(false);}
 }
 function edit(row){setEditing(row);setTitle(row.title);setUrl(row.canva_url||'');setGroup(row.category||'Biblioteca');setFormat(canvaFormats.includes(row.purpose)?row.purpose:canvaFormats[0]);setCaption(row.caption||'');setFiles([]);}
 const visible=canvaResults(rows,query,which);
 return <View style={s.panel}><Text style={s.heading}>{editing?'Editar recurso Canva':'Canva · Enlaces y diseños'}</Text>
 <Text style={s.label}>Guarda enlaces largos o canva.link de flyers, plantillas, vídeos y presentaciones. Puedes abrirlos en Canva y adjuntar las imágenes exportadas. Editar ahí no cambia automáticamente el archivo en ONE.</Text>
 {standalone&&!editing&&<><Text style={s.label}>Atajos para organizar tus propias plantillas</Text><View style={s.row}>{canvaStarterFolders.map(([n,c,f])=><View key={n}>{btn(n,()=>{setTitle(n);setGroup(c);setFormat(f);})}</View>)}</View></>}
 <SmartInput session={session} value={title} onChangeText={setTitle} placeholder="Nombre del recurso"/>
 <TextInput accessibilityLabel="Enlace de Canva" value={url} onChangeText={setUrl} placeholder="https://www.canva.com/design/… o https://canva.link/…" placeholderTextColor="#a1a1aa" autoCapitalize="none" autoCorrect={false} style={s.input}/>
 {!!url.trim()&&btn('Probar enlace en Canva',()=>open(url))}
 <Text style={s.label}>Tipo de recurso</Text><View style={s.row}>{canvaFormats.map(k=><View key={k}>{btn(k,()=>setFormat(k),format===k)}</View>)}</View>
 <Text style={s.label}>Carpeta</Text><View style={s.row}>{marketingCategories.map(k=><View key={k}>{btn(k,()=>setGroup(k),group===k)}</View>)}</View>
 <SmartInput session={session} value={caption} onChangeText={setCaption} multiline placeholder="Texto comercial o notas opcionales"/>
 {Platform.OS==='web'?React.createElement('input',{type:'file',accept:'image/png,image/jpeg',multiple:true,disabled:busy,'aria-label':'Adjuntar archivos Canva PNG o JPG',onChange:e=>{setFiles(Array.from(e.target.files||[]).slice(0,12).map(file=>({file,type:file.type,size:file.size,name:file.name})));e.target.value='';},style:{color:'#fff',maxWidth:'100%'}}):btn('Seleccionar imágenes exportadas',()=>pick().catch(e=>setMsg(e.message)))}
 {files.map((f,i)=><Text key={i} style={s.label}>{f.name}</Text>)}
 <View style={s.row}>{btn(busy?'Guardando…':editing?'Guardar cambios':'Guardar en biblioteca',save,true)}{editing&&btn('Cancelar edición',reset)}</View>
 {!!msg&&<Text accessibilityLiveRegion="polite" style={s.label}>{msg}</Text>}
 <Text style={s.muted}>Los permisos de edición y visualización los administra Canva. No se importan capas ni vídeos editables en ONE.</Text>
 {standalone&&<><Text style={s.heading}>Recursos guardados</Text><TextInput accessibilityLabel="Buscar recursos Canva" placeholder="Busca un flyer, un vídeo o una plantilla" placeholderTextColor="#a1a1aa" style={s.input} value={query} onChangeText={setQuery}/>
 <View style={s.row}>{['Todas',...marketingCategories].map(k=><View key={k}>{btn(k,()=>setWhich(k),which===k)}</View>)}</View>
 {visible.map(r=><View key={r.id} style={s.card}><Text style={s.heading}>{r.title}</Text><Text style={s.muted}>{[r.category,r.purpose,r.paths?.length?`${r.paths.length} imágenes`:null].filter(Boolean).join(' · ')}</Text>
 <View style={s.row}>{r.canva_url&&btn('Abrir en Canva',()=>open(r.canva_url),true)}{r.canva_url&&btn('Copiar o compartir enlace',()=>shareLink(r))}{btn('Editar ficha',()=>edit(r))}</View></View>)}
 {!visible.length&&<Text style={s.muted}>No hay recursos que coincidan.</Text>}</>}
 </View>;
}
const s=StyleSheet.create({panel:{padding:12,backgroundColor:'#17171d',borderRadius:12,gap:10},heading:{color:'#fff',fontWeight:'800',fontSize:17},label:{color:'#eee',fontSize:14},muted:{color:'#b9b9c3',fontSize:13,lineHeight:19},input:{backgroundColor:'#101013',color:'#fff',padding:12,borderRadius:8},row:{flexDirection:'row',flexWrap:'wrap',gap:7},button:{backgroundColor:'#303038',padding:10,borderRadius:8,alignSelf:'flex-start'},active:{backgroundColor:'#df1732'},card:{gap:6,borderColor:'#363641',borderWidth:1,borderRadius:9,padding:10}});
