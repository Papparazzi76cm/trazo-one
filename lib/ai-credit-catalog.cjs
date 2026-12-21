const MONTHLY_PLAN_PYG=199000;
const MONTHLY_VOICE_MINUTES=60;
const VOICE_PACK_MINUTES=60;
const VOICE_PACK_PYG=69000;
const MAX_VOICE_PACK_COUNT=10;
const voicePacks=Object.freeze([1,2,3,5,10].map(count=>Object.freeze({minutes:count*VOICE_PACK_MINUTES,pricePYG:count*VOICE_PACK_PYG})));
function quoteVoice(minutes){
 if(!Number.isInteger(minutes)||minutes<VOICE_PACK_MINUTES||minutes>MAX_VOICE_PACK_COUNT*VOICE_PACK_MINUTES||minutes%VOICE_PACK_MINUTES)throw RangeError('Elige minutos en paquetes de 60.');
 return {minutes,pricePYG:minutes/VOICE_PACK_MINUTES*VOICE_PACK_PYG};
}
const imagePacks=Object.freeze([[25,59000],[50,109000],[100,199000],[250,489000],[500,949000]].map(([images,pricePYG])=>Object.freeze({images,pricePYG})));
const videoPacks=Object.freeze([[100,21000],[300,59000],[900,176000],[1500,292000]].map(([credits,pricePYG])=>Object.freeze({credits,pricePYG})));
const DEFAULT_VIDEO_RESOLUTION='1080p';
const VIDEO_MODEL='alibaba/wan-3.0/image-to-video';
const MAX_VIDEO_API_USD_1E4=100000;
const videoRates=Object.freeze({
 '720p':Object.freeze({creditsPerSecond:5,apiUSD_1E4PerSecond:750}),
 '1080p':Object.freeze({creditsPerSecond:10,apiUSD_1E4PerSecond:1500}),
});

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
 const rate=videoRates[resolution],apiUSD_1E4=duration*rate.apiUSD_1E4PerSecond;
 if(apiUSD_1E4>MAX_VIDEO_API_USD_1E4)throw RangeError('El vídeo supera el presupuesto por generación.');
 return {seconds:duration,resolution,credits:duration*rate.creditsPerSecond,model:VIDEO_MODEL,apiUSD_1E4};
}
const formatPYG=n=>'₲'+String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
module.exports={MONTHLY_PLAN_PYG,MONTHLY_VOICE_MINUTES,VOICE_PACK_MINUTES,VOICE_PACK_PYG,MAX_VOICE_PACK_COUNT,voicePacks,quoteVoice,imagePacks,videoPacks,videoRates,DEFAULT_VIDEO_RESOLUTION,VIDEO_MODEL,MAX_VIDEO_API_USD_1E4,quoteImages,quoteVideo,formatPYG};
