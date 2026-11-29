import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,TouchableOpacity,Platform,StyleSheet} from 'react-native';
let activeCapture=null;
export default function SmartInput({session,value,onChangeText,placeholder,multiline=false,options=[]}){
 const [open,setOpen]=useState(false),[phase,setPhase]=useState('idle'),[message,setMessage]=useState('');
 const input=useRef(null),capture=useRef(null),generation=useRef(0),latest=useRef({value,onChangeText,session});latest.current={value,onChangeText,session};
 function release(c){if(!c)return;clearTimeout(c.timer);c.stream?.getTracks().forEach(t=>t.stop());if(activeCapture===c)activeCapture=null}
 function cancel(){generation.current++;const c=capture.current;capture.current=null;if(c){c.recorder&&(c.recorder.onstop=null);try{if(c.recorder?.state==='recording')c.recorder.stop()}catch{}c.controller?.abort();release(c)}}
 useEffect(()=>()=>cancel(),[]);
 function stop(){const c=capture.current;if(c?.recorder?.state==='recording'){setPhase('processing');setMessage('Transcribiendo con OpenAI…');c.recorder.stop();release(c)}}
 async function dictate(){
  if(phase==='recording'){stop();return}if(phase!=='idle')return;
  if(!session?.access_token){setMessage('Inicia sesión para dictar.');return}
  if(Platform.OS!=='web'||!globalThis.navigator?.mediaDevices?.getUserMedia||!globalThis.MediaRecorder){input.current?.focus();setMessage('Usa el micrófono del teclado de tu dispositivo.');return}
  if(activeCapture){setMessage('Termina primero el otro dictado.');return}
  const id=++generation.current,c={};capture.current=c;activeCapture=c;setPhase('starting');setMessage('Solicitando acceso al micrófono…');
  try{
   c.stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(id!==generation.current){release(c);return}
   const type=['audio/webm;codecs=opus','audio/mp4','audio/webm','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t));
   const recorder=new MediaRecorder(c.stream,type?{mimeType:type,audioBitsPerSecond:64000}:{});c.recorder=recorder;const chunks=[];
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   recorder.onerror=()=>{if(id===generation.current){cancel();setPhase('idle');setMessage('Error de grabación. Intenta de nuevo.')}};
   recorder.onstop=async()=>{release(c);if(id!==generation.current)return;setPhase('processing');setMessage('Transcribiendo con OpenAI…');try{
    const blob=new Blob(chunks,{type:recorder.mimeType||type||'audio/webm'});if(!blob.size||blob.size>2900000)throw Error('Grabación vacía o demasiado grande');
    const audio=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=reject;reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(blob)});
    if(id!==generation.current)return;c.controller=new AbortController();
    const response=await fetch('/api/transcribe',{method:'POST',headers:{Authorization:'Bearer '+latest.current.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({audio,mime:blob.type}),signal:c.controller.signal});
    const result=await response.json();if(!response.ok)throw Error(result.error||'Error de transcripción');if(id!==generation.current)return;
    const words=(result.text||'').trim();if(!words)throw Error('No se reconoció texto');
    latest.current.onChangeText([latest.current.value,words].filter(Boolean).join(' '));setMessage('Dictado incorporado. Revisa el texto.');
   }catch(e){if(id===generation.current)setMessage(e.message||'No se pudo transcribir')}finally{if(id===generation.current){capture.current=null;setPhase('idle')}}};
   recorder.start();setPhase('recording');setMessage('Grabando… pulsa detener al terminar. Máximo 60 segundos.');c.timer=setTimeout(()=>{if(id===generation.current)stop()},60000);
  }catch(e){release(c);if(id===generation.current){capture.current=null;setPhase('idle');setMessage('No se pudo acceder al micrófono: '+e.message)}}
 }
 return <View style={styles.root}><View style={styles.line}>
 <TextInput ref={input} style={styles.input} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#85858c" multiline={multiline}/>
 <TouchableOpacity accessibilityRole="button" accessibilityLabel={phase==='recording'?'Detener dictado':'Dictar texto'} disabled={phase==='starting'||phase==='processing'} style={[styles.action,phase==='recording'&&styles.active]} onPress={dictate}><Text style={styles.actionText}>{phase==='recording'?'■':phase==='processing'?'…':'🎙'}</Text></TouchableOpacity>
 {options.length>0&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Mostrar opciones" accessibilityState={{expanded:open}} style={styles.action} onPress={()=>setOpen(v=>!v)}><Text style={styles.actionText}>{open?'▴':'▾'}</Text></TouchableOpacity>}</View>
 {open&&<View style={styles.options}>{options.map(option=><TouchableOpacity key={option} accessibilityRole="button" onPress={()=>{onChangeText(multiline&&value?value+' · '+option:option);setOpen(false)}} style={styles.option}><Text style={styles.optionText}>{option}</Text></TouchableOpacity>)}</View>}
 {!!message&&<Text accessibilityLiveRegion="polite" style={styles.hint}>{message}</Text>}</View>
}
const styles=StyleSheet.create({root:{gap:6},line:{flexDirection:'row',gap:6,alignItems:'center'},input:{flex:1,minWidth:0,backgroundColor:'#101013',borderRadius:10,color:'#fff',padding:12,minHeight:48},action:{width:46,minHeight:48,backgroundColor:'#303038',alignItems:'center',justifyContent:'center',borderRadius:10},active:{backgroundColor:'#df1732'},actionText:{fontSize:19,color:'#fff'},options:{backgroundColor:'#101013',borderRadius:10,overflow:'hidden'},option:{padding:14,borderBottomWidth:1,borderColor:'#29292e'},optionText:{color:'#fff',fontSize:14},hint:{color:'#a1a1aa',fontSize:12}});
