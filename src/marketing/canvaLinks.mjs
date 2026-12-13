const HOSTS=new Set(['canva.com','www.canva.com','canva.link','www.canva.link']);
export function validCanva(raw){
 const value=String(raw??'').trim();
 if(!value)return null;
 if(!/^https:\/\//i.test(value)||/[\s\\]/u.test(value)||value.length>2048)throw Error('Introduce un enlace HTTPS válido de Canva.');
 let u;
 try{u=new URL(value);}catch{throw Error('Introduce un enlace HTTPS válido de Canva.');}
 if(u.protocol!=='https:'||!HOSTS.has(u.hostname)||u.username||u.password||u.port)throw Error('Solo se admiten enlaces de canva.com o canva.link.');
 if(u.hostname==='www.canva.link')u.hostname='canva.link';
 return u.href;
}
export function canvaResults(rows=[],query='',group='Todas'){
 const normalize=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 const parts=normalize(query).split(/\s+/).filter(Boolean);
 return rows.filter(r=>(r.canva_url||r.kind==='import')&&(group==='Todas'||r.category===group)&&parts.every(w=>normalize([r.title,r.category,r.purpose,r.caption].filter(Boolean).join(' ')).includes(w)));
}
export const canvaFormats=['Diseño / flyer','Plantilla reutilizable','Vídeo / Reel','Presentación','Otro enlace'];

export const canvaStarterFolders=[
 ['Captación de propietarios','Flyers inmobiliarios','Plantilla reutilizable'],
 ['Presentación del agente','Marca personal','Plantilla reutilizable'],
 ['Vídeo de 60 segundos','Marca personal','Vídeo / Reel'],
 ['Open House','Eventos / Open House','Plantilla reutilizable'],
 ['Charla virtual','Eventos / Open House','Presentación'],
 ['Calendario editorial','Biblioteca','Plantilla reutilizable'],
 ['Reclutamiento de agentes','Marca personal','Plantilla reutilizable'],
 ['Cumpleaños y festivos','Marca personal','Plantilla reutilizable']
];
