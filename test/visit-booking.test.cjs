const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const handler = require('../api/visit-booking.js');

async function invoke(body, contentType, method = 'POST', auth = {}) {
 const req = { method, headers: { host: 'one.trazo.digital', ...auth, ...(contentType ? {'content-type': contentType} : {}) }, query: {}, body };
 const result = {};
 const res = {
  setHeader() {},
  status(code) { result.status = code; return this; },
  json(value) { result.json = value; return this; },
  end() { return this; },
  send(value) { result.html = value; return this; },
 };
 await handler(req, res);
 return result;
}

test('booking action is recognized in an object, JSON string or JSON buffer', async () => {
 const input = { action: 'link', propertyId: '00000000-0000-0000-0000-000000000001' };
 for (const [body, type] of [
  [input, 'application/json'],
  [JSON.stringify(input), 'application/json; charset=utf-8'],
  [Buffer.from(JSON.stringify(input)), 'application/json'],
  [JSON.stringify(input), undefined],
 ]) {
  // The POST-only check runs before auth or calls to external services.
  assert.deepEqual(await invoke(body, type, 'GET'), {status:405});
 }
});

test('the existing form encoding is preserved', async () => {
 assert.deepEqual(await invoke(Buffer.from('action=link'), 'application/x-www-form-urlencoded', 'GET'), {status:405});
});

test('malformed and non-object JSON fail explicitly', async () => {
 for (const body of ['{"action":','[]','null','"link"']) {
  const result = await invoke(body, 'application/json');
  assert.equal(result.status, 400);
  assert.equal(result.json.error, 'invalid_request_body');
 }
});

test('a normal link request returns the canonical booking URL', async t => {
 const uid = '00000000-0000-0000-0000-000000000001';
 const propertyId = '00000000-0000-0000-0000-000000000002';
 const token = '00000000-0000-0000-0000-000000000003';
 const key = Buffer.alloc(32, 6);
 const env = {GOOGLE_CALENDAR_CLIENT_ID:'test', GOOGLE_CALENDAR_CLIENT_SECRET:'test',
  SUPABASE_BOOKING_SERVICE_KEY:'test', BOOKING_ENCRYPTION_KEY:key.toString('hex')};
 const previous = Object.fromEntries(Object.keys(env).map(k => [k,process.env[k]]));
 Object.assign(process.env, env);
 t.after(() => {for (const [k,v] of Object.entries(previous)) if (v === undefined) delete process.env[k]; else process.env[k]=v;});
 const iv = Buffer.alloc(12, 7);
 const cipher = crypto.createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.from('calendar:'+uid));
 const encrypted_refresh = Buffer.concat([iv,cipher.update(JSON.stringify({refresh:'test'})),cipher.final(),cipher.getAuthTag()]).toString('base64url');
 const routes = [];
 t.mock.method(globalThis,'fetch',async (url,opts) => {
  const u = new URL(url);
  routes.push([u.pathname,opts?.method||'GET']);
  if (u.pathname === '/auth/v1/user') return Response.json({id:uid});
  if (u.pathname.endsWith('/visit_calendar_connections')) return Response.json([{user_id:uid,encrypted_refresh}]);
  if (u.pathname.endsWith('/visit_booking_settings')) return Response.json([{enabled:true}]);
  if (u.pathname.endsWith('/properties')) {
   assert.equal(u.searchParams.get('id'),'eq.'+propertyId);
   assert.equal(u.searchParams.get('user_id'),'eq.'+uid);
   return Response.json([{id:propertyId}]);
  }
  if (u.hostname === 'oauth2.googleapis.com') return Response.json({access_token:'test'});
  if (u.pathname.endsWith('/visit_booking_links')) return Response.json([{token}]);
  assert.fail('Unexpected request: '+u.pathname);
 });
 const result = await invoke(Buffer.from(JSON.stringify({action:'link',propertyId})),
  'application/json','POST',{authorization:'Bearer fixture'});
 assert.deepEqual(result.json,{url:'https://one.trazo.digital/api/visit-booking?token='+token});
 assert.ok(routes.some(([route, method]) => route.endsWith('/visit_booking_links') && method === 'POST'));
});
