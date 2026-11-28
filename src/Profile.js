import React,{useState,useEffect} from 'react';
import {View,Text,TouchableOpacity,StyleSheet} from 'react-native';
import SmartInput from './SmartInput';
import * as cloud from './cloud';
const empty={display_name:'',brand_name:'',brand_color:'#DF1732',phone:''};
const colors=[['Rojo','#DF1732'],['Azul','#2459A6'],['Verde','#12805C'],['Negro','#151515'],['Dorado','#BA914E'],['Violeta','#7652AA']];
export default function Profile({session}){
 const [profile,setProfile]=useState(empty),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[message,setMessage]=useState('');
 const [retry,setRetry]=useState(0);
 useEffect(()=>{let alive=true;setLoading(true);setMessage('');cloud.getProfile(session).then(row=>{if(alive){setProfile({...empty,...Object.fromEntries(Object.entries(row||{}).filter(([k,v])=>v!=null))});setLoading(false)}}).catch(e=>{if(alive)setMessage(e.message)});return()=>{alive=false}},[session.user.id,retry]);
 const change=key=>value=>setProfile(p=>({...p,[key]:value}));
 async function save(){if(saving||loading)return;setSaving(true);setMessage('');try{const row=await cloud.saveProfile(session,profile);setMessage('Perfil guardado correctamente.')}catch(e){setMessage(e.message)}finally{setSaving(false)}}
 if(loading)return <View style={s.card}><Text style={s.label}>{message||'Cargando perfil…'}</Text>{!!message&&<TouchableOpacity onPress={()=>setRetry(v=>v+1)}><Text style={s.label}>Reintentar</Text></TouchableOpacity>}</View>;
 return <View style={s.card}>
 <View style={[s.preview,{borderTopColor:profile.brand_color}]}><Text style={s.heading}>{profile.display_name||'Tu nombre profesional'}</Text><Text style={s.label}>{profile.brand_name||'Tu marca inmobiliaria'}</Text><Text style={s.label}>{profile.phone||'Tu teléfono comercial'}</Text></View>
 <Text style={s.label}>Nombre profesional</Text><SmartInput placeholder="Nombre y apellidos" value={profile.display_name} onChangeText={change('display_name')}/>
 <Text style={s.label}>Marca o inmobiliaria</Text><SmartInput placeholder="Marca comercial" value={profile.brand_name} onChangeText={change('brand_name')} options={['Agente independiente','RE/MAX','Century 21','Keller Williams']}/>
 <Text style={s.label}>Teléfono comercial</Text><SmartInput placeholder="+595..." value={profile.phone} onChangeText={change('phone')}/>
 <Text style={s.label}>Correo de acceso</Text><Text style={s.heading}>{session.user.email}</Text>
 <Text style={s.label}>Color de marca</Text><View style={s.wrap}>{colors.map(([name,color])=><TouchableOpacity key={color} accessibilityRole="button" accessibilityState={{selected:profile.brand_color===color}} onPress={()=>change('brand_color')(color)} style={[s.swatch,profile.brand_color===color&&s.selected]}><View style={[s.dot,{backgroundColor:color}]}/><Text style={s.label}>{name}</Text></TouchableOpacity>)}</View>
 <TouchableOpacity accessibilityRole="button" disabled={saving} style={s.save} onPress={save}><Text style={s.heading}>{saving?'Guardando…':'Guardar perfil'}</Text></TouchableOpacity>
 {!!message&&<Text accessibilityLiveRegion="polite" style={s.label}>{message}</Text>}
 </View>
}
const s=StyleSheet.create({card:{padding:16,gap:12,borderRadius:18,backgroundColor:'#1b1b20'},preview:{backgroundColor:'#101013',borderTopWidth:5,padding:16,borderRadius:12,gap:8},heading:{fontWeight:'700',color:'#fff',fontSize:17},label:{color:'#c4c4cc',fontSize:14},wrap:{flexDirection:'row',flexWrap:'wrap',gap:8},swatch:{flexDirection:'row',alignItems:'center',gap:7,padding:10,borderRadius:10,borderWidth:2,borderColor:'#303038'},selected:{borderColor:'#fff'},dot:{width:20,height:20,borderRadius:10,borderWidth:1,borderColor:'#888'},save:{backgroundColor:'#df1732',padding:15,borderRadius:12,alignItems:'center'}});
