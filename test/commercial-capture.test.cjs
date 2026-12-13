const {test}=require('node:test');
const assert=require('node:assert/strict');
const load=()=>import('../src/commercial/captureMath.mjs');
const base={location:'Centro',observed_on:'2026-12-01',price_amount:100000,area:100,area_basis:'util',currency:'EUR',price_type:'oferta'};
const row=(id,data={})=>({...base,id,source_url:'https://example.test/'+id,...data});
test('separates asking and sold observations, normalizes m² and reports only a supported band',async()=>{
 const {valuation}=await load();
 const v=valuation([row('a'),row('b',{price_amount:200000,adjustment_percent:-10,adjustment_reason:'Mejor orientación'}),row('c',{price_amount:220000}),row('d',{price_type:'cierre'})],{currency:'EUR',basis:'util',subjectArea:75});
 assert.deepEqual(v.oferta.band,{low:105000,center:135000,high:150000});
 assert.equal(v.cierre.sample.length,1);assert.equal(v.cierre.band,null);
});
test('does not silently mix currencies, surface bases or duplicate sources',async()=>{
 const {valuation}=await load();
 const v=valuation([row('a'),row('b',{source_url:'https://example.test/a?utm_source=news'}),row('c',{currency:'USD'}),row('d',{area_basis:'terreno'}),row('e',{excluded_reason:'No comparable'}),row('z',{archived_at:'2026-12-01'})],{currency:'EUR',basis:'util',subjectArea:75});
 assert.equal(v.oferta.sample.length,1);assert.equal(v.excluded.length,4);assert.equal(v.oferta.band,null);
});
test('rejects invalid dates, embedded credentials and ambiguous numeric formats',async()=>{
 const {validDate,sourceURL,decimal}=await load();
 assert.equal(validDate('2026-02-29'),false);assert.equal(validDate('2028-02-29'),true);
 assert.equal(sourceURL('https://john:secret@example.com'),null); assert.equal(sourceURL('javascript:alert(1)'),null);
 assert.equal(decimal('1234,56'),1234.56);assert.ok(Number.isNaN(decimal('1.234,56')));
});
test('local mandate draft is isolated by authenticated user and deal, and omits PII',async()=>{
 const {captureDraftKey,captureDraftFields}=await load();
 const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002', id='00000000-0000-4000-8000-000000000010';
 assert.notEqual(captureDraftKey(a,id),captureDraftKey(b,id));
 assert.notEqual(captureDraftKey(a,id),captureDraftKey(a,b));
 assert.equal(captureDraftKey('anonymous',id),null);
 assert.deepEqual(captureDraftFields({country:'ES',start_on:'2026-12-',initial_price:'49000,00',subject_area:'120,50',authorization_notes:'sensitive',coowner_ids:[a],owner_id:b,strategy:'sensitive',next_step:'sensitive',checklist:{id:123},fee_value:'x<script>'}),{country:'ES',start_on:'2026-12-',subject_area:'120,50'});
});
