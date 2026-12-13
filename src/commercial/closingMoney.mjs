export const currencies=['PYG','USD','EUR'];
const max=99999999999999n;
export const dateIsValid=value=>{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;
 const d=new Date(value+'T00:00:00.000Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
};
export function localDay(now=new Date()){
 return [String(now.getFullYear()).padStart(4,'0'),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
}
export function localExpiry(day,clock='18:00'){
 if(!dateIsValid(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock))throw Error('Indica vencimiento válido (AAAA-MM-DD y HH:MM).');
 const draft=new Date(day+'T'+clock+':00');
 const hhmm=[draft.getHours(),draft.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
 if(!Number.isFinite(draft.getTime())||localDay(draft)!==day||hhmm!==clock)throw Error('Ese horario local no existe en el dispositivo.');
 return draft.toISOString();
}
export function parseMinor(value,currency){
 if(!currencies.includes(currency))throw Error('Elige una moneda válida.');
 const s=String(value??'').trim();
 const m=(currency==='PYG'?/^(\d+)$/:/^(\d+)(?:[,.](\d{1,2}))?$/).exec(s);
 if(!m)throw Error(currency==='PYG'?'Introduce guaraníes enteros, sin separadores.':'Introduce un importe sin separador de miles, con hasta dos decimales.');
 const minor=BigInt(m[1])*(currency==='PYG'?1n:100n)+BigInt((m[2]||'').padEnd(2,'0')||'0');
 if(minor>max)throw Error('El importe supera el máximo permitido.');
 return minor;
}
export function minorToEntry(value,currency){
 const n=BigInt(value??0);
 if(currency==='PYG')return n.toString();
 return (n/100n).toString()+','+String(n%100n).padStart(2,'0');
}
export function formatMinor(value,currency){
 if(value==null)return 'Sin definir';
 const n=BigInt(value),str=minorToEntry(n,currency),parts=str.split(',');
 return parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,'.')+(parts.length>1?','+parts[1]:'')+' '+currency;
}
export function percentageFee(base,currency,pct){
 const s=String(pct??'').trim();
 if(!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(s))throw Error('Indica un porcentaje con hasta dos decimales.');
 const bps=parseMinor(s,'EUR');
 if(bps>10000n)throw Error('El porcentaje no puede superar 100 %.'); 
 const fee=(parseMinor(base,currency)*bps+5000n)/10000n;
 return minorToEntry(fee,currency);
}
export function csvCell(value){
 let s=String(value??'');
 if(/^\s*[=+\-@]/.test(s)||/^[\t\r]/.test(s))s="'"+s;
 return '"'+s.replace(/"/g,'""')+'"';
}
export const asCsv=rows=>rows.map(row=>row.map(csvCell).join(';')).join('\r\n');
