const BASE='https://ujdddpoxzckebuxwhiak.supabase.co';
const KEY='sb_publishable_DHkTZHUcaNZ6f1qSrFccZQ_67yC6Jai';
const {confirmPublicListings}=require('./radar-public.cjs');
module.exports=async(req,res,readPublic)=>{
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='POST')return res.status(405).json({error:'Método no permitido.'});
 const auth=String(req.headers.authorization||'');if(!/^Bearer [\w.-]{32,8192}$/.test(auth))return res.status(401).json({error:'Inicia sesión en ONE.'});
 const key=process.env.OPENAI_API_KEY;if(!key)return res.status(503).json({error:'La búsqueda web no está configurada.'});
 let input;const model=await import('../src/radar/search.mjs');
 try{input=model.searchInput(req.body);}catch(e){return res.status(400).json({error:e.message});}
 try{
  const headers={apikey:KEY,Authorization:auth,'Content-Type':'application/json'};
  const user=await fetch(BASE+'/auth/v1/user',{headers,signal:AbortSignal.timeout(8000)});
  if(!user.ok||(await user.json()).is_anonymous)return res.status(401).json({error:'Inicia sesión en ONE.'});
  const quota=await fetch(BASE+'/rest/v1/rpc/reserve_radar_search',{method:'POST',headers,body:'{}',signal:AbortSignal.timeout(8000)});
  if(!quota.ok)return res.status(503).json({error:'No se pudo iniciar la búsqueda.'});
  if(await quota.json()!==true)return res.status(429).json({error:'Has alcanzado el límite de ocho búsquedas del día.'});
  const available=[...new Set([process.env.RADAR_SEARCH_MODEL,'gpt-5.4-mini','gpt-5.4-nano'].filter(Boolean))];
  const signal=AbortSignal.timeout(62000);
  let r;
  for(const candidate of available){
   r=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(model.searchRequest(input,candidate)),signal});
   if(r.ok)break;
   const body=await r.json().catch(()=>({})), e=body?.error||{};
   const safe=x=>typeof x==='string'&&/^[a-z0-9._\[\]-]{1,80}$/i.test(x)?x:undefined;
   console.warn('Radar search provider returned status',r.status,safe(candidate),safe(e.code),safe(e.type),safe(e.param));
   const wrongModel=r.status===404||r.status===400&&(e.param==='model'||String(e.param||'').startsWith('tools')||e.param==='tool_choice');
   if(!wrongModel)break;
  }
  if(!r?.ok)return res.status(502).json({error:'La búsqueda web no está disponible en este momento. Puedes añadir un anuncio verificado desde el radar.'});
  const out=await r.json();let results;
  try{results=model.extractMatches(out,input);}catch(e){return res.status(502).json({error:e.message});}
  const verified=await confirmPublicListings(results,readPublic);
  return res.json({results:verified,domains:input.domains});
 }catch(e){return res.status(503).json({error:e.name==='TimeoutError'?'La búsqueda tardó demasiado. Prueba con uno o dos portales.':'No se pudo completar la búsqueda. Inténtalo de nuevo.'});}
};
