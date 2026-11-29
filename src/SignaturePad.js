import React,{useState,useRef} from 'react';
import {View,Text,TouchableOpacity,StyleSheet,PanResponder} from 'react-native';
export default function SignaturePad({value,onChange,onDrawing}){
 const size=useRef({width:1,height:1}),strokes=useRef(value||[]),[current,setCurrent]=useState(value||[]);
 const draw=useRef(null); const callbacks=useRef({onChange,onDrawing});callbacks.current={onChange,onDrawing};
 const point=e=>{const {locationX:x,locationY:y}=e.nativeEvent;return [Math.max(0,Math.min(1,x/size.current.width)),Math.max(0,Math.min(1,y/size.current.height))]};
 const responder=useRef(PanResponder.create({onStartShouldSetPanResponder:()=>true,onMoveShouldSetPanResponder:()=>true,onPanResponderGrant:e=>{callbacks.current.onDrawing?.(true);draw.current=[point(e)];setCurrent([...strokes.current,draw.current])},onPanResponderMove:e=>{if(!draw.current||draw.current.length>=500)return;draw.current=[...draw.current,point(e)];setCurrent([...strokes.current,draw.current])},onPanResponderRelease:()=>finish(),onPanResponderTerminate:()=>finish(),onPanResponderTerminationRequest:()=>false})).current;
 function finish(){if(draw.current){strokes.current=[...strokes.current,draw.current].slice(-30);draw.current=null;setCurrent(strokes.current);callbacks.current.onChange(strokes.current)}callbacks.current.onDrawing?.(false)}
 const [layout,setLayout]=useState({width:1,height:1});
 function clear(){strokes.current=[];draw.current=null;setCurrent([]);onChange([])}
 return <View style={{gap:8}}><View accessibilityLabel="Área de firma manuscrita" onLayout={e=>{size.current=e.nativeEvent.layout;setLayout(size.current)}} {...responder.panHandlers} style={[s.pad,{touchAction:'none'}]}>
 <View pointerEvents="none" style={StyleSheet.absoluteFill}>{current.map((stroke,i)=>stroke.map((p,j)=>{const x=p[0]*layout.width,y=p[1]*layout.height;if(j===0)return <View key={i+'-'+j} style={{position:'absolute',left:x-1.5,top:y-1.5,width:3,height:3,borderRadius:2,backgroundColor:'#151515'}}/>;const q=stroke[j-1],dx=x-q[0]*layout.width,dy=y-q[1]*layout.height,l=Math.sqrt(dx*dx+dy*dy);return <View key={i+'-'+j} style={{position:'absolute',left:(x+q[0]*layout.width-l)/2,top:(y+q[1]*layout.height)/2-1.5,width:l+1,height:3,backgroundColor:'#151515',borderRadius:2,transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}}/>}))}</View>
 </View><TouchableOpacity accessibilityRole="button" onPress={clear} style={s.btn}><Text style={{color:'#fff'}}>Borrar firma</Text></TouchableOpacity><Text style={{color:'#a1a1aa',fontSize:12}}>Firma gráfica para materiales comerciales; no es una firma electrónica certificada.</Text></View>
}
const s=StyleSheet.create({pad:{height:150,backgroundColor:'#fff',borderRadius:10,overflow:'hidden'},btn:{padding:10,backgroundColor:'#303038',borderRadius:10,alignSelf:'flex-start'}});
