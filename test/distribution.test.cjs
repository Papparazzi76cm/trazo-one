const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const model = import('../src/commercial/distributionModel.js');
const p = {id:'p',title:'Casa del Sol',status:'Disponible',country:'Paraguay',operation:'Venta',property_type:'Casa',area:'Mburucuyá',city:'Asunción',price:135000,currency:'USD',bedrooms:3,built_area:105};
const d = {status:'active',country:'PY',operation:'Venta',property_type:'Casa',areas:'Mburucuyá, Las Lomas',budget_min:100000,budget_max:140000,currency:'USD',bedrooms_min:2,area_min:90};

test('eligibility demands the same currency, country and sale/rental; missing details do not pass silently',async()=>{
 const {matchDemand}=await model;
 assert.equal(matchDemand(d,p).state,'match');
 assert.match(matchDemand(d,p).reasons.join(' '),/Dentro del presupuesto en USD/);
 assert.equal(matchDemand({...d,currency:'EUR'},p).state,'excluded');
 assert.equal(matchDemand({...d,country:'ES'},p).state,'excluded');
 assert.equal(matchDemand({...d,operation:'Alquiler'},p).state,'excluded');
 assert.equal(matchDemand({...d,budget_max:130000},p).state,'excluded');
 assert.equal(matchDemand({...d,bedrooms_min:4},p).state,'excluded');
 assert.equal(matchDemand(d,{...p,bedrooms:null}).state,'review');
 assert.equal(matchDemand(d,{...p,price:null}).state,'review');
 assert.equal(matchDemand(d,{...p,area:'Otros'}).state,'review');
 assert.equal(matchDemand({...d,requirements:'Ascensor'},p).state,'review');
 assert.equal(matchDemand(d,{...p,status:'Vendido'}).state,'excluded');
 assert.equal(matchDemand({...d,status:'paused'},p).state,'excluded');
});

test('listing export is conservative and portal links are HTTPS only',async()=>{
 const {amount,listingExport,normalizePortalUrl}=await model;
 assert.equal(amount('1.234.567,99'),1234567.99);
 assert.equal(amount('1,234,567.99'),1234567.99);
 assert.equal(amount('e10'),null);
 assert.equal(amount('-123'),null);
 const display=listingExport({...p,address:'private_address',owner_id:'private_owner',detail:'private_note',description:'Reformada',features:'Patio'});
 assert.match(display,/135000 USD/);assert.match(display,/Reformada/);assert.doesNotMatch(display,/private_/);
 assert.equal(normalizePortalUrl('https://www.idealista.com/inmueble/123/'),'https://www.idealista.com/inmueble/123/');
 for(const unsafe of ['javascript:alert(1)','http://example.com','https://a:b@example.com','//example.com','https://example.com/white space','https://example.com\\evil.test']){
  assert.equal(normalizePortalUrl(unsafe),null);
 }
});

test('a change in inventory price or status marks existing portal record for manual review',async()=>{
 const {publicationAttention}=await model;
 const listing={status:'published',observed_price:135000,observed_currency:'USD'};
 assert.equal(publicationAttention(listing,p),null);
 assert.match(publicationAttention(listing,{...p,price:150000}),/difieren/);
 assert.match(publicationAttention(listing,{...p,status:'Vendido'}),/baja/);
 assert.match(publicationAttention({...listing,status:'withdraw_pending'},p),/pendiente/);
 assert.equal(publicationAttention({...listing,status:'withdrawn'},p),null);
});

test('commercial publication never treats a remote change as automatic or grants public writes', async()=>{
 const sql=await fs.readFile(new URL('../database/migrations/20261213134504_distribution.sql',`file://${__filename}`),'utf8');
 for(const entity of ['commercial_publications','commercial_demands','commercial_shortlist']){
   assert.match(sql,new RegExp(`alter table public.${entity} enable row level security`));
 }
 assert.match(sql,/foreign key \(deal_id,user_id\) references public\.commercial_deals\(id,user_id\)/);
 assert.match(sql,/foreign key \(demand_id,user_id\) references public\.commercial_demands\(id,user_id\)/);
 assert.match(sql,/revoke all on .* from anon, public/);
 assert.doesNotMatch(sql,/grant[^;]*delete/i);
 assert.match(sql,/status <> 'published'.*confirmed_at is not null/);
});

test('origin analytics counts actual visits and only one offer per negotiation', async()=>{
 const {activityByOrigin}=await model;
 const result=activityByOrigin(
  [{lead_id:'a',status:'Realizada'},{lead_id:'b',status:'Programada'},{lead_id:'b',status:'Realizada'}],
  [{id:'1',offer_group:'x',buyer_id:'a'},{id:'2',offer_group:'x',buyer_id:'a'},{id:'3',offer_group:'y',buyer_id:null}],
  [{id:'a',source:'InfoCasas'},{id:'b',source:'infocasas'}]
 );
 assert.deepEqual(result,[{source:'InfoCasas',visits:2,offers:1},{source:'Sin origen registrado',visits:0,offers:1}]);
});
