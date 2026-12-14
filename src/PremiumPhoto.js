import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TouchableOpacity,StyleSheet} from 'react-native';
import * as cloud from './cloud';
import PhotoComparison from './PhotoComparison';
import {labelStagingCopy} from './photo-staging-export';
import stagingStyles from '../lib/photo-staging-styles.json';
import stagingRooms from '../lib/photo-staging-rooms.json';

const BASE='https://ujdddpoxzckebuxwhiak.supabase.co',KEY='sb_publishable_DHkTZHUcaNZ6f1qSrFccZQ_67yC6Jai';
const selectStyle={width:'100%',padding:11,borderRadius:9,border:'1px solid #575762',background:'#303038',color:'#fff',fontSize:16};
const modes={quality:'Mejorar calidad',order:'Ordenar estancia',clean:'Limpieza visual',commercial:'Preparar foto comercial'};

export default function PremiumPhoto({session,asset,originalUrl,onSaved,onBusy,staging=false}){
 const [access,setAccess]=useState(null),[mode,setMode]=useState('commercial'),[intensity,setIntensity]=useState('conservative'),[stagingStyle,setStagingStyle]=useState(''),[roomType,setRoomType]=useState(''),[result,setResult]=useState(null),[review,setReview]=useState(false),[busy,setBusy]=useState(false),[msg,setMsg]=useState('');
 const urlRef=useRef(null),lock=useRef(false),alive=useRef(true),token=session.access_token,uid=session.user.id;
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 useEffect(()=>{
   alive.current=true;
   fetch('/api/photo-ai',{method:'POST',headers,body:JSON.stringify({action:'status'})})
     .then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error);if(alive.current)setAccess(j)})
     .catch(e=>{if(alive.current)setMsg(e.message)});
   return()=>{alive.current=false;if(urlRef.current)URL.revokeObjectURL(urlRef.current)};
 },[uid,token]);
 function clear(){if(urlRef.current)URL.revokeObjectURL(urlRef.current);urlRef.current=null;setResult(null);setReview(false)}
 async function generate(){
   if(lock.current||!access?.enabled||!access.configured||(staging&&(!stagingStyle||!roomType)))return;
   lock.current=true;setBusy(true);onBusy?.(true);clear();setMsg(staging?'Creando el staging virtual…':'Editando fotografía con IA…');
   try{
     const options=staging?{mode:'staging',stagingStyle,roomType}:{mode,intensity};
     const r=await fetch('/api/photo-ai',{method:'POST',headers,body:JSON.stringify({assetId:asset.id,...options})});
     if(!r.ok){const j=await r.json();throw Error(j.error||'No se pudo editar')}
     const raw=await r.blob();
     if(!raw.size||!raw.type.startsWith('image/'))throw Error('Respuesta de imagen inválida');
     const blob=staging?await labelStagingCopy(raw):raw;
     if(!alive.current)return;
     const url=URL.createObjectURL(blob);urlRef.current=url;
     setResult({url,blob,...options});
     setMsg(staging?'Desliza la cortinilla. Comprueba que solo se hayan añadido muebles y decoración y que no se oculten defectos.':'Desliza la cortinilla. Rechaza cualquier cambio que altere la realidad del inmueble.');
   }catch(e){if(alive.current)setMsg(e.message)}
   finally{lock.current=false;if(alive.current){setBusy(false);onBusy?.(false)}}
 }
 async function save(){
   if(lock.current||!review||!result)return;
   lock.current=true;setBusy(true);onBusy?.(true);
   let path,registered=false;
   try{
     const isStaging=result.mode==='staging';
     const name=isStaging?'Staging virtual · '+stagingStyles[result.stagingStyle].label:'IA Premium · '+modes[result.mode];
     path=uid+'/'+asset.property_id+'/'+(isStaging?'ai-staging-':'ai-premium-')+crypto.randomUUID()+'.jpg';
     const r=await fetch(BASE+'/storage/v1/object/property-media/'+path,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+token,'Content-Type':'image/jpeg'},body:result.blob});
     if(!r.ok)throw Error('No se pudo guardar la copia');
     const rows=await cloud.request('/rest/v1/property_assets',token,'POST',{user_id:uid,property_id:asset.property_id,kind:'photo',path,name,mime:'image/jpeg',edit_type:'ai_premium',original_asset_id:asset.id,edit_mode:result.mode,edit_intensity:result.intensity||'conservative',reviewed_at:new Date().toISOString()},{Prefer:'return=representation'});
     if(rows.length!==1)throw Error('No se confirmó la copia');
     registered=true;clear();setMsg('Copia guardada en cartera. Original intacto.');await onSaved?.(isStaging);
   }catch(e){
     if(path&&!registered){try{
       const rows=await cloud.request('/rest/v1/property_assets?path=eq.'+encodeURIComponent(path),token);
       if(!rows.length)await fetch(BASE+'/storage/v1/object/property-media',{method:'DELETE',headers:{apikey:KEY,...headers},body:JSON.stringify({prefixes:[path]})});
     }catch{}}
     setMsg(e.message);
   }finally{lock.current=false;setBusy(false);onBusy?.(false)}
 }
 const btn=(t,fn,{active=false,disabled=false,selected}={})=><TouchableOpacity accessibilityRole="button" accessibilityState={selected===undefined?undefined:{selected}} disabled={busy||disabled} onPress={fn} style={[s.button,active&&s.active,(busy||disabled)&&{opacity:.5}]}><Text style={s.label}>{t}</Text></TouchableOpacity>;
 return <View style={s.panel}>
   <Text style={s.heading}>{staging?'Staging virtual · PREMIUM':'Photo Studio AI · PREMIUM'}</Text>
   <Text style={s.label}>{staging?'Simula cómo se vería la estancia amueblada. Los muebles añadidos no forman parte del inmueble.':'Orden y calidad fotográfica sin cambiar estructura, mobiliario, decoración ni desperfectos visibles. Revisa siempre el resultado.'}</Text>
   {access===null?<Text style={s.label}>Comprobando acceso…</Text>:!access.enabled?<Text style={s.label}>Disponible exclusivamente con el plan Premium. El editor manual sigue disponible.</Text>:!access.configured?<Text style={s.label}>Servicio IA pendiente de configuración.</Text>:<>
     <Text style={s.label}>Límite diario: {access.dailyLimit} solicitudes</Text>
     {staging?<View style={{gap:7}}>
       <Text nativeID="staging-style-label" style={s.label}>Estilo decorativo</Text>
       <select aria-labelledby="staging-style-label" value={stagingStyle} disabled={busy} onChange={event=>{setStagingStyle(event.target.value);clear();setMsg('')}} style={selectStyle}>
         <option value="" disabled>Seleccionar estilo</option>
         {Object.entries(stagingStyles).map(([key,option])=><option key={key} value={key}>{option.label}</option>)}
       </select>
       {!!stagingStyle&&<Text style={s.label}>{stagingStyles[stagingStyle].description}</Text>}
       <Text nativeID="staging-room-label" style={s.label}>Tipo de estancia</Text>
       <select aria-labelledby="staging-room-label" value={roomType} disabled={busy} onChange={event=>{setRoomType(event.target.value);clear();setMsg('')}} style={selectStyle}>
         <option value="" disabled>Seleccionar estancia</option>
         {stagingRooms.map(group=><optgroup key={group.label} label={group.label}>
           {group.rooms.map(room=><option key={room.id} value={room.id}>{room.label}</option>)}
         </optgroup>)}
       </select>
       <Text style={s.label}>La copia se identifica como «Staging virtual con IA». No sustituye al original.</Text>
     </View>:<>
       <View style={s.row}>{Object.entries(modes).map(([k,v])=><View key={k}>{btn(v,()=>{setMode(k);clear()},{active:mode===k,selected:mode===k})}</View>)}</View>
       <View style={s.row}>{[['conservative','Conservador'],['intensive','Intensivo']].map(([k,v])=><View key={k}>{btn(v,()=>{setIntensity(k);clear()},{active:intensity===k,selected:intensity===k})}</View>)}</View>
       <Text style={s.label}>🔒 Mantener estructura, muebles y desperfectos (siempre activo)</Text>
     </>}
     {btn(busy?'Procesando…':staging?'Editar':'Editar con IA Premium',generate,{active:true,disabled:staging&&(!stagingStyle||!roomType)})}
     {result&&<>
       <Text style={s.heading}>Antes y después</Text>
       <PhotoComparison key={result.url} before={originalUrl} after={result.url} afterLabel={staging?'Después · Staging':'Después'} disabled={busy}/>
       {btn((review?'✓ ':'')+(staging?'Confirmo que la simulación respeta el inmueble y no oculta defectos':'He comparado ambas imágenes y confirmado que no oculta defectos ni altera el inmueble'),()=>setReview(v=>!v),{active:review,selected:review})}
       {btn(staging?'Guardar copia de staging en cartera':'Guardar copia Premium en cartera',save,{active:true,disabled:!review})}
       {btn('Descartar resultado',()=>{clear();setMsg('Resultado descartado. Original intacto.')})}
     </>}
   </>}
   {!!msg&&<Text accessibilityLiveRegion="polite" style={s.label}>{msg}</Text>}
 </View>;
}
const s=StyleSheet.create({panel:{padding:12,backgroundColor:'#17171d',borderRadius:12,borderWidth:1,borderColor:'#49404a',gap:10},heading:{color:'#fff',fontSize:17,fontWeight:'800'},label:{color:'#eee',fontSize:14},row:{flexDirection:'row',flexWrap:'wrap',gap:8},button:{padding:11,backgroundColor:'#303038',borderRadius:9},active:{backgroundColor:'#df1732'}});
