const MONTHLY_PLAN_PYG=120000;
const imagePacks=Object.freeze([[25,59000],[50,109000],[100,199000],[250,489000],[500,949000]].map(([images,pricePYG])=>Object.freeze({images,pricePYG})));
const videoPacks=Object.freeze([[100,159000],[300,449000],[900,1299000],[1500,2149000]].map(([credits,pricePYG])=>Object.freeze({credits,pricePYG})));
const videoRates=Object.freeze({'1080p':6,'4K':10});

function quoteImages(images){
 if(!Number.isInteger(images)||images<25||images>500||images%25)throw RangeError('Elige de 25 a 500 ediciones, en múltiplos de 25.');
 const exact=imagePacks.find(x=>x.images===images);
 if(exact)return exact;
 const i=imagePacks.findIndex(x=>x.images>images),lo=imagePacks[i-1],hi=imagePacks[i];
 const price=lo.pricePYG+(hi.pricePYG-lo.pricePYG)*(images-lo.images)/(hi.images-lo.images);
 return {images,pricePYG:Math.round(price/1000)*1000};
}
function quoteVideo(duration,resolution){
 if(!Number.isInteger(duration)||duration<4||duration>30||!Object.hasOwn(videoRates,resolution))throw RangeError('Selecciona de 4 a 30 segundos y una resolución válida.');
 return {seconds:duration,resolution,credits:duration*videoRates[resolution]};
}
const formatPYG=n=>'₲'+String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
module.exports={MONTHLY_PLAN_PYG,imagePacks,videoPacks,videoRates,quoteImages,quoteVideo,formatPYG};
