import React,{useState,useEffect} from 'react';
import {View,Text,TextInput,TouchableOpacity,StyleSheet} from 'react-native';
import SmartInput from './SmartInput';
import * as cloud from './cloud';
const empty={display_name:'',brand_name:'',brand_color:'#DF1732',brand_secondary:'#151515',brand_tertiary:'#FFFFFF',brand_aux1:null,brand_aux2:null,phone:''};
const colors=[['Rojo','#DF1732'],['Azul','#2459A6'],['Verde','#12805C'],['Negro','#151515'],['Dorado','#BA914E'],['Violeta','#7652AA'],['Blanco','#FFFFFF'],['Gris','#808080']];
export default function Profile({session}){
 const [profile,setProfile]=useState(empty),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[message,setMessage]=useState('');
 const [retry,setRetry]=useState(0);
 useEffect(()=>{let alive=true;setLoading(true);setMessage('');cloud.getProfile(session).then(row=>{if(alive){setProfile({...empty,...Object.fromEntries(Object.entries(row||{}).filter(([k,v])=>v!=null))});setLoading(false)}}).catch(e=>{if(alive)setMessage(e.message)});return()=>{alive=false}},[session.user.id,retry]);
 const change=key=>value=>setProfile(p=>({...p,[key]:value}));
 async function save(){if(saving||loading)return;setSaving(true);setMessage('');try{const row=await cloud.saveProfile(session,profile);setProfile(p=>({...p,...Object.fromEntries(['brand_color','brand_secondary','brand_tertiary','brand_aux1','brand_aux2'].map(k=>[k,row[k]]))}));setMessage('Perfil guardado correctamente.')}catch(e){setMessage(e.message)}finally{setSaving(false)}}
 if(loading)return <View style={s.card}><Text style={s.label}>{message||'Cargando perfil…'}</Text>{!!message&&<TouchableOpacity onPress={()=>setRetry(v=>v+1)}><Text style={s.label}>Reintentar</Text></TouchableOpacity>}</View>;
 return <View style={s.card}>
 <View style={[s.preview,{borderTopColor:/^#[0-9a-f]{6}$/i.test(profile.brand_color)?profile.brand_color:'#444'}]}><Text style={s.heading}>{profile.display_name||'Tu nombre profesional'}</Text><Text style={s.label}>{profile.brand_name||'Tu marca inmobiliaria'}</Text><Text style={s.label}>{profile.phone||'Tu teléfono comercial'}</Text></View>
 <Text style={s.label}>Nombre profesional</Text><SmartInput placeholder="Nombre y apellidos" value={profile.display_name} onChangeText={change('display_name')}/>
 <Text style={s.label}>Marca o inmobiliaria</Text><SmartInput placeholder="Marca comercial" value={profile.brand_name} onChangeText={change('brand_name')} options={['Agente independiente','RE/MAX','Century 21','Keller Williams']}/>
 <Text style={s.label}>Teléfono comercial</Text><SmartInput placeholder="+595..." value={profile.phone} onChangeText={change('phone')}/>
 <Text style={s.label}>Correo de acceso</Text><Text style={s.heading}>{session.user.email}</Text>
 <Text style={s.heading}>Paleta corporativa</Text>
 <View style={{flexDirection:'row',height:42,borderRadius:10,overflow:'hidden'}}>{['brand_color','brand_secondary','brand_tertiary','brand_aux1','brand_aux2'].filter(k=>profile[k]!=null).map(k=><View key={k} style={{flex:1,backgroundColor:/^#[0-9a-f]{6}$/i.test(profile[k])?profile[k]:'#444'}}/>)}</View>
 { [['brand_color','Primario'],['brand_secondary','Secundario'],['brand_tertiary','Terciario'],['brand_aux1','Auxiliar 1'],['brand_aux2','Auxiliar 2']].filter(([k])=>profile[k]!=null).map(([k,label])=><View key={k} style={{gap:8,paddingVertical:8}}>
 <View style={s.wrap}><Text style={s.heading}>{label}</Text>{k.startsWith('brand_aux')&&<TouchableOpacity accessibilityRole="button" onPress={()=>change(k)(null)}><Text style={s.label}>Quitar</Text></TouchableOpacity>}</View>
 <View style={{flexDirection:'row',alignItems:'center',gap:10}}><View style={[s.dot,{width:40,height:40,backgroundColor:/^#[0-9a-f]{6}$/i.test(profile[k])?profile[k]:'#444'}]}/><TextInput accessibilityLabel={'Código HEX '+label} value={profile[k]} onChangeText={v=>change(k)(v.toUpperCase())} autoCapitalize="characters" autoCorrect={false} maxLength={7} placeholder="#RRGGBB" placeholderTextColor="#888" style={{flex:1,color:'#fff',backgroundColor:'#101013',padding:12,borderRadius:10}}/></View>
 <View style={s.wrap}>{colors.map(([name,color])=><TouchableOpacity key={color} accessibilityRole="button" accessibilityLabel={label+' '+name} accessibilityState={{selected:profile[k]===color}} onPress={()=>change(k)(color)} style={[s.swatch,profile[k]===color&&s.selected]}><View style={[s.dot,{backgroundColor:color}]}/><Text style={s.label}>{name}</Text></TouchableOpacity>)}</View></View>)}
 {(profile.brand_aux1==null||profile.brand_aux2==null)&&<TouchableOpacity accessibilityRole="button" style={s.swatch} onPress={()=>change(profile.brand_aux1==null?'brand_aux1':'brand_aux2')('#808080')}><Text style={s.heading}>+ Añadir color auxiliar</Text></TouchableOpacity>}
 <TouchableOpacity accessibilityRole="button" disabled={saving} style={s.save} onPress={save}><Text style={s.heading}>{saving?'Guardando…':'Guardar perfil'}</Text></TouchableOpacity>
 {!!message&&<Text accessibilityLiveRegion="polite" style={s.label}>{message}</Text>}
 </View>
}
const s=StyleSheet.create({card:{padding:16,gap:12,borderRadius:18,backgroundColor:'#1b1b20'},preview:{backgroundColor:'#101013',borderTopWidth:5,padding:16,borderRadius:12,gap:8},heading:{fontWeight:'700',color:'#fff',fontSize:17},label:{color:'#c4c4cc',fontSize:14},wrap:{flexDirection:'row',flexWrap:'wrap',gap:8},swatch:{flexDirection:'row',alignItems:'center',gap:7,padding:10,borderRadius:10,borderWidth:2,borderColor:'#303038'},selected:{borderColor:'#fff'},dot:{width:20,height:20,borderRadius:10,borderWidth:1,borderColor:'#888'},save:{backgroundColor:'#df1732',padding:15,borderRadius:12,alignItems:'center'}});
