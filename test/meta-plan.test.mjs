import test from 'node:test';
import assert from 'node:assert/strict';
import {proposedBudget,buildCampaignDraft} from '../src/marketing/metaPlan.mjs';
test('date range is inclusive and money is rounded in correct currency',()=>{
 assert.deepEqual(proposedBudget({budget:'10,25',budgetType:'daily',currency:'EUR',starts:'2026-12-29',ends:'2027-01-02'}),{days:5,amount:10.25,total:51.25,daily:10.25});
 assert.equal(proposedBudget({budget:'100000',budgetType:'total',currency:'PYG',days:'3'}).daily,33333);
 assert.throws(()=>proposedBudget({budget:'100,5',currency:'PYG'}));
 assert.throws(()=>proposedBudget({starts:'2026-12-16',ends:'2026-12-14'}));
});
test('fallback respects hidden price and does not invent an address or amenities',()=>{
 const x=buildCampaignDraft({p:{title:'Casa de prueba',area:'Centro',price:1000,currency:'USD'},showPrice:false});
 assert.equal(x.length,3); assert.ok(x.every(v=>!v.primary.includes('1000')&&!v.primary.includes('piscina')));
 assert.ok(buildCampaignDraft({goal:'Captación de propietarios'}).every(v=>v.headline.includes('vender')));
});
