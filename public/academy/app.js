'use strict';
const $=id=>document.getElementById(id);
const e=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const STORE='one-academy-practice-v1';
const empty=()=>({done:{},draft:{},last:null});
let data=empty();
try{const x=JSON.parse(localStorage.getItem(STORE));if(x?.done&&x?.draft)data=x}catch{}
const save=()=>{try{localStorage.setItem(STORE,JSON.stringify(data))}catch{}};
const val=(id,label,def)=>data.draft[id]?.[label]??def;
const money=x=>'₲'+Number(x).toLocaleString('es-PY',{maximumFractionDigits:0});
const property=()=>({title:val('cartera','Título','Casa Jardín'),area:val('cartera','Barrio','Mburucuyá'),price:val('cartera','Precio en guaraníes',980000000),bed:val('cartera','Dormitorios',3),m2:val('cartera','Superficie construida (m²)',180),cover:val('cartera','Portada','fachada')});
let chosen=null, index=0, finished=false;
const example=(html)=>'<div class="example">'+html+'</div>';
const image=(other=false)=>'<img class="house" src="/demo/casa.svg" alt="Ilustración de una vivienda ficticia" '+(other?'style="transform:scaleX(-1)"':'')+'>';
function acm(){const x=['A','B','C'].map((a,i)=>Number(val('acm','Comparable '+a+' (₲/m²)',[5100000,5450000,5700000][i]))).sort((a,b)=>a-b);return [Math.round((x[0]+x[1])/2*Number(property().m2)),Math.round((x[1]+x[2])/2*Number(property().m2))]}
function view(name){
 const p=property(), facts=e(p.bed)+' dormitorios · '+e(p.m2)+' m²';
 const desc=e(val('pdf','Descripción comercial','Casa con jardín, galería y tres dormitorios.'));
 switch(name){
 case 'cover':return '<fieldset class="example"><legend>Foto de portada</legend><div class="choose"><label>'+image()+'<input type="radio" name="Portada" value="fachada" '+(p.cover==='fachada'?'checked':'')+'> Fachada</label><label>'+image(true)+'<input type="radio" name="Portada" value="jardin" '+(p.cover==='jardin'?'checked':'')+'> Jardín (muestra)</label></div></fieldset>';
 case 'property':return example(image(p.cover==='jardin')+'<h3>'+e(p.title)+'</h3><p>'+e(p.area)+' · '+facts+'</p>');
 case 'pdf':return example('<p class="eyebrow">FICHA COMERCIAL · MUESTRA</p><h3>'+e(p.title)+'</h3><p>'+desc+'</p><p>'+facts+'</p>'+(val('pdf','Mostrar precio','Sí')==='Sí'?'<p>'+money(p.price)+'</p>':''));
 case 'landing':return example(image(p.cover==='jardin')+'<p class="eyebrow">ESCAPARATE DE EJEMPLO</p><h3>'+e(val('landing','Titular',p.title))+'</h3><p>'+desc+'</p><p>'+facts+(val('landing','Ubicación visible','Solo barrio')==='Solo barrio'?' · '+e(p.area):'')+'</p>'+(val('landing','Plano','Marcar imagen como plano')==='Marcar imagen como plano'?'<details><summary>Ver plano de ejemplo (imagen)</summary><img class="house" src="/academy/plano.svg" alt="Plano esquemático ficticio de Casa Jardín"></details>':''));
 case 'ecard':return example('<p class="eyebrow">MI ECARD · MUESTRA</p><h3>'+e(val('perfil','Nombre profesional','Lucía Duarte'))+'</h3><p>'+e(val('perfil','Marca o inmobiliaria','Estudio Duarte'))+'</p><p>'+e(val('ecard','Presentación profesional','Especialista en viviendas en Asunción'))+'</p><p class="dim">'+e(val('perfil','Correo comercial','lucia@example.invalid'))+'</p>');
 case 'acm':{const [a,b]=acm();return example('<p class="eyebrow">3 COMPARABLES FICTICIOS · '+e(val('acm','Tipo de precio','Publicado'))+'</p><h3>'+money(a)+' a '+money(b)+'</h3><p>Rango de práctica para '+e(p.m2)+' m².</p><p>'+e(val('acm','Justificación',''))+'</p>')}
 case 'import':{const urls=String(val('importar','URLs de práctica','')).trim().split(/\s+/).filter(Boolean);const count=new Set(urls).size;return example('<p>'+count+' enlaces únicos · '+(urls.length-count)+' duplicado(s)</p><p>Casa Jardín y/o Apartamento Mirador · datos ficticios</p>')}
 case 'task':return example('<p>Por hacer · '+e(val('hoy','Fecha de seguimiento','2027-01-08'))+'</p><h3>'+e(val('hoy','Nombre o título','Llamar a Valeria para revisar las visitas'))+'</h3>');
 case 'report':return example('<p class="eyebrow">INFORME AL PROPIETARIO · MUESTRA</p><h3>'+e(p.title)+'</h3><p>'+e(val('informe','Desde','2027-01-01'))+' a '+e(val('informe','Hasta','2027-01-08'))+' · '+e(val('informe','Visitas','3'))+' visitas</p><p>'+e(val('informe','Próxima recomendación','Revisar el precio tras la próxima visita.'))+'</p>');
 case 'match':{const yes=norm(val('difusion','Barrio buscado','Mburucuyá'))===norm(p.area)&&Number(val('difusion','Presupuesto máximo',1050000000))>=Number(p.price)&&Number(val('difusion','Dormitorios mínimos',3))<=Number(p.bed);return example('<h3>'+(yes?'1 coincidencia':'Sin coincidencias')+'</h3><p>'+e(p.title)+' · '+e(p.area)+' · '+money(p.price)+'</p>')}
 case 'flyer':return example('<div class="flyer"><p class="eyebrow">'+e(val('marketing','Tipo de flyer','Inmueble'))+'</p>'+image(p.cover==='jardin')+'<h3>'+e(val('marketing','Tipo de flyer','Inmueble')==='Marca personal'?val('perfil','Nombre profesional','Lucía Duarte'):p.title)+'</h3><p>'+e(val('marketing','Llamado a la acción','Solicita una visita'))+'</p></div>');
 case 'staging':return example('<p class="eyebrow">STAGING VIRTUAL · MUESTRA</p><div class="compare">'+image()+'<div class="after" id="after"><span aria-hidden="true">🪴 🪑</span></div></div><div class="compare-labels"><span>Después</span><span>Antes</span></div><label>Comparar antes y después<input id="slide" class="range" type="range" min="0" max="100" value="80"></label><p>'+e(val('foto','Estilo','Contemporáneo'))+' · '+e(val('foto','Tipo de estancia','Jardín'))+'</p>');
 case 'video':return example('<p class="eyebrow">GUION DE MUESTRA · '+e(val('video','Formato','9:16'))+' · '+e(val('video','Duración','15 s'))+'</p><ol><li>'+e(val('video','Primera escena','Portada'))+' — '+e(val('video','Gancho','¿Buscas una casa con jardín en Asunción?'))+'</li><li>Muestra dos detalles del inmueble.</li><li>'+e(val('video','Llamado a la acción','Escríbeme y agendamos una visita.'))+'</li></ol>');
 default:return '';
 }
}
function download(name){
 const p=property();
 if(name==='flyer'){const title=val('marketing','Tipo de flyer','Inmueble')==='Marca personal'?val('perfil','Nombre profesional','Lucía Duarte'):p.title;const s='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="800" viewBox="0 0 640 800"><rect width="640" height="800" fill="#17171c"/><path d="M75 515V340L320 145l245 195v175z" fill="#fd7988"/><path d="M265 515V400h110v115z" fill="#17171c"/><text x="320" y="630" text-anchor="middle" fill="white" font-size="30" font-family="sans-serif">'+e(title.slice(0,35))+'</text><text x="320" y="690" text-anchor="middle" fill="white" font-size="22" font-family="sans-serif">'+e(val('marketing','Llamado a la acción','Solicita una visita').slice(0,46))+'</text><text x="320" y="755" text-anchor="middle" fill="#fd7988" font-size="14" font-family="sans-serif">MUESTRA ONE ACADEMY</text></svg>';return file(new Blob([s],{type:'image/svg+xml'}),'ONE-Academy-Flyer.svg')}
 const lines= name==='acm'?['Análisis comparativo de mercado',p.title, '3 comparables ficticios: '+val('acm','Tipo de precio','Publicado'), 'Rango: PYG '+acm().join(' a PYG '),val('acm','Justificación','')]:name==='report'?['Informe al propietario',p.title,val('informe','Desde','2027-01-01')+' a '+val('informe','Hasta','2027-01-08'),val('informe','Visitas','3')+' visitas',val('informe','Próxima recomendación','Revisar el precio tras la próxima visita.')]:['Ficha comercial',p.title,p.area+' | '+p.bed+' dormitorios | '+p.m2+' m²',val('pdf','Descripción comercial','Casa con jardín, galería y tres dormitorios.'),val('pdf','Mostrar precio','Sí')==='Sí'?'Precio: PYG '+p.price:''];
 const wrap=line=>String(line).replace(/[^\x20-\xff]/g,' ').match(/.{1,76}(?:\s|$)|.{1,76}/g)||[''];
 const pdfstr=s=>s.replace(/[\\()]/g,z=>'\\'+z).replace(/[^\x20-\x7e]/g,z=>'\\'+z.charCodeAt(0).toString(8).padStart(3,'0'));
 const content='BT /F1 14 Tf 50 770 Td 24 TL '+['ONE Academy | Datos ficticios', ...lines.flatMap(wrap)].map(t=>'('+pdfstr(t)+') Tj T*').join('\n')+' ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream'];
 let pdf='%PDF-1.4\n', offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n'}const xref=pdf.length;pdf+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
 file(new Blob([pdf],{type:'application/pdf'}),'ONE-Academy-'+name+'.pdf');
}
function file(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
function changeHash(value){history.replaceState(null,'',value?('#'+value):location.pathname)}
function switchView(name){for(const id of ['home','work','preview'])$(id).hidden=id!==name;window.scrollTo({top:0,behavior:'instant'})}
function home(restore=''){changeHash('');switchView('home');renderModules();if(restore)document.querySelector('[data-id="'+restore+'"]')?.focus();else $('main').focus()}
function start(id,at){chosen=lessons.find(x=>x[0]===id);if(!chosen)return;index=Math.max(0,Math.min(chosen[4].length-1,Number(at)||0));finished=false;data.last={id,index};save();changeHash(id+'/'+(index+1));switchView('work');renderWork()}
function renderModules(){
 const q=norm($('search').value.trim());const count=lessons.filter(l=>data.done[l[0]]).length;
 $('progress-text').textContent=count+' de '+lessons.length+' ejercicios completados';
 $('progress').value=count;$('progress').max=lessons.length;
 $('resume').textContent=data.last?'Continuar práctica':'Empezar desde cero';
 const groups=['Primeros pasos','Cartera','Seguimiento','Operaciones','Estudio','Integraciones'];
 $('modules').innerHTML=groups.map(g=>{const cards=lessons.filter(l=>g===l[1]&&norm(l.slice(0,4).join(' ')+' '+l[4].map(s=>s.screen).join(' ')).includes(q));return cards.length?'<div class="group"><h3>'+g+'</h3><div class="grid">'+cards.map(l=>'<button type="button" class="tile" data-id="'+l[0]+'"><strong>'+e(l[2])+'</strong><span>'+(data.done[l[0]]?'✓ Completado · ':'')+l[4].length+' pasos</span></button>').join('')+'</div></div>':''}).join('')||'<p class="notice">No hay lecciones con ese término. Prueba «PDF», «landing» o «ACM».</p>';
}
function inputMarkup(o,s,i){
 const id='input-'+i,v=val(chosen[0],o.label,o.value);
 if(o.type==='select')return '<label for="'+id+'">'+e(o.label)+'<select id="'+id+'" name="'+e(o.label)+'">'+o.options.map(a=>'<option'+(v===a?' selected':'')+'>'+e(a)+'</option>').join('')+'</select></label>';
 if(o.type==='textarea')return '<label for="'+id+'">'+e(o.label)+'<textarea required maxlength="2500" id="'+id+'" name="'+e(o.label)+'">'+e(v)+'</textarea></label>';
 const min=o.type==='number'?' step="1" min="0" max="'+(o.label.includes('(0–10)')?'10':'1000000000000')+'"':'';
 return '<label for="'+id+'">'+e(o.label)+'<input id="'+id+'" name="'+e(o.label)+'" type="'+o.type+'" value="'+e(v)+'" required maxlength="160"'+min+'></label>';
}
function renderWork(msg=''){
 const [id,group,title,path,steps]=chosen, s=steps[index],next=lessons[lessons.indexOf(chosen)+1];
 $('work').innerHTML='<div class="top-work"><button class="quiet" type="button" id="catalog-back">← Todas las lecciones</button></div><p class="eyebrow">'+e(group.toUpperCase())+'</p><h2 tabindex="-1" id="lesson-title">'+e(title)+'</h2><p class="where">En ONE · '+e(path)+'</p>'+
 (finished?'<div class="panel narrow"><p class="good" role="status">✓ Ejercicio completado. '+e(msg||s.result||'Práctica guardada.')+'</p><div class="row">'+(next?'<button type="button" class="primary" data-next="'+next[0]+'">Siguiente lección: '+e(next[2])+'</button>':'')+'<button type="button" class="quiet" id="done-back">Volver al catálogo</button><button type="button" class="quiet" id="repeat">Repetir</button></div></div>':
 '<div class="work-grid"><div class="panel"><h3>'+e(s.screen)+'</h3><form id="exercise">'+s.fields.map((o,i)=>inputMarkup(o,s,i)).join('')+(s.view?view(s.view):'')+(msg?'<p role="status" class="good">'+e(msg)+'</p>':'')+'<p role="alert" id="error" class="bad" hidden></p><div class="row actions">'+(index?'<button type="button" id="prev" class="quiet">Paso anterior</button>':'')+'<button id="submit" class="primary" type="submit">'+e(s.action)+'</button></div></form></div><aside class="tip"><p class="eyebrow">PASO '+(index+1)+' DE '+steps.length+'</p><p>'+e(s.why)+'</p><p class="notice">Los datos de ejemplo se pueden editar. Nada se envía al CRM real.</p></aside></div>');
 $('lesson-title').focus({preventScroll:true});
 $('catalog-back').onclick=()=>home(id);
 if(finished){$('done-back').onclick=()=>home(id);$('repeat').onclick=()=>start(id,0);$('work').querySelector('[data-next]')?.addEventListener('click',ev=>start(ev.target.dataset.next,0));return}
 if($('prev'))$('prev').onclick=()=>start(id,index-1);
 const range=$('slide');
 if(range){const draw=()=>{$('after').style.clipPath='inset(0 '+(100-Number(range.value))+'% 0 0)'};range.oninput=draw;draw()}
 $('exercise').onsubmit=ev=>{
  ev.preventDefault();const update=Object.fromEntries(new FormData(ev.currentTarget));
  let error='';
  if(update['URLs de práctica']){const all=update['URLs de práctica'].trim().split(/\s+/);if(all.length>30||all.some(raw=>{try{return !['https:','http:'].includes(new URL(raw).protocol)}catch{return true}}))error='Introduce hasta 30 URLs completas (una por línea).'}
  for(const [k,v] of Object.entries(update))if(!String(v).trim())error='Completa los campos antes de continuar.';
  if(update['Desde']&&update['Hasta']&&update['Desde']>update['Hasta'])error='La fecha de inicio debe ser anterior o igual a la de fin.';
  if(update['Hora de inicio']&&update['Hora de inicio']>=update['Hora de fin'])error='La hora de fin debe ser posterior a la de inicio.';
  if(error){$('error').textContent=error;$('error').hidden=false;return}
  data.draft[id]={...data.draft[id],...update};save();
  if(s.download)download(s.download);
  let result=s.result||'';
  if(s.copy)result='Accede a la vista de muestra desde el enlace del ejercicio.';
  if(index+1<steps.length){start(id,index+1);return}
  data.done[id]=true;data.last=next?{id:next[0],index:0}:null;save();finished=true;renderWork(result);
  if(s.copy){const a=document.createElement('a');a.href='#escaparate';a.className='browser-btn';a.textContent='Abrir escaparate de muestra';$('done-back').parentElement.prepend(a);const status=$('work').querySelector('[role=status]');navigator.clipboard?.writeText(a.href).then(()=>{status.textContent='✓ Ejercicio completado. Enlace de muestra copiado. No se publicó ningún inmueble.'},()=>{})}
 };
}
function route(){
 const hash=location.hash.slice(1);
 if(hash==='escaparate'){switchView('preview');$('preview').innerHTML='<section class="preview-panel"><p class="eyebrow">ONE ACADEMY · DATOS FICTICIOS</p><h2>Escaparate de muestra</h2>'+view('landing')+'<a class="browser-btn" href="/academy/index.html">Volver a ONE Academy</a><p class="notice">Los cambios de práctica solo aparecen en este navegador. En otro navegador verás la Casa Jardín de muestra.</p></section>';$('main').focus();return}
 const [id,n]=hash.split('/');if(lessons.some(l=>l[0]===id))start(id,(Number(n)||1)-1);else home()
}
$('resume').onclick=()=>start(data.last?.id||lessons[0][0],data.last?.index||0);
$('search').oninput=renderModules;
$('modules').onclick=ev=>{const button=ev.target.closest('[data-id]');if(button)start(button.dataset.id,0)};
$('reset').onclick=()=>{if(confirm('¿Borrar todos los datos de práctica y el progreso de este navegador?')){data=empty();save();home()}};
addEventListener('hashchange',route);
route();
