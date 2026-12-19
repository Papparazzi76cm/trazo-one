const cheerio=require('cheerio');
const norm=x=>String(x??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const outside=/\b(?:luque|lambare|fernando de la mora|san lorenzo|capiata|limpio|nemby|villa elisa|mariano roque alonso|ciudad del este|san antonio|itaugua|aregua|nueva italia|villeta|ypane|guarambare|ypacarai|j augusto saldivar)\b/i;
const {ownerSignals,ownerPreference}=require('./radar-public.cjs');
const {fotocasaUrls,extractFotocasa}=require('./radar-fotocasa.cjs');
const catalog='https://www.infocasas.com.py/venta/inmuebles/asuncion/dueno';
function catalogUrls(input){
 if(input.country==='ES')return fotocasaUrls(input);
 if(input.country!=='PY'||norm(input.city)!=='asuncion'||!input.domains.includes('infocasas.com.py'))return [];
 const houses=catalog.replace('/inmuebles/','/casas/'), apartments=catalog.replace('/inmuebles/','/departamentos/');
 if(input.type==='Casa')return [houses,houses+'/pagina2'];
 if(input.type==='Departamento')return [apartments,apartments+'/pagina2'];
 return [catalog,houses,apartments];
}
function extractCatalog(html,input,now=new Date()){
 const $=cheerio.load(html);
 const zone=s=>norm(s).replace(/^(?:barrio|zona)(?: de)?\s+/,'');
 const out=[],seen=new Set();
 $('.listingCard').slice(0,40).each((_,e)=>{
   const card=$(e), loc=card.find('.lc-location').first().text().trim();
   const where=/^(Casa|Apartamento|Departamento) en ([^,]{2,80}),\s*Asunci[oó]n$/i.exec(loc);
   if(!where||outside.test(norm(where[2]))||!/^\p{L}[\p{L}\p{M} .'-]+$/u.test(where[2])||(input.zone&&zone(input.zone)!==zone(where[2])))return;
   const type=norm(where[1])==='casa'?'Casa':'Departamento';
   if(input.type!=='Ambos'&&input.type!==type)return;
   const href=card.find('a[href]').toArray().map(a=>$(a).attr('href')).find(u=>/^\/[a-z0-9-]+\/\d{7,}\/?$/i.test(u||''));
   if(!href||seen.has(href)||outside.test(norm(href.replaceAll('-',' '))))return;
   const description=card.find('.lc-description').first().clone();
   description.find('br').replaceWith(' ');description.find('p,li,div').append(' ');
   const desc=description.text();
   const title=card.find('.lc-title').first().text();
   if(outside.test(norm(title))||/\b(?:ubicad[oa]s?|zona|domicilio|municipio|ciudad|propiedad) (?:en |de )?(?:luque|lambare|fernando de la mora|capiata|san lorenzo)\b/i.test(norm(desc)))return;
   if(/\b(?:alquilo|alquiler|arriendo)\b/i.test(title)&&!/\b(?:vendo|venta)\b/i.test(title+' '+desc))return;
   const proof=ownerSignals(title+' '+desc);
   if(!proof||/\b(?:en pozo|en construccion|showroom|somos una desarrolladora)\b/i.test(norm(title+' '+desc)))return;
   const tag=card.find('.main-price').first().text();
   const price=tag.match(/^(U\$S|Gs\.)\s*([\d.]+)(?:,(\d{1,2}))?\s*$/i);
   const attrs=card.find('.lc-typologyTag__item').toArray().map(a=>$(a).text().trim());
   const metric=re=>{const x=attrs.map(s=>s.match(re)).find(Boolean);return x?Number(x[1].replace(',','.')):null;};
   const beds=metric(/^(\d+)\s*dorm/i), neighborhood=where[2].trim();
   out.push({source_url:new URL(href,catalog).href,title:type+(beds?' · '+beds+' dorm.':'')+' · '+neighborhood,property_type:type,city:input.city,country:input.country,neighborhood,price:price?Number(price[2].replace(/\./g,'')+(price[3]?'.'+price[3]:'')):null,currency:price&&/^u/i.test(price[1])?'USD':'PYG',bedrooms:beds,bathrooms:metric(/^(\d+)\s*ba[nñ]o/i),area:metric(/^(\d+(?:,\d+)?)\s*m²/i),owner_evidence:'Anuncio identificado como particular',listing_date:null,checked_date:now.toISOString().slice(0,10),indexed_preference:proof.noAgencies?'no-agencies':proof.withoutIntermediaries?'without':null});
   seen.add(href);
 });
 return out;
}
async function scanCatalog(input,read){
 const pages=await Promise.all(catalogUrls(input).map(async url=>{
   try{
     let timer;const data=await Promise.race([read(url),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),7500)})]).finally(()=>clearTimeout(timer));
     if(!data||data.type!=='text/html'||new URL(data.url).pathname.replace(/\/$/,'')!==new URL(url).pathname.replace(/\/$/,'')||new URL(data.url).hostname.replace(/^www\./,'')!==new URL(url).hostname.replace(/^www\./,''))return [];
     if(input.country==='ES')return extractFotocasa(String(data.body),input,url,new Date(),ownerPreference);
     return extractCatalog(String(data.body),input);
   }catch{return [];}
 }));
 return pages.flat();
}
module.exports={catalogUrls,extractCatalog,scanCatalog};
