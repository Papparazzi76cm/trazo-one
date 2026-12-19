const cheerio=require('cheerio');
const norm=x=>String(x??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const slugOf=x=>norm(x).replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const capitals=new Set('albacete alicante almeria avila badajoz barcelona bilbao burgos caceres cadiz castellon castello ceuta ciudad-real cordoba cuenca girona granada guadalajara huelva huesca jaen leon lleida logrono lugo madrid malaga melilla murcia ourense oviedo palencia pamplona pontevedra salamanca santander segovia sevilla soria tarragona teruel toledo valencia valladolid vitoria-gasteiz zamora zaragoza'.split(' '));
function citySlugs(city){
 const plain=slugOf(city).replace(/-(?:capital|ciudad)$/,'').replace(/^ciudad-de-/,'');
 const aliases={'valencia-valencia':'valencia','castellon-de-la-plana':'castellon','donostia-san-sebastian':'donostia-san-sebastian','san-sebastian':'donostia-san-sebastian','vitoria':'vitoria-gasteiz','coruna':'a-coruna','la-coruna':'a-coruna'};
 const s=aliases[plain]||plain;
 if(!s||s.length>90)return [];
 return capitals.has(s)?[s+'-capital',s]:[s,s+'-capital'];
}
function fotocasaUrls(input){
 if(input.country!=='ES'||!input.domains.includes('fotocasa.es'))return [];
 const type=input.type==='Casa'?'chalets':input.type==='Departamento'?'pisos':'viviendas';
 return citySlugs(input.city).map(s=>'https://www.fotocasa.es/es/comprar/'+type+'/particulares/'+s+'/todas-las-zonas/pl');
}
function initial($){
 const data=$('script#__initial_props__[type="application/json"]').first().text();
 if(!data||data.length>2100000)return {};
 try{return JSON.parse(data);}catch{return {};}
}
function houseKind(value){
 const t=norm(value);
 if(/^(?:casa|chalet|villa|adosado|pareado|house|singlefamilyhouse|terracedhouse|semidetachedhouse)/.test(t))return 'Casa';
 if(/^(?:piso|apartamento|atico|duplex|estudio|loft|flat|apartment|penthouse|studio)/.test(t))return 'Departamento';
 return null;
}
const qty=(x,max)=>Number.isFinite(Number(x))&&Number(x)>0&&Number(x)<=max?Number(x):null;
const cleanZone=x=>slugOf(x).replace(/^(?:barrio|zona|distrito)(?:-de)?-/,'');
function originalDate(x,now){
 const time=Number(x?.timestamp);
 if(!Number.isFinite(time)||time<946684800000||time>+now)return null;
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(time));
}
function listingPath(raw){
 if(typeof raw!=='string'||!raw.startsWith('/es/comprar/vivienda/'))return null;
 const path=raw.split(/[?#]/,1)[0].replace(/\/$/,'');
 const m=/^\/es\/comprar\/vivienda\/([a-z0-9-]+)\/(?:[a-z0-9-]+\/)*(\d{6,})\/d$/i.exec(path);
 return m?{path,municipality:m[1],id:m[2]}:null;
}
function fotocasaListingStatus($,url){
 try{
  const u=new URL(url);
  if(!/^(?:www\.)?fotocasa\.es$/.test(u.hostname))return null;
  const path=listingPath(u.pathname),data=initial($).realEstate;
  if(!path||!data||String(data.id)!==path.id)return null;
  if(![1,undefined].includes(data.transactionTypeId)||data.isCompleted===true||data.isPromotion===true||data.isNewConstruction===true||data.isAuctioned===true)return false;
  if(data.clientTypeId!=null)return data.clientTypeId===1;
 }catch{}
 return null;
}
const canonicalPath=u=>u.pathname.replace(/\/$/,'');
function extractFotocasa(html,input,url,now=new Date(),preference=()=>null){
 const $=cheerio.load(html);
 const page=new URL(url);
 if(!/^(?:www\.)?fotocasa\.es$/.test(page.hostname)||!fotocasaUrls(input).some(x=>canonicalPath(new URL(x))===canonicalPath(page)))return [];
 const canon=$('link[rel=canonical]').attr('href');
 if(!canon||!/^https:\/\/(?:www\.)?fotocasa\.es\//.test(new URL(canon,url).href)||canonicalPath(new URL(canon,url))!==canonicalPath(page)||!/particulares/.test(norm($('h1').first().text())))return [];
 const list=initial($).initialSearch?.result?.realEstates;
 if(!Array.isArray(list))return [];
 const municipality=page.pathname.split('/')[5];
 const locations=new Map();
 $('article').slice(0,75).each((_,el)=>{
  const card=$(el),anchor=card.find('h3 a[href]').first();
  const path=listingPath(anchor.attr('href'));
  const location=card.find('p.truncate:not(.hidden)').first().text().trim();
  if(path&&location)locations.set(path.id,location);
 });
 const rows=[];
 for(const r of list.slice(0,32)){
  if(r?.clientTypeId!==1||r.transactionTypeId!==1||r.isPromotion===true||r.isCompleted===true||r.isNewConstruction===true||r.isAuctioned===true)continue;
  const path=listingPath(r.detail?.['es-ES']);
  if(!path||path.municipality!==municipality||String(r.id)!==path.id)continue;
  const type=houseKind(r.buildingSubtype)||houseKind(r.buildingType);
  if(!type||(input.type!=='Ambos'&&type!==input.type))continue;
  const parsed=String(locations.get(path.id)||'').split(',').map(x=>x.trim()).filter(Boolean);
  const last=parsed.pop();
  if(!last||!citySlugs(input.city).includes(slugOf(last)))continue;
  let area=parsed[0]||'';
  if(!area||area.length>85||!/^[\p{L}\p{M}][\p{L}\p{M} .’'()/\-]+$/u.test(area))area='Barrio por confirmar';
  if(input.zone&&cleanZone(input.zone)!==cleanZone(area))continue;
  const features=Array.isArray(r.features)?r.features:[];
  const n=(keys,max)=>qty(features.find(x=>keys.includes(x?.key))?.value,max);
  const bedrooms=n(['rooms','bedrooms'],50);
  const desc=String(r.description||'');
  if(/\b(?:anuncio retirado|anuncio caducado)\b/i.test(norm(desc)))continue;
  rows.push({source_url:page.origin+path.path,country:'ES',city:input.city,neighborhood:area,property_type:type,title:type+(bedrooms?' · '+bedrooms+' dorm.':'')+' · '+area,currency:'EUR',price:qty(r.rawPrice,1000000000),bedrooms,bathrooms:n(['bathrooms'],50),area:n(['surface','surfaceM2','area'],1000000),indexed_preference:preference(desc),listing_date:originalDate(r.dateOriginal,now),checked_date:now.toISOString().slice(0,10),owner_evidence:'Particular identificado por Fotocasa'});
 }
 return rows;
}
module.exports={fotocasaUrls,extractFotocasa,fotocasaListingStatus};
