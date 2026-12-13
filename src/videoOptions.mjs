const codecs={
 mp4:['video/mp4;codecs=avc1.42001E,mp4a.40.2','video/mp4'],
 webm:['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']
};
export const videoExportOptions=['auto','mp4','webm'];
export function pickVideoMime(choice,support,music=true){
 const order=choice==='auto'?['mp4','webm']:[choice];
 for(const type of order)for(const original of codecs[type]||[]){
  const mime=music?original:original.replace(/,mp4a\.40\.2|,opus/g,'');
  if(support(mime))return mime;
 }
 return null;
}
export function videoFilename(title,mime){
 const base=String(title||'TRAZO ONE').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/[^a-z0-9]+/gi,'-').replace(/^-+|-+$/g,'').slice(0,55)||'TRAZO-ONE';
 return 'Video-'+base+(String(mime).includes('mp4')?'.mp4':'.webm');
}
export function orderedVideoAssets(assets,coverId){
 const byId=new Map();
 for(const a of assets||[])if(a?.id&&!byId.has(a.id))byId.set(a.id,a);
 const list=[...byId.values()];
 return coverId?[...list.filter(a=>a.id===coverId),...list.filter(a=>a.id!==coverId)]:list;
}
export function moveVideoScene(items,idx,direction){
 const dest=idx+direction;
 if(idx<0||idx>=items.length||dest<0||dest>=items.length)return items;
 const r=[...items];[r[idx],r[dest]]=[r[dest],r[idx]];return r;
}
export function defaultVideoTitle(mode,headline,property,profile){
 return String(headline||'').trim()||(mode==='personal'?profile?.brand_name||profile?.display_name:property?.title)||'TRAZO ONE';
}
