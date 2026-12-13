import {request} from '../cloud';
const part=encodeURIComponent;
export const userFilter=s=>'user_id=eq.'+part(s.user.id);
export const records=(s,table,query='',method='GET',body)=>request('/rest/v1/'+table+'?'+userFilter(s)+(query?'&'+query:''),s.access_token,method,body,method==='GET'?{}:{Prefer:'return=representation'});
export async function saved(s,table,id,payload){
 const result=await records(s,table,id?'id=eq.'+part(id):'',id?'PATCH':'POST',id?payload:{user_id:s.user.id,...payload});
 if(result?.length!==1)throw Error('No se confirmó el guardado.');
 return result[0];
}
