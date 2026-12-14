// Only the generated copy is labeled. The original never goes through this canvas.
export function labelStagingCopy(blob) {
  const url=URL.createObjectURL(blob);
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.onerror=()=>reject(Error('No se pudo abrir la simulación'));
    img.onload=()=>{
      try {
        const canvas=document.createElement('canvas');
        canvas.width=img.naturalWidth;
        canvas.height=img.naturalHeight;
        const ctx=canvas.getContext('2d');
        if(!ctx) throw Error('No se pudo señalar la simulación');
        ctx.drawImage(img,0,0);
        const label='STAGING VIRTUAL CON IA';
        const minSide=Math.min(canvas.width,canvas.height);
        const size=Math.max(1,Math.floor(minSide*.036));
        const margin=Math.max(1,Math.round(minSide*.018));
        ctx.font='bold '+size+'px sans-serif';
        ctx.textBaseline='middle';
        const width=Math.ceil(ctx.measureText(label).width)+2*margin;
        const height=size+2*margin;
        ctx.fillStyle='#101013';
        ctx.fillRect(canvas.width-width-margin,canvas.height-height-margin,width,height);
        ctx.fillStyle='#ffffff';
        ctx.fillText(label,canvas.width-width,canvas.height-margin-height/2);
        canvas.toBlob(copy=>copy?resolve(copy):reject(Error('No se pudo preparar la simulación')), 'image/jpeg', .88);
      } catch (error) { reject(error); }
    };
    img.src=url;
  }).finally(()=>URL.revokeObjectURL(url));
}
