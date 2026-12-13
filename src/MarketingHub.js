import React,{useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import MarketingStudio from './MarketingStudio';
import CreativeCopy from './CreativeCopy';
import VideoStudio from './VideoStudio';
import CanvaLibrary from './CanvaLibrary';
const areas=[
 ['properties','Inmuebles','Piezas y textos a partir de la cartera.'],
 ['flyers','Flyers','Venta, alquiler y captación de propietarios.'],
 ['personal','Marca personal','Diseños propios y contenido profesional.'],
 ['scripts','Guiones y textos','Reels, TikTok, Shorts, LinkedIn y publicaciones.'],
 ['video','Vídeo','Monta clips con fotos reales e identidad profesional.'],
 ['canva','Canva','Enlaces a diseños, plantillas y vídeos de tu cuenta.'],
 ['meta','Anuncios Meta','Prepara una propuesta sin publicarla ni gastar.'],
 ['events','Open House','Invitaciones, checklist y creatividades del evento.'],
 ['library','Biblioteca','Recupera y reutiliza material guardado.']
];
const studios={properties:'Inmuebles',flyers:'Flyers inmobiliarios',personal:'Marca personal',meta:'Anuncios Meta',events:'Eventos / Open House',library:'Biblioteca'};
export default function MarketingHub({session,properties=[],initialArea='properties',initialProperty=null}){
 const [active,setActive]=useState(areas.some(([k])=>k===initialArea)?initialArea:'properties');
 const info=areas.find(([k])=>k===active);
 return <View style={s.wrap}>
 <Text style={s.heading}>Estudio de marketing</Text>
 <Text style={s.info}>Crea, revisa y guarda con tu propia marca. No se publica nada automáticamente desde este estudio.</Text>
 <View accessibilityLabel="Herramientas de marketing" style={s.row}>{areas.map(([id,n])=><Pressable key={id} accessibilityRole="button" accessibilityState={{selected:active===id}} onPress={()=>setActive(id)} style={[s.button,active===id&&s.active]}><Text style={s.text}>{n}</Text></Pressable>)}</View>
 <Text style={s.info}>{info?.[2]}</Text>
 {studios[active]&&<MarketingStudio key={'studio-'+active} session={session} properties={properties} initialCategory={studios[active]} initialProperty={initialProperty} showCanva={false}/>}
 {active==='video'&&<VideoStudio session={session} properties={properties} initialProperty={initialProperty}/>}
 {active==='canva'&&<CanvaLibrary key={session.user.id} session={session} standalone propertyId={initialProperty}/>}
 {(active==='scripts'||active==='events'||active==='personal')&&<CreativeCopy key={'copy-'+active} session={session} properties={properties} initialProperty={initialProperty} initialMode={active==='events'?'event':active==='personal'?'personal':'property'}/>}
 </View>;
}
const s=StyleSheet.create({wrap:{gap:10},row:{flexDirection:'row',flexWrap:'wrap',gap:7},heading:{color:'#fff',fontWeight:'900',fontSize:23},text:{color:'#fff',fontWeight:'700'},info:{color:'#b8b8c2',lineHeight:20},button:{paddingHorizontal:12,paddingVertical:10,backgroundColor:'#26262f',borderRadius:9,borderColor:'#393944',borderWidth:1},active:{backgroundColor:'#cf1539',borderColor:'#cf1539'}});
