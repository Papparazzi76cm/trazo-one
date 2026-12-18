const apiKey = 'sb_publishable_DHkTZHUcaNZ6f1qSrFccZQ_67yC6Jai';
'use strict';
const form=document.querySelector('#activar');
const estado=document.querySelector('#estado');
const pass=document.querySelector('#password');
const repeated=document.querySelector('#confirmacion');
const button=form.querySelector('button');
const fragment=new URLSearchParams(location.hash.slice(1));
let token=fragment.get('access_token');
const validType=fragment.get('type')==='invite';
history.replaceState(null,'',location.pathname);
if (!validType || !token || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) {
  token=null;
  estado.textContent='Abre el enlace de activación que recibiste por correo. Si ya no es válido, solicita una nueva invitación.';
} else {
  form.hidden=false;
}
form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!token || button.disabled) return;
  if(pass.value!==repeated.value){estado.textContent='Las contraseñas no coinciden.';return;}
  if(pass.value.length<12 || new TextEncoder().encode(pass.value).length>72){estado.textContent='Usa entre 12 caracteres y 72 bytes.';return;}
  button.disabled=true;
  const headers={apikey:apiKey,Authorization:'Bearer '+token,'Content-Type':'application/json'};
  try{
    const response=await fetch('/backend/auth/v1/user',{method:'PUT',credentials:'omit',cache:'no-store',redirect:'error',headers,body:JSON.stringify({password:pass.value})});
    if(response.status===401 || response.status===403){token=null;form.hidden=true;estado.textContent='La invitación ya no está activa. Solicita otra a Trazo Digital.';return;}
    if(!response.ok){estado.textContent='No se guardó la contraseña. Prueba otra más larga o que no hayas usado antes.';return;}
    token=null; form.reset(); form.hidden=true;
    estado.textContent='Contraseña guardada. Ya puedes entrar en ONE con tu correo.';
    fetch('/backend/auth/v1/logout?scope=local',{method:'POST',credentials:'omit',redirect:'error',headers}).catch(()=>{});
  }catch{estado.textContent='No se pudo conectar. Inténtalo otra vez.';}
  finally{button.disabled=false;}
});
