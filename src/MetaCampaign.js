import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TouchableOpacity,StyleSheet,Platform,Linking,Share,Image} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SmartInput from './SmartInput';
import * as cloud from './cloud';
import {validCanva} from './marketing/canvaLinks.mjs';
import {buildCampaignDraft,proposedBudget} from './marketing/metaPlan.mjs';
const goals=['Generar consultas','Solicitar visitas','Captación de propietarios'];
const defaultPlan={name:'',goal:goals[0],tone:'Profesional',destination:'Formulario',notes:'',budget:'',budgetType:'daily',currency:'PYG',days:'7',starts:'',ends:'',region:'',platform:'Facebook e Instagram',price:true,asset:''};
const money=(n,c)=>n==null?'Sin definir':new Intl.NumberFormat('es-PY',{style:'currency',currency:c}).format(n);
export default function MetaCampaign({session,property,creatives=[],onSaved=()=>{}}){
 const [plan,setPlan]=useState({...defaultPlan}),[variants,setVariants]=useState([]),[index,setIndex]=useState(0),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[preview,setPreview]=useState('');
 const lock=useRef(false),draftKey='trazo:meta-plan:v2:'+session.user.id+':'+(property?.id??'standalone');
 const btn=(t,fn,active=false)=><TouchableOpacity disabled={busy} onPress={fn} accessibilityRole="button" style={[s.button,active&&s.active]}><Text style={s.label}>{t}</Text></TouchableOpacity>;
 const change=(k,v)=>setPlan(p=>({...p,[k]:v}));
 const chips=(items,current,fn)=><View style={s.row}>{items.map(k=><View key={k}>{btn(k,()=>fn(k),current===k)}</View>)}</View>;
 const chosen=variants[index],selected=creatives.find(r=>r.id===plan.asset);
 const imagePath=selected?.paths?.find(p=>typeof p==='string'&&p.startsWith(session.user.id+'/'));
 useEffect(()=>{
  let active=true;setPreview('');
  if(imagePath)cloud.request('/storage/v1/object/sign/marketing-media/'+imagePath,session.access_token,'POST',{expiresIn:600}).then(v=>{
   if(!active||!v.signedURL?.startsWith('/object/sign/marketing-media/'))return;
   const dest=cloud.backendUrl('/storage/v1'+v.signedURL);
   setPreview(dest.startsWith('/')&&Platform.OS==='web'?window.location.origin+dest:dest);
  }).catch(()=>{});
  return()=>{active=false};
 },[imagePath,session.access_token]);

 function edits(){return {...plan,variants,index};}
 useEffect(()=>{let alive=true;setPlan({...defaultPlan});setVariants([]);setIndex(0);setMsg('');
  AsyncStorage.getItem(draftKey).then(raw=>{if(alive&&raw){const saved=JSON.parse(raw);setPlan({...defaultPlan,...Object.fromEntries(Object.keys(defaultPlan).map(k=>[k,saved[k]??defaultPlan[k]]))});setVariants(Array.isArray(saved.variants)?saved.variants.slice(0,3):[]);setIndex(Number.isInteger(saved.index)?Math.min(2,Math.max(0,saved.index)):0);}}).catch(()=>{});
  return()=>{alive=false};
 },[draftKey]);
 function edit(k,v){setVariants(old=>old.map((a,i)=>i===index?{...a,[k]:v}:a));}
 async function run(fn){if(lock.current)return;lock.current=true;setBusy(true);setMsg('');try{await fn();}catch(e){setMsg(e.message||'No se pudo completar.');}finally{lock.current=false;setBusy(false);}}
 async function generate(){await run(async()=>{
  if(!property&&plan.goal!=='Captación de propietarios')throw Error('Selecciona un inmueble o el objetivo de captación.');
  const profile=await cloud.getProfile(session).catch(()=>null),p=property||{},fields=['title','operation','property_type','area','city','built_area','land_area','bedrooms','bathrooms','parking','features'];
  if(plan.price)fields.push('price','currency');
  const brief={property:Object.fromEntries(fields.map(k=>[k,p[k]])),show_price:plan.price,goal:plan.goal,tone:plan.tone,destination:plan.destination,notes:plan.notes,brand:profile?.brand_name,agent:profile?.display_name};
  if(Platform.OS==='web'){
   try{
    const r=await fetch('/api/marketing-copy',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({brief}),signal:AbortSignal.timeout(22000)});
    const j=await r.json();if(!r.ok||!Array.isArray(j.variants)||!j.variants.length)throw Error('IA no disponible');
    setVariants(j.variants.slice(0,3));setIndex(0);setMsg('Variantes de IA listas. Revisa los datos antes de publicar.');return;
   }catch{}
  }
  setVariants(buildCampaignDraft({p,goal:plan.goal,brand:profile?.brand_name,showPrice:plan.price}));setIndex(0);setMsg('Borradores base generados con los datos aportados, sin IA.');
 });}
 let totals=null;try{totals=proposedBudget(plan);}catch{}
 function draftText(){
  if(!chosen)throw Error('Genera primero una variante.');
  const est=proposedBudget(plan);
  return [plan.name.trim()||'Propuesta Meta · Vivienda','Objetivo: '+plan.goal,'Plataforma: '+plan.platform,'Destino: '+plan.destination,'Tono: '+plan.tone,'Audiencia: '+(plan.region||'Ubicación por definir')+' · amplia (revisar ajustes de Vivienda en Meta)',plan.starts?'Fechas: '+plan.starts+' a '+plan.ends:'',`Duración: ${est.days} días · ${plan.budgetType==='daily'?'presupuesto diario':'presupuesto total'}`,'Total orientativo: '+money(est.total,plan.currency)+' · diario estimado: '+money(est.daily,plan.currency),'Creatividad: '+(selected?.title||'Sin seleccionar'),'','Ángulo: '+chosen.angle,'Texto principal: '+chosen.primary,'Titular: '+chosen.headline,'Descripción: '+chosen.description,'CTA: '+chosen.cta,'','Borrador interno; no activa campañas ni realiza cargos.'].filter(Boolean).join('\n');
 }
 async function deliver(t,download=false){
  if(Platform.OS==='web'&&download){
   const u=URL.createObjectURL(new Blob([t],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='propuesta-meta-trazo-one.txt';a.click();setTimeout(()=>URL.revokeObjectURL(u),4000);
  }else if(Platform.OS==='web'&&navigator.clipboard){await navigator.clipboard.writeText(t);setMsg('Texto copiado.');}
  else if(Platform.OS!=='web')await Share.share({title:'Propuesta Meta',message:t});
  else throw Error('Usa el botón Descargar propuesta.');
 }
 async function save(){await run(async()=>{
  const text=draftText(),rows=await cloud.request('/rest/v1/marketing_creatives',session.access_token,'POST',{user_id:session.user.id,property_id:property?.id||null,kind:'post',category:'Anuncios Meta',purpose:plan.goal,title:('Campaña · '+(plan.name.trim()||chosen.headline||plan.goal)).slice(0,300),caption:text.slice(0,12000),paths:[]},{Prefer:'return=representation'});
  if(rows.length!==1)throw Error('No se confirmó el borrador.');
  onSaved(rows[0]);await AsyncStorage.setItem(draftKey,JSON.stringify(edits())).catch(()=>{});setMsg('Resumen guardado en tu Biblioteca; ningún anuncio se ha publicado.');
 });}
 const field=(k,l,m=false)=><View key={k}><Text style={s.label}>{l}</Text><SmartInput session={session} value={plan[k]} onChangeText={v=>change(k,v)} placeholder={l} multiline={m}/></View>;
 return <View style={s.panel}><Text style={s.heading}>Propuesta de anuncios Meta</Text><Text style={s.label}>Prepara el texto, la creatividad y el plan de una campaña inmobiliaria. No se conecta a una cuenta publicitaria ni hace cargos.</Text>
 {field('name','Nombre de la propuesta')}
 <Text style={s.label}>Objetivo</Text>{chips(goals,plan.goal,v=>change('goal',v))}
 <Text style={s.label}>Destino previsto</Text>{chips(['Formulario','Web','Contacto directo'],plan.destination,v=>change('destination',v))}
 <Text style={s.label}>Canales</Text>{chips(['Facebook e Instagram','Facebook','Instagram'],plan.platform,v=>change('platform',v))}
 <Text style={s.label}>Tono</Text>{chips(['Profesional','Emocional','Directo','Premium'],plan.tone,v=>change('tone',v))}
 {btn(plan.price?'✓ Incluir precio':'Precio oculto',()=>change('price',!plan.price),plan.price)}
 {field('notes','Enfoque o dato inmobiliario verificable',true)}
 <Text style={s.heading}>Presupuesto y calendario</Text><View style={s.row}>{btn('Diario',()=>change('budgetType','daily'),plan.budgetType==='daily')}{btn('Total',()=>change('budgetType','total'),plan.budgetType==='total')}</View>
 {field('budget','Importe (opcional)')}{chips(['PYG','USD','EUR'],plan.currency,v=>change('currency',v))}
 <View style={s.row}>{field('starts','Inicio AAAA-MM-DD')}{field('ends','Fin AAAA-MM-DD')}</View>
 {!plan.starts&&!plan.ends&&<><Text style={s.label}>Duración orientativa</Text>{chips(['3','7','14','30'],plan.days,v=>change('days',v))}</>}
 {totals&&<Text style={s.label}>{totals.days} días · Total orientativo: {money(totals.total,plan.currency)} · Diario: {money(totals.daily,plan.currency)}</Text>}
 <Text style={s.heading}>Vivienda · Audiencia amplia</Text>
 {field('region','Zona o ciudad amplia (orientativo)')}<Text style={s.label}>Revisa la categoría y las opciones de vivienda que ofrezca Meta para tu mercado antes de publicar.</Text>
 <Text style={s.label}>Creatividad de la biblioteca (referencia)</Text>
 {btn('Sin creatividad',()=>change('asset',''),!plan.asset)}
 {creatives.filter(r=>(r.paths||[]).length||r.canva_url).slice(0,30).map(r=><View key={r.id}>{btn(r.title,()=>change('asset',r.id),plan.asset===r.id)}</View>)}
 {selected?.canva_url&&btn('Abrir diseño en Canva',()=>run(()=>Linking.openURL(validCanva(selected.canva_url))))}
 <View style={s.row}>{btn('Generar variantes',generate,true)}{btn('Guardar borrador editable en este dispositivo',()=>run(async()=>{await AsyncStorage.setItem(draftKey,JSON.stringify(edits()));setMsg('Borrador editable guardado en este dispositivo.');}))}</View>
 {chosen&&<><View style={s.preview}><Text style={s.heading}>Vista orientativa · {plan.platform}</Text><Text style={s.label}>{chosen.primary}</Text>{!!preview&&<Image accessibilityLabel="Vista de la creatividad elegida" source={{uri:preview}} style={s.image} resizeMode="contain"/>}<Text style={s.heading}>{chosen.headline}</Text><Text style={s.label}>{chosen.description}</Text><Text style={s.label}>{chosen.cta}</Text></View><Text style={s.heading}>Variantes</Text><View style={s.row}>{variants.map((a,i)=><View key={i}>{btn('Variante '+(i+1),()=>setIndex(i),index===i)}</View>)}</View>
 {[['angle','Ángulo'],['primary','Texto principal'],['headline','Titular'],['description','Descripción'],['cta','Llamada a la acción']].map(([k,l])=><View key={k}><Text style={s.label}>{l}</Text><SmartInput session={session} value={chosen[k]} onChangeText={v=>edit(k,v)} multiline={k==='primary'} placeholder={l}/>{btn('Copiar o compartir '+l.toLowerCase(),()=>run(()=>deliver(chosen[k])))}</View>)}
 <View style={s.row}>{btn('Copiar o compartir propuesta',()=>run(()=>deliver(draftText())))}{Platform.OS==='web'&&btn('Descargar TXT',()=>run(()=>deliver(draftText(),true)))}{btn('Guardar resumen en Biblioteca',save,true)}</View></>}
 {!!msg&&<Text accessibilityLiveRegion="polite" style={s.label}>{msg}</Text>}</View>;
}
const s=StyleSheet.create({panel:{backgroundColor:'#15151a',padding:12,borderRadius:12,gap:10},heading:{color:'#fff',fontWeight:'800',fontSize:18},label:{color:'#eee',fontSize:14,lineHeight:20},row:{flexDirection:'row',flexWrap:'wrap',gap:7},button:{padding:10,backgroundColor:'#303038',borderRadius:8,alignSelf:'flex-start'},active:{backgroundColor:'#df1732'},preview:{gap:8,backgroundColor:'#21212a',borderColor:'#3b3b48',borderWidth:1,borderRadius:10,padding:12},image:{height:240,width:'100%',backgroundColor:'#131316'}});
