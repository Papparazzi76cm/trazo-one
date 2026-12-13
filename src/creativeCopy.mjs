export const modeLabels={property:'Inmueble',personal:'Marca personal',event:'Open House'};
export const toneLabels={professional:'Profesional',warm:'Cercano',premium:'Premium',direct:'Directo'};
export const goalLabels={promote:'Presentar inmueble',leads:'Captar interesados',drop:'Nuevo precio confirmado',visit:'Coordinar visitas'};
export const personalLabels={owners:'Captación de propietarios',expertise:'Experiencia / presentación',advice:'Consejo inmobiliario',zone:'Conocimiento de zona',market:'Actualidad de mercado',behind:'Detrás de cámaras'};
export const fieldLabels={feed_ig:'Publicación Instagram',feed_fb:'Publicación Facebook',story:'Historia Instagram / Facebook',linkedin:'Publicación LinkedIn',reel:'Guion Reel',tiktok:'Guion TikTok',shorts:'Guion YouTube Shorts',meta_headline:'Meta Ads · Titular',meta_primary:'Meta Ads · Texto principal',meta_cta:'Meta Ads · CTA sugerida',invitation:'Invitación de Open House',checklist:'Checklist operativo'};
export const fieldGroups={
 property:{Redes:['feed_ig','feed_fb','story','linkedin'],Guiones:['reel','tiktok','shorts'],'Meta Ads':['meta_headline','meta_primary','meta_cta']},
 personal:{Redes:['feed_ig','feed_fb','story','linkedin'],Guiones:['reel','tiktok','shorts'],'Meta Ads':['meta_headline','meta_primary','meta_cta']},
 event:{Invitaciones:['invitation','feed_ig','feed_fb','story','linkedin'],Guiones:['reel','tiktok','shorts'],'Meta Ads':['meta_headline','meta_primary','meta_cta'],Checklist:['checklist']}
};
const str=(v,max=200)=>String(v??'').trim().slice(0,max);
const cleanNumber=x=>Number.isFinite(Number(x))&&Number(x)>0&&x!==true;
const pick=(map,v,def)=>Object.hasOwn(map,v)?v:def;
const lines=(...v)=>v.filter(x=>x!=null&&x!==false&&x!=='').join('\n');
const limited=(v,max)=>str(v,max).replace(/[\r\n\t]+/g,' ');
const publicFact=(v,max)=>limited(v,max).replace(/https?:\/\/[^\s]+/gi,'').trim();
const safeCurrency=new Set(['PYG','USD','EUR']);
function fmt(x){return new Intl.NumberFormat('es-PY',{maximumFractionDigits:2}).format(Number(x));}
function amount(x,c){return cleanNumber(x)&&safeCurrency.has(c)?fmt(x)+' '+c:'';}
function verifiedPublicDate(x){
 const date=str(x,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return '';
 const parsed=new Date(date+'T00:00:00Z');
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)return '';
 return date.split('-').reverse().join('/');
}
function verifiedPublicTime(x){return /^([01]\d|2[0-3]):[0-5]\d$/.test(str(x,5))?str(x,5):'';}
export function publicProperty(p={},form={}){
 // Do not serialise the original object: private address, CRM notes, IDs and owner/client are not source fields.
 const currency=str(p.currency,3),type=str(p.property_type??p.category,80),operation=str(p.operation,16);
 const facts=[];
 for(const [keys,one,many] of [
  [['bedrooms'],'dormitorio','dormitorios'],[['bathrooms'],'baño','baños'],[['parking'],'estacionamiento','estacionamientos'],
  [['built_area','built_area_m2'],'m² construidos','m² construidos'],[['land_area','land_surface_m2'],'m² de terreno','m² de terreno']
 ]){
  const n=keys.map(k=>p[k]).find(x=>cleanNumber(x));if(n==null)continue;
  if(!one.startsWith('m²')&&!Number.isInteger(Number(n)))continue;
  facts.push(fmt(n)+' '+(Number(n)===1?one:many));
 }
 const zone=form.includeZone===false?'':[publicFact(p.area??p.zone,80),publicFact(p.city,80)].filter((x,i,a)=>x&&a.indexOf(x)===i).join(', ');
 return {
  title:publicFact(form.publicTitle??'',110),type:publicFact(type,70),operation:/^(venta|alquiler)$/i.test(operation)?operation.toLowerCase():'',
  zone,price:form.includePrice===false?'':amount(p.price,currency),
  facts:form.includeDetails===false?[]:facts
 };
}
export function normalizeMode(m){return pick(modeLabels,m,'property')}
export function draftStorageKey(userId,scope){
 if(!userId)throw Error('Sesión necesaria para guardar un borrador.');
 return 'trazo:creative-copy:v1:'+encodeURIComponent(String(userId))+':'+encodeURIComponent(String(scope||'personal'));
}
export function creativeBrief(mode,property,form={},profile={}){
 mode=normalizeMode(mode);const tone=pick(toneLabels,form.tone,'professional');
 return {mode,tone,goal:pick(goalLabels,form.goal,'promote'),personalType:pick(personalLabels,form.personalType,'owners'),
   topic:publicFact(form.topic,160),agent:publicFact(form.agent??profile.display_name,100),brand:publicFact(form.brand??profile.brand_name,100),
   facts:publicFact(form.confirmed,400),invite:mode==='event'?{
     title:publicFact(form.eventTitle,110)||'Open House',
     day:verifiedPublicDate(form.eventDate),time:verifiedPublicTime(form.eventTime),timezone:publicFact(form.eventTimezone,80),
     location:publicFact(form.eventLocation,180),rsvp:publicFact(form.rsvp,150),
   }:null,
   property:mode!=='personal'?publicProperty(property,form):null
 };
}
const ctas={
 professional:'Escríbeme para más información.',warm:'Si te interesa, cuéntame y lo vemos.',premium:'Solicita más información por mensaje.',direct:'Envíame un mensaje para consultar.'
};
function video(channel,hook,body,close,event){
 const v={
 reel:{name:'Instagram Reel',duration:'30–40 s',ranges:['0–3 s','3–20 s','20–30 s','30–40 s'],opener:'Plano vertical, rostro o exterior autorizado.',body:'Alterna dos o tres planos estables; añade subtítulos.'},
 tiktok:{name:'TikTok',duration:'20–30 s',ranges:['0–2 s','2–13 s','13–22 s','22–30 s'],opener:'Abre con un primer plano y una pregunta; empieza sin saludo.',body:'Corta en cada idea; usa cambios de plano y texto corto.'},
 shorts:{name:'YouTube Shorts',duration:'30–45 s',ranges:['0–4 s','4–20 s','20–34 s','34–45 s'],opener:'Muestra primero el resultado o una imagen autorizada.',body:'Un dato por plano; recorta silencios y muestra subtítulos.'}
 }[channel];
 const items=body.filter(Boolean);
 return lines('GUION · '+v.name+' · '+v.duration,
  '\n1. GANCHO ('+v.ranges[0]+')',
  'Plano: '+v.opener,'Voz: «'+hook+'»','Texto en pantalla: '+limited(hook,75),
  '\n2. DESARROLLO ('+v.ranges[1]+')','Plano: '+v.body,
  'Voz: «'+(items[0]??'Te cuento cómo dar el siguiente paso.')+'»',
  '\n3. DETALLE ('+v.ranges[2]+')','Plano: '+(event?'Cartela con horario y ubicación pública, solo si están confirmados.':'Plano de apoyo de un detalle citado; si no está confirmado, no lo muestres.'),
  'Voz: «'+(items[1]??'Si tienes preguntas, te cuento más por mensaje.')+'»',
  '\n4. CIERRE ('+v.ranges[3]+')','Plano: cartela simple con llamada a la acción.','Voz y texto: «'+close+'»',
  '\nLISTA DE TOMAS: 1) gancho vertical, 2) plano medio, 3) apoyo o cartela, 4) cierre.',
  'Edición: vertical 9:16, subtítulos legibles y música con derechos de uso.'
 );
}
function applyVideo(out,hook,body,close,event=false){
 for(const k of ['reel','tiktok','shorts'])out[k]=video(k,hook,body,close,event);
}
function cleanedTitle(value,max=60){return str(value,max)}
export function deterministicCopy(b,variation=0){
 const tone=pick(toneLabels,b.tone,'professional'),mode=normalizeMode(b.mode);let hook,body=[],cta;
 const contact=[b.agent,b.brand].filter(Boolean).join(' · ');
 const variety=Math.abs(Number(variation)||0)%3;
 if(mode==='property'){
  const p=b.property??{}, identity=p.title||p.type||'Este inmueble', intro=[
   p.operation?'¿Buscas '+(p.type||'un inmueble').toLowerCase()+' en '+p.operation+'?':'¿Quieres conocer mejor este inmueble?',
   'Te muestro lo que sabemos de '+(p.title||'este inmueble')+'.',
   'Esto es lo que puedes revisar antes de decidir una visita.'
  ];
  hook=b.goal==='drop'&&p.price?'Nuevo precio confirmado: '+p.price+'.':intro[variety];
  const facts=[...(p.facts??[]),b.facts].filter(Boolean);
  const title=[identity,p.operation?'en '+p.operation:'',p.zone?'· '+p.zone:''].filter(Boolean).join(' ');
  body=[title+'.',facts.length?'Datos destacados: '+facts.join(' · ')+'.':'Consulta los detalles antes de coordinar una visita.',
   p.price?'Precio: '+p.price+'.':''];
  cta=b.goal==='leads'?'Pide la ficha comercial por mensaje.':b.goal==='visit'?'Escríbeme para coordinar una visita.':ctas[tone];
  const out={
   feed_ig:lines(hook,title,...facts.map(f=>'• '+f),p.price?'Precio: '+p.price:'','\n'+cta,contact),
   feed_fb:lines(title,'\n'+hook,...body.slice(1).filter(Boolean),'\n'+cta,contact),
   story:lines('Historia 1 · '+identity,'Historia 2 · '+([p.zone,facts[0],p.price].filter(Boolean).join(' · ')||'Pide los detalles del inmueble.'),'Historia 3 · '+cta),
   linkedin:lines(title,'\n'+body.slice(1).filter(Boolean).join(' '),'\n'+cta,contact),
   meta_headline:cleanedTitle(p.operation?[p.type||identity,'en '+p.operation,p.zone||''].join(' '):identity),
   meta_primary:lines(hook,title,...body.slice(1).filter(Boolean),cta),
   meta_cta:'Más información'
  };
  applyVideo(out,hook,body,cta);return out;
 }
 if(mode==='personal'){
  const topic=b.topic||'';
  const car={
   owners:['¿Estás pensando en vender tu propiedad?','Para preparar una venta, revisa el objetivo, el precio de salida y cómo vas a medir la difusión.','La estrategia puede cambiar después de las primeras visitas.'],
   expertise:['¿Qué hace un asesor antes de publicar un inmueble?','Un buen punto de partida es revisar el encargo, ordenar los datos y definir cómo vas a medir intereses y ofertas.','Lo importante es que sepas qué viene después y con qué información puedes decidir.'],
   advice:['Antes de publicar una propiedad, revisa esto.','Comprueba la documentación y separa los precios de oferta de los precios de cierre que puedas acreditar.','Define de antemano qué resultados justificarían revisar el precio.'],
   zone:[topic?'¿Qué conviene observar en '+topic+' antes de vender?':'¿Qué conviene observar en tu zona antes de vender?','Compara inmuebles parecidos y fíjate en ubicación, superficies y estado, no solo en el precio anunciado.','Verifica accesos y servicios que quieras mencionar antes de grabar.'],
   market:[topic?'Hablemos de '+topic+' con datos.':'¿Cómo leer el mercado antes de poner un precio?','Distingue precios de oferta y cierre y compara el mismo periodo para no mezclar realidades distintas.','Si publicas una cifra, acompáñala con fuente y fecha.'],
   behind:['Así se puede preparar una visita inmobiliaria.','Antes de una visita, repasa la ficha, revisa qué puedes mostrar y prepara las preguntas clave.','Después, registra observaciones para que el propietario pueda tomar decisiones.']
  }[b.personalType]??[];
  hook=variety===0?car[0]:variety===1?(topic?'Hablemos de '+topic+'.':'Tres cosas que conviene revisar antes de vender.'):'¿Qué comprobarías antes de dar el siguiente paso con una propiedad?';
  body=[topic&&b.personalType!=='zone'?'Tema: '+topic+'.':'',b.facts||car[1],car[2]].filter(Boolean);
  cta=b.personalType==='owners'?'Si eres propietario, escríbeme para hablar de tu venta.':ctas[tone];
  const out={feed_ig:lines(hook,'\n'+body.join('\n'),cta,contact),feed_fb:lines(hook,...body,'\n'+cta,contact),story:lines('Historia 1 · '+hook,'Historia 2 · '+body[0],'Historia 3 · '+cta),linkedin:lines(topic||personalLabels[b.personalType],'\n'+body.join(' '),'\n'+cta,contact),meta_headline:cleanedTitle(topic||personalLabels[b.personalType]),meta_primary:lines(hook,...body,cta),meta_cta:'Más información'};
  applyVideo(out,hook,body.slice(b.topic&&b.personalType!=='zone'&&body.length>2?1:0),cta);return out;
 }
 const e=b.invite??{title:'Open House'}, p=b.property??{};
 const dates=[e.day,e.time,e.time&&e.timezone].filter(Boolean).join(' · ');
 const invitationBody=[p.title,p.zone,e.location,dates,p.price?'Precio: '+p.price:'',(p.facts??[]).join(' · '),b.facts].filter(Boolean);
 hook=variety===1?'¿Quieres conocer el inmueble en una visita abierta?':variety===2?'Preparamos una visita para que puedas ver el inmueble y hacer preguntas.':'Te invito a '+e.title+'.';
 cta=e.rsvp?'Confirma tu asistencia: '+e.rsvp+'.':'Escríbeme para confirmar tu asistencia.';
 body=[[p.title,p.zone].filter(Boolean).join(' · '),[dates,e.location].filter(Boolean).join(' · '),b.facts].filter(Boolean);
 const invite=lines(hook,...invitationBody,'\n'+cta,contact);
 const out={invitation:invite,feed_ig:lines(hook,...invitationBody,'\n'+cta,contact),feed_fb:lines(e.title,hook,...invitationBody,'\n'+cta,contact),
  story:lines('Historia 1 · '+e.title,'Historia 2 · '+([dates,e.location].filter(Boolean).join(' · ')||'Consulta los detalles de la visita.'),'Historia 3 · '+cta),
  linkedin:lines(e.title,'\n'+hook,...invitationBody,'\n'+cta,contact),
  meta_headline:cleanedTitle(e.title),meta_primary:invite,meta_cta:'Más información',
  checklist:lines('ANTES','☐ Confirma permiso del propietario, fecha, franja, zona horaria y aforo.','☐ Confirma qué ubicación será pública y cómo se gestionará la asistencia.','☐ Revisa imágenes, ficha, precio y responsable de recepción.','☐ Prepara cartel, plano, recorrido, preguntas y material de seguimiento.','\nDURANTE','☐ Registra asistencia y autorización de contacto cuando corresponda.','☐ Recoge interés, preguntas y próximos pasos.','\nDESPUÉS','☐ Consolida visitas, envía seguimiento solo a quien corresponda y registra resultados para el propietario.',
    !e.day?'☐ Completa una fecha válida antes de publicar.':'',e.time&&!e.timezone?'☐ Indica la zona horaria.':'')
 };
 applyVideo(out,hook,body,cta,true);return out;
}
export function compatibleDrafts(raw,allowed){
 try{
   const obj=typeof raw==='string'?JSON.parse(raw):raw;
   if(!obj||typeof obj!=='object'||Array.isArray(obj))return {};
   return Object.fromEntries(Object.entries(obj).filter(([k,v])=>allowed.includes(k)&&v&&typeof v.text==='string'&&['manual','ai'].includes(v.source)).map(([k,v])=>[k,{text:str(v.text,12000),source:v.source}]));
 }catch{return {}}
}
export function mergeLate(current,revisions,snapshot,next){
 const out={...current};
 for(const [k,v] of Object.entries(next))if((revisions[k]??0)===(snapshot[k]??0))out[k]=v;
 return out;
}
