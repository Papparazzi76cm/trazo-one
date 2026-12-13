const {test}=require('node:test');
const assert=require('node:assert/strict');

test('personal video uses local assets without a property and recycles the capture track',async t=>{
 const drawn=[];let stopped=0,recorded=0;
 const ctx={fillRect(){},drawImage(){},createLinearGradient(){return {addColorStop(){}}},measureText(s){return {width:s.length*10}},fillText(s){drawn.push(s)}};
 class Canvas{captureStream(){return {getTracks:()=>[{stop(){stopped++;}}]};}getContext(){return ctx;}}
 class LocalImage{width=640;height=480;set src(value){queueMicrotask(()=>this.onload?.());}}
 class Recorder{
  static isTypeSupported(v){return v.startsWith('video/webm');}
  constructor(_,opt){this.mimeType=opt.mimeType;this.state='inactive';recorded++}
  start(){this.state='recording';}
  stop(){this.state='inactive';this.ondataavailable({data:new Blob(['mock-data'])});this.onstop();}
 }
 const events=new EventTarget();
 const browserDoc={hidden:false,createElement:n=>new Canvas(),addEventListener:events.addEventListener.bind(events),removeEventListener:events.removeEventListener.bind(events)};
 const globals={HTMLCanvasElement:Canvas,MediaRecorder:Recorder,Image:LocalImage,document:browserDoc,
  requestAnimationFrame:cb=>setImmediate(()=>cb(performance.now()+5500)),cancelAnimationFrame:clearImmediate};
 for (const [k,v] of Object.entries(globals)){
  const old=Object.getOwnPropertyDescriptor(globalThis,k);
  Object.defineProperty(globalThis,k,{configurable:true,value:v});
  t.after(()=>{if(old)Object.defineProperty(globalThis,k,old);else delete globalThis[k]});
 }
 const {makeVideo}=await import('../src/videoEngine.js');
 const asset=URL.createObjectURL(new Blob(['pretend image'],{type:'image/png'}));
 t.after(()=>URL.revokeObjectURL(asset));
 const blob=await makeVideo({urls:[asset],mode:'personal',profile:{display_name:'Agente de prueba',brand_name:'Marca de prueba',phone:'0999-sensible'},fileType:'webm',music:false,duration:5,cta:'Conócenos'});
 assert.equal(recorded,1);
 assert.equal(stopped,1);
 assert.equal(blob.type,'video/webm');
 assert.ok(blob.size);
 assert.ok(drawn.includes('Marca de prueba'));
 assert.ok(drawn.includes('Conócenos'));
 assert.ok(!drawn.includes('0999-sensible'));
});
