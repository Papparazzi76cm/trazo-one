const aliases = {
 title: ['title','titulo','nombre','nombrecompleto','nombreyapellidos','contacto','inmueble','name','fullname','property'],
 email: ['email','correo','correoelectronico','mail','emailaddress'],
 phone: ['phone','telefono','tel','movil','celular','mobile','phonenumber'],
 address: ['address','direccion','domicilio','ubicacion','location'],
 operation: ['operation','operacion','tipooperacion','transaction'],
 price: ['price','precio','importe','amount'],
 currency: ['currency','moneda','divisa']
};
const labels = {
 contact:['nombre','email','telefono'],property:['titulo','direccion','operacion','precio','moneda']
};
export const formatColumns = labels;
const normalize = value => String(value||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const ops = {venta:'Venta',sale:'Venta',sell:'Venta',alquiler:'Alquiler',rent:'Alquiler',rental:'Alquiler'};
function delimiter(src) {
 let quoted=false; const counts={';':0,',':0,'\t':0};
 for(const c of src){
  if(c==='"') quoted=!quoted;
  else if(!quoted){if(c==='\r'||c==='\n')break;if(c in counts)counts[c]++;}
 }
 return Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
}
function grid(src,sep){
 const rows=[]; let row=[],value='',quoted=false,closed=false;
 const cell=()=>{row.push(value.trim());value='';closed=false;if(row.length>80)throw Error('El CSV supera 80 columnas.');};
 const line=()=>{cell();if(row.some(Boolean))rows.push(row);row=[];if(rows.length>201)throw Error('Máximo de 200 registros por lote.');};
 for(let i=0;i<src.length;i++){
  const c=src[i];
  if(quoted){if(c!=='"')value+=c;else if(src[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}
  else if(c===sep)cell();
  else if(c==='\r'||c==='\n'){line();if(c==='\r'&&src[i+1]==='\n')i++;}
  else if(c==='"'){if(value.trim()||closed)throw Error('Comillas incorrectas en el CSV.');value='';quoted=true;}
  else {if(closed&&!/\s/.test(c))throw Error('Hay texto fuera de un campo entre comillas.');value+=c;}
 }
 if(quoted)throw Error('Hay un campo entre comillas que no se ha cerrado.');
 line();return rows;
}
export function csvRows(source,kind){
 if(!Object.hasOwn(labels,kind))throw Error('Tipo de importación inválido.');
 const src=String(source||'').replace(/^\uFEFF/,'').trim();
 if(src.length>120000)throw Error('Máximo de 120.000 caracteres por archivo.');
 const [header,...rows]=grid(src,delimiter(src));
 if(!header||!rows.length)throw Error('Añade las cabeceras y al menos un registro.');
 const fields=kind==='contact'?['title','email','phone']:['title','address','operation','price','currency'];
 const names=header.map(normalize);
 const indexes=Object.fromEntries(fields.map(key=>{
  const matches=names.flatMap((name,i)=>aliases[key].includes(name)?[i]:[]);
  if(matches.length>1)throw Error('Hay dos columnas para '+aliases[key][1]+'. Deja solo una.');
  return [key,matches[0]??-1];
 }));
 if(indexes.title<0||(kind==='contact'&&indexes.email<0&&indexes.phone<0)||(kind==='property'&&(indexes.address<0||indexes.operation<0)))
  throw Error('Cabeceras esperadas: '+labels[kind].join(', ')+'.');
 return rows.map((row)=>{
  if(row.length!==header.length)throw Error('Alguna fila tiene más o menos columnas que la cabecera.');
  const item=Object.fromEntries(fields.map(k=>[k,row[indexes[k]]||'']));
  if(kind==='property'){
   item.operation=Object.hasOwn(ops,normalize(item.operation))?ops[normalize(item.operation)]:item.operation;
   item.currency=item.currency.toUpperCase();
   if(/^\d+,\d{1,2}$/.test(item.price))item.price=item.price.replace(',','.');
  }
  return item;
 });
}
