const {test}=require('node:test');
const assert=require('node:assert/strict');
const {isPublicOwner,confirmPublicListings,publicOwnerStatus}=require('../lib/radar-public.cjs');
const url='https://www.fotocasa.es/es/comprar/vivienda/madrid/1234/d';
const sample=(desc,title='Piso en venta en Madrid',href=url,seller='')=>`<link rel="canonical" href="${href}"><main><h1>${title}</h1><p class="re-DetailDescription">${desc}</p><div data-testid="advertiser-type">${seller}</div></main>`;
test('verifica la ficha actual y no admite contenido de relacionados o de agencia',()=>{
 assert.equal(isPublicOwner(sample('La venta se realiza de particular a particular.'),url),true);
 assert.equal(isPublicOwner(sample('Vivienda de 2 dormitorios.','Piso en venta',url,'Particular'),url),true);
 assert.equal(isPublicOwner(sample('Una inmobiliaria anuncia este piso.','Piso en venta',url,'Inmobiliaria Ficticia'),url),false);
 assert.equal(isPublicOwner(sample('Vive aquí.').replace('</main>','<div class="similar-items"><p class="description">Dueño directo</p></div></main>'),url),false);
});
test('descarta retirados y redirecciones, y señala negativas a intermediarios sin eliminar particulares',async()=>{
 for(const t of ['Dueño directo. Agencias: por favor, no contactar.','Venta directa de propietario. No estoy interesado en intermediación.'])assert.deepEqual(publicOwnerStatus(sample(t),url),{noAgencies:true,withoutIntermediaries:false});
 assert.deepEqual(publicOwnerStatus(sample('Vende el propietario. Sin intermediarios.'),url),{noAgencies:false,withoutIntermediaries:true});
 assert.equal(isPublicOwner(sample('Dueño directo. Este anuncio ya no está disponible.'),url),false);
 assert.equal(isPublicOwner(sample('Dueño directo.','Piso en venta','https://www.fotocasa.es/es/comprar/viviendas/madrid/l'),url),false);
 const row={source_url:url};
 assert.deepEqual(await confirmPublicListings([row],async()=>({type:'text/html',url,body:Buffer.from(sample('Dueño directo.'))})),[{...row,owner_evidence:'Anuncio identificado como particular'}]);
 assert.deepEqual(await confirmPublicListings([row],async()=>({type:'text/html',url,body:Buffer.from(sample('Dueño directo. Agencias: por favor, no contactar.'))})),[{...row,owner_evidence:'Particular · Pide que no contacten agencias'}]);
 assert.deepEqual(await confirmPublicListings([row],async()=>({type:'text/html',url:url+'/different',body:Buffer.from(sample('Dueño directo.'))})),[]);
 assert.deepEqual(await confirmPublicListings([row],async()=>{throw Error('HTTP 403')}),[]);
});
test('separa bloqueo del portal de la ficha retirada y conserva la preferencia del dueño',async()=>{
 const {classifyPublicListings}=require('../lib/radar-public.cjs');
 const row={source_url:url,indexed_preference:'no-agencies',listing_date:'2026-12-01'};
 const blocked=await classifyPublicListings([row],async()=>{throw Error('HTTP 403')});
 assert.equal(blocked.results.length,0);assert.equal(blocked.review.length,1);assert.equal(blocked.review[0].listing_date,null);
 assert.match(blocked.review[0].owner_evidence,/no contacten agencias/);
 for(const reader of [async()=>{throw Error('HTTP 404')},async()=>({type:'text/html',url,body:sample('Dueño directo.').replace('<main>','<main><h4>EXPIRADO</h4>')})])assert.deepEqual(await classifyPublicListings([row],reader),{results:[],review:[]});
});
test('el filtro seleccionado de InfoCasas aporta fichas concretas, no anuncios mezclados ni otras ciudades',()=>{
 const {extractCatalog,catalogUrls}=require('../lib/radar-catalog.cjs');
 const settings={country:'PY',city:'Asunción',type:'Ambos',domains:['infocasas.com.py']};
 const tile=(id,loc,tag)=>`<article class="listingCard"><a href="/venta-ficha/${id}"><span class="lc-location">${loc}</span><span class="lc-description">${tag}</span><span class="main-price">U$S 120.000</span></a></article>`;
 const html=tile('1111111','Apartamento en Herrera, Asunción','Dueño directo. Sin intermediarios')+tile('2222222','Casa en Centro, Luque','Dueño directo')+tile('3333333','Casa en Herrera, Asunción','Bonita casa sin evidencia')+tile('4444444','Terreno en Herrera, Asunción','Dueño directo')+tile('5555555','Casa en Herrera, Asunción','Dueño directo, anunciado por una inmobiliaria');
 assert.equal(catalogUrls(settings).length,3);
 assert.match(catalogUrls({...settings,type:'Casa'})[0],/\/casas\//);
 assert.equal(catalogUrls({...settings,domains:['clasipar.paraguay.com']}).length,0);
 const misleading=tile('8888888','Casa en Asunción, Asunción','Venta directa del propietario').replace('/venta-ficha/','/duplex-luque-canada-garay/');
 const rows=extractCatalog(html+misleading,settings);
 assert.equal(rows.length,1);assert.equal(rows[0].indexed_preference,'without');assert.equal(rows[0].price,120000);
 assert.equal(extractCatalog(html,{...settings,type:'Casa'}).length,0);
});
