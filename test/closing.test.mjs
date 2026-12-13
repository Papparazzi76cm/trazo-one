import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseMinor,formatMinor,percentageFee,dateIsValid,localExpiry,asCsv,minorToEntry} from '../src/commercial/closingMoney.mjs';
test('exact PYG, EUR and USD minor-unit arithmetic rejects grouped or imprecise amounts',()=>{
 assert.equal(parseMinor('3500000','PYG'),3500000n);
 assert.equal(parseMinor('120,05','EUR'),12005n);
 assert.equal(parseMinor('0.01','USD')+parseMinor('0,09','USD'),10n);
 assert.throws(()=>parseMinor('120.000','EUR'),/sin separador/);
 assert.throws(()=>parseMinor('2.5','PYG'),/guaraníes enteros/);
 assert.throws(()=>parseMinor('12.245','EUR'),/dos decimales/);
 assert.throws(()=>parseMinor('99999999999999','EUR'),/máximo/);
 assert.equal(formatMinor(3500000,'PYG'),'3.500.000 PYG');
 assert.equal(formatMinor(12005,'EUR'),'120,05 EUR');
 assert.equal(minorToEntry(12005,'EUR'),'120,05');
});
test('percentage uses decimal basis points and rounds in the transaction currency',()=>{
 assert.equal(percentageFee('190000','EUR','3,25'),'6175,00');
 assert.equal(percentageFee('11','PYG','5'),'1');
 assert.equal(percentageFee('0,30','EUR','5'),'0,02');
 assert.throws(()=>percentageFee('200','USD','101'),/100/);
});
test('expiry and CSV validate dates and neutralize spreadsheet formulas',()=>{
 assert.equal(dateIsValid('2026-02-29'),false);
 assert.equal(dateIsValid('2028-02-29'),true);
 assert.throws(()=>localExpiry('2028-02-29','24:20'),/vencimiento/);
 assert.match(localExpiry('2028-02-29','18:00'),/^2028-02-29T|^2028-03-01T/);
 assert.equal(asCsv([['=HYPERLINK("https://x")','nota; referencia']]),'"\'=HYPERLINK(""https://x"")";"nota; referencia"');
});
test('closing migration preserves deal ownership, immutable direct access, and distinct acceptance/reservation/cash controls',()=>{
 const sql=readFileSync(new URL('../database/migrations/20261213134505_closing.sql',import.meta.url),'utf8');
 for(const table of ['commercial_offers','commercial_close_case','commercial_close_documents','commercial_fee_payments','commercial_close_events']){
  assert.ok(sql.includes('alter table public.'+table+' enable row level security;'));
 }
 assert.match(sql,/foreign key \(deal_id,user_id\) references public\.commercial_deals\(id,user_id\)/);
 assert.match(sql,/commercial_offers_one_accepted_per_deal/);
 assert.match(sql,/if v\.expires_at<=now\(\)/);
 assert.match(sql,/p_action in \('reserve','close'\)/);
 assert.match(sql,/total\+p_amount_minor>c\.fee_minor/);
 assert.match(sql,/revoke insert,update on public\.commercial_offers/);
 assert.match(sql,/revoke execute on function.*from public,anon/);
 assert.doesNotMatch(sql,/\bDELETE FROM\b|\bDROP TABLE\b/i);
});
