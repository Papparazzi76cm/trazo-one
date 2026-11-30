export const defaults={brightness:100,contrast:100,saturation:100,warmth:0,rotation:0,vertical:0,horizontal:0,sharpness:0};
export const presets={Original:defaults,Natural:{...defaults,brightness:108,contrast:104,saturation:103,sharpness:10},Interior:{...defaults,brightness:118,contrast:96,saturation:98,warmth:-5,sharpness:8},Exterior:{...defaults,brightness:105,contrast:108,saturation:108,sharpness:12}};
export async function decodePhoto(blob){const url=URL.createObjectURL(blob);try{return await new Promise((resolve,reject)=>{const im=new Image(),timer=setTimeout(()=>reject(Error('No se pudo decodificar la fotografía')),20000);im.onload=()=>{clearTimeout(timer);resolve(im)};im.onerror=()=>{clearTimeout(timer);reject(Error('Formato de imagen no compatible'))};im.src=url})}finally{URL.revokeObjectURL(url)}}
export function renderPhoto(im,settings,max=2400){
 const scale=Math.min(1,max/Math.max(im.width,im.height)),w=Math.max(1,Math.round(im.width*scale)),h=Math.max(1,Math.round(im.height*scale));
 const source=document.createElement('canvas');source.width=w;source.height=h;const a=source.getContext('2d',{willReadFrequently:true});if(!a)throw Error('Editor no disponible');
 a.filter='brightness('+settings.brightness+'%) contrast('+settings.contrast+'%) saturate('+settings.saturation+'%)';a.drawImage(im,0,0,w,h);a.filter='none';
 if(settings.warmth||settings.sharpness){const data=a.getImageData(0,0,w,h),p=data.data,original=settings.sharpness?new Uint8ClampedArray(p):null,k=settings.sharpness/100;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;for(let c=0;c<3;c++){let v=p[i+c];if(original&&x>0&&x<w-1&&y>0&&y<h-1)v=original[i+c]*(1+4*k)-k*(original[i-4+c]+original[i+4+c]+original[i-w*4+c]+original[i+w*4+c]);if(c===0)v+=settings.warmth*.65;if(c===2)v-=settings.warmth*.65;p[i+c]=v}}a.putImageData(data,0,0)}
 const out=document.createElement('canvas');out.width=w;out.height=h;const ctx=out.getContext('2d');if(!ctx)throw Error('Editor no disponible');ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
 const rad=settings.rotation*Math.PI/180,abs=Math.abs,cs=abs(Math.cos(rad)),sn=abs(Math.sin(rad));const zoom=Math.max(cs+sn*h/w,cs+sn*w/h)*(1+(abs(settings.vertical)+abs(settings.horizontal))/100);
 ctx.translate(w/2,h/2);ctx.rotate(rad);ctx.scale(zoom,zoom);ctx.translate(-w/2,-h/2);
 // Adjustable keystone approximation, using thin horizontal strips and then a second horizontal warp.
 const warp=document.createElement('canvas');warp.width=w;warp.height=h;const b=warp.getContext('2d');const v=settings.vertical/100;
 for(let y=0;y<h;y+=2){const dy=Math.min(2,h-y),factor=1+v*(2*y/h-1),dw=w*factor;b.drawImage(source,0,y,w,dy,(w-dw)/2,y,dw,dy)}
 const u=settings.horizontal/100;for(let x=0;x<w;x+=2){const dx=Math.min(2,w-x),factor=1+u*(2*x/w-1),dh=h*factor;ctx.drawImage(warp,x,0,dx,h,x,(h-dh)/2,dx,dh)}
 return out;
}
export function photoBlob(canvas){return new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('No se pudo exportar la imagen')),'image/jpeg',.93))}
