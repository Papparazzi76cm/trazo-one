const SUPABASE_URL='https://ujdddpoxzckebuxwhiak.supabase.co';
const SUPABASE_KEY='sb_publishable_DHkTZHUcaNZ6f1qSrFccZQ_67yC6Jai';
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'Método no permitido'});
 const auth=req.headers.authorization||'';
 if(!auth.startsWith('Bearer '))return res.status(401).json({error:'Inicia sesión'});
 try{
 const user=await fetch(SUPABASE_URL+'/auth/v1/user',{headers:{apikey:SUPABASE_KEY,Authorization:auth}});
 if(!user.ok)return res.status(401).json({error:'Sesión inválida'});
 if(!process.env.OPENAI_API_KEY)return res.status(503).json({error:'Servicio de IA no configurado'});
 const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
 const mime=body?.mime?.split(';')[0];
 const ext={'audio/webm':'webm','audio/mp4':'mp4','audio/m4a':'m4a','audio/wav':'wav','audio/ogg':'ogg','audio/mpeg':'mp3'}[mime];
 if(!ext||typeof body?.audio!=='string'||body.audio.length>4000000)return res.status(400).json({error:'Audio inválido o demasiado grande'});
 const bytes=Buffer.from(body.audio,'base64');
 if(!bytes.length||bytes.length>3000000)return res.status(400).json({error:'Audio vacío o demasiado grande'});
 const quota=await fetch(SUPABASE_URL+'/rest/v1/rpc/reserve_transcription',{method:'POST',headers:{apikey:SUPABASE_KEY,Authorization:auth,'Content-Type':'application/json'},body:'{}'});
 if(!quota.ok)return res.status(503).json({error:'No se pudo comprobar el límite de uso'});
 if(await quota.json()!==true)return res.status(429).json({error:'Límite de dictados alcanzado'});
 const form=new FormData();form.append('model','gpt-transcribe');form.append('file',new Blob([bytes],{type:mime}),'voice.'+ext);
 const response=await fetch('https://api.openai.com/v1/audio/transcriptions',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY},body:form,signal:AbortSignal.timeout(45000)});
 if(!response.ok)return res.status(502).json({error:'El servicio de transcripción devolvió un error ('+response.status+')'});
 const result=await response.json();return res.status(200).json({text:result.text||''});
 }catch(e){return res.status(500).json({error:'No se pudo procesar el dictado'})}
};
