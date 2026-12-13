const assert=require('node:assert/strict');
const {randomBytes,createHash}=require('node:crypto');
const gate=require('../api/demo.js');
const grant=randomBytes(32).toString('base64url');
process.env.ONE_DEMO_GRANT_HASH=createHash('sha256').update(grant).digest('hex');
process.env.ONE_DEMO_COOKIE_KEY=randomBytes(32).toString('hex');
process.env.ONE_DEMO_UNTIL=new Date(Date.now()+3600000).toISOString();
process.env.ONE_DEMO_EMAIL='qa@example.invalid';
function request(route,method='GET',body,cookie,origin){
 const headers={host:'demo.example.invalid',...(cookie?{cookie}:{}),...(origin?{origin}:{})};
 const res={headers:{},setHeader(k,v){this.headers[k]=v},end(b){this.result=JSON.parse(b)}};
 gate({url:'/demo-backend/'+route,method,body,headers},res);return res;
}
assert.equal(request('rest/v1/leads').statusCode,401);
assert.equal(request('auth/v1/token','POST',{password:'incorrecto'}).statusCode,401);
assert.equal(request('auth/v1/token','POST',{password:grant},null,'https://different.example.invalid').statusCode,403);
const login=request('auth/v1/token','POST',{password:grant});
assert.equal(login.statusCode,200);assert.equal(login.result.user.email,'qa@example.invalid');
assert.match(login.headers['Set-Cookie'],/HttpOnly; Secure; SameSite=Strict/);
const cookie=login.headers['Set-Cookie'].split(';')[0];
assert.ok(request('rest/v1/leads','GET',null,cookie).result.length>0);
for(const [p,m,b] of [['rest/v1/leads','POST',{}],['rest/v1/properties','PATCH',{}],['rest/v1/properties','DELETE'],['integracion','POST',{}],['escaparate','POST',{action:'publish'}],['storage/v1/object/one-media/x','POST',{}],['rest/v1/rpc/one_crm_import','POST',{}]])assert.equal(request(p,m,b,cookie).statusCode,403,p);
assert.equal(request('auth/v1/user','GET',null,cookie+'x').statusCode,401);
const property=request('rest/v1/properties','GET',null,cookie).result[0];
assert.equal(request('escaparate','POST',{action:'read',propertyId:property.id},cookie).statusCode,200);
assert.match(request('escaparate','POST',{action:'preview',propertyId:property.id,title:'INJECTION'},cookie).result.html,/VISTA PREVIA/);
assert.ok(!request('escaparate','POST',{action:'preview',propertyId:property.id,title:'INJECTION'},cookie).result.html.includes('INJECTION'));
assert.equal(request('auth/v1/logout','POST',{},cookie).statusCode,200);
console.log('PASS: protected named access, read-only isolated data, simulated showcase, blocked integration and file writes');
