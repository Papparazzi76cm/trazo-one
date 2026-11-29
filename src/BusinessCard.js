import React from 'react';
import {View,Text,Image,StyleSheet} from 'react-native';
const hex=(v,f)=>/^#[0-9a-f]{6}$/i.test(v||'')?v:f;
function ink(c){const rgb=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>.179?'#101013':'#FFFFFF'}
export default function BusinessCard({profile,photo,logo}){
 const primary=hex(profile.brand_color,'#DF1732'),secondary=hex(profile.brand_secondary,'#151515'),tertiary=hex(profile.brand_tertiary,'#FFFFFF'),fg=ink(secondary);
 const contacts=[['TEL',profile.phone],['EMAIL',profile.business_email],['WEB',profile.website]].filter(([,v])=>v&&v.trim());
 return <View accessibilityLabel="Tarjeta de presentación profesional" style={s.outer}>
 <View style={[s.card,{backgroundColor:secondary}]}>
 <View style={{height:7,backgroundColor:primary}}/>
 <View style={s.content}>
 <View style={s.top}>{logo?<Image accessibilityLabel="Logotipo corporativo" source={{uri:logo}} resizeMode="contain" style={[s.logo,{backgroundColor:tertiary}]}/>:<Text style={[s.brand,{color:fg}]}>{profile.brand_name||'Marca profesional'}</Text>}<Text style={[s.kicker,{color:fg}]}>REAL ESTATE</Text></View>
 <View style={s.person}>{photo?<Image accessibilityLabel="Fotografía profesional" source={{uri:photo}} style={[s.photo,{borderColor:primary}]}/>:<View style={[s.photo,{borderColor:primary,backgroundColor:tertiary,alignItems:'center',justifyContent:'center'}]}><Text style={{color:ink(tertiary),fontSize:24,fontWeight:'700'}}>{(profile.display_name||'A').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase()}</Text></View>}
 <View style={{flex:1,minWidth:0,gap:5}}><Text style={[s.name,{color:fg}]}>{profile.display_name||'Tu nombre profesional'}</Text><Text style={[s.role,{color:fg}]}>{profile.job_title||'Asesor inmobiliario'}</Text>{!!profile.brand_name&&<Text style={{color:fg,fontSize:12}}>{profile.brand_name}</Text>}</View></View>
 <View style={{height:2,backgroundColor:primary,width:52}}/>
 {contacts.map(([label,v])=><View key={label} style={s.contact}><Text style={[s.key,{color:fg}]}>{label}</Text><Text selectable style={[s.value,{color:fg}]}>{v}</Text></View>)}
 </View>
 <View style={{flexDirection:'row',height:6}}>{[primary,tertiary,profile.brand_aux1,profile.brand_aux2].filter(v=>/^#[0-9a-f]{6}$/i.test(v||'')).map((v,i)=><View key={i} style={{flex:1,backgroundColor:v}}/>)}</View>
 </View><Text style={s.hint}>Vista previa actualizada con tus datos. El correo de acceso no se incluye automáticamente.</Text></View>
}
const s=StyleSheet.create({outer:{gap:8},card:{borderRadius:18,overflow:'hidden',borderWidth:1,borderColor:'#555'},content:{padding:20,gap:14},top:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},logo:{width:112,height:54,borderRadius:6},brand:{fontSize:14,fontWeight:'800',flex:1},kicker:{fontSize:9,letterSpacing:1.5,fontWeight:'700'},person:{flexDirection:'row',alignItems:'center',gap:13},photo:{width:78,height:78,borderRadius:39,borderWidth:2},name:{fontSize:23,fontWeight:'800',lineHeight:27},role:{fontSize:14},contact:{flexDirection:'row',alignItems:'flex-start',gap:9},key:{width:49,fontWeight:'700',fontSize:10,letterSpacing:.8,paddingTop:3},value:{fontSize:13,flex:1},hint:{fontSize:12,color:'#a1a1aa',lineHeight:17}});
