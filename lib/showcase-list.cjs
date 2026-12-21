const ORIGIN='https://one.trazo.digital';
const SLUG=/^inmueble-[a-f0-9]{32}$/;
const ACTIVE=['Disponible','Reservado'];
const isLink=value=>typeof value==='string'&&value.startsWith(ORIGIN+'/inmueble/')&&SLUG.test(value.slice((ORIGIN+'/inmueble/').length));
function fromRows(rows){
 const result=Object.create(null);
 for(const row of Array.isArray(rows)?rows:[]){
  if(!row||typeof row.property_id!=='string'||!SLUG.test(row.slug||''))continue;
  result[row.property_id]={saved:true,url:row.published_at?ORIGIN+'/inmueble/'+row.slug:null,publishedAt:row.published_at||null};
 }
 return result;
}
const publicUrl=(entry,status)=>ACTIVE.includes(status)&&isLink(entry?.url)?entry.url:null;
module.exports={isLink,fromRows,publicUrl};
