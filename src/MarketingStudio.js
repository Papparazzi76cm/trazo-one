import React,{useEffect,useMemo,useRef,useState} from 'react';
import {View,Text,TouchableOpacity,Image,Platform,StyleSheet,Linking} from 'react-native';
import StudioPropertyGrid from './StudioPropertyGrid';
import SmartInput from './SmartInput';
import CanvaLibrary,{marketingCategories,validCanva} from './CanvaLibrary';
import FeatureOptions from './FeatureOptions';
import MetaCampaign from './MetaCampaign';
import TrazoSocial from './TrazoSocial';
import {defaultFeatures} from './featureStrip';
import * as cloud from './cloud';
import {renderMarketing} from './marketingCanvas';
import {defaultFormat,layouts,visualFormats,layoutDefaults,flyerMode,portfolioForFlyer,orderPortfolioPhotos,moveSelection,isMultiPhoto,GALLERY_LIMITS,storageParts,zipFlyerFiles} from './flyerModel.mjs';

const BASE='https://ujdddpoxzckebuxwhiak.supabase.co',KEY='sb_publishable_DHkTZHUcaNZ6f1qSrFccZQ_67yC6Jai';
const labels={flyer:'Flyer',story:'Historia',carousel:'Carrusel',post:'Texto comercial',canva:'Canva',import:'Importado'};
const purposes={
 'Flyers inmobiliarios':['Venta','Alquiler','Captación'],
 'Anuncios Meta':['Generar consultas','Solicitar visita','Captación'],
 'Marca personal':['Presentación profesional','Consejos inmobiliarios','Testimonio','Servicios'],
 'Eventos / Open House':['Open House','Invitación','Evento inmobiliario']
};
const validCategory=c=>marketingCategories.includes(c)?c:'Inmuebles';
const startPurpose=(c,value)=>purposes[c]?.includes(value)?value:purposes[c]?.[0]||'Venta';
const enc=id=>encodeURIComponent(String(id??''));
const safeImage=f=>['image/jpeg','image/png','image/webp'].includes(f.type)&&f.size<=10485760;
const random=()=>Date.now()+'-'+Math.random().toString(36).slice(2);
const THUMBNAILS=24;
async function batches(items,n,fn){
 const out=[];
 for(let i=0;i<items.length;i+=n)out.push(...await Promise.all(items.slice(i,i+n).map(fn)));
 return out;
}

export default function MarketingStudio({session,properties=[],initialProperty=null,initialCategory='Inmuebles',initialPurpose,showCanva=true}){
 const initial=validCategory(initialCategory), [category,setCategory]=useState(initial),[purpose,setPurpose]=useState(()=>startPurpose(initial,initialPurpose));
 const mode=flyerMode(category,purpose),standalone=mode==='captacion'||mode==='personal';
 const stock=useMemo(()=>portfolioForFlyer(properties,mode),[properties,mode]);
 const [id,setId]=useState(initialProperty||''),[search,setSearch]=useState(''),[photos,setPhotos]=useState([]),[selection,setSelection]=useState([]);
 const [thumbs,setThumbs]=useState({}),[shown,setShown]=useState(THUMBNAILS),[local,setLocal]=useState([]),[photoPrefs,setPhotoPrefs]=useState({}),[activePhoto,setActivePhoto]=useState('');
 const [kind,setKind]=useState('flyer'),[theme,setTheme]=useState('editorial'),[layout,setLayout]=useState('editorial'),[format,setFormat]=useState('portrait'),[headingAlign,setHeadingAlign]=useState('left');
 const [headline,setHeadline]=useState(''),[subtitle,setSubtitle]=useState(''),[location,setLocation]=useState(''),[cta,setCta]=useState(''),[eventInfo,setEventInfo]=useState('');
 const [showPrice,setShowPrice]=useState(true),[showLocation,setShowLocation]=useState(true),[showLogo,setShowLogo]=useState(true),[showPortrait,setShowPortrait]=useState(false),[optionalPhoto,setOptionalPhoto]=useState(false);
 const [caption,setCaption]=useState(''),[library,setLibrary]=useState([]),[preview,setPreview]=useState(null),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[remove,setRemove]=useState(null),[editLink,setEditLink]=useState(null);
 const [featureConfig,setFeatureConfig]=useState({...defaultFeatures});
 const lock=useRef(false),localURLs=useRef(new Set()),previewURLs=useRef(new Set()),thumbCache=useRef({});
 const multi=isMultiPhoto(kind,layout),multiRef=useRef(multi);multiRef.current=multi;
 const p=standalone?null:stock.find(x=>x.id===id), propertyId=p?.id, coverId=p?.cover_asset_id;
 const uid=session.user.id,token=session.access_token,headers={apikey:KEY,Authorization:'Bearer '+token};
 const canCreate=!!p||standalone;
 const f=visualFormats[format];
 const defaults=layoutDefaults[mode]||layoutDefaults.venta;
 const computedHeadline=String(headline).trim()||(mode==='personal'&&purpose!=='Presentación profesional'?purpose:defaults.headline)||p?.title||'';
 const computedCTA=String(cta).trim()||defaults.cta;
 const revision=JSON.stringify([category,purpose,propertyId,kind,layout,format,theme,headingAlign,computedHeadline,subtitle,location,computedCTA,eventInfo,showPrice,showLocation,showLogo,showPortrait,optionalPhoto,featureConfig,selection,photoPrefs]);

 async function sign(bucket,path){
  if(typeof path!=='string'||!path.startsWith(uid+'/'))throw Error('Ruta no autorizada');
  const r=await cloud.request('/storage/v1/object/sign/'+bucket+'/'+path,token,'POST',{expiresIn:3600});
  if(!r?.signedURL)throw Error('No se pudo abrir el archivo');
  const absolute=r.signedURL.startsWith('http')?r.signedURL:BASE+(r.signedURL.startsWith('/storage/v1')?'':'/storage/v1')+r.signedURL;
  if(bucket!=='marketing-media')return absolute;
  const u=new URL(absolute);
  if(u.origin!==BASE||!u.pathname.startsWith('/storage/v1/object/sign/marketing-media/'))throw Error('Enlace privado de creatividad no válido');
  return cloud.backendUrl(u.pathname+u.search);
 }
 const signedFetchOptions=url=>{
  const u=new URL(url,BASE);
  const path=u.pathname.replace(/^\/backend(?=\/storage)/,'')+u.search;
  return u.pathname.startsWith('/backend/')?cloud.backendFetchOptions(path):{};
 };
 function req(path,m='GET',b,e){return cloud.request('/rest/v1/'+path,token,m,b,e);}
 function getLibrary(){return req('marketing_creatives?user_id=eq.'+enc(uid)+'&order=created_at.desc&limit=100');}
 function revoke(set){if(Platform.OS==='web'){for(const item of set.current)URL.revokeObjectURL(item);set.current.clear();}}
 function clearLocal(){revoke(localURLs);setLocal([]);}
 function clearPreview(){revoke(previewURLs);setPreview(null);}
 useEffect(()=>()=>{revoke(localURLs);revoke(previewURLs);},[]);
 useEffect(()=>{
  let alive=true;
  getLibrary().then(r=>{if(alive)setLibrary(Array.isArray(r)?r:[]);}).catch(e=>{if(alive)setMsg(e.message);});
  return()=>{alive=false;};
 },[token,uid]);
 useEffect(()=>{
  setCategory(initial);setPurpose(startPurpose(initial,initialPurpose));setId(initialProperty||'');
 },[initial,initialPurpose,initialProperty]);
 useEffect(()=>{
  setHeadline('');setSubtitle('');setLocation('');setCta('');setCaption('');setEventInfo('');setOptionalPhoto(false);setShowPortrait(false);
  clearLocal();clearPreview();
 },[category,purpose,propertyId,uid]);
 useEffect(()=>{
  let alive=true;
  setPhotos([]);setSelection([]);setThumbs({});thumbCache.current={};setShown(THUMBNAILS);setPhotoPrefs({});setActivePhoto('');
  if(!propertyId)return()=>{alive=false;};
  (async()=>{
   try{
    const rows=[],pageSize=100;
    for(let n=0;;n+=pageSize){
     const result=await req('property_assets?property_id=eq.'+enc(propertyId)+'&user_id=eq.'+enc(uid)+'&kind=eq.photo&order=created_at.asc,id.asc&limit='+pageSize+'&offset='+n);
     if(!alive)return;
     if(!Array.isArray(result))throw Error('No se pudo cargar el álbum de la cartera');
     rows.push(...result);
     if(result.length<pageSize)break;
    }
    const ordered=orderPortfolioPhotos(rows,coverId);
    if(alive){setPhotos(ordered);setSelection(multiRef.current?ordered.map(a=>a.id):ordered.slice(0,1).map(a=>a.id));setActivePhoto(ordered[0]?.id||'');}
   }catch(e){if(alive)setMsg(e.message);}
  })();
  return()=>{alive=false;};
 },[propertyId,coverId,token,uid]);
 useEffect(()=>{
  let live=true;
  const waiting=photos.slice(0,shown).filter(a=>!Object.prototype.hasOwnProperty.call(thumbCache.current,a.id));
  if(waiting.length)batches(waiting,6,async a=>[a.id,await sign('property-media',a.path).catch(()=>null)]).then(entries=>{
   if(live){const next={...thumbCache.current,...Object.fromEntries(entries)};thumbCache.current=next;setThumbs(next);}
  });
  return()=>{live=false;};
 },[photos,shown,token]);
 const available=useMemo(()=>[...photos,...local],[photos,local]);
 const selected=selection.map(i=>available.find(a=>a.id===i)).filter(Boolean);
 const focus=photoPrefs[activePhoto]||{};
 const btn=(label,onPress,selectedButton=false,disabled=false)=><TouchableOpacity accessibilityRole="button" accessibilityState={{selected:!!selectedButton,disabled:!!(busy||disabled)}} disabled={busy||disabled} onPress={onPress} style={[s.button,selectedButton&&s.primary,(busy||disabled)&&s.disabled]}><Text style={s.label}>{label}</Text></TouchableOpacity>;

 function chooseCategory(c){setCategory(c);setPurpose(startPurpose(c));setId('');setSearch('');setKind('flyer');setLayout('editorial');setFormat('portrait');setMsg('');}
 function choosePurpose(next){
  const nextMode=flyerMode(category,next);
  if(!portfolioForFlyer(properties,nextMode).some(x=>x.id===id))setId('');
  setPurpose(next);setSearch('');setMsg('');
 }
 function chooseKind(next){
  setKind(next);
  if(defaultFormat[next])setFormat(defaultFormat[next]);
  const nextMulti=isMultiPhoto(next,layout);
  setSelection(v=>nextMulti?(multi?v:available.map(a=>a.id)):v.slice(0,1));
 }
 function chooseLayout(next){
  setLayout(next);
  const nextMulti=isMultiPhoto(kind,next);
  setSelection(v=>nextMulti?(multi?v:available.map(a=>a.id)):v.slice(0,1));
 }
 function toggle(a){
  setActivePhoto(a.id);
  setSelection(v=>v.includes(a.id)?v.filter(x=>x!==a.id):multi?[...v,a.id]:[a.id]);
 }
 function addFiles(files){
  const good=Array.from(files||[]).filter(safeImage).slice(0,Math.max(0,24-local.length));
  if(!good.length){setMsg('Selecciona JPG, PNG o WebP de hasta 10 MB por foto (máximo 24 adjuntas).');return;}
  const added=good.map(file=>{
   const url=URL.createObjectURL(file);localURLs.current.add(url);return {id:'local-'+random(),url,title:file.name,local:true};
  });
  setLocal(p=>[...p,...added]);setSelection(p=>multi?[...p,...added.map(a=>a.id)]:p.length?p:[added[0].id]);setActivePhoto(added[0].id);
  if(good.length<(files?.length||0))setMsg('Se omitieron las imágenes incompatibles, demasiado grandes o fuera del límite de 24 adjuntas.');
 }
 function removeLocal(a){
  URL.revokeObjectURL(a.url);localURLs.current.delete(a.url);
  setLocal(old=>old.filter(x=>x.id!==a.id));setSelection(old=>old.filter(x=>x!==a.id));if(activePhoto===a.id)setActivePhoto('');
 }
 function tune(changes){if(activePhoto)setPhotoPrefs(prev=>({...prev,[activePhoto]:{...prev[activePhoto],...changes}}));}
 async function copyText(value){try{await navigator.clipboard.writeText(value);setMsg('Texto copiado');}catch{setMsg('Selecciona y copia el texto manualmente');}}

 async function generateCaption(){
  if(!canCreate||lock.current)return;
  lock.current=true;setBusy(true);setMsg('Redactando publicación…');
  try{
   const data=Object.fromEntries(['title','operation','property_type','area','city','price','currency','built_area','land_area','bedrooms','bathrooms','parking','features','description'].map(k=>[k,p?.[k]]));
   Object.assign(data,{purpose,category,event:eventInfo,headline:computedHeadline,subtitle});
   if(!p){const profile=await cloud.getProfile(session);data.agent=profile?.display_name;data.brand=profile?.brand_name;data.contact=profile?.phone;}
   if(!showPrice){delete data.price;delete data.currency;}
   if(!showLocation){delete data.area;delete data.city;}
   const response=await fetch('/api/property-ai',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({mode:'description',text:JSON.stringify(data).slice(0,9000)})});
   const r=await response.json();if(!response.ok)throw Error(r.error||'Error de IA');
   setCaption(r.text);setMsg('Texto preparado. Revísalo antes de guardar o publicar.');
  }catch(e){setMsg(e.message);}finally{lock.current=false;setBusy(false);}
 }
 async function deletePaths(paths){
  if(!paths.length)return;
  const path='/storage/v1/object/marketing-media';
  const r=await fetch(cloud.backendUrl(path),{method:'DELETE',...cloud.backendFetchOptions(path),headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({prefixes:paths})});
  if(!r.ok)throw Error('No se pudieron eliminar archivos ('+r.status+')');
 }
 async function render(previewOnly){
  const profile=await cloud.getProfile(session);
  if(!profile?.display_name)throw Error('Completa tu perfil profesional para aplicar tu identidad.');
  const chosen=multi?selected:selected.slice(0,1), effective=layout==='mosaico'||kind==='carousel';
  const lead=previewOnly?chosen.slice(0,layout==='mosaico'?5:1):chosen;
  const photoCount=chosen.length+(showPortrait&&profile.photo_path&&(effective||!chosen.length)?1:0);
  const expectedPages=layout==='mosaico'?Math.max(1,Math.ceil(photoCount/layouts.mosaico.photos)):kind==='carousel'?Math.max(1,photoCount):1;
  if(!previewOnly&&expectedPages>GALLERY_LIMITS.renderPages)throw Error('La selección produciría '+expectedPages+' piezas. El máximo por generación es '+GALLERY_LIMITS.renderPages+'; usa mosaico o divide la selección.');
  const photoPaths=await batches(lead,6,async(a)=>{
   try{return {...photoPrefs[a.id],url:a.local?a.url:await sign('property-media',a.path)};}
   catch{throw Error('No se pudo acceder a una foto seleccionada. Revisa la galería y vuelve a intentarlo.');}
  });
  if(showPortrait&&profile.photo_path&&(effective||!photoPaths.length))photoPaths.push({url:await sign('one-media',profile.photo_path)});
  if(showPortrait&&!profile.photo_path&&standalone&&!photoPaths.length)throw Error('Añade primero una foto a tu perfil o desactiva «Incluir mi retrato».');
  if(!photoPaths.length&&p&&!optionalPhoto)throw Error('Selecciona una fotografía de la cartera o activa «Diseñar sin fotografía».');
  const logoUrl=showLogo&&profile.logo_path?await sign('one-media',profile.logo_path):null;
  return renderMarketing({property:p||{title:computedHeadline||profile.display_name},profile,kind,photos:photoPaths,logoUrl,headline:computedHeadline,subtitle,location,showLocation,
   cta:computedCTA,theme,layout,format,headingAlign,showPrice,featureConfig,eventInfo,previewOnly,
   pageCountOverride:previewOnly?expectedPages:undefined,
   onProgress:setMsg});
 }
 async function previewDraft(){
  if(!canCreate||lock.current||kind==='post')return;
  if(Platform.OS!=='web'){setMsg('La vista previa gráfica está disponible en la versión web.');return;}
  lock.current=true;setBusy(true);setMsg('Preparando vista previa…');
  try{
   const [blob]=await render(true);if(!blob)throw Error('No se pudo generar la vista previa');
   clearPreview();const url=URL.createObjectURL(blob);previewURLs.current.add(url);setPreview({revision,urls:[url],format});
   setMsg('Vista previa de la primera pieza. No se guardó ni se publicó.');
  }catch(e){setMsg(e.message);}finally{lock.current=false;setBusy(false);}
 }
 async function generate(){
  if(!canCreate||lock.current)return;
  if(Platform.OS!=='web'){setMsg('Genera y descarga los materiales gráficos en la versión web.');return;}
  lock.current=true;setBusy(true);setMsg('Preparando material…');const paths=[];let registered=false;
  try{
   if(kind==='post'){if(!caption.trim())throw Error('Redacta primero la publicación');}
   else{
    const blobs=await render(false);
    for(let i=0;i<blobs.length;i++){
     setMsg('Guardando imagen '+(i+1)+' de '+blobs.length+'…');if(blobs[i].size>10485760)throw Error('La imagen supera 10 MB');
     const path=uid+'/'+random()+'-'+i+'.png';
     const endpoint='/storage/v1/object/marketing-media/'+path;
     const r=await fetch(cloud.backendUrl(endpoint),{method:'POST',...cloud.backendFetchOptions(endpoint),headers:{...headers,'Content-Type':'image/png'},body:blobs[i]});
     if(!r.ok)throw Error('No se pudo guardar una imagen ('+r.status+')');paths.push(path);
    }
   }
   const parts=storageParts(paths), title=(computedHeadline||p?.title||purpose||'Creatividad').slice(0,parts.length===1?300:268);
   const rows=parts.map((part,index)=>({user_id:uid,property_id:p?.id||null,kind,category,purpose,
    title:title+(parts.length>1?' · Parte '+(index+1)+' de '+parts.length:''),caption:caption.slice(0,12000),paths:part}));
   const saved=await req('marketing_creatives','POST',rows,{Prefer:'return=representation'});
   if(saved?.length!==parts.length)throw Error('No se confirmó el guardado de todas las partes');registered=true;
   const byFirstPath=new Map(saved.map(r=>[r.paths?.[0],r]));
   setLibrary(v=>[...rows.map(r=>byFirstPath.get(r.paths[0])||saved[0]),...v]);clearPreview();
   const confirmedUrls=await batches(paths.slice(0,3),3,path=>sign('marketing-media',path).catch(()=>null));
   setPreview({revision,urls:confirmedUrls.filter(Boolean),format});
   setMsg(paths.length?'Se guardaron '+paths.length+' pieza(s)'+(parts.length>1?' en '+parts.length+' partes numeradas':'')+' en tu biblioteca privada. No se publicó nada.':'Texto guardado en la biblioteca privada. No se publicó nada.');
  }catch(e){
   if(paths.length&&!registered){
    try{const existing=await req('marketing_creatives?user_id=eq.'+enc(uid)+'&select=paths');const used=new Set(existing.flatMap(r=>r.paths||[]));await deletePaths(paths.filter(x=>!used.has(x)));}
    catch{/* Never remove files that may already belong to a committed record. */}
   }
   setMsg(e.message);
  }finally{lock.current=false;setBusy(false);}
 }
 async function exportItem(r,share=false){
  if(lock.current)return;
  if(Platform.OS!=='web'){setMsg('Exporta desde la versión web');return;}
  lock.current=true;setBusy(true);
  try{
   const paths=r.paths||[];
   if(!paths.length){if(r.canva_url)await Linking.openURL(validCanva(r.canva_url));else await copyText(r.caption);return;}
   const files=[];
   for(let i=0;i<paths.length;i++){
    const url=await sign('marketing-media',paths[i]);const response=await fetch(url,signedFetchOptions(url));
    if(!response.ok)throw Error('No se pudo recuperar la creatividad');
    const blob=await response.blob(),jpg=paths[i].endsWith('.jpg');
    files.push(new File([blob],(labels[r.kind]||'Creatividad')+'-'+r.id.slice(0,8)+'-'+(i+1)+(jpg?'.jpg':'.png'),{type:jpg?'image/jpeg':'image/png'}));
   }
   if(share&&navigator.share&&navigator.canShare?.({files})){
    try{await navigator.share({files,title:r.title,text:r.caption||undefined});setMsg('Material compartido');return;}
    catch(e){if(e.name==='AbortError')throw e;}
   }
   const archive=files.length===1?files[0]:await zipFlyerFiles(files);
   const link=URL.createObjectURL(archive),a=document.createElement('a');a.href=link;
   a.download=files.length===1?files[0].name:'TRAZO-ONE-'+r.id.slice(0,8)+'.zip';
   document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(link),30000);
   setMsg(files.length===1?'Material descargado.':'Descarga ZIP con '+files.length+' imágenes preparada.');
  }catch(e){setMsg(e.name==='AbortError'?'Compartir cancelado':e.message);}finally{lock.current=false;setBusy(false);}
 }
 async function deleteItem(r){
  if(lock.current)return;
  lock.current=true;setBusy(true);
  try{
   await deletePaths(r.paths||[]);const result=await req('marketing_creatives?id=eq.'+enc(r.id)+'&user_id=eq.'+enc(uid),'DELETE',undefined,{Prefer:'return=representation'});
   if(result.length!==1)throw Error('No se confirmó la eliminación');setLibrary(v=>v.filter(x=>x.id!==r.id));setRemove(null);setMsg('Material eliminado');
  }catch(e){setMsg(e.message);}finally{lock.current=false;setBusy(false);}
 }
 async function saveLink(r){
  try{
   const url=validCanva(editLink.url);if(!url)throw Error('Introduce un enlace');
   const v=await req('marketing_creatives?id=eq.'+enc(r.id)+'&user_id=eq.'+enc(uid),'PATCH',{canva_url:url},{Prefer:'return=representation'});
   if(v.length!==1)throw Error('No se confirmó el cambio');
   setLibrary(old=>old.map(x=>x.id===r.id?v[0]:x));setEditLink(null);setMsg('Enlace actualizado');
  }catch(e){setMsg(e.message);}
 }

 return <View style={s.panel}>
  <Text style={s.heading}>Marketing Studio</Text><Text style={s.label}>Materiales con fotos reales e identidad profesional. Guardar no publica nada.</Text>
  <View style={s.wrap}>{marketingCategories.filter(k=>showCanva||k!=='Biblioteca').map(k=><View key={k}>{btn(k,()=>chooseCategory(k),category===k)}</View>)}</View>
  {category==='Biblioteca'?showCanva&&<CanvaLibrary session={session} onSaved={r=>setLibrary(v=>[r,...v])}/>:<>
   {!!purposes[category]&&<View style={s.wrap}>{purposes[category].map(k=><View key={k}>{btn(k,()=>choosePurpose(k),purpose===k)}</View>)}</View>}
   {category==='Eventos / Open House'&&<SmartInput session={session} value={eventInfo} onChangeText={setEventInfo} multiline placeholder="Fecha, hora, lugar y condiciones de asistencia"/>}
   {standalone?<Text style={s.label}>{mode==='captacion'?'Flyer de captación independiente. No se vincula un inmueble.':'Pieza de marca personal. Usa tu identidad y, si quieres, tu retrato o una foto adjunta.'}</Text>:<>
    <SmartInput session={session} value={search} onChangeText={setSearch} placeholder={mode==='venta'?'Buscar inmueble en venta':mode==='alquiler'?'Buscar inmueble en alquiler':'Buscar inmueble'}/>
    <StudioPropertyGrid session={session} properties={stock} query={search} selectedId={p?.id||''} disabled={busy} onSelect={value=>{setId(value);setMsg('');}}/>
   </>}
   {category==='Anuncios Meta'&&<TrazoSocial session={session} creatives={library}/>}
   {category==='Anuncios Meta'&&<MetaCampaign key={p?.id||'no-property'} session={session} property={p} creatives={library} onSaved={r=>setLibrary(v=>[r,...v])}/>}
   {canCreate&&<>
    <Text style={s.heading}>{p?.title||purpose}</Text>
    <View style={s.wrap}>{Object.entries(labels).filter(([k])=>!['canva','import'].includes(k)).map(([k,label])=><View key={k}>{btn(label,()=>chooseKind(k),kind===k)}</View>)}</View>
    {kind!=='post'&&<>
     <Text style={s.heading}>Formato y diseño</Text>
     <View style={s.wrap}>{Object.entries(visualFormats).map(([k,x])=><View key={k}>{btn(x.label,()=>setFormat(k),format===k)}</View>)}</View>
     <Text style={s.label}>{f.w} × {f.h} px</Text>
     <View style={s.wrap}>{Object.entries(layouts).map(([k,x])=><View key={k}>{btn(x.label,()=>chooseLayout(k),layout===k)}</View>)}</View>
     <Text style={s.label}>{layouts[layout].description}{multi?' · '+selected.length+' seleccionadas · hasta '+GALLERY_LIMITS.renderPages+' piezas por generación':''}</Text>
     <View style={s.wrap}>{btn('Editorial claro',()=>setTheme('editorial'),theme==='editorial')}{btn('Contraste corporativo',()=>setTheme('contrast'),theme==='contrast')}{btn(showLogo?'✓ Logo del perfil':'Logo oculto',()=>setShowLogo(v=>!v),showLogo)}</View>
     <Text style={s.heading}>Fotografías</Text>
     {p&&<Text style={s.label}>{photos.length} fotos en la cartera. La portada original se coloca primero; puedes cambiar el orden de esta pieza sin editar el inmueble.</Text>}
     {p&&multi&&<View style={s.wrap}>{btn('Usar todas las fotos de cartera',()=>setSelection([...photos.map(a=>a.id),...local.filter(a=>selection.includes(a.id)).map(a=>a.id)]),false,!photos.length)}{btn('Quitar selección',()=>setSelection([]),false,!selection.length)}</View>}
     {p&&btn(optionalPhoto?'✓ Diseñar sin fotografía':'Permitir pieza sin fotografía',()=>setOptionalPhoto(v=>!v),optionalPhoto)}
     {standalone&&btn(showPortrait?'✓ Incluir mi retrato':'Incluir mi retrato',()=>setShowPortrait(v=>!v),showPortrait)}
     {Platform.OS==='web'&&React.createElement('label',{style:{color:'#e5e5e5'}},'Adjuntar fotos propias (opcional) ',React.createElement('input',{type:'file',accept:'image/jpeg,image/png,image/webp',multiple:true,disabled:busy,onChange:e=>{addFiles(e.target.files);e.target.value='';},style:{maxWidth:'100%',color:'#fff'}}))}
     <View style={s.wrap}>{[...photos.slice(0,shown),...local].map(a=>{
      const order=selection.indexOf(a.id),url=a.local?a.url:thumbs[a.id],isCover=a.id===coverId;
      return <View key={a.id} style={[s.photo,order>=0&&s.photoSelected]}>
       <TouchableOpacity accessibilityRole="button" accessibilityLabel={(order>=0?'Quitar ':'Seleccionar ')+(a.title||'foto de cartera')} disabled={busy} onPress={()=>toggle(a)}>
        {url?<Image source={{uri:url}} style={s.picture} resizeMode="cover"/>:<View style={s.picture}><Text style={s.label}>{thumbs[a.id]===null?'Vista no disponible':'Cargando fotografía'}</Text></View>}
        <Text style={s.photoText}>{order>=0?'✓ '+(order+1)+(order===0?' · Portada':''):'Seleccionar'}{isCover?' · Original':''}</Text>
       </TouchableOpacity>
       {a.local&&btn('Quitar foto adjunta',()=>removeLocal(a))}
      </View>;
     })}</View>
     {photos.length>shown&&btn('Ver más fotos de la cartera',()=>setShown(n=>n+THUMBNAILS))}
     {!!selected.length&&<View style={s.panel}>
      <Text style={s.label}>{multi?'Orden de salida y ajuste de fotos':'Ajuste de la portada'}</Text>
      {selected.map((a,i)=><View key={a.id} style={s.wrap}>
       <Text style={s.photoText}>{i+1}. {a.title||photos.findIndex(x=>x.id===a.id)+1+'. Foto de cartera'}{i===0?' · Portada':''}</Text>
       {btn('Ajustar',()=>setActivePhoto(a.id),activePhoto===a.id)}
       {multi&&btn('Subir',()=>setSelection(old=>moveSelection(old,a.id,-1)),false,i===0)}
       {multi&&btn('Bajar',()=>setSelection(old=>moveSelection(old,a.id,1)),false,i===selected.length-1)}
       {multi&&i>0&&btn('Poner de portada',()=>setSelection(old=>[a.id,...old.filter(x=>x!==a.id)]))}
      </View>)}
      {selected.some(a=>a.id===activePhoto)&&<View style={s.prefs}>
       <View style={s.wrap}>{btn('Rellenar',()=>tune({fit:'cover'}),(focus.fit||'cover')==='cover')}{btn('Mostrar imagen completa',()=>tune({fit:'contain'}),focus.fit==='contain')}</View>
       {focus.fit!=='contain'&&<>
        <View style={s.wrap}>{[['← Izquierda',0],['↔ Centro',.5],['Derecha →',1]].map(([label,v])=><View key={label}>{btn(label,()=>tune({focusX:v}),(focus.focusX??.5)===v)}</View>)}</View>
        <View style={s.wrap}>{[['↑ Arriba',0],['↕ Centro',.5],['Abajo ↓',1]].map(([label,v])=><View key={label}>{btn(label,()=>tune({focusY:v}),(focus.focusY??.5)===v)}</View>)}</View>
       </>}
      </View>}
     </View>}
     <Text style={s.heading}>Texto y datos de la pieza</Text>
     <SmartInput session={session} value={headline} onChangeText={setHeadline} placeholder={computedHeadline||'Título de la pieza'}/>
     <SmartInput session={session} value={subtitle} onChangeText={setSubtitle} placeholder="Subtítulo o argumento (opcional)"/>
     <SmartInput session={session} value={cta} onChangeText={setCta} placeholder={defaults.cta}/>
     <View style={s.wrap}>{[['left','Título a la izquierda'],['center','Título centrado'],['right','Título a la derecha']].map(([value,label])=><View key={value}>{btn(label,()=>setHeadingAlign(value),headingAlign===value)}</View>)}</View>
     {!!p&&<>
      <View style={s.wrap}>{btn(showPrice?'✓ Mostrar precio':'Precio oculto',()=>setShowPrice(v=>!v),showPrice)}{btn(showLocation?'✓ Mostrar zona':'Zona oculta',()=>setShowLocation(v=>!v),showLocation)}</View>
      {showLocation&&<SmartInput session={session} value={location} onChangeText={setLocation} placeholder="Zona a mostrar (opcional)"/>}
      <FeatureOptions property={p} config={featureConfig} onChange={setFeatureConfig} disabled={busy}/>
     </>}
    </>}
    <Text style={s.heading}>Texto para redes sociales</Text>
    <SmartInput session={session} value={caption} onChangeText={setCaption} multiline placeholder="Redacta o genera el texto comercial"/>
    <View style={s.wrap}>{btn('Redactar con IA',generateCaption,true)}{!!caption&&btn('Copiar texto',()=>copyText(caption))}</View>
    {kind!=='post'&&btn('Ver vista previa sin guardar',previewDraft)}
    {btn('Generar y guardar '+labels[kind],generate,true)}
    {!!preview&&preview.revision!==revision&&<Text style={s.label}>El diseño cambió. Genera otra vista previa para ver los ajustes.</Text>}
    {preview?.revision===revision&&preview.urls.map((u,i)=><Image key={u+i} source={{uri:u}} style={{width:'100%',aspectRatio:visualFormats[preview.format].w/visualFormats[preview.format].h}} resizeMode="contain" accessibilityLabel={'Vista previa '+(i+1)}/>)}
   </>}
  </>}
  {!!msg&&<Text accessibilityLiveRegion="polite" style={s.label}>{msg}</Text>}
  <Text style={s.heading}>Biblioteca creativa</Text>
  {library.filter(r=>category==='Biblioteca'||category==='Inmuebles'||r.category===category).length===0&&<Text style={s.label}>Aún no hay materiales guardados en esta sección.</Text>}
  {library.filter(r=>category==='Biblioteca'||category==='Inmuebles'||r.category===category).map(r=><View key={r.id} style={s.panel}>
   <Text style={s.heading}>{r.title}</Text>
   <Text style={s.label}>{labels[r.kind]} · {r.category||'Flyers inmobiliarios'} · {new Date(r.created_at).toLocaleString('es-PY')} · {(r.paths||[]).length} imágenes</Text>
   <View style={s.wrap}>
    {!!r.canva_url&&btn('Abrir en Canva',async()=>{try{await Linking.openURL(validCanva(r.canva_url));}catch(e){setMsg(e.message);}},true)}
    {!!r.canva_url&&btn('Editar enlace',()=>setEditLink({id:r.id,url:r.canva_url}))}
    {(r.paths||[]).length>0&&btn('Compartir',()=>exportItem(r,true),true)}
    {(r.paths||[]).length>0&&btn('Descargar',()=>exportItem(r))}
    {!!r.caption&&btn('Copiar texto',()=>copyText(r.caption))}
    {btn('Eliminar',()=>setRemove(r.id))}
   </View>
   {editLink?.id===r.id&&<View style={s.panel}><SmartInput session={session} value={editLink.url} onChangeText={url=>setEditLink(v=>({...v,url}))} placeholder="URL Canva"/>{btn('Guardar enlace',()=>saveLink(r),true)}{btn('Cancelar',()=>setEditLink(null))}</View>}
   {remove===r.id&&<View style={s.panel}><Text style={s.label}>¿Eliminar definitivamente esta creatividad?</Text>{btn('Confirmar',()=>deleteItem(r),true)}{btn('Cancelar',()=>setRemove(null))}</View>}
  </View>)}
 </View>;
}

const s=StyleSheet.create({
 panel:{padding:14,backgroundColor:'#1b1b20',borderRadius:14,gap:10,borderWidth:1,borderColor:'#34343a'},
 heading:{fontSize:18,fontWeight:'800',color:'#fff'},label:{color:'#e5e5e5',fontSize:14,lineHeight:19},
 button:{padding:10,backgroundColor:'#303038',borderRadius:9,minHeight:42,justifyContent:'center'},primary:{backgroundColor:'#af1230'},disabled:{opacity:.5},
 wrap:{flexDirection:'row',flexWrap:'wrap',gap:7,alignItems:'center'},
 photo:{width:'46%',borderWidth:2,borderColor:'#52525c',borderRadius:8,overflow:'hidden'},
 photoSelected:{borderColor:'#df1732'},picture:{width:'100%',height:94,backgroundColor:'#313139',justifyContent:'center',alignItems:'center'},
 photoText:{color:'#eee',fontSize:12,padding:5},prefs:{gap:6}
});
