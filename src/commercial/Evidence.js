import React,{useEffect,useRef,useState} from 'react';
import {Linking,Platform,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {backendFetchOptions,backendUrl,request} from '../cloud';
import {records,saved} from './dealApi';
const publicKey='sb_publishable_DHkTZHUcaNZ6f1qSrFccZQ_67yC6Jai';
const types={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const style=StyleSheet.create({box:{gap:10},title:{color:'#fff',fontWeight:'800',fontSize:17},text:{color:'#c6c6d0',lineHeight:20},input:{color:'#fff',backgroundColor:'#111116',padding:10,borderRadius:8},button:{backgroundColor:'#343442',padding:11,borderRadius:8,alignSelf:'flex-start'},white:{color:'#fff',fontWeight:'700'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},item:{padding:10,borderColor:'#414150',borderWidth:1,borderRadius:8,gap:6}});
function B({text,onPress,disabled}){return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[style.button,disabled&&{opacity:.5}]}><Text style={style.white}>{text}</Text></Pressable>;}
export default function Evidence({session,deal}){
 const [rows,setRows]=useState([]),[label,setLabel]=useState(''),[selected,setSelected]=useState(null),[includeArchived,setIncludeArchived]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const lock=useRef(false);
 const query='deal_id=eq.'+encodeURIComponent(deal.id)+'&select=*&order=created_at.desc';
 async function load(){setRows(await records(session,'commercial_evidence',query));}
 useEffect(()=>{let alive=true;records(session,'commercial_evidence',query).then(v=>{if(alive)setRows(v)}).catch(e=>{if(alive)setNotice(e.message)});return()=>{alive=false}},[session.access_token,deal.id]);
 async function safe(fn){if(lock.current)return;lock.current=true;setBusy(true);setNotice('');try{await fn()}catch(e){setNotice(e.message||'No se pudo completar la acción.')}finally{lock.current=false;setBusy(false)}}
 async function pick(){const r=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:0.8,allowsMultipleSelection:false});if(!r.canceled){const a=r.assets[0];setSelected({uri:a.uri,type:a.mimeType||'image/jpeg',name:a.fileName||'Imagen',size:a.fileSize});}}
 async function add(){await safe(async()=>{
  if(!selected||!label.trim())throw Error('Indica el nombre del documento y selecciona un archivo.');
  if(!types[selected.type])throw Error('Admite PDF, JPG, PNG y WebP.');
  if(selected.size>5242880)throw Error('El máximo por archivo es 5 MB.');
  const raw=selected.file?await selected.file.arrayBuffer():await (await fetch(selected.uri)).arrayBuffer();
  if(!raw.byteLength||raw.byteLength>5242880)throw Error('Archivo vacío o mayor de 5 MB.');
  const uid=session.user.id, suffix=(globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2));
  const path=uid+'/'+deal.id+'/'+suffix+'.'+types[selected.type];
  const target='/storage/v1/object/commercial-evidence/'+path;
  const r=await fetch(backendUrl(target),{...backendFetchOptions(target),method:'POST',headers:{apikey:publicKey,Authorization:'Bearer '+session.access_token,'Content-Type':selected.type},body:raw});
  if(!r.ok)throw Error('No se pudo subir el archivo (HTTP '+r.status+').');
  try{await saved(session,'commercial_evidence',null,{deal_id:deal.id,path,file_name:selected.name.slice(0,200),mime_type:selected.type,label:label.trim()});}catch{throw Error('Se subió el archivo pero no se pudo registrar el documento. No se ha compartido. Actualiza la lista antes de volver a subirlo.');}
  setSelected(null);setLabel('');await load();setNotice('Documento guardado de forma privada.');
 });}
 async function open(row){await safe(async()=>{const x=await request('/storage/v1/object/sign/commercial-evidence/'+row.path,session.access_token,'POST',{expiresIn:90});if(!x?.signedURL?.startsWith('/object/sign/commercial-evidence/'))throw Error('No se pudo crear el enlace de lectura.');const target=backendUrl('/storage/v1'+x.signedURL);await Linking.openURL(target.startsWith('/')?globalThis.location.origin+target:target);});}
 return <View style={style.box}><Text style={style.title}>Documentación privada</Text><Text style={style.text}>Archivos internos de este expediente. No aparecen en la ficha comercial ni se envían a terceros. Esto no sustituye un proveedor de firma.</Text>
 <TextInput accessibilityLabel="Nombre del documento" placeholder="Ej. Encargo firmado" placeholderTextColor="#a1a1aa" maxLength={180} value={label} onChangeText={setLabel} style={style.input}/>
 {Platform.OS==='web'?React.createElement('input',{type:'file',accept:'application/pdf,image/jpeg,image/png,image/webp',disabled:busy,'aria-label':'Seleccionar PDF o imagen',onChange:e=>{const f=e.target.files?.[0];if(f)setSelected({file:f,type:f.type,name:f.name,size:f.size});e.target.value='';},style:{color:'#fff',maxWidth:'100%'}}):<B text="Elegir imagen" onPress={()=>safe(pick)} disabled={busy}/>}
 {selected&&<Text style={style.text}>{selected.name}</Text>}<View style={style.row}><B text={busy?'Procesando…':'Guardar archivo privado'} onPress={add} disabled={busy}/><B text={includeArchived?'Ocultar archivados':'Mostrar archivados'} onPress={()=>setIncludeArchived(!includeArchived)} disabled={busy}/></View>
 {rows.filter(r=>includeArchived||!r.archived_at).map(r=><View key={r.id} style={style.item}><Text style={style.white}>{r.label}{r.archived_at?' · Archivado':''}</Text><Text style={style.text}>{r.file_name}</Text><View style={style.row}><B text="Abrir" onPress={()=>open(r)} disabled={busy}/><B text={r.archived_at?'Restaurar':'Archivar'} disabled={busy} onPress={()=>safe(async()=>{await saved(session,'commercial_evidence',r.id,{archived_at:r.archived_at?null:new Date().toISOString()});await load();})}/></View></View>)}
 {!!notice&&<Text accessibilityLiveRegion="polite" style={style.text}>{notice}</Text>}</View>;
}
