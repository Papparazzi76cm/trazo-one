const test=require('node:test');
const assert=require('node:assert/strict');
const model=import('../src/commercial/dealModel.mjs');
test('economic markets keep independent time zones and reject invalid DST inputs',async()=>{
 const {parseDateTime,zoneFor}=await model;
 assert.equal(parseDateTime('2026-12-13 10:30',zoneFor('PY')),'2026-12-13T13:30:00.000Z');
 assert.equal(parseDateTime('2026-12-13 10:30',zoneFor('ES')),'2026-12-13T09:30:00.000Z');
 assert.throws(()=>parseDateTime('2026-03-29 02:30',zoneFor('ES')),/no existe/);
 assert.throws(()=>parseDateTime('2026-10-25 02:30',zoneFor('ES')),/se repite/);
 assert.throws(()=>parseDateTime('2026-02-29 09:00',zoneFor('PY')),/válida/);
});
test('today distinguishes expired, scheduled and closed operations',async()=>{
 const {localActionGroups}=await model;
 const make=(id,time,stage='encargo',archive=null)=>({id,country:'PY',stage,archived_at:archive,next_action:'Llamada',next_action_at:time});
 const rows=[make('a','2026-12-13T13:00:00Z'),make('b','2026-12-13T15:00:00Z'),make('c','2026-12-14T15:00:00Z'),make('d','2026-12-13T15:00:00Z','cerrado'),make('e','2026-12-13T15:00:00Z','encargo','2026-12-12')];
 const tasks=[{id:'t1',deal_id:'c',title:'Contactar',due_at:'2026-12-13T18:00:00Z'},{id:'t2',deal_id:'b',title:'hecha',due_at:'2026-12-13T18:00:00Z',done_at:'2026-12-12'}];
 const x=localActionGroups(rows,tasks,new Date('2026-12-13T14:00:00Z'));assert.deepEqual(x.overdue.map(i=>i.id),['a']);assert.deepEqual(x.today.map(i=>i.id),['b','t1']);assert.deepEqual(x.upcoming.map(i=>i.id),['c']);
});
test('search finds linked contact, property, reference and accent-free names',async()=>{
 const {matchesDeal}=await model;
 const d={title:'Venta',stage:'captacion',reference:'TA-22'},o={title:'María',phone:'+595 111 222'},p={title:'Ático de Colón'};
 assert.ok(matchesDeal(d,o,p,'maria 111222'));assert.ok(matchesDeal(d,o,p,'colon ta-22'));assert.ok(!matchesDeal(d,o,p,'terreno'));
});
test('deadlines show only latest mandate revision, open offers, and linked booked visits', async()=>{
 const {dealReminders}=await model;
 const ds=[{id:'d',title:'Casa',property_id:'p',country:'PY',stage:'encargo'}];
 const m=[{deal_id:'d',status:'activo',country:'PY',end_on:'2026-12-10',created_at:'2026-12-11'},{deal_id:'d',status:'activo',country:'PY',end_on:'2026-12-16',created_at:'2026-12-12'}];
 const o=[{id:'o',deal_id:'d',status:'open',expires_at:'2026-12-13T10:00:00Z'},{id:'closed',deal_id:'d',status:'accepted',expires_at:'2026-12-13T10:00:00Z'}];
 const v=[{id:'v',property_id:'p',status:'Programada',visited_at:'2026-12-19T10:00:00Z'}];
 const x=dealReminders(ds,m,o,v,new Date('2026-12-13T13:00:00Z'));
 assert.deepEqual(x.map(i=>i.section),['closing','capture','activity']);
 assert.ok(!x.some(i=>i.date.startsWith('2026-12-10')));
});
