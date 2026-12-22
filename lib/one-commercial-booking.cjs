'use strict';
const crypto=require('node:crypto'),pilot=require('./one-demo-booking.cjs');
const ZONE='America/Asuncion',PATH='calendars/'+encodeURIComponent('carlos.mariscal.c76@gmail.com')+'/events';
const OWNER='mariscalimagen@gmail.com',TITLE='Demostración ONE',DAY=86400000;
function validEmail(value){
 if(typeof value!=='string')return null;
 const e=value.trim().toLowerCase();
 if(e.length>200||!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(e)||e.includes('..')||/(?:^|\.)example\.(?:com|org|net)$|\.(?:invalid|test|localhost)$/.test(e.split('@')[1]))return null;
 return e;
}
const itemStart=(e,instant)=>e.start?.dateTime?Date.parse(e.start.dateTime):instant(e.start?.date,0);
const itemEnd=(e,instant)=>e.end?.dateTime?Date.parse(e.end.dateTime):instant(e.end?.date,0);
const active=e=>e.status!=='cancelled';
const ours=e=>e.extendedProperties?.private?.trazo_demo==='commercial'||e.summary===TITLE||e.summary?.startsWith(TITLE+' — ');
const guest=e=>e.attendees?.map(x=>String(x.email||'').toLowerCase())||[];
function match(e,email,slot,instant){return active(e)&&ours(e)&&guest(e).includes(email)&&itemStart(e,instant)===slot.start}
async function scan(google,t,start,end){
 let items=[],next;do{
  const q=new URLSearchParams({timeMin:new Date(start).toISOString(),timeMax:new Date(end).toISOString(),singleEvents:'true',showDeleted:'false',maxResults:'250',fields:'nextPageToken,items(id,status,transparency,summary,start,end,attendees(email,responseStatus),hangoutLink,conferenceData(entryPoints,createRequest(status)),extendedProperties(private))',...(next?{pageToken:next}:{})});
  const result=await google(PATH+'?'+q,t);if(!Array.isArray(result?.items)&&result?.items!==undefined)throw Error('calendar invalid');
  items.push(...(result.items||[]));next=result.nextPageToken;if(items.length>1000)throw Error('calendar limit');
 }while(next);return items;
}
async function handle(req,res,body,deps){
 const {access,google,instant,cfg,now=()=>Date.now(),pause=ms=>new Promise(r=>setTimeout(r,ms)),env=process.env}=deps;
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'||!pilot.auth(req.headers.authorization,env.ONE_DEMO_COMMERCIAL_SECRET))return res.status(403).json({status:'forbidden'});
 if(!cfg()||!env.ONE_DEMO_CALENDAR_UID)return res.status(503).json({status:'not_connected'});
 if(!['health','book'].includes(body?.operation))return res.status(400).json({status:'invalid_operation'});
 // Production remains closed unless an explicit commercial launch switch is set.
 // Only the already-authorized owner-only pilot may book while it is closed.
 if(body.operation==='book'&&env.ONE_DEMO_COMMERCIAL_ENABLED!=='true'){
  if(validEmail(body.email)!==OWNER)return res.status(403).json({status:'commercial_not_enabled'});
  return pilot.handle(req,res,body,{...deps,env:{...env,ONE_DEMO_PILOT_SECRET:env.ONE_DEMO_COMMERCIAL_SECRET}});
 }
 let slot,email;
 if(body.operation==='book'){
  email=validEmail(body.email);
  if(!email||body.confirmed!==true||body.own_email_confirmed!==true||typeof body.conversation_id!=='string'||!/^conv_[a-z0-9]{10,80}$/.test(body.conversation_id))return res.status(400).json({status:'invalid_or_unconfirmed'});
  slot=pilot.parseSlot(body.date,body.time,now(),instant);
  if(!slot||!/:00$|:30$/.test(body.time))return res.status(400).json({status:'invalid_time'});
 }
 try{
  const t=await access(env.ONE_DEMO_CALENDAR_UID);
  const health=await google(PATH+'?maxResults=1&fields=accessRole',t);
  if(!['owner','writer'].includes(health?.accessRole))return res.status(503).json({status:'calendar_not_writable'});
  if(body.operation==='health')return res.json({status:'ready',calendar_writable:true,commercial_enabled:env.ONE_DEMO_COMMERCIAL_ENABLED==='true'});
  // Include neighboring days and 7-day duplicates. No attendee/other calendar detail leaves this handler.
  const dayStart=instant(slot.date,0),dayEnd=dayStart+DAY;
  const items=await scan(google,t,dayStart-7*DAY,dayEnd+7*DAY);
  const same=items.find(e=>match(e,email,slot,instant));
  if(same)return res.json(pilot.outcome(same,slot,true));
  const conv=body.conversation_id;
  if(items.some(e=>active(e)&&ours(e)&&((e.extendedProperties?.private?.trazo_conv===conv)||(guest(e).includes(email)&&Math.abs(itemStart(e,instant)-slot.start)<7*DAY))))return res.json({status:'already_requested'});
  const daily=items.filter(e=>active(e)&&ours(e)&&itemStart(e,instant)>=dayStart&&itemStart(e,instant)<dayEnd).length;
  if(daily>=6)return res.json({status:'daily_limit'});
  if(items.filter(e=>active(e)&&e.transparency!=='transparent').some(e=>{
   const start=itemStart(e,instant),end=itemEnd(e,instant);
   return !Number.isFinite(start)||!Number.isFinite(end)||(start<slot.end+600000&&end>slot.start-600000);
  }))return res.json({status:'busy'});
  // A slot-based ID is atomic at Google Calendar; concurrent attempts cannot double-book one slot.
  const eid=crypto.createHash('sha256').update('one-commercial:'+slot.start).digest('hex');
  let ev;
  try{
   ev=await google(PATH+'?sendUpdates=all&conferenceDataVersion=1',t,'POST',{id:eid,summary:TITLE,description:'Demostración de ONE solicitada y confirmada por el visitante. ONE-DEMO-'+conv,visibility:'private',guestsCanModify:false,guestsCanInviteOthers:false,guestsCanSeeOtherGuests:false,start:{dateTime:new Date(slot.start).toISOString(),timeZone:ZONE},end:{dateTime:new Date(slot.end).toISOString(),timeZone:ZONE},attendees:[{email}],extendedProperties:{private:{trazo_demo:'commercial',trazo_conv:conv}},conferenceData:{createRequest:{requestId:eid,conferenceSolutionKey:{type:'hangoutsMeet'}}}});
  }catch(e){
   // Any ambiguous POST can have created an event; only GET the deterministic ID, never resend.
   try{ev=await google(PATH+'/'+eid,t)}catch{return res.status(503).json({status:'not_confirmed'});}
   if(!match(ev,email,slot,instant))return res.json({status:'busy'});
   return res.json(pilot.outcome(ev,slot,true));
  }
  for(let i=0;i<4&&ev?.id&&!ev.hangoutLink;i++){
   if(ev.conferenceData?.createRequest?.status?.statusCode==='failure')break;
   await pause(1000);ev=await google(PATH+'/'+eid,t);
  }
  return res.json(pilot.outcome(ev,slot));
 }catch{return res.status(503).json({status:'calendar_unavailable'});}
}
module.exports={handle,validEmail};
