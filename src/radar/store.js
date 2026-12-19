import {request} from '../cloud';
const path='/rest/v1/radar_prospects';
const own=session=>'user_id=eq.'+encodeURIComponent(session.user.id);
const token=session=>session.access_token;
export async function listRadar(session){
 let rows=[];
 for(let offset=0;offset<10000;offset+=500){
  const batch=await request(path+'?select=*&'+own(session)+'&order=created_at.desc,id.asc&limit=500&offset='+offset,token(session));
  if(!Array.isArray(batch))throw Error('No se pudo cargar el Radar.');
  rows=rows.concat(batch);if(batch.length<500)return rows;
 }
 throw Error('Hay demasiados prospectos para cargar esta vista.');
}
export async function addRadar(session,prospects){
 if(!prospects.length)return [];
 const rows=await request(path+'?on_conflict=user_id,source_url',token(session),'POST',prospects.map(x=>({...x,user_id:session.user.id})),{Prefer:'resolution=ignore-duplicates,return=representation'});
 if(!Array.isArray(rows))throw Error('No se confirmó el guardado.');
 return rows;
}
export async function updateRadar(session,row,patch){
 const rows=await request(path+'?id=eq.'+encodeURIComponent(row.id)+'&'+own(session)+'&revision=eq.'+row.revision,token(session),'PATCH',patch,{Prefer:'return=representation'});
 if(!Array.isArray(rows)||rows.length!==1)throw Error('Esta ficha cambió en otro dispositivo. Vuelve al radar y pulsa Actualizar antes de editarla.');
 return rows[0];
}
