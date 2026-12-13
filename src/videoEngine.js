import {pickVideoMime,defaultVideoTitle} from './videoOptions.mjs';
const sizes={'9:16':[720,1280],'1:1':[720,720],'16:9':[1280,720]};
export const videoFormats=Object.keys(sizes);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const ease=x=>x*x*(3-2*x);
async function image(url,signal){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000),abort=()=>controller.abort();
 signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 let blob;
 try{const response=await fetch(url,{signal:controller.signal});if(!response.ok)throw Error('No se pudo cargar una fotografía');blob=await response.blob();}
 finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort);}
 const objectUrl=URL.createObjectURL(blob);
 try{return await new Promise((ok,no)=>{
  const im=new Image();
  const finish=(err)=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);im.onload=null;im.onerror=null;if(err)no(err);else ok(im);};
  const timer=setTimeout(()=>finish(Error('Tiempo de carga agotado')),15000),cancel=()=>finish(Error('Cancelado'));
  signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted){cancel();return;}
  im.onload=()=>finish();im.onerror=()=>finish(Error('Fotografía no compatible. Prueba con JPG, PNG o WebP.'));im.src=objectUrl;
 });}finally{URL.revokeObjectURL(objectUrl);}
}
function renderFrames(duration,draw,progress,signal){
 return new Promise((ok,no)=>{
  let frame=0;const start=performance.now();
  function finish(err){cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',hidden);signal?.removeEventListener('abort',cancel);if(err)no(err);else ok();}
  function cancel(){finish(Error('Cancelado'))}
  function hidden(){if(document.hidden)finish(Error('Mantén la pestaña visible durante la exportación.'))}
  function tick(now){try{const t=(now-start)/1000;if(t>=duration){draw(duration-.01);finish();return}draw(t);progress(Math.min(99,Math.floor(t/duration*100)));frame=requestAnimationFrame(tick);}catch(e){finish(e);}}
  document.addEventListener('visibilitychange',hidden);signal?.addEventListener('abort',cancel,{once:true});
  if(signal?.aborted){cancel();return;}if(document.hidden){hidden();return;}
  frame=requestAnimationFrame(tick);
 });
}
function finishRecording(pending){
 return new Promise((ok,no)=>{
  const timeout=setTimeout(()=>no(Error('El navegador no terminó de exportar. Prueba otro formato o un vídeo más corto.')),15000);
  pending.then(v=>{clearTimeout(timeout);ok(v)},e=>{clearTimeout(timeout);no(e)});
 });
}
function crop(ctx,im,w,h,progress,index,motion){const z=motion==='Suave'?1.07:1.18,p=ease(clamp(progress,0,1)),base=Math.max(w/im.width,h/im.height),zoom=1+(z-1)*(index%2?p:1-p),iw=im.width*base*zoom,ih=im.height*base*zoom;const dx=(iw-w)*(.25+.5*(index%2?p:1-p)),dy=(ih-h)*(.25+.5*(index%3?p:1-p));ctx.drawImage(im,-dx,-dy,iw,ih)}
function text(ctx,t,x,y,max,size,color='#fff',weight='bold'){ctx.font=weight+' '+size+'px Arial,sans-serif';ctx.textBaseline='top';ctx.fillStyle=color;const words=String(t||'').split(/\s+/);let line='',rows=[];for(const word of words){const s=(line+' '+word).trim();if(line&&ctx.measureText(s).width>max){rows.push(line);line=word}else line=s}if(line)rows.push(line);rows=rows.slice(0,3);rows.forEach((l,i)=>ctx.fillText(l,x,y+i*size*1.17,max));return rows.length*size*1.17}
function brandColor(c){return /^#[0-9a-f]{6}$/i.test(c||'')?c:'#df1732'}
function formatPrice(p){return p?.price!=null&&p.price!==''&&Number.isFinite(Number(p.price))?new Intl.NumberFormat('es-PY',{maximumFractionDigits:2}).format(Number(p.price))+' '+(p.currency||''):''}
export function createVideoAudio(){
 const Audio=typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext);
 if(!Audio)return null;
 try{const audio=new Audio();void audio.resume().catch(()=>{});return audio}catch{return null}
}
export async function makeVideo({urls,profile,property,mode='property',format='9:16',fileType='auto',duration=20,motion='Marcado',music=true,showPrice=true,showContact=false,headline,cta='Agenda tu visita',logoUrl,audioContext,onWarning=()=>{},onProgress=()=>{},signal}){
 profile=profile||{};
 if(typeof MediaRecorder==='undefined'||typeof HTMLCanvasElement==='undefined'||!HTMLCanvasElement.prototype.captureStream)throw Error('Este navegador no permite exportar vídeo. Prueba Chrome en Android o escritorio.');
 if(!urls.length||urls.length>12)throw Error('Selecciona entre 1 y 12 fotografías.');
 const mime=pickVideoMime(fileType,m=>MediaRecorder.isTypeSupported(m),music);if(!mime)throw Error('Tu navegador no admite ese archivo de vídeo. Elige Automático u otro formato.');
 if(!Number.isFinite(duration)||duration<5||duration>60)throw Error('Duración de vídeo no válida.');
 const [w,h]=sizes[format]||sizes['9:16'],canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');const images=[];let logo=null;
 for(let i=0;i<urls.length;i++){if(signal?.aborted)throw Error('Cancelado');onProgress('Preparando fotografía '+(i+1)+' de '+urls.length,0);images.push(await image(urls[i],signal))}if(logoUrl){try{logo=await image(logoUrl,signal)}catch{if(signal?.aborted)throw Error('Cancelado');onWarning('No se pudo cargar el logotipo. Usé el nombre de marca.')}}
 const stream=canvas.captureStream(30),frames=new AbortController();let audio=audioContext||null,oscillators=[],rec;
 const cancelFrames=()=>frames.abort();signal?.addEventListener('abort',cancelFrames,{once:true});if(signal?.aborted)cancelFrames();
 try{
 if(music){if(!audio)audio=createVideoAudio();if(!audio||audio.state!=='running')onWarning('El navegador no permitió activar la música. Exporté un vídeo silencioso.');else{const dest=audio.createMediaStreamDestination(),master=audio.createGain();master.gain.value=.16;master.connect(dest);const t=audio.currentTime+.1;
 // Original synthesized ambient arpeggio; no external recording or licensed track.
 const chords=[[130.81,164.81,196,261.63],[110,130.81,164.81,220],[87.31,130.81,174.61,220],[98,146.83,196,246.94]];
 for(let n=0;n<duration*2;n++){const osc=audio.createOscillator(),g=audio.createGain(),start=t+n*.5,notes=chords[Math.floor(n/8)%chords.length];osc.type='sine';osc.frequency.value=notes[n%4];g.gain.setValueAtTime(0,start);g.gain.linearRampToValueAtTime(.18,start+.06);g.gain.exponentialRampToValueAtTime(.001,start+.65);osc.connect(g);g.connect(master);osc.start(start);osc.stop(start+.7);oscillators.push(osc)}for(const track of dest.stream.getAudioTracks())stream.addTrack(track)}}
 rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:2500000,audioBitsPerSecond:96000});const chunks=[];
 const output=new Promise((ok,no)=>{rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onerror=()=>no(Error('Error de codificación del vídeo'));rec.onstop=()=>ok(new Blob(chunks,{type:(rec.mimeType||mime).split(';')[0]}))});output.catch(()=>{});
 const primary=brandColor(profile.brand_color),M=Math.round(w*.065),end=3,body=Math.max(1,duration-end),per=body/images.length;
 function draw(t){ctx.globalAlpha=1;ctx.fillStyle='#151515';ctx.fillRect(0,0,w,h);if(t<body){const i=Math.min(images.length-1,Math.floor(t/per)),p=(t-i*per)/per;crop(ctx,images[i],w,h,p,i,motion);if(i<images.length-1&&p>.82){ctx.globalAlpha=(p-.82)/.18;crop(ctx,images[i+1],w,h,0,i+1,motion);ctx.globalAlpha=1}
 const g=ctx.createLinearGradient(0,h*.55,0,h);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.82)');ctx.fillStyle=g;ctx.fillRect(0,h*.55,w,h*.45);ctx.fillStyle=primary;ctx.fillRect(M,h*.73,48,6);let y=h*.75;y+=text(ctx,defaultVideoTitle(mode,headline,property,profile),M,y,w-2*M,Math.round(w*.05))+10;if(mode==='property'&&showPrice)y+=text(ctx,formatPrice(property),M,y,w-2*M,Math.round(w*.043))+8;text(ctx,(mode==='personal'?profile.job_title:[property?.area,property?.city].filter(Boolean).join(' · ')),M,y,w-2*M,Math.round(w*.028),'#fff','normal');
 }else{crop(ctx,images[images.length-1],w,h,1,images.length-1,motion);ctx.fillStyle='rgba(0,0,0,.76)';ctx.fillRect(0,0,w,h);ctx.fillStyle=primary;ctx.fillRect(M,h*.35,60,8);let y=h*.39;y+=text(ctx,cta,M,y,w-2*M,Math.round(w*.073))+18;y+=text(ctx,profile.display_name,M,y,w-2*M,Math.round(w*.043))+10;text(ctx,(showContact?[profile.phone,profile.business_email,profile.website]:[]).filter(Boolean).join(' · '),M,y,w-2*M,Math.round(w*.028),'#fff','normal')}
 if(logo){const s=Math.min(w*.22/logo.width,h*.09/logo.height);ctx.drawImage(logo,w-M-logo.width*s,M,logo.width*s,logo.height*s)}else text(ctx,profile.brand_name||profile.display_name,M,M,w-2*M,Math.round(w*.03));
 }
 draw(0);rec.start(1000);
 await Promise.race([
  renderFrames(duration,draw,v=>onProgress('Renderizando vídeo…',v),frames.signal),
  output.then(()=>{throw Error('La grabación terminó antes de tiempo.');})
 ]);
 if(rec.state!=='inactive')rec.stop();
 const blob=await finishRecording(output);if(!blob.size)throw Error('Vídeo vacío');onProgress('Vídeo generado',100);return blob;
 }finally{signal?.removeEventListener('abort',cancelFrames);frames.abort();if(rec&&rec.state!=='inactive')try{rec.stop()}catch{};for(const track of stream.getTracks())track.stop();for(const o of oscillators){try{o.stop()}catch{}}if(audio)await audio.close().catch(()=>{})}
}
