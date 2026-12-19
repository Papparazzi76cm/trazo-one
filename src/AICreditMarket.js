import React,{useState} from 'react';
import {StyleSheet,Text,TouchableOpacity,View} from 'react-native';
import {DEFAULT_VIDEO_RESOLUTION,formatPYG,imagePacks,MONTHLY_PLAN_PYG,quoteImages,quoteVideo,videoPacks} from '../lib/ai-credit-catalog.cjs';

const s=StyleSheet.create({
 card:{backgroundColor:'#1b1b20',borderRadius:16,padding:16,gap:12},
 title:{fontSize:20,fontWeight:'800',color:'#fff'},price:{fontSize:24,fontWeight:'800',color:'#fff'},
 label:{color:'#ececf1',fontSize:14,lineHeight:21},hint:{color:'#bbbcc5',fontSize:13,lineHeight:19},
 eyebrow:{color:'#ffa9b3',fontSize:12,fontWeight:'800',letterSpacing:1.2},
 row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8},
 option:{backgroundColor:'#303038',minHeight:44,borderRadius:10,paddingHorizontal:12,paddingVertical:9,justifyContent:'center',borderWidth:1,borderColor:'#414149'},
 selected:{borderColor:'#fa4560',backgroundColor:'#4a202c'},off:{opacity:.48},
 tab:{flexGrow:1,alignItems:'center'},result:{backgroundColor:'#121216',borderRadius:10,padding:14,gap:5},
});
function Pick({label,active,disabled=false,action,tab=false}){
 return <TouchableOpacity accessibilityRole="button" accessibilityState={{selected:active,disabled}} aria-pressed={active} disabled={disabled} onPress={action} style={[s.option,tab&&s.tab,active&&s.selected,disabled&&s.off]}><Text style={s.label}>{label}</Text></TouchableOpacity>;
}
export default function AICreditMarket(){
 const [category,setCategory]=useState('Imagen'),[images,setImages]=useState(25),[pack,setPack]=useState(300);
 const [resolution,setResolution]=useState(DEFAULT_VIDEO_RESOLUTION),[seconds,setSeconds]=useState(30);
 const image=quoteImages(images), video=quoteVideo(seconds,resolution);
 const selected=videoPacks.find(x=>x.credits===pack);
 return <View style={s.card}>
  <Text style={s.eyebrow}>VISTA PREVIA · SIN PAGOS</Text>
  <Text accessibilityRole="header" style={s.title}>Créditos de Estudio IA</Text>
  <Text style={s.label}>Paquetes de pago único, sin caducidad. No cambian tu plan de ONE de {formatPYG(MONTHLY_PLAN_PYG)} al mes.</Text>
  <View style={s.row}>{['Imagen','Vídeo'].map(t=><Pick key={t} tab label={t} active={category===t} action={()=>setCategory(t)}/>)}</View>
  {category==='Imagen'?<>
   <Text style={s.hint}>Un crédito por edición estándar con IA, incluido staging. Elige de 25 a 500, en pasos de 25.</Text>
   <View style={s.row}>{imagePacks.map(x=><Pick key={x.images} label={String(x.images)} active={images===x.images} action={()=>setImages(x.images)}/>)}</View>
   <View style={s.row}>
    <Pick label="Restar 25" disabled={images===25} action={()=>setImages(n=>Math.max(25,n-25))}/>
    <Text style={s.label}>{images} ediciones</Text>
    <Pick label="Añadir 25" disabled={images===500} action={()=>setImages(n=>Math.min(500,n+25))}/>
   </View>
   <View style={s.result} accessibilityLiveRegion="polite">
    <Text style={s.price}>{formatPYG(image.pricePYG)}</Text>
    <Text style={s.hint}>{formatPYG(Math.round(image.pricePYG/images))} por edición · precio final propuesto</Text>
   </View>
  </>:<>
   <Text style={s.hint}>Anima fotos de inmuebles con Wan 3.0. Hasta 30 segundos por vídeo. Por defecto: 1080p, 10 créditos por segundo. En 720p, 5 créditos por segundo.</Text>
   <View style={s.row}>{videoPacks.map(x=><Pick key={x.credits} label={x.credits+' créditos'} active={x.credits===pack} action={()=>setPack(x.credits)}/>)}</View>
   <View style={s.result}><Text style={s.price}>{formatPYG(selected.pricePYG)}</Text><Text style={s.hint}>{selected.credits} créditos · equivalen a {selected.credits/10} segundos acumulados en 1080p</Text></View>
   <Text accessibilityRole="header" style={s.title}>Calcula tu vídeo</Text>
   <View style={s.row}>{['1080p','720p'].map(x=><Pick key={x} label={x} tab active={x===resolution} action={()=>setResolution(x)}/>)}</View>
   <View style={s.row}>{[5,10,15,20,30].map(x=><Pick key={x} label={x+' s'} active={x===seconds} action={()=>setSeconds(x)}/>)}</View>
   <View style={s.row}>
    <Pick label="Restar 1 segundo" disabled={seconds===4} action={()=>setSeconds(n=>Math.max(4,n-1))}/>
    <Text style={s.label}>{seconds} s</Text>
    <Pick label="Añadir 1 segundo" disabled={seconds===30} action={()=>setSeconds(n=>Math.min(30,n+1))}/>
   </View>
   <Text style={s.label} accessibilityLiveRegion="polite">Este vídeo usaría {video.credits} créditos.{video.credits>pack?' El paquete seleccionado no alcanza.':''}</Text>
  </>}
  <Text style={s.hint}>Catálogo de revisión. No se pueden hacer compras ni se descuenta saldo desde esta pantalla.</Text>
 </View>;
}
