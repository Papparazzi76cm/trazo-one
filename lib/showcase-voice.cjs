const crypto=require('node:crypto');
const script=require('./showcase-voice-script.cjs');
const sdk='<script defer src="https://unpkg.com/@elevenlabs/client@1.44.0/dist/lib.iife.js" integrity="sha384-1G8+7HS0PsD+8AUXineV7cwYhO1DetRfX5qYpakhodjTviDXBTeePs99hp42k3Mf" crossorigin="anonymous"></script>';
const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
// Explicit allowlist. Do not send internal IDs, contact data, draft/owner data, paths or media.
function facts(d,status){
 const v={titulo:d.title,operacion:d.operation,tipo:d.type,disponibilidad:status,ciudad:d.city,zona:d.area,region:d.region,pais:d.country,descripcion_publica:d.description,caracteristicas_publicas:d.features,precio_publicado:d.price===null?'No publicado':d.price,moneda:d.currency,m2_construidos:d.built,m2_terreno:d.land,dormitorios:d.bedrooms,banos:d.bathrooms,estacionamientos:d.parking};
 if(d.address)v.direccion_publicada=d.address;
 return JSON.stringify(v);
}
function intro(d,status){
 const bits=[];
 if(d.operation==='Venta')bits.push('Es una propiedad anunciada en venta');
 else if(d.operation==='Alquiler')bits.push('Es una propiedad anunciada en alquiler');
 if(d.area||d.city)bits.push('en '+[d.area,d.city].filter(Boolean).join(', '));
 const name=String(d.title||'').trim().replace(/[<>]/g,'').slice(0,120);
 const facts=[];
 if(d.bedrooms>0)facts.push(d.bedrooms+' dormitorios');
 if(d.bathrooms>0)facts.push(d.bathrooms+' baños');
 if(d.parking>0)facts.push(d.parking+' plazas de estacionamiento');
 return [name?'Estás viendo '+name+'.':'',bits.length?bits.join(' ')+'.':'',facts.length?'Tiene '+facts.join(', ')+'.':'',status==='Reservado'?'Figura como reservada.':''].filter(Boolean).join(' ')||'Puedo orientarte sobre la ficha pública.';
}
function csp(base){
 const hash=crypto.createHash('sha256').update(script).digest('base64');
 return base+"; script-src 'sha256-"+hash+"' https://unpkg.com https://cdn.jsdelivr.net 'wasm-unsafe-eval'; connect-src 'self' https://api.elevenlabs.io wss://api.elevenlabs.io https://api.us.elevenlabs.io wss://api.us.elevenlabs.io https://livekit.rtc.elevenlabs.io wss://livekit.rtc.elevenlabs.io https://unpkg.com https://cdn.jsdelivr.net; media-src 'self' blob:; worker-src 'self' blob: https://unpkg.com https://cdn.jsdelivr.net";
}
const css='#one-floating-voice{position:fixed;z-index:60;right:max(15px,env(safe-area-inset-right));bottom:max(15px,env(safe-area-inset-bottom));display:inline-flex;align-items:center;gap:8px;max-width:calc(100vw - 30px);box-shadow:0 6px 26px #0005;border:1px solid #fff4;cursor:pointer;font:inherit;font-weight:750;border-radius:999px;padding:12px 17px}#one-floating-voice[hidden]{display:none!important}#one-floating-voice:disabled{opacity:.5}#one-floating-voice .wave{font-size:24px;line-height:1;display:inline-block}@media(prefers-reduced-motion:no-preference){#one-floating-voice .wave{animation:wave-hand 2s .75s 2;transform-origin:70% 70%}@keyframes wave-hand{0%,100%{transform:rotate(0)}20%,60%{transform:rotate(20deg)}40%,80%{transform:rotate(-8deg)}}}.voice-card{border:1px solid #8884;border-radius:16px;padding:24px;scroll-margin-top:12px}.voice-card button{font:inherit;font-weight:750;cursor:pointer;border:0}.voice-card button.quiet{color:inherit;background:transparent;border:1px solid #8887}.voice-card button:disabled{opacity:.5;cursor:default}.voice-card p{margin:8px 0 14px}.voice-card input{font:inherit;padding:12px;border:1px solid #8888;border-radius:8px;min-width:0;flex:1;background:var(--paper);color:var(--ink)}.voice-card [hidden]{display:none!important}.voice-card #one-messages{max-height:340px;overflow:auto;border:1px solid #8884;padding:12px;border-radius:9px;margin:12px 0}.voice-card form{margin-top:12px}.voice-card #one-call-controls{gap:8px;margin-top:8px;flex-wrap:wrap}.voice-card .notice{font-size:.87rem;opacity:.85}';
function panel(d,{preview=false,status='Disponible'}={}){
 if(!d.voiceEnabled)return '';
 if(preview)return '<section class="padded"><div class="max voice-card"><h2>Asistente de voz IA</h2><p>Al publicar, los visitantes podrán consultar esta ficha por voz o texto. La vista previa no inicia conversaciones.</p></div></section><button class="button" id="one-floating-voice" disabled>👋 ¡Hola! Estoy aquí</button>';
 return '<section class="padded" aria-labelledby="asistente-titulo"><div id="asistente" class="max voice-card" data-facts="'+esc(facts(d,status))+'" data-intro="'+esc(intro(d,status))+'"><div class="eyebrow">Asistente virtual · en tiempo real</div><h2 id="asistente-titulo">¿Te interesa esta propiedad?</h2><p>Resuelve tus dudas directamente con el asistente de este inmueble. Elige hablar o escribir.</p><div class="pair"><button type="button" class="button" id="one-voice-start" disabled>🎙 Hablar ahora</button><button type="button" class="quiet" id="one-text-start" disabled>Prefiero escribir</button></div><p class="notice">Al iniciar, conversas con IA de ElevenLabs utilizando los datos públicos de esta ficha. Tu voz se procesa en tiempo real y no se conserva como grabación; la transcripción se conserva hasta 7 días. No compartas datos personales ni sensibles. <a href="/privacidad">Privacidad</a>.</p><p id="one-chat-status" role="status" aria-live="polite">Preparando conversación…</p><div id="one-messages" role="log" aria-live="polite" aria-label="Conversación" hidden></div><form id="one-text-form" hidden><label for="one-text-input">Tu respuesta</label><div class="pair"><input id="one-text-input" maxlength="700" autocomplete="off" placeholder="Escribe tu mensaje"><button type="submit" class="button">Enviar</button></div></form><div id="one-call-controls" hidden><button type="button" class="quiet" id="one-mic" hidden>Silenciar micrófono</button><label id="one-volume-control" hidden style="align-items:center;gap:6px;min-height:44px">Volumen <input id="one-volume" type="range" min="0" max="100" value="85" aria-label="Volumen del asistente"></label><button type="button" class="quiet" id="one-end">Finalizar conversación</button></div><p class="notice"><a href="#contacto">Hablar directamente con el agente inmobiliario</a></p><noscript>Activa JavaScript o usa el contacto de la ficha.</noscript></div></section><button type="button" class="button" id="one-floating-voice" disabled aria-label="Iniciar conversación de voz sobre este inmueble"><span aria-hidden="true" class="wave">👋</span><span>¡Hola! Estoy aquí</span></button>'+sdk+'<script>'+script+'</script>';
}
module.exports={facts,intro,panel,csp,css,script};
