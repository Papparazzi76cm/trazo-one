const { createHash, createHmac, timingSafeEqual } = require('node:crypto');
const { uid, fixtures } = require('../demo/seed.cjs');
const cookieName='__Host-one_demo';
const readOnly='La demo es de solo lectura. No se guardan cambios ni se conectan servicios.';
const safeEq=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
 const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);};
const epoch=()=>Math.floor(Date.now()/1000);
const hex=s=>createHash('sha256').update(s).digest('hex');
const cookie=(x,n)=>cookieName+'='+x+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+n;
function query(req){return new URL(req.url,'http://localhost');}
function cfg(){
 const e=process.env, until=Math.floor(Date.parse(e.ONE_DEMO_UNTIL||'')/1000);
 if(!/^[a-f0-9]{64}$/.test(e.ONE_DEMO_GRANT_HASH||'') || !/^[a-f0-9]{64}$/.test(e.ONE_DEMO_COOKIE_KEY||'') || !e.ONE_DEMO_EMAIL || !(until>epoch())) return null;
 return {key:e.ONE_DEMO_COOKIE_KEY,grant:e.ONE_DEMO_GRANT_HASH,until,email:e.ONE_DEMO_EMAIL};
}
function signature(payload,c){return createHmac('sha256',c.key).update(payload+'.'+c.grant).digest('hex');}
function liveCookie(req,c){
 const saved=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';
 const [t,sig,...extra]=saved.split('.');
 return extra.length===0&&/^\d{10}$/.test(t)&&Number(t)>epoch()&&Number(t)<=c.until&&safeEq(sig,signature(t,c));
}
function origin(req){
 const host=String(req.headers.host||'');
 return /^[A-Za-z0-9.-]+(?::[0-9]{1,5})?$/.test(host)?'https://'+host:null;
}
function session(res,c){
 const seconds=Math.min(8*3600,c.until-epoch());
 const exp=String(epoch()+seconds);
 res.setHeader('Set-Cookie',cookie(exp+'.'+signature(exp,c),seconds));
 return send(res,200,{user:{id:uid,email:c.email},access_token:'demo-readonly',refresh_token:'demo-readonly',expires_in:seconds});
}
function send(res,status,value){res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value));}
function rowsFor(table,params){
 let rows=fixtures()[table];
 if(!Array.isArray(rows))return [];
 for(const [key,expr] of params){
  if(!/^[a-z_][a-z0-9_]*$/.test(key)||['select','order','limit','offset','and','or'].includes(key)) continue;
  if(expr.startsWith('eq.')) rows=rows.filter(x=>String(x[key])===expr.slice(3));
  if(expr==='is.null') rows=rows.filter(x=>x[key]==null);
 }
 const limit=/^\d+$/.test(params.get('limit')||'') ? Math.min(Number(params.get('limit')),100):100;
 return rows.slice(0,limit);
}
module.exports=function handler(req,res) {
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');
 const c=cfg();
 if(!c) return send(res,503,{message:'El acceso a esta demo no está activo.'});
 const own=origin(req);
 if(req.headers.origin&&req.headers.origin!==own) return send(res,403,{message:'Origen no autorizado.'});
 const url=query(req);
 // A platform rewrite supplies "route" and preserves the PostgREST query.
 const q=typeof req.query?.route==='string'?req.query.route:url.searchParams.get('route');
 const route=q==='integracion'?'integracion':String(q||url.pathname.replace(/^\/?demo-backend\//,'')).replace(/^\//,'');
 if(route==='auth/v1/token'&&req.method==='POST'&&url.searchParams.get('grant_type')!=='refresh_token'&&req.query?.grant_type!=='refresh_token'){
  const secret=req.body?.password;
  if(typeof secret!=='string'||!/^([a-zA-Z0-9_-]{43})$/.test(secret)||!safeEq(hex(secret),c.grant))return send(res,401,{message:'El enlace de invitación no es válido o ha caducado.'});
  return session(res,c);
 }
 if(!liveCookie(req,c))return send(res,401,{message:'Accede desde tu enlace de invitación.'});
 if(route==='auth/v1/user'&&req.method==='GET')return session(res,c);
 if(route==='auth/v1/token'&&req.method==='POST')return session(res,c);
 if(route==='auth/v1/logout'&&req.method==='POST'){
  res.setHeader('Set-Cookie',cookie('',0));return send(res,200,{ok:true});
 }
 if(/^storage\/v1\/object\/sign\/property-media\/fictional\/casa\.svg$/.test(route)&&req.method==='POST'){
  return send(res,200,{signedURL:own+'/demo/casa.svg',signedUrl:own+'/demo/casa.svg'});
 }
 if(route==='escaparate'&&req.method==='POST'&&['read','preview'].includes(req.body?.action)){
  const all=fixtures();
  const property=all.properties.find(r=>r.id===req.body?.propertyId);
  if(!property)return send(res,404,{error:'No se encontró el inmueble de ejemplo.'});
  const assets=all.property_assets.filter(r=>r.property_id===property.id);
  if(req.body.action==='read')return send(res,200,{status:property.status,ownerHasProfile:true,canLogo:false,canPhone:false,canEmail:false,url:null,assets,draft:{title:property.title,description:property.description,photoIds:assets.map(x=>x.id),showPrice:true,showAddress:false,showLogo:false,showPhone:false,showEmail:false,videoUrl:''}});
  // Only compile the checked-in sample, never any data supplied by the caller.
  const cover=own+'/demo/casa.svg';
  const page='<!DOCTYPE html><html lang="es"><meta charset="utf-8"><title>Escaparate de ejemplo</title><body style="font-family:system-ui;margin:0;color:#141418"><img alt="Ilustración ficticia" width="100%" src="'+cover+'"><main style="padding:18px"><p>VISTA PREVIA · DEMOSTRACIÓN</p><h1>'+property.title+'</h1><p>'+property.description+'</p><p>'+new Intl.NumberFormat('es-PY',{style:'currency',currency:'PYG',maximumFractionDigits:0}).format(property.price)+'</p><p>ONE · Inmobiliaria de ejemplo</p></main></body></html>';
  return send(res,200,{html:page,notice:'Vista previa ficticia; no se puede publicar.',summary:{cover,brand:{colors:['#df1732','#101013','#ffffff']}}});
 }
 if(route==='rest/v1/rpc/one_crm_status'&&req.method==='POST')return send(res,200,[{request_id:'demo-agency',scopes:['contact','property']}]);
 if(req.method!=='GET'||route==='integracion')return send(res,403,{message:readOnly,error:readOnly});
 const table=route.match(/^rest\/v1\/([a-z][a-z0-9_]{0,80})$/)?.[1];
 if(table){
  const params=new URLSearchParams(url.search);for(const [k,v] of Object.entries(req.query||{})){if(typeof v==='string'&&!params.has(k))params.set(k,v);}
  return send(res,200,rowsFor(table,params));
 }
 return send(res,404,{message:'Esta función externa no está conectada en la demo.'});
};
