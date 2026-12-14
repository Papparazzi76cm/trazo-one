const URL='https://ujdddpoxzckebuxwhiak.supabase.co';
const KEY='sb_publishable_DHkTZHUcaNZ6f1qSrFccZQ_67yC6Jai';
const tables={leads:'leads',agenda:'activities',field:'field_notes',properties:'properties'};
const authRoutes=new Set(['/auth/v1/token','/auth/v1/signup','/auth/v1/logout','/auth/v1/user']);
export function usesWebGateway(path){
 const loc=globalThis.location;
 if(loc?.protocol!=='https:')return false;
 const ownHost=loc.hostname==='one.trazo.digital'||loc.hostname==='trazo-one-kappa.vercel.app'||/^trazo-(?:one-)?[a-z0-9-]+-trazodigital\.vercel\.app$/.test(loc.hostname);
 const route=path.split('?')[0];
 return ownHost&&(authRoutes.has(route)||route.startsWith('/rest/v1/')||/^\/storage\/v1\/object\/(?:sign\/)?commercial-evidence\//.test(route)||/^\/storage\/v1\/object\/(?:sign\/)?marketing-media(?:\/|$)/.test(route)||route==='/storage/v1/object/brand-documents'||/^\/storage\/v1\/object\/(?:authenticated\/)?brand-documents\/[0-9a-f-]{36}\/brand\/[a-z0-9_-]+\.pdf$/i.test(route));
}
export function backendUrl(path){return (usesWebGateway(path)?'/backend':URL)+path;}
export function backendFetchOptions(path){
 if(!usesWebGateway(path))return {};
 const protectedPreview=/^trazo-(?:one-)?[a-z0-9-]+-trazodigital\.vercel\.app$/.test(globalThis.location.hostname);
 return {credentials:protectedPreview?'same-origin':'omit',redirect:'error'};
}
export async function request(path,token,method='GET',body,extra={}){
 const gateway=usesWebGateway(path);
 const target=backendUrl(path);
 let res,raw;
 try{
  res=await fetch(target,{method,...backendFetchOptions(path),headers:{apikey:KEY,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json',...extra},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  raw=await res.text();
 }catch(e){
  throw Error('No se pudo conectar con TRAZO ONE. Comprueba tu conexión e inténtalo de nuevo.');
 }
 let data;try{data=JSON.parse(raw)}catch{data=raw}
 if(!res.ok)throw Error(data?.msg||data?.message||data?.error_description||'HTTP '+res.status);
 if(gateway&&res.status!==204&&raw&&typeof data==='string'&&res.headers.get('content-type')?.includes('text/html'))throw Error('El servicio de TRAZO ONE no está disponible en este momento.');
 return data;
}
export const login=(email,password)=>request('/auth/v1/token?grant_type=password',null,'POST',{email,password});
export const signup=(email,password)=>request('/auth/v1/signup',null,'POST',{email,password});
export const logout=token=>request('/auth/v1/logout',token,'POST');
export const refresh=token=>request('/auth/v1/token?grant_type=refresh_token',null,'POST',{refresh_token:token});
export const user=token=>request('/auth/v1/user',token);
export async function load(session){
 const result=await Promise.all(Object.entries(tables).map(async ([key,table])=>[key,(await request('/rest/v1/'+table+'?select=*&user_id=eq.'+encodeURIComponent(session.user.id)+'&order=created_at.desc',session.access_token)).map(x=>({...x,gps:x.latitude==null?null:{latitude:x.latitude,longitude:x.longitude}}))]));
 return Object.fromEntries(result);
}
export async function insert(session,key,item){
 const row={user_id:session.user.id,title:item.title,detail:item.detail,done:false};
 if(key==='field'&&item.gps){row.latitude=item.gps.latitude;row.longitude=item.gps.longitude}
 return request('/rest/v1/'+tables[key],session.access_token,'POST',row,{Prefer:'return=representation'});
}
export async function complete(session,key,id,done){
 const rows=await request('/rest/v1/'+tables[key]+'?id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(session.user.id),session.access_token,'PATCH',{done},{Prefer:'return=representation'});
 if(rows.length!==1)throw Error('Registro no encontrado o sin permiso');return rows;
}

export async function getProfile(session){
 const rows=await request('/rest/v1/profiles?select=display_name,brand_name,brand_color,brand_secondary,brand_tertiary,brand_aux1,brand_aux2,phone,job_title,business_email,website,signature_text,photo_path,logo_path,signature_strokes&user_id=eq.'+encodeURIComponent(session.user.id),session.access_token);
 return rows[0]||null;
}
export async function saveProfile(session,profile){
 const row={user_id:session.user.id,display_name:profile.display_name.trim(),brand_name:profile.brand_name.trim(),brand_color:profile.brand_color,phone:profile.phone.trim()};
 for(const key of ['brand_color','brand_secondary','brand_tertiary','brand_aux1','brand_aux2']){
  const value=profile[key];
  if(key.startsWith('brand_aux')&&value==null){row[key]=null;continue}
  const hex='#'+String(value||'').trim().replace(/^#/,'').toUpperCase();
  if(!/^#[0-9A-F]{6}$/.test(hex))throw Error('Introduce un código hexadecimal válido de seis dígitos para cada color');
  row[key]=hex;
 }
 for(const k of ['job_title','business_email','website','signature_text'])row[k]=(profile[k]||'').trim();
 for(const k of ['photo_path','logo_path']){const v=profile[k]||null;if(v&&!v.startsWith(session.user.id+'/'))throw Error('Ruta de imagen inválida');row[k]=v}
 row.signature_strokes=profile.signature_strokes||null;
 if(!row.display_name)throw Error('Indica tu nombre profesional');
 const rows=await request('/rest/v1/profiles?on_conflict=user_id',session.access_token,'POST',row,{Prefer:'resolution=merge-duplicates,return=representation'});
 if(rows.length!==1)throw Error('No se pudo confirmar el guardado del perfil');
 return rows[0];
}

export async function uploadBrandImage(session,kind,asset){
 if(!['photo','logo'].includes(kind))throw Error('Tipo inválido');
 const mime=asset.mimeType||'image/jpeg';
 const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[mime];
 if(!ext)throw Error('Selecciona una imagen JPG, PNG o WebP');
 const bytes=await (await fetch(asset.uri)).arrayBuffer();
 if(bytes.byteLength>10*1024*1024)throw Error('La imagen supera 10 MB');
 const path=session.user.id+'/brand/'+kind+'-'+Date.now()+'-'+Math.random().toString(36).slice(2)+'.'+ext;
 const res=await fetch(URL+'/storage/v1/object/one-media/'+path,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+session.access_token,'Content-Type':mime},body:bytes});
 if(!res.ok)throw Error('No se pudo subir la imagen: '+res.status);
 return path;
}
export async function brandImageUrl(session,path){
 if(!path)return null;
 if(!path.startsWith(session.user.id+'/'))throw Error('Ruta inválida');
 const result=await request('/storage/v1/object/sign/one-media/'+path,session.access_token,'POST',{expiresIn:3600});
 return URL+'/storage/v1'+result.signedURL;
}
