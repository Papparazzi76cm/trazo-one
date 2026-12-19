const cheerio=require('cheerio');
const norm=x=>String(x??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
const owner=/\b(?:duen[oa]\s+(?:direct[oa]|vende)|propietari[oa]\s+(?:direct[oa]|vende)|vende\s+(?:el\s+|la\s+)?(?:duen[oa]|propietari[oa])|de\s+particular\s+a\s+particular|anunciante\s*[:\-]?\s*particular|venta\s+(?:directa\s+)?(?:por|del|de)\s+(?:(?:el|la|su|un|una)\s+)?(?:duen[oa]|propietari[oa])|trato\s+directo\s+(?:con\s+)?(?:(?:el|la)\s+)?(?:duen[oa]|propietari[oa])|publicado\s+por\s+(?:un\s+)?particular|for sale by owner|listed by owner)\b/i;
const stop=/\b(?:abstenerse|abstener)\b.{0,45}\b(?:agencias|inmobiliarias|intermediarios)|\bsin\s+intermediarios\b|\bno\s+(?:acept\w+|busc\w+|quier\w+|interes\w+|trabaj\w+)\b.{0,43}\b(?:agencias|inmobiliarias|agentes|intermediarios|intermediacion)|\b(?:agencia[s]?|inmobiliaria[s]?|intermediario[s]?)\s*[:.,;!\-]?\s*(?:por favor\s*[,.:]?\s*)?no\s+(?:contactar|llamar|escribir|molestar)|\bno (?:me )?(?:contacten|llamen|escriban)\b.{0,35}\b(?:agencias|inmobiliarias|agentes)|\bno (?:estoy|estamos) interesad[oa]s? en\b.{0,35}\b(?:intermediacion|colaboracion|agencias)|\b(?:no|sin)\s+(?:agencias|inmobiliarias)\b|\bno agents\b/i;
const agency=/\b(?:publicado|anunciado|comercializado|gestionado)\s+por\s+(?:una\s+)?(?:inmobiliaria|agencia|agente|broker|corredor)|\b(?:somos|asesora? de|agente de|broker de)\s+(?:una\s+|un\s+)?(?:agencia|inmobiliaria|remax|century\s*21)|\b(?:nuestros asesores inmobiliarios|nuestros honorarios|nuestros agentes inmobiliarios)\b/i;
const gone=/\b(?:propertynotfound|este anuncio (?:ya )?no esta disponible|el inmueble (?:ya )?no esta disponible|este inmueble (?:ya )?no esta disponible|publicacion finalizada|publicacion pausada|anuncio expirado|anuncio retirado|este anuncio ha caducado|este anuncio ya no existe)\b/i;
const descSelectors=['.re-DetailDescription','[class*="detail-description" i]','[class*="listing-description" i]','[class*="property-description" i]','[class*="main-info__description" i]','[class*="descriptionText" i]','[class*="descripcion" i]','[id="description"]','[id="descripcion"]','[itemprop="description"]','[data-testid*="description" i]','[class*="description" i]'];
const advertiserSelectors=['[data-testid*="advertiser" i]','[class*="advertiser" i]','[data-testid*="anunciante" i]','[class*="tipoanunciante" i]','[class*="seller-type" i]','[class*="sellerType" i]','[class*="vendor-type" i]'];
function bare(url){try{const u=new URL(url);return u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'');}catch{return '';}}
function summarizeTexts(nodes,$,min,max){return nodes.slice(0,40).map(x=>norm($(x).text())).filter(x=>x.length>=min&&x.length<=max);}
function publicOwnerStatus(html,url){
 const $=cheerio.load(html);
 const canonical=$('link[rel=canonical]').first().attr('href')||$('meta[property="og:url"]').first().attr('content');
 if(canonical){let target;try{target=new URL(canonical,url).href;}catch{return false;}if(!bare(target)||bare(target)!==bare(url))return false;}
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
 const evidence=[...descriptions,...structured];
 const combined=evidence.join(' · ');
 if(!evidence.length||gone.test(combined)||agency.test(combined))return false;
 if(seller.some(x=>/^(?:anunciante\s*[:\-]?\s*)?(?:agencia|inmobiliaria|agente|corredor|promotora|broker)\b/i.test(x)))return false;
 const isOwner=owner.test(combined)||owner.test(title)||seller.some(x=>/^(?:anunciante\s*[:\-]?\s*)?particular(?:\s+(?:contactar|llamar|ver perfil))?$/.test(x));
 const language=combined+' · '+seller.join(' · ');
 return isOwner?{noAgencies:stop.test(language.replace(/\bsin\s+intermediarios\b/g,'')),withoutIntermediaries:/\bsin\s+intermediarios\b/.test(language)}:false;
}
async function confirmPublicListings(matches,readPublic){
 if(typeof readPublic!=='function'||!matches.length)return [];
 const verified=await Promise.all(matches.map(async row=>{
  try{
   let timer;const data=await Promise.race([readPublic(row.source_url),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),7800)})]).finally(()=>clearTimeout(timer));
   if(!data||!/^text\/html$|^application\/xhtml\+xml$/i.test(data.type)||bare(data.url)!==bare(row.source_url))return null;
   const status=publicOwnerStatus(String(data.body),row.source_url);
   return status?{...row,owner_evidence:status.noAgencies?'Particular · Pide que no contacten agencias':status.withoutIntermediaries?'Particular · Indica «sin intermediarios»':'Anuncio identificado como particular'}:null;
  }catch{return null;}
 }));
 return verified.filter(Boolean);
}
const isPublicOwner=(html,url)=>!!publicOwnerStatus(html,url);
module.exports={confirmPublicListings,isPublicOwner,publicOwnerStatus};
