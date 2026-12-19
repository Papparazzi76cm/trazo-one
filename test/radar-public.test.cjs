const {test}=require('node:test');
const assert=require('node:assert/strict');
const {isPublicOwner,confirmPublicListings}=require('../lib/radar-public.cjs');
const url='https://www.fotocasa.es/es/comprar/vivienda/madrid/1234/d';
const sample=(desc,title='Piso en venta en Madrid',href=url,seller='')=>`<link rel="canonical" href="${href}"><main><h1>${title}</h1><p class="re-DetailDescription">${desc}</p><div data-testid="advertiser-type">${seller}</div></main>`;
test('verifica la ficha actual y no admite contenido de relacionados o de agencia',()=>{
 assert.equal(isPublicOwner(sample('La venta se realiza de particular a particular.'),url),true);
 assert.equal(isPublicOwner(sample('Vivienda de 2 dormitorios.','Piso en venta',url,'Particular'),url),true);
 assert.equal(isPublicOwner(sample('Una inmobiliaria anuncia este piso.','Piso en venta',url,'Inmobiliaria Ficticia'),url),false);
 assert.equal(isPublicOwner(sample('Vive aquí.').replace('</main>','<div class="similar-items"><p class="description">Dueño directo</p></div></main>'),url),false);
});
test('descarta anuncio retirado, redirección y negativas expresas a intermediarios',async()=>{
 for(const t of ['Dueño directo. Agencias: por favor, no contactar.','Vende el propietario. Sin intermediarios.','Vende el propietario. No estoy interesado en intermediación.','Dueño directo. Este anuncio ya no está disponible.'])assert.equal(isPublicOwner(sample(t),url),false);
 assert.equal(isPublicOwner(sample('Dueño directo.','Piso en venta','https://www.fotocasa.es/es/comprar/viviendas/madrid/l'),url),false);
 const row={source_url:url};
 assert.deepEqual(await confirmPublicListings([row],async()=>({type:'text/html',url,body:Buffer.from(sample('Dueño directo.'))})),[row]);
 assert.deepEqual(await confirmPublicListings([row],async()=>({type:'text/html',url:url+'/different',body:Buffer.from(sample('Dueño directo.'))})),[]);
 assert.deepEqual(await confirmPublicListings([row],async()=>{throw Error('HTTP 403')}),[]);
});
