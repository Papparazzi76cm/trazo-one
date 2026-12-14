import React, {useState} from 'react';

const layer = {position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'contain', pointerEvents:'none'};
const badge = {position:'absolute', top:10, padding:'5px 9px', borderRadius:6, background:'#101013df', color:'#fff', fontSize:12, fontWeight:700, pointerEvents:'none'};

export default function PhotoComparison({before, after, afterLabel='Después', disabled=false}) {
  const [value,setValue]=useState(50);
  const [ratio,setRatio]=useState(4/3);
  const [failed,setFailed]=useState(false);
  function move(event) {
    const bounds=event.currentTarget.getBoundingClientRect();
    if(bounds.width) setValue(Math.round(Math.max(0,Math.min(100,(event.clientX-bounds.left)*100/bounds.width))));
  }
  const drag={
    onPointerDown:event=>{
      if(disabled||!event.isPrimary||event.button!==0)return;
      event.currentTarget.setPointerCapture(event.pointerId);
      move(event);
    },
    onPointerMove:event=>{
      if(!disabled&&event.currentTarget.hasPointerCapture(event.pointerId))move(event);
    },
  };
  return <div>
    <div {...drag} style={{position:'relative', width:'100%', aspectRatio:ratio, maxHeight:520, overflow:'hidden', borderRadius:10, background:'#101013', touchAction:'pan-y', userSelect:'none', cursor:disabled?'default':'ew-resize'}}>
      <img alt="Fotografía editada" draggable={false} src={after} style={layer} onError={()=>setFailed(true)}/>
      <div style={{position:'absolute', inset:0, background:'#101013', clipPath:`inset(0 ${100-value}% 0 0)`, pointerEvents:'none'}}>
        <img alt="Fotografía original" draggable={false} src={before} style={layer} onLoad={e=>{const {naturalWidth:w,naturalHeight:h}=e.currentTarget;if(w&&h)setRatio(w/h)}} onError={()=>setFailed(true)}/>
      </div>
      <span style={{...badge,left:10}}>Antes</span><span style={{...badge,right:10}}>{afterLabel}</span>
      <div aria-hidden="true" style={{position:'absolute',top:0,bottom:0,left:value+'%',width:2,background:'#fff',boxShadow:'0 0 4px #000',transform:'translateX(-50%)',pointerEvents:'none'}}>
        <span style={{position:'absolute',top:'50%',left:'50%',transform:'translate(-50%, -50%)',display:'grid',placeItems:'center',width:38,height:38,borderRadius:'50%',border:'2px solid white',background:'#17171d',color:'white',fontSize:19}}>↔</span>
      </div>
    </div>
    <input type="range" min="0" max="100" value={value} disabled={disabled} aria-label="Comparar antes y después" aria-valuetext={value+' % de la fotografía original'} onChange={event=>setValue(Number(event.target.value))} style={{display:'block', width:'100%',height:28,margin:'5px 0 0',accentColor:'#df1732'}}/>
    {failed&&<p role="status" style={{color:'#fff'}}>No se pudo cargar una de las fotografías para comparar. Vuelve a abrir la foto antes de revisarla.</p>}
  </div>;
}
