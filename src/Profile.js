import React,{useState,useEffect} from 'react';
import {View,Text,TextInput,TouchableOpacity,StyleSheet,Image,Platform} from 'react-native';
import SmartInput from './SmartInput';
import SignaturePad from './SignaturePad';
import BusinessCard from './BusinessCard';
import ECardPanel from './ECardPanel';
import BrandCenter from './BrandCenter';
import VisitBookingSettings from './VisitBookingSettings';
import * as ImagePicker from 'expo-image-picker';
import * as cloud from './cloud';
const empty={display_name:'',brand_name:'',brand_color:'#DF1732',brand_secondary:'#151515',brand_tertiary:'#FFFFFF',brand_aux1:null,brand_aux2:null,phone:'',job_title:'',business_email:'',website:'',signature_text:'',photo_path:null,logo_path:null,signature_strokes:[]};
const colors=[['Rojo','#DF1732'],['Azul','#2459A6'],['Verde','#12805C'],['Negro','#151515'],['Dorado','#BA914E'],['Violeta','#7652AA'],['Blanco','#FFFFFF'],['Gris','#808080']];
export default function Profile({session}){
 const [profile,setProfile]=useState(empty),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[message,setMessage]=useState('');
 const [retry,setRetry]=useState(0),[assets,setAssets]=useState({}),[urls,setUrls]=useState({});
 useEffect(()=>{let alive=true;Promise.all(['photo','logo'].map(async k=>[k,await cloud.brandImageUrl(session,profile[k+'_path'])])).then(v=>{if(alive)setUrls(Object.fromEntries(v))}).catch(e=>{if(alive)setMessage('No se pudo recuperar una imagen: '+e.message)});return()=>{alive=false}},[profile.photo_path,profile.logo_path,session.access_token]);
 async function choose(kind,camera=false){try{if(camera&&Platform.OS!=='web'){const p=await ImagePicker.requestCameraPermissionsAsync();if(!p.granted)throw Error('Permiso de cámara necesario')}const options={mediaTypes:['images'],allowsEditing:kind==='photo',aspect:[1,1],quality:1};const result=await (camera?ImagePicker.launchCameraAsync(options):ImagePicker.launchImageLibraryAsync(options));if(!result.canceled)setAssets(a=>({...a,[kind]:result.assets[0]}))}catch(e){setMessage(e.message)}}
 useEffect(()=>{let alive=true;setLoading(true);setMessage('');cloud.getProfile(session).then(row=>{if(alive){setProfile({...empty,...Object.fromEntries(Object.entries(row||{}).filter(([k,v])=>v!=null))});setLoading(false)}}).catch(e=>{if(alive)setMessage(e.message)});return()=>{alive=false}},[session.user.id,retry]);
 const change=key=>value=>setProfile(p=>({...p,[key]:value}));
 async function save(){if(saving||loading)return;setSaving(true);setMessage('');try{const next={...profile};for(const k of ['photo','logo']){if(assets[k])next[k+'_path']=await cloud.uploadBrandImage(session,k,assets[k]);}const row=await cloud.saveProfile(session,next);setAssets({});setProfile(p=>({...p,...row}));setProfile(p=>({...p,...Object.fromEntries(['brand_color','brand_secondary','brand_tertiary','brand_aux1','brand_aux2'].map(k=>[k,row[k]]))}));setMessage('Perfil guardado correctamente.')}catch(e){setMessage(e.message)}finally{setSaving(false)}}
 if(loading)return <View style={s.card}><Text style={s.label}>{message||'Cargando perfil…'}</Text>{!!message&&<TouchableOpacity onPress={()=>setRetry(v=>v+1)}><Text style={s.label}>Reintentar</Text></TouchableOpacity>}</View>;
 return <View style={s.card}>
 <Text style={s.heading}>Mi tarjeta de presentación</Text>
 <BusinessCard profile={profile} photo={assets.photo?.uri||urls.photo} logo={assets.logo?.uri||urls.logo}/>
 <ECardPanel session={session} profile={profile}/>
 <Text style={s.label}>Nombre profesional</Text><SmartInput session={session} placeholder="Nombre y apellidos" value={profile.display_name} onChangeText={change('display_name')}/>
 <Text style={s.label}>Marca o inmobiliaria</Text><SmartInput session={session} placeholder="Marca comercial" value={profile.brand_name} onChangeText={change('brand_name')} options={['Agente independiente','RE/MAX','Century 21','Keller Williams']}/>
 <Text style={s.label}>Teléfono comercial</Text><SmartInput session={session} placeholder="+595..." value={profile.phone} onChangeText={change('phone')}/>
 <Text style={s.label}>Correo de acceso</Text><Text style={s.heading}>{session.user.email}</Text>
 <Text style={s.heading}>Identidad visual</Text>
 { [['photo','Fotografía profesional'],['logo','Logotipo corporativo']].map(([k,label])=><View key={k} style={{gap:8}}><Text style={s.label}>{label}</Text>{(assets[k]?.uri||urls[k])?<Image source={{uri:assets[k]?.uri||urls[k]}} resizeMode={k==='logo'?'contain':'cover'} style={{width:k==='logo'?'100%':130,height:130,backgroundColor:'#303038',borderRadius:12}}/>:<Text style={s.label}>Sin imagen</Text>}<View style={s.wrap}><TouchableOpacity disabled={saving} style={s.swatch} onPress={()=>choose(k)}><Text style={s.label}>Elegir de galería</Text></TouchableOpacity>{k==='photo'&&<TouchableOpacity disabled={saving} style={s.swatch} onPress={()=>choose(k,true)}><Text style={s.label}>Cámara</Text></TouchableOpacity>}<TouchableOpacity disabled={saving} style={s.swatch} onPress={()=>{setAssets(a=>({...a,[k]:null}));setUrls(u=>({...u,[k]:null}));change(k+'_path')(null)}}><Text style={s.label}>Quitar</Text></TouchableOpacity></View></View>)}
 <Text style={s.label}>Cargo profesional</Text><SmartInput session={session} value={profile.job_title} onChangeText={change('job_title')} placeholder="Cargo" options={['Asesor inmobiliario','Agente inmobiliario','Broker','Consultor inmobiliario']}/>
 <Text style={s.label}>Correo comercial</Text><SmartInput session={session} value={profile.business_email} onChangeText={change('business_email')} placeholder="Correo comercial"/>
 <Text style={s.label}>Página web</Text><SmartInput session={session} value={profile.website} onChangeText={change('website')} placeholder="https://..."/>
 <Text style={s.heading}>Firma comercial</Text><SmartInput session={session} value={profile.signature_text} onChangeText={change('signature_text')} placeholder="Texto de firma" multiline/>
 <Text style={s.label}>Firma gráfica manuscrita</Text><SignaturePad value={profile.signature_strokes} onChange={change('signature_strokes')}/>
 <VisitBookingSettings session={session}/>
 <BrandCenter session={session} profile={profile} onPalette={colors=>setProfile(p=>({...p,...colors}))}/>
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
