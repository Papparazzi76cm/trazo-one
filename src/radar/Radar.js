import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,Linking,Platform,ScrollView,Share,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import {marketOptions,markets} from './markets.mjs';
import {cityToday,cleanListing,csvExport,currencies,dedupKey,domain,due,filterRows,followup,listingUrl,normalizeDate,portal,publicationLabel,stages,types} from './model.mjs';
import {addRadar,listRadar,updateRadar} from './store';
const control=(label,fn,{selected=false,primary=false,disabled=false,key=label}={})=><TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{selected,disabled}} onPress={fn} disabled={disabled} style={[s.button,(selected||primary)&&s.primary,disabled&&s.disabled]}><Text style={s.buttonText}>{label}</Text></TouchableOpacity>;
const field=(label,value,onChangeText,options={})=><View key={label} style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} style={[s.input,options.multiline&&s.multiline]} placeholderTextColor="#a1a1aa" value={String(value??'')} onChangeText={onChangeText} {...options}/></View>;
const formatPrice=r=>r.price!=null?r.currency+' '+new Intl.NumberFormat('es',{maximumFractionDigits:2}).format(r.price):'Precio sin confirmar';
const apiUrl=()=>Platform.OS==='web'?'/api/radar-search':'https://one.trazo.digital/api/radar-search';
const defaults={query:'',type:'',portal:'',country:'',stage:'',due:false};
export default function Radar({session,onBack,onTop}){
 const [rows,setRows]=useState([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [view,setView]=useState('list'),[screen,setScreen]=useState('home'),[filters,setFilters]=useState(defaults),[filtersOpen,setFiltersOpen]=useState(false),[limit,setLimit]=useState(40);
 const [search,setSearch]=useState({country:'',city:'',zone:'',type:'Ambos',domains:[]}),[custom,setCustom]=useState(''),[suggestedCustom,setSuggestedCustom]=useState([]),[matches,setMatches]=useState(null),[selected,setSelected]=useState([]),[review,setReview]=useState([]),[directSearch,setDirectSearch]=useState(null),[partial,setPartial]=useState(false);
 const [follow,setFollow]=useState(null),[draft,setDraft]=useState(null),[confirmation,setConfirmation]=useState(false);
 const token=useRef(session);token.current=session;
 const inFlight=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;reload();return()=>{mounted.current=false}},[]);
 const today=cityToday();
 const setFilter=(key,v)=>{setFilters(prev=>({...prev,[key]:v}));setLimit(40);};
 const setSearchField=(key,v)=>{setSearch(prev=>({...prev,[key]:v}));setMatches(null);setSelected([]);setReview([]);setDirectSearch(null);setPartial(false);};
 const visible=useMemo(()=>filterRows(rows,filters,today),[rows,filters,today]);
 const saved=useMemo(()=>new Set(rows.map(r=>dedupKey(r.source_url))),[rows]);
 const resultDomains=useMemo(()=>[...new Set(rows.map(x=>portal(x.source_url)))].sort(),[rows]);
 async function perform(task){
  if(inFlight.current)return;inFlight.current=true;setBusy(true);setNotice('');
  try{await task();}catch(e){if(mounted.current)setNotice(e.message||'No se pudo completar.');}
  finally{inFlight.current=false;if(mounted.current)setBusy(false);}
 }
 function reload(){return perform(async()=>{const r=await listRadar(token.current);if(mounted.current){setRows(r);setLoaded(true);}});}
 function open(url){return Linking.openURL(listingUrl(url)).catch(()=>setNotice('No se pudo abrir el anuncio.'));}
 function show(name){setScreen(name);setNotice('');onTop?.();}
 function chooseCountry(country){setSearch({country,city:'',zone:'',type:search.type,domains:[]});setMatches(null);setSelected([]);setReview([]);setDirectSearch(null);setPartial(false);setCustom('');setSuggestedCustom([]);}
 function togglePortal(d){if(search.domains.length>=5&&!search.domains.includes(d)){setNotice('Puedes seleccionar hasta cinco portales.');return;}setNotice('');setSearchField('domains',search.domains.includes(d)?search.domains.filter(x=>x!==d):[...search.domains,d]);}
 function registerDomain(){try{const d=domain(custom);if(search.domains.length>=5&&!search.domains.includes(d))throw Error('Puedes seleccionar hasta cinco portales.');if(!markets[search.country].sources.some(x=>x[1]===d)&&!suggestedCustom.includes(d))setSuggestedCustom(prev=>[...prev,d]);if(!search.domains.includes(d))setSearchField('domains',[...search.domains,d]);setCustom('');setNotice('');}catch(e){setNotice(e.message);}}
 async function runSearch(){return perform(async()=>{
  setMatches(null);setSelected([]);setReview([]);setDirectSearch(null);setPartial(false);
  const r=await fetch(apiUrl(),{method:'POST',headers:{Authorization:'Bearer '+token.current.access_token,'Content-Type':'application/json'},body:JSON.stringify(search),signal:globalThis.AbortSignal?.timeout?.(85000)});
  const data=await r.json().catch(()=>({}));if(!r.ok||!Array.isArray(data.results))throw Error(data.error||'No se pudo consultar la web. Inténtalo otra vez.');
  if(mounted.current){setMatches(data.results);setReview(Array.isArray(data.review)?data.review:[]);setDirectSearch(data.directSearch||null);setPartial(!!data.partial);setSelected(data.results.filter(x=>!saved.has(dedupKey(x.source_url))).map(x=>x.source_url));}
 });}
 async function saveResults(){return perform(async()=>{
  const results=matches.filter(r=>selected.includes(r.source_url)&&!saved.has(dedupKey(r.source_url)));
  const added=await addRadar(token.current,results);
  if(!mounted.current)return;
  setRows(old=>[...added,...old.filter(r=>!added.some(a=>a.id===r.id))]);setSelected([]);setFilters(defaults);setLimit(40);setView('list');setScreen('home');onTop?.();setNotice(added.length?added.length+' prospectos añadidos.':'Los anuncios ya estaban guardados.');
 });}
 function reviewEntry(row){setDraft({...row,listing_date:''});setConfirmation(false);show('manual');}
 function newEntry(){setDraft({source_url:'',title:'',country:search.country,city:search.city,neighborhood:'',property_type:'Casa',price:'',currency:markets[search.country]?.currency||'USD',bedrooms:'',bathrooms:'',area:'',listing_date:''});setConfirmation(false);show('manual');}
 function openFollow(r){setFollow({row:r,stage:r.stage,followup_date:r.followup_date||'',next_action:r.next_action,notes:r.notes,event:''});show('follow');}
 function setDraftField(k,v){setDraft(p=>({...p,[k]:v}));}
 function setFollowField(k,v){setFollow(p=>({...p,[k]:v}));}
 async function saveFollow(){return perform(async()=>{
  const next=await updateRadar(token.current,follow.row,followup(follow.row,follow));
  if(!mounted.current)return;
  setRows(p=>p.map(x=>x.id===next.id?next:x));setFollow(null);setScreen('home');onTop?.();setNotice('Seguimiento guardado.');
 });}
 async function saveManual(){return perform(async()=>{
  if(!confirmation)throw Error('Confirma que el anuncio es de un propietario particular y que está en venta.');
  const listing={...cleanListing({...draft,owner_evidence:draft.review_required?draft.owner_evidence.replace(/^Particular indexado/,'Particular · Revisado').replace('Particular según índice público','Particular confirmado por el agente'):'Particular confirmado por el agente'}),listing_date:normalizeDate(draft.listing_date)};
  if(listing.listing_date&&listing.listing_date>today)throw Error('La fecha de publicación no puede ser futura.');
  if(saved.has(dedupKey(listing.source_url)))throw Error('Ese anuncio ya está guardado.');
  const result=await addRadar(token.current,[listing]);
  if(!mounted.current)return;
  if(result.length!==1)throw Error('El anuncio ya existe.');
  setRows(old=>[...result,...old]);setScreen('home');onTop?.();setFilters(defaults);setNotice('Anuncio añadido.');setDraft(null);
 });}
 async function exportRows(){
  const csv=csvExport(visible);
  if(Platform.OS==='web'){
   const u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));let a=document.createElement('a');a.href=u;a.download='radar-one-'+today+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);
  }else await Share.share({title:'Radar de captación · CSV',message:csv});
 }
 const choose=(options,current,set)=><View style={s.wrap}>{options.map(([k,label])=>control(label,()=>set(k),{selected:k===current,key:k,disabled:busy}))}</View>;
 const locationPicker=(country,select)=><View style={s.countryPicker}><Text style={s.label}>País o mercado</Text><Text style={s.muted}>Desliza la lista para encontrar más países.</Text><ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator accessibilityLabel="Seleccionar país o mercado" contentContainerStyle={s.wrap}>{marketOptions.map(([k,m])=>control(m.name,()=>select(k),{selected:country===k,key:k,disabled:busy}))}</ScrollView>{country&&<Text style={s.muted}>Seleccionado: {markets[country].name}</Text>}</View>;
 const tag=(v,k)=> <Text key={k||v} style={s.tag}>{v}</Text>;
 function savedCard(r,mini=false){
  return <View style={[s.item,!mini&&s.gridCard]} key={r.id}><View style={s.wrap}>{tag(portal(r.source_url))}{r.owner_evidence?.includes('no contacten agencias')&&tag('Pide que no contacten agencias')}{r.owner_evidence?.includes('sin intermediarios')&&tag('Indica «sin intermediarios»')}{due(r,today)&&tag(r.followup_date<today?'Vencido':'Para hoy')}{!mini&&tag(stages[r.stage])}</View><Text style={s.title}>{r.title}</Text><Text style={s.muted}>{r.city} · {r.neighborhood} · {markets[r.country]?.name}</Text><Text style={s.label}>{formatPrice(r)}</Text><Text style={s.muted}>{publicationLabel(r.listing_date,today)}</Text>{(r.next_action||r.followup_date)&&<Text style={s.muted}>{[r.followup_date,r.next_action].filter(Boolean).join(' · ')}</Text>}<View style={s.wrap}>{control('Seguimiento',()=>openFollow(r),{disabled:busy})}{control('Abrir anuncio original',()=>open(r.source_url))}</View></View>;
 }
 return <View style={s.stack}>
 {screen==='home'&&<>
  <View style={s.hero}><Text style={s.kicker}>CAPTACIÓN · SOLO PARTICULARES</Text><Text style={s.large}>Radar de captación</Text><Text style={s.muted}>Busca propietarios en los portales que tú elijas y da seguimiento a cada captación. No se envían mensajes automáticamente.</Text><View style={s.wrap}>{control('Buscar con IA',()=>show('search'),{primary:true,disabled:busy||!loaded})}{control('Añadir anuncio',newEntry,{disabled:busy||!loaded})}{control('Volver a Más',onBack,{disabled:busy})}</View></View>
  <View style={s.wrap}>{[['En el radar',rows.length],['Por contactar',rows.filter(r=>r.stage==='new').length],['Vencidos o para hoy',rows.filter(r=>due(r,today)).length],['Captados',rows.filter(r=>r.stage==='won').length]].map(([label,count])=><View key={label} style={s.metric}><Text style={s.large}>{count}</Text><Text style={s.muted}>{label}</Text></View>)}</View>
  <View style={s.panel}><View style={s.wrap}>{control('Prospectos',()=>{setView('list');setLimit(40);},{selected:view==='list'})}{control('Pipeline',()=>{setView('board');setLimit(40);},{selected:view==='board'})}{control('Actualizar',reload,{disabled:busy})}{control('Exportar CSV',()=>exportRows().catch(e=>setNotice(e.message)),{disabled:!visible.length||busy})}</View>
  {field('Buscar por ciudad, barrio o vivienda',filters.query,v=>setFilter('query',v),{placeholder:'Ej. Valladolid, Recoleta'})}
  <View style={s.wrap}>{control('Pendientes hoy',()=>setFilter('due',!filters.due),{selected:filters.due})}{control(filtersOpen?'Ocultar filtros':'Más filtros',()=>setFiltersOpen(!filtersOpen))}{control('Limpiar filtros',()=>{setFilters(defaults);setLimit(40);})}</View>
  {filtersOpen&&<>{choose([['','Todos los tipos'],...types.map(t=>[t,t])],filters.type,v=>setFilter('type',v))}{choose([['','Todos los portales'],...resultDomains.map(d=>[d,d])],filters.portal,v=>setFilter('portal',v))}{choose([['','Todos los mercados'],...marketOptions.filter(([code])=>rows.some(r=>r.country===code)).map(([code,m])=>[code,m.name])],filters.country,v=>setFilter('country',v))}{choose([['','Todas las etapas'],...Object.entries(stages)],filters.stage,v=>setFilter('stage',v))}</>}
  <Text style={s.muted}>{!loaded?'Cargando…':visible.length+' de '+rows.length+' prospectos'}</Text></View>
  {loaded&&!visible.length&&<Text style={s.muted}>{rows.length?'No hay prospectos con estos filtros.':'Aún no tienes prospectos. Elige país, ciudad y portales en Buscar con IA.'}</Text>}
  {view==='list'&&<View style={s.cards}>{visible.slice(0,limit).map(r=>savedCard(r))}</View>}
  {view==='board'&&<ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={s.lanes} accessibilityLabel="Pipeline de captación">{Object.entries(stages).filter(([k])=>!filters.stage||filters.stage===k).map(([k,label])=>{const list=visible.filter(r=>r.stage===k);return <View key={k} style={s.lane}><Text style={s.label}>{label} · {list.length}</Text>{list.slice(0,limit).map(r=>savedCard(r,true))}</View>})}</ScrollView>}
  {(view==='list'?visible.length>limit:Object.keys(stages).some(k=>visible.filter(r=>r.stage===k).length>limit))&&control('Ver más',()=>setLimit(x=>x+40))}
 </>}
 {screen==='search'&&<><View style={s.panel}><Text style={s.title}>Nueva búsqueda de propietarios</Text><Text style={s.muted}>Solo casas y departamentos en venta de particulares. Selecciona de uno a cinco portales. ONE no busca en otros sitios.</Text>
 {locationPicker(search.country,chooseCountry)}
 {field('Ciudad o municipio',search.city,v=>setSearchField('city',v),{placeholder:'Ej. Valladolid',maxLength:90,editable:!busy})}
 {field('Barrio o zona (opcional)',search.zone,v=>setSearchField('zone',v),{maxLength:90,editable:!busy})}
 {choose([['Ambos','Casa o departamento'],...types.map(t=>[t,t])],search.type,x=>setSearchField('type',x))}
 {!!search.country&&<><Text style={s.label}>Portales · {search.domains.length}/5 seleccionados</Text><View style={s.wrap}>{[...markets[search.country].sources,...suggestedCustom.map(d=>[d,d])].map(([label,d])=>control(label,()=>togglePortal(d),{key:d,selected:search.domains.includes(d),disabled:busy}))}</View>
 {field('Otro portal (opcional)',custom,setCustom,{placeholder:'dominio-del-portal.com',autoCapitalize:'none',keyboardType:'url',maxLength:245,editable:!busy})}{control('Añadir portal',registerDomain,{disabled:busy||!custom.trim()})}</>}
 <View style={s.wrap}>{control('Volver al radar',()=>show('home'),{disabled:busy})}{control(busy&&!matches?'Buscando…':'Buscar particulares',runSearch,{primary:true,disabled:busy||!search.country||!search.city.trim()||!search.domains.length})}</View><Text style={s.muted}>Hasta 8 búsquedas al día. Si el portal no permite comprobar una ficha, ONE la separa de las verificadas.</Text></View>
 {matches&&<View style={s.panel}><Text style={s.title}>{matches.length} {matches.length===1?'anuncio comprobado':'anuncios comprobados'}</Text><Text style={s.muted}>{matches.length?'ONE pudo abrir estas fichas. Comprueba su disponibilidad antes de contactar.':review.length?'Hay candidatos, pero ONE no pudo abrir sus fichas para comprobarlos. Revísalos abajo.':'ONE no pudo comprobar coincidencias en esta búsqueda. Eso no significa que no haya anuncios.'}</Text>
 {partial&&<Text style={s.muted}>No se completó toda la consulta a los portales.</Text>}
 {matches.map(r=>{let taken=saved.has(dedupKey(r.source_url)),checked=selected.includes(r.source_url);return <View key={r.source_url} style={s.item}><Text style={s.label}>{r.title}</Text><Text style={s.muted}>{r.city} · {formatPrice(r)}</Text><Text style={s.muted}>{r.owner_evidence}</Text><Text style={s.muted}>{publicationLabel(r.listing_date,today)}</Text><View style={s.wrap}>{control(taken?'Ya en el radar':checked?'Seleccionado':'Seleccionar',()=>setSelected(prev=>checked?prev.filter(x=>x!==r.source_url):[...prev,r.source_url]),{selected:checked,disabled:taken||busy})}{control('Fuente: '+portal(r.source_url),()=>open(r.source_url))}</View></View>})}
 {!!selected.length&&control('Guardar '+selected.length+' en el radar',saveResults,{primary:true,disabled:busy})}
 {!!review.length&&<><Text style={s.title}>Por comprobar · {review.length}</Text><Text style={s.muted}>Las fuentes públicas los identifican como particulares, pero ONE no pudo comprobar la ficha actual. Confirma la venta y el anunciante antes de guardarlos.</Text>{review.map(r=><View key={r.source_url} style={s.item}><Text style={s.label}>{r.title}</Text><Text style={s.muted}>{r.city} · {formatPrice(r)}</Text><Text style={s.muted}>{r.owner_evidence}</Text><View style={s.wrap}>{control('Abrir anuncio original',()=>open(r.source_url))}{control(saved.has(dedupKey(r.source_url))?'Ya en el radar':'Revisar para guardar',()=>reviewEntry(r),{disabled:busy||saved.has(dedupKey(r.source_url))})}</View></View>)}</>}
 {directSearch&&control('Ver filtro de particulares en '+(portal(directSearch)==='fotocasa.es'?'Fotocasa':'InfoCasas'),()=>open(directSearch))}</View>}

 </>}
 {screen==='manual'&&draft&&<View style={s.panel}><Text style={s.title}>Añadir anuncio de particular</Text><Text style={s.muted}>Añade una ficha residencial en venta que hayas comprobado. No registres datos de contacto del anunciante.</Text>
 {locationPicker(draft.country,v=>setDraft(p=>({...p,country:v,currency:markets[v].currency})))}
 {field('Enlace del anuncio',draft.source_url,v=>setDraftField('source_url',v),{autoCapitalize:'none',keyboardType:'url',maxLength:900})}
 {field('Título para identificarlo',draft.title,v=>setDraftField('title',v),{maxLength:150})}
 {field('Ciudad o municipio',draft.city,v=>setDraftField('city',v),{maxLength:90})}
 {field('Barrio',draft.neighborhood,v=>setDraftField('neighborhood',v),{maxLength:90})}
 {choose(types.map(t=>[t,t]),draft.property_type,v=>setDraftField('property_type',v))}
 {field('Precio',draft.price,v=>setDraftField('price',v),{keyboardType:'decimal-pad',maxLength:18})}
 {field('Moneda (ej. EUR o USD)',draft.currency,v=>setDraftField('currency',v.toUpperCase()),{maxLength:3,autoCapitalize:'characters'})}
 <Text style={s.muted}>{currencies.includes(draft.currency)?'Moneda: '+draft.currency:'Introduce una moneda válida.'}</Text>
 {field('Dormitorios',draft.bedrooms,v=>setDraftField('bedrooms',v),{keyboardType:'number-pad',maxLength:3})}
 {field('Baños',draft.bathrooms,v=>setDraftField('bathrooms',v),{keyboardType:'number-pad',maxLength:3})}
 {field('Superficie (m²)',draft.area,v=>setDraftField('area',v),{keyboardType:'decimal-pad',maxLength:14})}
 {field('Fecha original del anuncio (opcional)',draft.listing_date,v=>setDraftField('listing_date',v),{placeholder:'AAAA-MM-DD',maxLength:10})}
 {control(confirmation?'Particular verificado':'Confirmar que es un particular',()=>setConfirmation(!confirmation),{selected:confirmation,disabled:busy})}
 <View style={s.wrap}>{control('Cancelar',()=>show(draft.review_required?'search':'home'),{disabled:busy})}{control('Añadir al radar',saveManual,{primary:true,disabled:busy||!confirmation})}</View></View>}
 {screen==='follow'&&follow&&<View style={s.panel}><Text style={s.kicker}>{portal(follow.row.source_url)} · {follow.row.city}</Text><Text style={s.title}>{follow.row.title}</Text><Text style={s.muted}>{formatPrice(follow.row)} · {follow.row.owner_evidence}</Text><Text style={s.muted}>{publicationLabel(follow.row.listing_date,today)}</Text>{control('Abrir anuncio original',()=>open(follow.row.source_url))}
 <Text style={s.label}>Etapa de captación</Text>{choose(Object.entries(stages),follow.stage,v=>setFollowField('stage',v))}
 {field('Próxima acción',follow.next_action,v=>setFollowField('next_action',v),{placeholder:'Ej. Preparar valoración',maxLength:200})}
 {field('Fecha de seguimiento (AAAA-MM-DD)',follow.followup_date,v=>setFollowField('followup_date',v),{placeholder:'2027-01-15',maxLength:10})}
 {field('Notas privadas',follow.notes,v=>setFollowField('notes',v),{multiline:true,maxLength:4000})}
 {field('Registrar contacto o actividad',follow.event,v=>setFollowField('event',v),{placeholder:'Ej. Llamé; enviar valoración el viernes',maxLength:170})}
 {!!follow.row.history?.length&&<><Text style={s.label}>Actividad reciente</Text>{follow.row.history.filter(h=>typeof h?.date==='string'&&typeof h?.text==='string').map((h,i)=><Text key={i} style={s.muted}>{h.date.slice(0,10)} · {h.text}</Text>)}</>}
 <View style={s.wrap}>{control('Volver',()=>show('home'),{disabled:busy})}{control('Guardar seguimiento',saveFollow,{primary:true,disabled:busy})}</View></View>}
 {busy&&<ActivityIndicator color="#ff3046" accessibilityLabel="Procesando"/>}
 {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
 </View>;
}
const s=StyleSheet.create({stack:{gap:14,maxWidth:1120,width:'100%',alignSelf:'center'},wrap:{flexDirection:'row',flexWrap:'wrap',gap:7,alignItems:'center'},hero:{gap:10,padding:17,borderColor:'#45232c',borderWidth:1,borderRadius:18,backgroundColor:'#22191e'},kicker:{fontSize:12,letterSpacing:1.2,color:'#ff6576',fontWeight:'900'},large:{fontSize:25,color:'#fff',fontWeight:'900'},title:{color:'#fff',fontWeight:'800',fontSize:17},label:{color:'#eeeeef',fontWeight:'700',fontSize:14},muted:{color:'#b8b8c2',fontSize:14,lineHeight:20},metric:{minWidth:132,flexGrow:1,backgroundColor:'#1a1a20',borderColor:'#34343b',borderWidth:1,borderRadius:12,padding:12},panel:{gap:11,padding:13,borderWidth:1,borderColor:'#313138',borderRadius:15,backgroundColor:'#19191e'},button:{minHeight:39,justifyContent:'center',paddingHorizontal:10,paddingVertical:8,backgroundColor:'#28282f',borderWidth:1,borderColor:'#494953',borderRadius:8},primary:{backgroundColor:'#b71c37',borderColor:'#ed6b7d'},disabled:{opacity:.45},buttonText:{color:'#fff',fontWeight:'700',fontSize:14},field:{gap:4},input:{borderWidth:1,borderColor:'#52525c',backgroundColor:'#101013',borderRadius:9,padding:10,color:'#fff',fontSize:16,minHeight:44},multiline:{minHeight:82,textAlignVertical:'top'},tag:{color:'#e4e0e3',fontSize:12,fontWeight:'700',backgroundColor:'#2e252c',borderRadius:6,paddingHorizontal:7,paddingVertical:4},cards:{flexDirection:'row',flexWrap:'wrap',gap:10},gridCard:{flexBasis:245,flexGrow:1},item:{gap:8,borderWidth:1,borderColor:'#3c3a43',backgroundColor:'#202026',borderRadius:12,padding:12,minWidth:0},countryPicker:{gap:5},lanes:{gap:10,alignItems:'flex-start'},lane:{width:255,borderWidth:1,borderColor:'#36363e',backgroundColor:'#1a1a20',padding:9,borderRadius:11,gap:8,minHeight:100},notice:{padding:11,backgroundColor:'#36232c',color:'#ffe5eb',borderRadius:8,fontSize:14}});
