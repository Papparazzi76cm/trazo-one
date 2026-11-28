import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,TouchableOpacity,Platform,StyleSheet} from 'react-native';

export default function SmartInput({value,onChangeText,placeholder,multiline=false,options=[]}){
 const [open,setOpen]=useState(false),[listening,setListening]=useState(false),[message,setMessage]=useState('');
 const input=useRef(null),recognizer=useRef(null),generation=useRef(0);
 const cancel=()=>{generation.current++;const r=recognizer.current;recognizer.current=null;if(r){r.onresult=null;r.onend=null;r.onerror=null;try{r.abort()}catch{}}};
 useEffect(()=>()=>cancel(),[]);
 function dictate(){
  if(listening){cancel();setListening(false);return}
  setMessage('');
  const Speech=Platform.OS==='web'&&(globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition);
  if(!Speech){input.current?.focus();setMessage('Usa el micrófono del teclado de tu dispositivo si está disponible.');return}
  try{
   const r=new Speech(),id=++generation.current;recognizer.current=r;r.lang='es-PY';r.interimResults=false;r.continuous=false;
   r.onresult=e=>{if(id!==generation.current)return;const words=Array.from(e.results).slice(e.resultIndex).map(x=>x[0].transcript).join(' ').trim();if(words)onChangeText(value?value+' '+words:words)};
   r.onerror=()=>{if(id===generation.current){setMessage('No se pudo dictar. Puedes usar el teclado o volver a intentarlo.');setListening(false)}};
   r.onend=()=>{if(id===generation.current){setListening(false);recognizer.current=null}};
   r.start();setListening(true);
  }catch{setListening(false);setMessage('Dictado no disponible en este dispositivo.')}
 }
 return <View style={styles.root}>
  <View style={styles.line}>
   <TextInput ref={input} style={styles.input} value={value} onChangeText={v=>{if(listening){cancel();setListening(false)}onChangeText(v)}} placeholder={placeholder} placeholderTextColor="#85858c" multiline={multiline}/>
   <TouchableOpacity accessibilityRole="button" accessibilityLabel={listening?'Detener dictado':'Dictar texto'} style={[styles.action,listening&&styles.active]} onPress={dictate}><Text style={styles.actionText}>{listening?'■':'🎙'}</Text></TouchableOpacity>
   {options.length>0&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Mostrar opciones" accessibilityState={{expanded:open}} style={styles.action} onPress={()=>setOpen(v=>!v)}><Text style={styles.actionText}>{open?'▴':'▾'}</Text></TouchableOpacity>}
  </View>
  {open&&<View style={styles.options}>{options.map(option=><TouchableOpacity key={option} accessibilityRole="button" onPress={()=>{cancel();setListening(false);onChangeText(multiline&&value?value+' · '+option:option);setOpen(false)}} style={styles.option}><Text style={styles.optionText}>{option}</Text></TouchableOpacity>)}</View>}
  {!!message&&<Text style={styles.hint}>{message}</Text>}
 </View>
}
const styles=StyleSheet.create({root:{gap:6},line:{flexDirection:'row',gap:6,alignItems:'center'},input:{flex:1,minWidth:0,backgroundColor:'#101013',borderRadius:10,color:'#fff',padding:12,minHeight:48},action:{width:46,minHeight:48,backgroundColor:'#303038',alignItems:'center',justifyContent:'center',borderRadius:10},active:{backgroundColor:'#df1732'},actionText:{fontSize:19,color:'#fff'},options:{backgroundColor:'#101013',borderRadius:10,overflow:'hidden'},option:{padding:14,borderBottomWidth:1,borderColor:'#29292e'},optionText:{color:'#fff',fontSize:14},hint:{color:'#a1a1aa',fontSize:12}});
