const {font,video}=require('./showcase-model.cjs');
const voice=require('./showcase-voice.cjs');
const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const safeUrl=(v,origin)=>{
 if(typeof v!=='string'||!v.trim())return '';
 try{const u=new URL(v,origin),o=new URL(origin);return u.protocol==='https:'&&!u.username&&!u.password&&(u.origin===o.origin||u.hostname==='ujdddpoxzckebuxwhiak.supabase.co')?u.href:'';}catch{return '';}
};
function contrast(color){
 const c=String(color).slice(1).match(/.{2}/g)||[];
 if(c.length!==3)return '#fff';
 const [r,g,b]=c.map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*r+.7152*g+.0722*b>.179?'#101014':'#ffffff';
}
const money=(n,c)=>n!==null&&c?new Intl.NumberFormat('es-PY',{style:'currency',currency:c,maximumFractionDigits:c==='PYG'?0:2,currencyDisplay:c==='PYG'?'symbol':'code'}).format(n):'';
const number=(n)=>new Intl.NumberFormat('es-PY',{maximumFractionDigits:2}).format(n);
function render(d,urls,{origin='https://one.trazo.digital',slug='',preview=false,directVoice=false,status='Disponible',voiceLive=false,bookingUrl=''}={}){
 const b=d.brand||{}, [primary,secondary,surface]=b.colors;
 const colors=[primary,secondary,surface].map((x,i)=>/^#[0-9a-f]{6}$/i.test(x||'')?x:['#E51C39','#17171C','#FFFFFF'][i]);
 const main=colors[0], dark=colors[1], paper=colors[2];
 const canonical=slug?origin+'/inmueble/'+encodeURIComponent(slug):origin;
 const place=[d.area,d.city,d.region,d.country].filter(Boolean).join(' · ');
 const price=money(d.price,d.currency);
 const description=(d.description||[d.type,d.operation,place].filter(Boolean).join(' · ')||'Escaparate inmobiliario TRAZO ONE').slice(0,200);
 const photos=(urls.photos||[]).map(u=>safeUrl(u,origin)).filter(Boolean);
 const cover=photos[0],logo=safeUrl(urls.logo,origin),plan=safeUrl(urls.plan,origin),imagePlan=!!plan&&d.planType==='image';
 const helpful=[[d.built,'m² construidos'],[d.land,'m² de terreno'],[d.bedrooms,'Dormitorios'],[d.bathrooms,'Baños'],[d.parking,'Estacionamientos']].filter(([n])=>n!=null&&n>0);
 const mapLabel=d.address||[d.area,d.city,d.country].filter(Boolean).join(', ');
 const mapHref=mapLabel?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(mapLabel):'';
 const mail=b.email?'mailto:'+b.email+'?subject='+encodeURIComponent('Consulta: '+d.title):'';
 const tel=b.phone?'tel:'+b.phone:'';
 const clip=video(d.videoUrl);
 let videoEmbed='';
 if(!preview&&clip){
  const u=new URL(clip);
  if(u.hostname==='www.youtube.com')videoEmbed='https://www.youtube-nocookie.com/embed/'+encodeURIComponent(u.searchParams.get('v'));
  else if(u.hostname==='vimeo.com')videoEmbed='https://player.vimeo.com/video/'+u.pathname.slice(1)+'?dnt=1';
 }
 const videoFrame=videoEmbed?'<details class="video"><summary class="quiet">Ver el vídeo aquí</summary><iframe title="Vídeo del inmueble" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation" allow="fullscreen; picture-in-picture" allowfullscreen src="'+esc(videoEmbed)+'"></iframe></details>':'';

 const agent=[b.name,b.role].filter(Boolean).join(' · ');
 const company=b.company||'TRAZO ONE';
 const cta=(href,label,classes='button',newTab=false)=>href?'<a class="'+classes+'" href="'+esc(href)+'"'+(newTab?' target="_blank" rel="noopener noreferrer"':'')+'>'+esc(label)+'</a>':'';
 const detailLabels=[plan?'plano':'',clip?'vídeo':'',mapHref?'ubicación':''].filter(Boolean);
 const detailTitle=new Intl.ListFormat('es',{style:'long',type:'conjunction'}).format(detailLabels).replace(/^./,c=>c.toUpperCase());
 const voicePanel=voice.panel(d,{preview,status,voiceLive,bookingUrl});
 const draft=preview?'<div class="flag">Vista previa privada · no publicada</div>':'';
 return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>'+esc(d.title)+' | '+esc(company)+'</title><meta name="description" content="'+esc(description)+'">'+(!preview?'<link rel="canonical" href="'+esc(canonical)+'"><meta property="og:type" content="website"><meta property="og:url" content="'+esc(canonical)+'"><meta property="og:title" content="'+esc(d.title)+'"><meta property="og:description" content="'+esc(description)+'">'+(cover?'<meta property="og:image" content="'+esc(cover)+'"><meta name="twitter:card" content="summary_large_image">':''):'')+'<style>'+
 ':root{--accent:'+main+';--accent-text:'+contrast(main)+';--dark:'+dark+';--dark-text:'+contrast(dark)+';--paper:'+paper+';--ink:'+contrast(paper)+';--headline:'+font(b.font,'Georgia, serif')+';--body:'+font(b.secondFont)+'}'+
 '*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 var(--body);overflow-wrap:anywhere}a{color:inherit}img{display:block;width:100%;height:auto}.max{width:min(1120px,calc(100% - 32px));margin:auto}.flag{padding:9px 16px;text-align:center;background:#fbe7a7;color:#332900;font-weight:700}.top{background:var(--paper);border-bottom:1px solid #8883}.top-inner{min-height:74px;padding:12px 0;display:flex;align-items:center;justify-content:space-between;gap:14px}.identity{display:flex;align-items:center;gap:12px}.logo{width:auto;max-width:145px;max-height:54px;object-fit:contain;background:white;padding:5px;border-radius:8px}.wordmark{font-weight:750}.eyebrow{font-size:.77rem;letter-spacing:.14em;text-transform:uppercase;font-weight:750}.hero{background:var(--dark);color:var(--dark-text);position:relative;overflow:hidden}.hero .max{display:grid;grid-template-columns:1fr 1.18fr;align-items:stretch;min-height:440px}.hero-copy{padding:64px 32px 64px 0;display:flex;flex-direction:column;justify-content:center;align-items:flex-start}.accent-mark{width:38px;height:4px;background:var(--accent);border-radius:8px;margin-bottom:18px}h1,h2{font-family:var(--headline);line-height:1.04;margin:0 0 15px}h1{font-size:clamp(2rem,4.7vw,5rem);letter-spacing:-.04em}h2{font-size:clamp(1.7rem,3vw,2.6rem)}.hero p{margin:2px 0 14px}.price{font-size:1.36rem;font-weight:750;margin:12px 0 16px}.hero-media{height:min(68vw,520px);min-height:100%;background:#73828a33;overflow:hidden}.hero-media img{width:100%;height:100%;object-fit:cover}.hero.no-photo .max{grid-template-columns:1fr;min-height:300px}.padded{padding:45px 0;border-bottom:1px solid #8883}.split{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:38px}.prose{white-space:pre-wrap;margin:0;font-size:1.04rem}.facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:0}.fact{border:1px solid #8884;border-radius:13px;padding:14px}.fact b{display:block;font-size:1.3rem}.gallery{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.gallery img{aspect-ratio:4/3;object-fit:cover;border-radius:10px;background:#8882}.floor-plan{margin:15px 0 0}.floor-plan img{max-width:760px;max-height:70vh;object-fit:contain;object-position:left center;border-radius:10px;border:1px solid #8884}.pair{display:flex;flex-wrap:wrap;gap:10px}.video{margin:14px 0}.video summary{cursor:pointer}.video iframe{display:block;width:100%;max-width:760px;aspect-ratio:16/9;border:0;border-radius:12px;background:#1a1a1e;margin-top:8px}.button,.quiet{display:inline-flex;font-weight:750;padding:11px 16px;border-radius:9px;text-decoration:none;line-height:1.33;align-items:center;min-height:44px}.button{background:var(--accent);color:var(--accent-text)}.quiet{border:1px solid #8887}a:focus-visible{outline:2px solid currentColor;outline-offset:3px}.contact{background:var(--dark);color:var(--dark-text);border-radius:16px;padding:32px}.contact p{margin:5px 0 16px}.footer{padding:25px 0;font-size:.82rem}small{opacity:.79}.footer a{margin-left:8px}@media(max-width:720px){.hero .max{width:100%;grid-template-columns:1fr;min-height:0}.hero-copy{padding:37px 20px;order:2}.hero-media{min-height:0;height:clamp(210px,64vw,370px);order:1}.hero.no-photo .max{min-height:0}.split{grid-template-columns:1fr;gap:19px}.gallery{grid-template-columns:repeat(2,minmax(0,1fr))}.padded{padding:32px 0}.logo{max-width:105px}.top .quiet{display:none}}'+
 (d.voiceEnabled?voice.css:'')+'</style></head><body>'+draft+'<header class="top"><div class="max top-inner"><div class="identity">'+(logo?'<img class="logo" src="'+esc(logo)+'" alt="Logotipo de '+esc(company)+'">':'')+'<div><div class="wordmark">'+esc(company)+'</div><small>'+esc(agent)+'</small></div></div><a class="quiet" href="#contacto">Contacto</a></div></header>'+
 '<main>'+(directVoice?voicePanel:'')+'<section class="hero'+(cover?'':' no-photo')+'"><div class="max"><div class="hero-copy"><div class="accent-mark"></div><small class="eyebrow">'+esc([d.operation,d.type].filter(Boolean).join(' · ')||'Propiedad')+'</small><h1>'+esc(d.title)+'</h1>'+(place?'<p>'+esc(place)+'</p>':'')+(price?'<div class="price">'+esc(price)+'</div>':'')+'<a class="button" href="#contacto">Me interesa esta propiedad</a>'+(d.voiceEnabled?'<a class="quiet" style="margin-top:10px" href="#asistente">Consultar con el asistente IA</a>':'')+'</div>'+(cover?'<div class="hero-media"><img alt="Fotografía principal del inmueble" fetchpriority="high" src="'+esc(cover)+'"></div>':'')+'</div></section>'+
 (!directVoice?voicePanel:'')+
 ((d.description||d.features||helpful.length)?'<section class="padded"><div class="max split"><div><div class="eyebrow">Conoce el inmueble</div><h2>Los detalles</h2>'+(d.description?'<p class="prose">'+esc(d.description)+'</p>':'')+(d.features?'<p class="prose">'+esc(d.features)+'</p>':'')+'</div>'+(helpful.length?'<div class="facts">'+helpful.map(([n,l])=>'<div class="fact"><b>'+esc(number(n))+'</b>'+esc(l)+'</div>').join('')+'</div>':'')+'</div></section>':'')+
 (photos.length>1?'<section class="padded"><div class="max"><div class="eyebrow">Recorrido visual</div><h2>Galería de fotos</h2><div class="gallery">'+photos.map((u,i)=>'<a href="'+esc(u)+'" aria-label="Abrir foto '+(i+1)+'"><img loading="lazy" decoding="async" src="'+esc(u)+'" alt="Fotografía del inmueble '+(i+1)+'"></a>').join('')+'</div></div></section>':'')+
 ((plan||clip||mapHref)?'<section class="padded"><div class="max"><div class="eyebrow">Explora la propiedad</div><h2>'+esc(detailTitle)+'</h2>'+(mapLabel?'<p>'+esc(mapLabel)+(d.address?'':' · ubicación orientativa')+'</p>':'')+'<div class="pair">'+cta(plan,imagePlan?'Abrir imagen del plano':'Abrir plano en PDF','quiet',!preview)+cta(clip,'Ver vídeo','quiet')+cta(mapHref,'Ver en el mapa','quiet')+'</div>'+(imagePlan?'<figure class="floor-plan"><img src="'+esc(plan)+'" alt="Plano del inmueble" loading="lazy"></figure>':'')+videoFrame+'</div></section>':'')+
 '<section class="padded" id="contacto"><div class="max contact"><div class="eyebrow">Tu asesor inmobiliario</div><h2>'+esc(b.name||company)+'</h2><p>'+esc(b.name?'Consulta disponibilidad, más detalles o una visita.':'Solicita más información al profesional que compartió esta ficha.')+'</p><div class="pair">'+(bookingUrl&&/^https:\/\/one\.trazo\.digital\/api\/visit-booking\?token=[a-f0-9-]{36}$/i.test(bookingUrl)?cta(bookingUrl,'Reservar visita','button',true):'')+cta(mail,'Pedir información por correo')+cta(tel,'Llamar al agente')+'</div>'+(!mail&&!tel?'<small>Contacta con quien te compartió el enlace.</small>':'')+'</div></section></main>'+
 '<footer class="max footer"><small>Escaparate de '+esc(company)+' · Creado con TRAZO ONE</small><a href="'+esc(origin+'/privacidad')+'">Privacidad</a></footer></body></html>';
}
module.exports={render,safeUrl,contrast};

