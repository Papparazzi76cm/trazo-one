const test=require('node:test');
const a=require('node:assert/strict');
const {fotocasaUrls,extractFotocasa}=require('../lib/radar-fotocasa.cjs');
const {publicOwnerStatus,ownerPreference,classifyPublicListings}=require('../lib/radar-public.cjs');
const input={country:'ES',city:'Valladolid',type:'Ambos',domains:['fotocasa.es']};
const url=fotocasaUrls(input)[0];
const ab=1793464336137,now=new Date('2026-12-19T13:00:00Z');
const ad=(id,patch={})=>({id,clientTypeId:1,transactionTypeId:1,buildingType:'Flat',dateOriginal:{timestamp:ab},description:'Abstenerse inmobiliarias',rawPrice:210000,detail:{'es-ES':'/es/comprar/vivienda/valladolid-capital/ascensor/'+id+'/d?from=pl'},...patch});
const sold=ad(192000011,{isCompleted:true});
const bank=ad(192000012,{clientTypeId:3});
const remote=ad(192000013,{detail:{'es-ES':'/es/comprar/vivienda/laguna-de-duero/ascensor/192000013/d'}});
const condo=ad(192000014,{isNewConstruction:true});
const allowed=ad(192000015);
const missing=ad(192000016,{dateOriginal:null,date:{timestamp:ab}});
const nice=[sold,bank,remote,condo,allowed,missing];
const html=(catalog=url)=>`<link rel="canonical" href="${catalog}"><h1>Pisos de particulares en Valladolid</h1>
<script id="__initial_props__" type="application/json">${JSON.stringify({initialSearch:{result:{realEstates:nice,agencyRealEstates:[bank]}}})}</script>
${nice.map(x=>`<article><h3><a href="${x.detail['es-ES']}">Piso</a></h3><p class="truncate">Centro, Valladolid Capital</p></article>`).join('')}`;
const detail=(r)=>`<h1>Piso en venta</h1><p class="re-DetailDescription">Abstenerse inmobiliarias</p><script id="__initial_props__" type="application/json">${JSON.stringify({realEstate:r})}</script>`;
test('Fotocasa solo se consulta si se eligió, con tipo y municipio exactos',()=>{
 a.equal(fotocasaUrls({...input,domains:['idealista.com']}).length,0);
 a.equal(fotocasaUrls({...input,city:'Valladolid capital'})[0],url);
 a.match(fotocasaUrls({...input,type:'Casa'})[0],/\/chalets\//);
 a.match(fotocasaUrls({...input,type:'Departamento'})[0],/\/pisos\//);
 const rows=extractFotocasa(html(),input,url,now,ownerPreference);
 a.deepEqual(rows.map(x=>x.source_url.match(/(\d+)\/d$/)[1]),['192000015','192000016']);
 a.equal(rows[0].indexed_preference,'no-agencies');
 a.equal(rows[0].listing_date,'2026-10-31');
 a.equal(rows[1].listing_date,null);
 a.equal(extractFotocasa(html(),{...input,zone:'Huerta del Rey'},url,now).length,0);
 a.equal(extractFotocasa(html('https://www.fotocasa.es/es/comprar/viviendas/valladolid-provincia/todas-las-zonas/l'),input,url,now).length,0);
});
test('Comprueba el identificador y vendedor de la ficha individual; no basta el catálogo',async()=>{
 const row=extractFotocasa(html(),input,url,now,ownerPreference)[0];
 a.deepEqual(publicOwnerStatus(detail(allowed),row.source_url),{noAgencies:true,withoutIntermediaries:false});
 a.equal(publicOwnerStatus(detail({...allowed,clientTypeId:3}),row.source_url),false);
 a.equal(publicOwnerStatus(detail({...allowed,id:999}),row.source_url),false);
 const review=await classifyPublicListings([row],async()=>{throw Error('HTTP 403')});
 a.equal(review.results.length,0);a.equal(review.review.length,1);
});
