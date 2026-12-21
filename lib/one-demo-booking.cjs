'use strict';
const crypto=require('node:crypto');
const ZONE='America/Asuncion', CAL='carlos.mariscal.c76@gmail.com', EMAIL='mariscalimagen@gmail.com';
const TITLE='Prueba de demostración ONE', PATH='calendars/'+encodeURIComponent(CAL)+'/events';
const allowedOrigin='https://trazo.digital';
function auth(header,secret){
 if(typeof secret!=='string'||!/^([a-f0-9]{64})$/.test(secret)||typeof header!=='string')return false;
 const a=Buffer.from(header),b=Buffer.from('Bearer '+secret);
 return a.length===b.length&&crypto.timingSafeEqual(a,b);
}
function parseSlot(date,time,now,instant){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||typeof time!=='string'||!/^\d{2}:\d{2}$/.test(time))return null;
 const noon=new Date(date+'T12:00:00Z');if(!Number.isFinite(+noon)||noon.toISOString().slice(0,10)!==date||![1,2,3,4,5].includes(noon.getUTCDay()))return null;
 const [h,m]=time.split(':').map(Number);if(h>23||m>59)return null;
 const mins=h*60+m,valid=(mins>=540&&mins+20<=720)||(mins>=840&&mins+20<=1020);
 const start=instant(date,h+m/60),end=start+20*60000;
 if(!valid||start<now+4*3600000||start>now+30*86400000)return null;
 return {start,end,date,time};
}
function outcome(event,slot,already=false){
 const meet=event?.hangoutLink||event?.conferenceData?.entryPoints?.find(x=>x.entryPointType==='video')?.uri;
 if(!event?.id||event.status==='cancelled')return {status:'not_confirmed'};
 if(!/^https:\/\/meet\.google\.com\/[a-z0-9-]+$/.test(meet||''))return {status:'pending_meet',date:slot.date,time:slot.time};
 return {status:already?'already_confirmed':'confirmed',date:slot.date,time:slot.time,timezone:ZONE,meet,invite_requested:true,rsvp:'needsAction'};
}
async function handle(req,res,body,{access,google,instant,cfg,now=()=>Date.now(),pause=ms=>new Promise(r=>setTimeout(r,ms)),env=process.env}){
 res.setHeader('Cache-Control','no-store');res.setHeader('Vary','Origin');
 if([allowedOrigin,'https://www.trazo.digital'].includes(req.headers.origin)){
  res.setHeader('Access-Control-Allow-Origin',req.headers.origin);
  res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
 }
 if(req.method==='OPTIONS')return res.status(204).end();
 if(req.method!=='POST'||!auth(req.headers.authorization,env.ONE_DEMO_PILOT_SECRET))return res.status(403).json({status:'forbidden'});
 if(!cfg()||!env.ONE_DEMO_CALENDAR_UID)return res.status(503).json({status:'not_connected'});
 if(!['health','book'].includes(body?.operation))return res.status(400).json({status:'invalid_operation'});
 let slot;if(body.operation==='book'){
  if(typeof body.email!=='string'||body.email.toLowerCase().trim()!==EMAIL||body.confirmed!==true||typeof body.conversation_id!=='string'||!/^conv_[a-z0-9]{10,80}$/.test(body.conversation_id))return res.status(400).json({status:'invalid_or_unconfirmed'});
  slot=parseSlot(body.date,body.time,now(),instant);if(!slot)return res.status(400).json({status:'invalid_time',message:'Lunes a viernes, 9-12 y 14-17, con 4 horas de antelación.'});
 }
 try{
  const t=await access(env.ONE_DEMO_CALENDAR_UID);
  const health=await google(PATH+'?maxResults=1&fields=accessRole',t);
  if(!['owner','writer'].includes(health?.accessRole))return res.status(503).json({status:'calendar_not_writable'});
  if(body.operation==='health')return res.json({status:'ready',calendar_writable:true});
  const dayStart=instant(slot.date,0),dayEnd=dayStart+86400000;
  let items=[],next;do{
   const q=new URLSearchParams({timeMin:new Date(dayStart).toISOString(),timeMax:new Date(dayEnd).toISOString(),singleEvents:'true',showDeleted:'false',maxResults:'250',fields:'nextPageToken,items(id,status,transparency,summary,start,end,attendees(email,responseStatus),hangoutLink,conferenceData(entryPoints,createRequest(status)))',...(next?{pageToken:next}:{})});
   const list=await google(PATH+'?'+q,t);items.push(...(list.items||[]));next=list.nextPageToken;if(items.length>1000)return res.status(503).json({status:'not_confirmed'});
  }while(next);
  const existing=items.find(e=>e.status!=='cancelled'&&e.summary===TITLE&&e.attendees?.some(a=>a.email?.toLowerCase()===EMAIL));
  if(existing){if(Date.parse(existing.start?.dateTime)===slot.start)return res.json(outcome(existing,slot,true));return res.json({status:'already_test_today'});}
  const busy=items.filter(e=>e.status!=='cancelled'&&e.transparency!=='transparent').some(e=>{
   const start=e.start?.dateTime?Date.parse(e.start.dateTime):instant(e.start?.date,0),end=e.end?.dateTime?Date.parse(e.end.dateTime):instant(e.end?.date,0);
   return !Number.isFinite(start)||!Number.isFinite(end)||(start<slot.end+600000&&end>slot.start-600000);
  });
  if(busy)return res.json({status:'busy'});
  const eid=crypto.createHash('sha256').update('one-demo-pilot:'+slot.date+':'+EMAIL).digest('hex');
  let ev;
  try{ev=await google(PATH+'?sendUpdates=all&conferenceDataVersion=1',t,'POST',{id:eid,summary:TITLE,description:'Prueba de concertación de demo solicitada por el propietario. ONE-DEMO-'+body.conversation_id,start:{dateTime:new Date(slot.start).toISOString(),timeZone:ZONE},end:{dateTime:new Date(slot.end).toISOString(),timeZone:ZONE},attendees:[{email:EMAIL}],guestsCanModify:false,visibility:'private',conferenceData:{createRequest:{requestId:eid,conferenceSolutionKey:{type:'hangoutsMeet'}}}});}
  catch(e){if(e.status!==409)throw e;ev=await google(PATH+'/'+eid,t);if(Date.parse(ev.start?.dateTime)!==slot.start)return res.json({status:'already_test_today'});return res.json(outcome(ev,slot,true));}
  for(let i=0;i<4&&ev?.id&&!ev.hangoutLink;i++){if(ev.conferenceData?.createRequest?.status?.statusCode==='failure')break;await pause(1000);ev=await google(PATH+'/'+ev.id,t);}
  return res.json(outcome(ev,slot));
 }catch(e){return res.status(503).json({status:'calendar_unavailable',provider_status:Number(e.status)||null});}
}
module.exports={handle,auth,parseSlot,outcome};
