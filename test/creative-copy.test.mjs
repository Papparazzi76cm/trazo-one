import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {creativeBrief,deterministicCopy,fieldGroups,draftStorageKey,compatibleDrafts,mergeLate} from '../src/creativeCopy.mjs';
const require=createRequire(import.meta.url);
const handler=require('../api/property-ai.js');

test('property copy contains verified public facts, original CRM details remain private',()=>{
 const raw={id:'a',title:'Nombre de ficha confidencial',owner_id:'b',address:'Calle privada 123',description:'Secreto',area:'Villa Morra',operation:'Venta',property_type:'Departamento',city:'Asunción',price:120000,currency:'USD',bedrooms:2,bathrooms:1,built_area:70.25,parking:0};
 const brief=creativeBrief('property',raw,{publicTitle:'Departamento con balcón'});
 const copy=deterministicCopy(brief),json=JSON.stringify({brief,copy});
 assert.match(copy.feed_ig,/Villa Morra/);assert.match(copy.feed_ig,/120\.000 USD/);assert.match(copy.feed_ig,/70,25 m² construidos/);
 assert.doesNotMatch(json,/Nombre de ficha confidencial|Calle privada|Secreto|owner_id|0 estacionamiento/);
 assert.doesNotMatch(JSON.stringify(deterministicCopy(creativeBrief('property',raw,{includePrice:false,includeZone:false,includeDetails:false}))),/120\.000|Villa Morra|2 dormitorios/);
 const blank=deterministicCopy(creativeBrief('property',{property_type:'Casa'},{goal:'drop'}));
 assert.doesNotMatch(blank.feed_ig,/nuevo precio|[0-9]+ USD/i);
 for(const k of Object.values(fieldGroups.property).flat())assert.ok(copy[k]);
});

test('three distinct vertical scripts have hooks, scenes, CTA, shots and platform-appropriate length',()=>{
 const p=deterministicCopy(creativeBrief('personal',{}, {personalType:'expertise',topic:'Cómo acompaño a propietarios',agent:'Carlos',confirmed:'Me especializo en propietarios vendedores.'}));
 assert.notEqual(p.reel,p.tiktok);assert.notEqual(p.reel,p.shorts);assert.notEqual(p.shorts,p.tiktok);
 for(const k of ['reel','tiktok','shorts'])assert.match(p[k],/GANCHO[\s\S]*DESARROLLO[\s\S]*CIERRE[\s\S]*LISTA DE TOMAS/);
 assert.match(p.feed_ig,/Carlos/);assert.doesNotMatch(p.feed_ig,/RE\/MAX/);
 const o=deterministicCopy(creativeBrief('personal',{}, {personalType:'owners'}));
 assert.match(o.feed_ig,/Si eres propietario/);assert.notEqual(o.reel,p.reel);
 for(const k of Object.values(fieldGroups.personal).flat())assert.ok(p[k]);
});

test('Open House excludes invalid or unconfirmed dates, supports invitations, clips and operational checklist',()=>{
 const blank=deterministicCopy(creativeBrief('event',{}, {eventDate:'2026-02-31',eventTime:'25:00'}));
 assert.doesNotMatch(blank.invitation,/31\/02|25:00|\bundefined\b/);assert.match(blank.checklist,/Completa una fecha válida/);
 const e=deterministicCopy(creativeBrief('event',{}, {eventTitle:'Visita abierta',eventDate:'2026-12-20',eventTime:'16:00',eventTimezone:'hora de Asunción',eventLocation:'Hall principal'}));
 assert.match(e.invitation,/20\/12\/2026 · 16:00 · hora de Asunción/);assert.match(e.invitation,/Hall principal/);assert.match(e.invitation,/confirmar/);
 for(const k of Object.values(fieldGroups.event).flat())assert.ok(e[k]);
});

test('stored drafts are isolated by user and selection; late responses cannot overwrite changes',()=>{
 assert.notEqual(draftStorageKey('ana','property:a'),draftStorageKey('beto','property:a'));
 assert.notEqual(draftStorageKey('ana','property:a'),draftStorageKey('ana','property:b'));
 assert.deepEqual(compatibleDrafts('{"reel":{"source":"manual","text":"Sí"},"fake":{"source":"ai","text":"No"}}',['reel']),{reel:{source:'manual',text:'Sí'}});
 const current={reel:{text:'mi edición',source:'manual'}},late={reel:{text:'IA',source:'ai'},shorts:{text:'nuevo',source:'ai'}};
 assert.deepEqual(mergeLate(current,{reel:2},{reel:1},late),{reel:current.reel,shorts:late.shorts});
});

async function request(body,token='test'){
 const req={method:'POST',headers:{authorization:token?'Bearer '+token:''},body};
 const res={statusCode:200,body:null,setHeader(){},status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;},end(){return this;}};
 await handler(req,res);return res;
}
test('creative endpoint validates auth, forwards a strict public schema, and preserves property extraction/description',async t=>{
 const old=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='fixture';
 t.after(()=>{if(old===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=old;});
 const calls=[];
 t.mock.method(globalThis,'fetch',async (url,option)=>{
  if(url.endsWith('/auth/v1/user'))return {ok:true};
  if(url.endsWith('/rpc/reserve_transcription'))return {ok:true,json:async()=>true};
  const b=JSON.parse(option.body);calls.push(b);
  let value='Descripción anterior';
  if(b.text?.format?.name==='creative_copy')value=JSON.stringify({reel:'Un guion',tiktok:'Segundo guion'});
  if(b.text?.format?.name==='property')value=JSON.stringify({title:'Ficha'});
  return {ok:true,json:async()=>({output:[{content:[{type:'output_text',text:value}]}]})};
 });
 assert.equal((await request({mode:'creative_marketing'},null)).statusCode,401);
 assert.equal((await request({mode:'creative_marketing',brief:{mode:'personal'},fields:['whatsapp']})).statusCode,400);
 const verified=await request({mode:'creative_marketing',fields:['reel','tiktok'],brief:{mode:'property',property:{title:'Ficha público',address:'Privado'}}});
 assert.deepEqual(verified.body,{fields:{reel:'Un guion',tiktok:'Segundo guion'}});
 assert.equal(calls[0].store,false);
 assert.equal(calls[0].text.format.strict,true);
 assert.deepEqual(calls[0].text.format.schema.required,['reel','tiktok']);
 assert.doesNotMatch(calls[0].input,/Privado|address/);
 assert.deepEqual((await request({mode:'description',text:'Ficha'})).body,{text:'Descripción anterior'});
 assert.deepEqual((await request({text:'Ficha'})).body,{property:{title:'Ficha'}});
});
