const test=require('node:test');
const assert=require('node:assert/strict');
const {MONTHLY_PLAN_PYG,imagePacks,quoteImages,videoPacks,quoteVideo,formatPYG}=require('../lib/ai-credit-catalog.cjs');
const received=price=>price/1.10-price*.05;
const imageReserve=.14*7000*1.10*1.20;
const videoReserve=(usd,seconds)=>usd*seconds*7000*1.10*1.15;
test('keeps the existing subscription, preset prices, and all 25-credit increments',()=>{
 assert.equal(MONTHLY_PLAN_PYG,120000);
 assert.equal(quoteImages(25).pricePYG,59000);assert.equal(quoteImages(500).pricePYG,949000);
 let last=0;
 for(let n=25;n<=500;n+=25){
  const q=quoteImages(n);
  assert.ok(q.pricePYG>last);last=q.pricePYG;
  assert.ok(1-imageReserve*n/received(q.pricePYG)>=.20);
 }
 for(const i of [0,24,26,501,525,'25'])assert.throws(()=>quoteImages(i),RangeError);
 assert.equal(imagePacks.length,5);assert.equal(formatPYG(949000),'₲949.000');
});
test('video costs stay within the USD cap and both budget tiers preserve margin',()=>{
 assert.deepEqual(quoteVideo(30,'1080p'),{seconds:30,resolution:'1080p',credits:300,model:'alibaba/wan-3.0/image-to-video',apiUSD_1E4:45000});
 assert.equal(quoteVideo(30,'720p').credits,150);
 assert.equal(quoteVideo(30,'720p').apiUSD_1E4,22500);
 assert.throws(()=>quoteVideo(31,'1080p'),RangeError);assert.throws(()=>quoteVideo(4,'4K'),RangeError);
 for(const p of videoPacks){
  assert.ok(1-videoReserve(.15,p.credits/10)/received(p.pricePYG)>=.20);
  assert.ok(1-videoReserve(.075,p.credits/5)/received(p.pricePYG)>=.20);
 }
 assert.equal(videoPacks.find(p=>p.credits===300).pricePYG,59000);
});
