export const featureKeys=['area','bedrooms','bathrooms','parking'];
export const featureNames={area:'Superficie',bedrooms:'Dormitorios',bathrooms:'Baños',parking:'Estacionamientos'};
export const defaultFeatures={mode:'icons',enabled:featureKeys,order:featureKeys,length:'short',style:'line',background:false,spacing:'compact'};
export function featureItems(p,config=defaultFeatures){
 const area=p.built_area!=null&&p.built_area!==''?p.built_area:p.land_area;
 const land=(p.built_area==null||p.built_area==='')&&p.land_area!=null;
 const values={area,bedrooms:p.bedrooms,bathrooms:p.bathrooms,parking:p.parking};
 const short={area:land?'m² terreno':'m²',bedrooms:'dorm.',bathrooms:'baños',parking:'plazas'};
 const long={area:land?'m² de terreno':'m² construidos',bedrooms:'dormitorios',bathrooms:'baños',parking:'estacionamientos'};
 return config.order.filter(k=>config.enabled.includes(k)&&values[k]!=null&&values[k]!==''&&Number.isFinite(Number(values[k]))).map(k=>{const value=new Intl.NumberFormat('es-PY',{maximumFractionDigits:2}).format(Number(values[k]));return {key:k,value,label:value+' '+(config.length==='long'?long[k]:short[k]),unit:k==='area'?(land?'m² terreno':'m²'):''}});
}
export function drawFeatureIcon(ctx,key,x,y,size,ink,solid=false){
 ctx.save();ctx.translate(x,y);ctx.scale(size/24,size/24);ctx.strokeStyle=ink;ctx.fillStyle=ink;ctx.lineWidth=1.65;ctx.lineCap='round';ctx.lineJoin='round';
 const line=(pts,close=false,fill=false)=>{ctx.beginPath();pts.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));if(close)ctx.closePath();if(fill)ctx.fill();else ctx.stroke()};
 const rect=(a,b,w,h,fill=false)=>fill?ctx.fillRect(a,b,w,h):ctx.strokeRect(a,b,w,h);
 const circle=(a,b,r,fill=false)=>{ctx.beginPath();ctx.arc(a,b,r,0,Math.PI*2);fill?ctx.fill():ctx.stroke()};
 if(key==='area'){line([[3,21],[3,3],[21,21]],true,solid);if(!solid){line([[7,17],[7,11],[13,17]],true);line([[3,8],[5,8]]);line([[3,13],[5,13]])}}
 if(key==='bedrooms'){line([[3,18],[3,6]]);line([[21,18],[21,13]]);rect(3,10,18,7,solid);rect(5,7,6,3,solid);line([[3,20],[3,17]]);line([[21,20],[21,17]])}
 if(key==='bathrooms'){line([[4,12],[4,5],[6,3],[9,3],[11,5]]);line([[10,6],[12,6]]);line([[2,12],[22,12]]);line([[3,12],[5,19],[19,19],[21,12]],true,solid);line([[7,19],[7,21]]);line([[17,19],[17,21]])}
 if(key==='parking'){line([[3,10],[6,5],[18,5],[21,10]]);rect(3,10,18,7,solid);circle(6,18,2,solid);circle(18,18,2,solid);if(!solid){line([[6,13],[8,13]]);line([[16,13],[18,13]])}}
 ctx.restore();
}
export function drawFeatureStrip(ctx,items,config,x,y,w,h,ink,accent,bg){
 if(!items.length)return;
 const gap=config.spacing==='wide'?20:8,cell=(w-gap*(items.length-1))/items.length;
 items.forEach((item,i)=>{const left=x+i*(cell+gap),cx=left+cell/2,icons=config.mode!=='text',iconSize=Math.min(38,h*.40);
 if(config.background){ctx.fillStyle=bg;ctx.fillRect(left,y,cell,h)}
 if(icons)drawFeatureIcon(ctx,item.key,cx-iconSize/2,y+5,iconSize,accent,config.style==='solid');
 const label=config.mode==='symbols'?item.value+(item.unit?' '+item.unit:''):item.label;
 let size=Math.min(30,h*(icons?.32:.60));ctx.font='600 '+size+'px Arial, sans-serif';while(ctx.measureText(label).width>cell-12&&size>12){size--;ctx.font='600 '+size+'px Arial, sans-serif'}
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=ink;ctx.fillText(label,cx,icons?y+iconSize+9+(h-iconSize-9)/2:y+h/2,cell-8);ctx.textAlign='left';ctx.textBaseline='top';
 });
}
