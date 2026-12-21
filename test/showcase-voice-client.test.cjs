const test=require('node:test');
const assert=require('node:assert/strict');
const script=require('../lib/showcase-voice-script.cjs');
const valid='https://one.trazo.digital/api/visit-booking?token=11111111-1111-4111-8111-111111111111';
function harness(href){
 const navigation=[],els={};let config;
 const mk=()=>({style:{},hidden:false,value:'100',dataset:{facts:'{}',intro:'Test',booking:'sí'},listeners:{},addEventListener(n,f){this.listeners[n]=f},getAttribute(){return href},scrollIntoView(){},focus(){}});
 const doc={readyState:'complete',getElementById(id){if(id==='one-visit-cta'&&!href)return null;return els[id]??(els[id]=mk())}};
 const location={origin:'https://one.trazo.digital',assign(u){navigation.push(u)}},window={location,addEventListener(){},ElevenLabsClient:{Conversation:{startSession:async opts=>{config=opts;return {endSession:async()=>{},setVolume(){}}}}}};
 new Function('window','document','navigator','location','URL',script)(window,doc,{mediaDevices:{getUserMedia(){}}},location,URL);
 els['one-text-start'].listeners.click();
 return {navigation,els,getConfig:()=>config};
}
test('voice agent opens the current property reservation on the same tab, not a PDF',async()=>{
 const h=harness(valid);await Promise.resolve();h.getConfig().clientTools.abrir_reserva_visita();assert.deepEqual(h.navigation,[valid]);
});
test('client tool refuses arbitrary destinations, invalid tokens, extra parameters or absence of booking link',async()=>{
 for(const bad of ['https://evil.example/api/visit-booking?token=11111111-1111-4111-8111-111111111111',valid+'&other=1','https://one.trazo.digital/api/visit-booking?token=test','https://one.trazo.digital/otro?token=11111111-1111-4111-8111-111111111111',null]){
  const h=harness(bad);await Promise.resolve();h.getConfig().clientTools.abrir_reserva_visita();assert.equal(h.navigation.length,0);
 }
});
