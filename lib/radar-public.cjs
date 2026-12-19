const cheerio=require('cheerio');
const {fotocasaListingStatus}=require('./radar-fotocasa.cjs');
const norm=x=>String(x??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
const owner=/\b(?:particular\s+vende|venta\s+directa\s+(?:de|por)\s+(?:un\s+)?particular|duen[oa]\s+(?:direct[oa]|vende)|propietari[oa]\s+(?:direct[oa]|vende)|vende\s+(?:el\s+|la\s+)?(?:duen[oa]|propietari[oa])|de\s+particular\s+a\s+particular|anunciante\s*[:\-]?\s*particular|venta\s+(?:directa\s+)?(?:por|del|de)\s+(?:(?:el|la|su|un|una)\s+)?(?:duen[oa]|propietari[oa])|trato\s+directo\s+(?:con\s+)?(?:(?:el|la)\s+)?(?:duen[oa]|propietari[oa])|publicado\s+por\s+(?:un\s+)?particular|for sale by owner|listed by owner)\b/i;
const stop=/\b(?:abstenerse|abstener)\b.{0,45}\b(?:agencias|inmobiliarias|intermediarios)|\bsin\s+intermediarios\b|\bno\s+(?:acept\w+|busc\w+|quier\w+|interes\w+|trabaj\w+)\b.{0,43}\b(?:agencias|inmobiliarias|agentes|intermediarios|intermediacion)|\b(?:agencia[s]?|inmobiliaria[s]?|intermediario[s]?)\s*[:.,;!\-]?\s*(?:por favor\s*[,.:]?\s*)?no\s+(?:contactar|llamar|escribir|molestar)|\bno (?:me )?(?:contacten|llamen|escriban)\b.{0,35}\b(?:agencias|inmobiliarias|agentes)|\bno (?:estoy|estamos) interesad[oa]s? en\b.{0,35}\b(?:intermediacion|colaboracion|agencias)|\b(?:no|sin)\s+(?:agencias|inmobiliarias)\b|\bno agents\b/i;
const agency=/\b(?:publicado|anunciado|comercializado|gestionado)\s+por\s+(?:una\s+)?(?:inmobiliaria|agencia|agente|broker|corredor)|\b(?:somos|asesora? de|agente de|broker de)\s+(?:una\s+|un\s+)?(?:agencia|inmobiliaria|remax|century\s*21)|\b(?:nuestros asesores inmobiliarios|nuestros honorarios|nuestros agentes inmobiliarios)\b/i;
const gone=/\b(?:propertynotfound|este anuncio (?:ya )?no esta disponible|el inmueble (?:ya )?no esta disponible|este inmueble (?:ya )?no esta disponible|publicacion finalizada|publicacion pausada|anuncio expirado|anuncio retirado|este anuncio ha caducado|este anuncio ya no existe|este anuncio lleva mas de \d+ dias publicado|anuncio expirado)\b/i;
const descSelectors=['.re-DetailDescription','[class*="detail-description" i]','[class*="listing-description" i]','[class*="property-description" i]','[class*="main-info__description" i]','[class*="descriptionText" i]','[class*="descripcion" i]','[id="description"]','[id="descripcion"]','[itemprop="description"]','[data-testid*="description" i]','[class*="description" i]'];
const advertiserSelectors=['[data-testid*="advertiser" i]','[class*="advertiser" i]','[data-testid*="anunciante" i]','[class*="tipoanunciante" i]','[class*="seller-type" i]','[class*="sellerType" i]','[class*="vendor-type" i]'];
function bare(url){try{const u=new URL(url);const ids=[...u.searchParams].filter(([k])=>/^(?:id|adid|listingid|propertyid|inmueble|codigo|cod)$/i.test(k)).sort();return u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'')+(ids.length?'?'+new URLSearchParams(ids):'');}catch{return '';}}
function summarizeTexts(nodes,$,min,max){return nodes.slice(0,40).map(x=>norm($(x).text())).filter(x=>x.length>=min&&x.length<=max);}
function ownerPreference(text){const t=norm(text);return stop.test(t.replace(/\bsin\s+intermediarios\b/g,''))?'no-agencies':/\bsin\s+intermediarios\b/.test(t)?'without':null;}
function ownerSignals(text){
 const t=norm(text);if(!owner.test(t)||agency.test(t)||gone.test(t))return false;
 return {noAgencies:stop.test(t.replace(/\bsin\s+intermediarios\b/g,'')),withoutIntermediaries:/\bsin\s+intermediarios\b/.test(t)};
}
function publicOwnerStatus(html,url){
 const $=cheerio.load(html);
 const canonical=$('link[rel=canonical]').first().attr('href')||$('meta[property="og:url"]').first().attr('content');
 if(canonical){let target;try{target=new URL(canonical,url).href;}catch{return false;}if(!bare(target)||bare(target)!==bare(url))return false;}
 if($('h1,h2,h3,h4,h5,h6,[role=status]').toArray().some(e=>/^(?:anuncio )?(?:expirado|caducado|inactivo|vendido|retirado)$/.test(norm($(e).text()))))return false;
 const sellerType=fotocasaListingStatus($,url);
 if(sellerType===false)return false;
 const title=norm($('h1').first().text()||$('title').text()), main=norm($('main').first().text()).slice(0,950);
 if(!title||gone.test(title)||gone.test(main)||/^(?:verifica|access denied|just a moment|captcha|inicio de sesion|login|busqueda|resultados)\b/.test(title)||/^\d[\d.,]*\s+(?:casas|pisos|viviendas|departamentos|propiedades|inmuebles)\b/.test(title))return false;
 if(/\b(?:vendido|reservado|caducado|inactivo|expirado)\b/.test(title))return false;
 const structured=[];
 $('script[type="application/ld+json"]').slice(0,15).each((_,e)=>{
  try{
   const data=JSON.parse($(e).text());const visit=(v,d=0)=>{
    if(!v||typeof v!=='object'||d>7)return;
    if(Array.isArray(v)){v.slice(0,20).forEach(i=>visit(i,d+1));return;}
    const t=Array.isArray(v['@type'])?v['@type'].join(' '):v['@type']||'';
    const u=v.url||v.mainEntityOfPage?.['@id'];
    if(/RealEstateListing|Apartment|House|Residence|PlaceToLive/i.test(t)&&(!u||bare(new URL(u,url).href)===bare(url))&&typeof v.description==='string'&&v.description.length<=12000)structured.push(norm(v.description));
    if(v['@graph'])visit(v['@graph'],d+1);
    if(v.mainEntity&&typeof v.mainEntity==='object')visit(v.mainEntity,d+1);
   };visit(data);
  }catch{}
 });
 $('header,footer,nav,script,style,noscript,[class*="related" i],[class*="similar" i],[data-testid*="similar" i],[class*="recommended" i]').remove();
 const descriptions=summarizeTexts($(descSelectors.join(',')).toArray(),$,12,12000);
 const metadata=norm($('meta[name=description]').attr('content'));
 if(metadata.length<=2000&&metadata)descriptions.push(metadata);
 const seller=summarizeTexts($(advertiserSelectors.join(',')).toArray(),$,4,650);
 if(/(?:^|\.)infocasas\.com\.py$/.test(new URL(url).hostname)){
   $('h2,h3,h4,h5,[role=heading]').toArray().filter(e=>/^descripcion(?: del inmueble| de la propiedad)?$/.test(norm($(e).text()))).slice(0,1).forEach(e=>{
     let n=$(e);for(let level=0;level<2&&n.length;level++,n=n.parent()){
       let parts=[];for(const sib of n.nextAll().toArray()){
         const el=$(sib);if(el.is('h1,h2,h3,h4,h5,section')||el.find('h1,h2,h3,h4,h5').length||/^(?:ubicacion|contactar|propiedades similares|referencia)\b/.test(norm(el.text())))break;
         parts.push(norm(el.text()));
       }
       const block=parts.join(' ');if(block.length>=12&&block.length<=16000){descriptions.push(block);break;}
     }
   });
 }
 const og=norm($('meta[property="og:description"]').attr('content'));
 if(og.length&&og.length<=4000)descriptions.push(og);
 const evidence=[...descriptions,...structured];
 const combined=evidence.join(' · ');
 if((!evidence.length&&sellerType!==true)||gone.test(combined)||agency.test(combined))return false;
 if(seller.some(x=>/^(?:anunciante\s*[:\-]?\s*)?(?:agencia|inmobiliaria|agente|corredor|promotora|broker)\b/i.test(x)))return false;
 const isOwner=sellerType===true||owner.test(combined)||owner.test(title)||seller.some(x=>/^(?:anunciante\s*[:\-]?\s*)?particular(?:\s+(?:contactar|llamar|ver perfil))?$/.test(x));
 const language=combined+' · '+seller.join(' · ');
 return isOwner?{noAgencies:stop.test(language.replace(/\bsin\s+intermediarios\b/g,'')),withoutIntermediaries:/\bsin\s+intermediarios\b/.test(language)}:false;
}
function unavailable(error){
 const status=Number(error?.status||String(error?.message||'').match(/HTTP (\d+)/i)?.[1]);
 return [202,401,403,429,500,502,503,504].includes(status)||(!status&&/timeout|socket|connection|tiempo|econn|archivo demasiado grande/i.test(String(error?.message||'')+' '+String(error?.code||'')));
}
async function classifyPublicListings(matches,readPublic){
 if(typeof readPublic!=='function'||!matches.length)return {results:[],review:[]};
 const checked=await Promise.all(matches.map(async candidate=>{
  const {indexed_preference,...row}=candidate;
  const indexed=()=>({review:{...row,owner_evidence:indexed_preference==='no-agencies'?'Particular indexado · Pide que no contacten agencias':indexed_preference==='without'?'Particular indexado · Indica «sin intermediarios»':'Particular según índice público',listing_date:null,review_required:true}});
  try{
   let timer;const data=await Promise.race([readPublic(row.source_url),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),7800)})]).finally(()=>clearTimeout(timer));
   if(!data)return indexed();
   if(!/^text\/html$|^application\/xhtml\+xml$/i.test(data.type)||bare(data.url)!==bare(row.source_url))return {};
   const html=String(data.body);
   if(/<h1[^>]*>\s*(?:acceso denegado|sorry, you have been blocked)\b/i.test(html))return indexed();
   if(/<title[^>]*>\s*(?:access denied|403 (?:error|forbidden)|attention required|just a moment|captcha|verifica que eres humano)\b/i.test(html))return indexed();
   const status=publicOwnerStatus(html,row.source_url);
   return status?{result:{...row,owner_evidence:status.noAgencies?'Particular · Pide que no contacten agencias':status.withoutIntermediaries?'Particular · Indica «sin intermediarios»':'Anuncio identificado como particular'}}:{};
  }catch(error){return unavailable(error)?indexed():{};}
 }));
 return {results:checked.flatMap(x=>x.result?[x.result]:[]),review:checked.flatMap(x=>x.review?[x.review]:[])};
}
async function confirmPublicListings(matches,readPublic){return (await classifyPublicListings(matches,readPublic)).results;}
const isPublicOwner=(html,url)=>!!publicOwnerStatus(html,url);
module.exports={ownerPreference,ownerSignals,classifyPublicListings,confirmPublicListings,isPublicOwner,publicOwnerStatus};
