const normal=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export const layouts={
 editorial:{label:'Editorial',description:'Portada amplia y ficha comercial',photos:1},
 mosaico:{label:'Mosaico',description:'Portada + galería, con páginas adicionales',photos:5},
 impacto:{label:'Impacto',description:'Fotografía protagonista y titular destacado',photos:1}
};
export const visualFormats={
 portrait:{w:1080,h:1350,label:'Vertical 4:5'},
 square:{w:1080,h:1080,label:'Cuadrado 1:1'},
 story:{w:1080,h:1920,label:'Historia 9:16'},
 landscape:{w:1200,h:628,label:'Horizontal 1.91:1'}
};
export const defaultFormat={flyer:'portrait',story:'story',carousel:'square'};
export const layoutDefaults={
 venta:{headline:'',cta:'Agenda tu visita'},
 alquiler:{headline:'',cta:'Solicita información o agenda tu visita'},
 captacion:{headline:'¿Quieres vender o alquilar tu propiedad?',cta:'Hablemos sobre tu propiedad'},
 personal:{headline:'',cta:'Conoce mis servicios'}
};
export function flyerMode(category,purpose){
 if(category==='Marca personal')return 'personal';
 if(category==='Flyers inmobiliarios'&&purpose==='Captación')return 'captacion';
 if(category==='Flyers inmobiliarios'&&purpose==='Alquiler')return 'alquiler';
 if(category==='Flyers inmobiliarios'&&purpose==='Venta')return 'venta';
 return null;
}
export function portfolioForFlyer(properties,mode){
 if(mode==='captacion'||mode==='personal')return [];
 if(mode!=='venta'&&mode!=='alquiler')return properties;
 return properties.filter(p=>mode==='venta'?/(?:\bventa\b|\bsale\b|\bvender\b)/.test(normal(p.operation)):
 /(?:\balquiler\b|\brent\b|\barriendo\b|\balquilar\b)/.test(normal(p.operation)));
}
export function orderPortfolioPhotos(photos,coverId){
 const byId=new Map();
 for(const a of photos)if(a?.id&&a?.path&&!byId.has(a.id))byId.set(a.id,a);
 const xs=[...byId.values()];
 const i=xs.findIndex(x=>x.id===coverId);
 if(i>0)xs.unshift(xs.splice(i,1)[0]);
 return xs;
}
export function moveSelection(ids,id,delta){
 const original=ids.indexOf(id),next=original+delta;
 if(original<0||next<0||next>=ids.length)return ids;
 const copy=[...ids];
 [copy[original],copy[next]]=[copy[next],copy[original]];
 return copy;
}
export const isMultiPhoto=(kind,layout)=>kind==='carousel'||layout==='mosaico';
export function photoPages(photos,kind,layout){
 if(!photos.length)return [[]];
 if(kind==='carousel'&&layout!=='mosaico')return photos.map(p=>[p]);
 if(layout!=='mosaico')return [photos.slice(0,1)];
 return Array.from({length:Math.ceil(photos.length/layouts.mosaico.photos)},(_,i)=>photos.slice(i*layouts.mosaico.photos,(i+1)*layouts.mosaico.photos));
}
export function normalizeFocus(v,d=.5){
 const n=Number(v);
 return v==null||v===''||!Number.isFinite(n)?d:Math.max(0,Math.min(1,n));
}
export function photoPlacement(iw,ih,{x,y,w,h,fit='cover',focusX=.5,focusY=.5}){
 if([iw,ih,w,h].some(v=>!Number.isFinite(v)||v<=0))return null;
 const scale=(fit==='contain'?Math.min:Math.max)(w/iw,h/ih),width=iw*scale,height=ih*scale;
 const fx=fit==='contain'?.5:normalizeFocus(focusX),fy=fit==='contain'?.5:normalizeFocus(focusY);
 return {x:x+(w-width)*fx,y:y+(h-height)*fy,width,height};
}
export const GALLERY_LIMITS={record:12,renderPages:48,renderBytes:96*1024*1024};
export function storageParts(paths){
 if(paths.length<=GALLERY_LIMITS.record)return [paths.slice()];
 return Array.from({length:Math.ceil(paths.length/GALLERY_LIMITS.record)},(_,i)=>paths.slice(i*GALLERY_LIMITS.record,(i+1)*GALLERY_LIMITS.record));
}
const zipCrcTable=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function zipCrc(bytes){let n=0xffffffff;for(const value of bytes)n=zipCrcTable[(n^value)&255]^(n>>>8);return (n^0xffffffff)>>>0;}
export async function zipFlyerFiles(files){
 if(!files.length||files.length>=65535)throw Error('Cantidad de archivos no compatible con ZIP');
 const encoder=new TextEncoder(),locals=[],centrals=[];
 let offset=0,centralSize=0;
 for(const f of files){
  const filename=String(f.name||'').replace(/[/\\]/g,'-');
  const name=encoder.encode(filename);
  if(!name.length||name.length>65535)throw Error('Nombre de archivo no compatible con ZIP');
  const data=new Uint8Array(await f.arrayBuffer()),length=data.byteLength,crc=zipCrc(data);
  if(length>=0xffffffff||offset+length+30+name.length>=0xffffffff)throw Error('El ZIP sería demasiado grande');
  const local=new Uint8Array(30+name.length),lh=new DataView(local.buffer);
  lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x800,true);lh.setUint16(12,33,true);
  lh.setUint32(14,crc,true);lh.setUint32(18,length,true);lh.setUint32(22,length,true);lh.setUint16(26,name.length,true);local.set(name,30);
  const central=new Uint8Array(46+name.length),ch=new DataView(central.buffer);
  ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x800,true);ch.setUint16(14,33,true);
  ch.setUint32(16,crc,true);ch.setUint32(20,length,true);ch.setUint32(24,length,true);ch.setUint16(28,name.length,true);ch.setUint32(42,offset,true);central.set(name,46);
  locals.push(local,data);centrals.push(central);offset+=local.length+length;centralSize+=central.length;
 }
 if(offset+centralSize+22>=0xffffffff)throw Error('El ZIP sería demasiado grande');
 const end=new Uint8Array(22),eh=new DataView(end.buffer);
 eh.setUint32(0,0x06054b50,true);eh.setUint16(8,files.length,true);eh.setUint16(10,files.length,true);
 eh.setUint32(12,centralSize,true);eh.setUint32(16,offset,true);
 return new Blob([...locals,...centrals,end],{type:'application/zip'});
}
