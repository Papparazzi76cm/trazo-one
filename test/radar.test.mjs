import {test} from 'node:test';
import assert from 'node:assert/strict';
import {markets} from '../src/radar/markets.mjs';
import {domain,cleanListing,dedupKey,listingUrl,normalizeDate,publicationLabel,followup,filterRows,csvExport} from '../src/radar/model.mjs';
import {searchInput, searchRequest, extractMatches} from '../src/radar/search.mjs';
const a='https://www.idealista.com/inmueble/123456/';
const b='https://www.fotocasa.es/es/comprar/vivienda/987654';
const base={url:a,city:'Valladolid',country_code:'ES',neighborhood:'Parquesol',type:'Casa',currency:'EUR',price:350000,bedrooms:3,bathrooms:2,area:123,owner_quote:'Vende el propietario',advertisement_status:'en_venta',contradictory:false,published:'2026-12-15'};
const testTime=new Date('2026-12-19T13:00:00Z');
const input=searchInput({country:'ES',city:'Valladolid',type:'Ambos',domains:['idealista.com']});
const response=(rows,sources=[a],status='completed')=>({status,output:[{type:'web_search_call',status:'completed',action:{sources:sources.map(url=>({url}))}},{type:'message',content:[{type:'output_text',text:'START_RADAR\n'+JSON.stringify(rows)+'\nEND_RADAR',annotations:[]}]}]});
test('20 mercados, cinco portales de España y 4–5 en cada mercado',()=>{
 assert.equal(Object.keys(markets).length,20);assert.equal(markets.ES.sources.length,5);assert.ok(markets.ES.sources.some(x=>x[0]==='Yaencontre'));
 assert.ok(Object.values(markets).every(m=>m.sources.length>=4&&m.sources.length<=5&&m.sources.every(p=>domain(p[1])===p[1])));
});
test('requiere municipio y selección entre uno y cinco portales',()=>{
 assert.throws(()=>searchInput({country:'ES',city:'Valladolid',type:'Casa',domains:[]}),/portales/);
 assert.throws(()=>searchInput({...input,city:''}),/ciudad/);
 assert.throws(()=>searchInput({...input,domains:['127.0.0.1']}),/público/);
 assert.throws(()=>searchInput({...input,domains:['foo.test']}),/público/);
 assert.throws(()=>searchInput({...input,domains:Array.from({length:6},(_,i)=>'ejemplo'+i+'.com')}),/portales/);
 assert.throws(()=>domain('http://www.idealista.com'),/público/);
});
test('consulta solo dominios elegidos, sin compartir cuenta ni guardar resultado en el proveedor',()=>{
 const r=searchRequest(input);assert.deepEqual(r.tools[0].filters.allowed_domains,['idealista.com']);assert.equal(r.tools[0].type,'web_search');assert.equal(r.tools[0].user_location.country,'ES');assert.equal(r.store,false);assert.equal(r.max_tool_calls,8);
});
test('solo particulares con evidencia y ficha consultada en la ubicación pedida',()=>{
 const rows=[base,{...base,url:b},{...base,url:a+'?utm_source=x'},{...base,owner_quote:'anuncio verificado'},{...base,owner_quote:'Agente inmobiliario. Dueño directo'},{...base,contradictory:true},{...base,city:'Laguna de Duero'},{...base,country_code:'AR'},{...base,advertisement_status:'alquiler'},{...base,owner_quote:'Dueño directo 989123456'},{...base,url:'https://www.idealista.com/inmueble/777777'}];
 const found=extractMatches(response(rows,[a,b]),input,testTime);
 assert.equal(found.length,1);assert.equal(found[0].source_url,a.slice(0,-1));assert.equal(found[0].country,'ES');assert.equal(found[0].price,350000);assert.ok(!('owner_quote' in found[0]));
 for(const r of rows.slice(3))assert.equal(extractMatches(response([r],[a,b]),input,testTime).length,0);
});
test('no considera páginas sin acceso, portales externos ni contenidos incompletos',()=>{
 assert.throws(()=>extractMatches(response([base],[],'incomplete'),input),/incompleta/);
 assert.throws(()=>extractMatches({status:'completed',output:[]},input),/web/);
 assert.equal(extractMatches(response([base],[]),input).length,0);
 assert.equal(extractMatches(response([{...base,url:'https://evilidealista.com/inmueble/1'}],['https://evilidealista.com/inmueble/1']),input).length,0);
});
test('separa límites municipales en Paraguay y zona exacta',()=>{
 const p={country:'PY',city:'Asunción',type:'Casa',domains:['infocasas.com.py']};
 assert.throws(()=>searchInput({...p,zone:'Luque'}),/capital/);
 const url='https://www.infocasas.com.py/vendo-casa-en-san-lorenzo/1234566/';
 assert.equal(extractMatches(response([{...base,url,city:'Asunción',country_code:'PY'}],[url]),searchInput(p),testTime).length,0);
 assert.equal(extractMatches(response([base]),{...input,zone:'Delicias'},testTime).length,0);
});
test('ficha manual, fechas y exportación tratan notas como datos',()=>{
 const f=cleanListing({source_url:a+'?utm_source=x',title:'Casa de prueba',neighborhood:'Parquesol',property_type:'Casa',owner_evidence:'Particular confirmado por el agente',country:'ES',city:'Valladolid',currency:'EUR',price:'350.000'});
 assert.equal(f.price,350000);assert.equal(dedupKey(listingUrl(a)),dedupKey(f.source_url));assert.throws(()=>normalizeDate('2027-02-29'),/no existe/);
 const saved=followup({stage:'new',revision:1,history:[]},{stage:'visit',followup_date:'2027-01-03',next_action:'Llamar',notes:'=SUM(A1)',event:'Contacto ficticio'},testTime.toISOString());
 assert.equal(saved.revision,2);assert.equal(saved.history.length,2);
 const row={...f,...saved};assert.deepEqual(filterRows([row],{query:'valladolid',due:true},'2027-01-03'),[row]);assert.ok(csvExport([row]).includes('"\'=SUM(A1)"'));
});

test('muestra la fecha original y calcula antigüedad sin confundirla con la consulta',()=>{
 assert.equal(publicationLabel('2026-12-01','2026-12-19'),'Publicado el 01/12/2026 · hace 18 días');
 assert.equal(publicationLabel('2026-12-18','2026-12-19'),'Publicado el 18/12/2026 · hace 1 día');
 assert.equal(publicationLabel('2026-12-19','2026-12-19'),'Publicado el 19/12/2026 · hoy');
 for(const d of [null,'ayer','2026-12-20','2026-11-31'])assert.equal(publicationLabel(d,'2026-12-19'),'Fecha de publicación no disponible');
});

test('interpreta variantes de Asunción como municipio capital, no como Gran Asunción',()=>{
 for(const city of ['Asunción','Asunción Central','Asunción (Capital)','Asunción, capital','Ciudad de Asunción']){
   const p={country:'PY',city,type:'Ambos',domains:['infocasas.com.py']};
   assert.equal(searchInput(p).city,'Asunción');
   assert.throws(()=>searchInput({...p,zone:'Luque'}),/capital/);
 }
 assert.equal(searchInput({country:'PY',city:'Luque',type:'Ambos',domains:['infocasas.com.py']}).city,'Luque');
});
