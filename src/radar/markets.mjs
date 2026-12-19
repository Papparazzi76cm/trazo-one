const config={
 AR:['Argentina','ARS',[['Zonaprop','zonaprop.com.ar'],['Argenprop','argenprop.com'],['Mercado Libre Inmuebles','mercadolibre.com.ar'],['Buscainmueble','buscainmueble.com'],['DOMIA','domia.com.ar']]],
 BO:['Bolivia','BOB',[['InfoCasas','infocasas.com.bo'],['Inmuebles.com.bo','inmuebles.com.bo'],['Casa Libre','casa-libre.com.bo'],['Casas Caribolivia','casas.caribolivia.com']]],
 CL:['Chile','CLP',[['Portal Inmobiliario','portalinmobiliario.com'],['TOCTOC','toctoc.com'],['Yapo','yapo.cl'],['Chilepropiedades','chilepropiedades.cl']]],
 CO:['Colombia','COP',[['Fincaraíz','fincaraiz.com.co'],['Metrocuadrado','metrocuadrado.com'],['Ciencuadras','ciencuadras.com'],['Mercado Libre Inmuebles','mercadolibre.com.co']]],
 CR:['Costa Rica','CRC',[['Encuentra24','encuentra24.com'],['Mercado Libre Inmuebles','mercadolibre.co.cr'],['Casas.co.cr','casas.co.cr'],['CasaMejor','casamejor.com']]],
 CU:['Cuba','CUP',[['Revolico','revolico.com'],['Cubisima','cubisima.com'],['Detrás de la Fachada','detrasdelafachada.com'],['Cubana','cubana.io']]],
 DO:['República Dominicana','DOP',[['Corotos','corotos.com.do'],['SuperCasas','supercasas.com'],['Tu Casa RD','tucasard.com'],['Encuentra24','encuentra24.com']]],
 EC:['Ecuador','USD',[['Plusvalía','plusvalia.com'],['Mercado Libre Inmuebles','mercadolibre.com.ec'],['Casa Ecuador','casaecuador.net'],['PropIA','propia.ec']]],
 ES:['España','EUR',[['Idealista','idealista.com'],['Fotocasa','fotocasa.es'],['Yaencontre','yaencontre.com'],['Pisos.com','pisos.com'],['Habitaclia','habitaclia.com']]],
 GT:['Guatemala','GTQ',[['Encuentra24','encuentra24.com'],['BuscoCasita Guatemala','guatemala.buscocasita.com'],['Casa.gt','casa.gt'],['Portal Casas Guatemala','portalcasas.com'],['InmoGuate','inmoguate.com']]],
 HN:['Honduras','HNL',[['Encuentra24','encuentra24.com'],['Vivenda','vivendahn.com'],['Acre','acrehonduras.com'],['Propieda','propieda.com'],['BuscoCasita Honduras','honduras.buscocasita.com']]],
 MX:['México','MXN',[['Inmuebles24','inmuebles24.com'],['Vivanuncios','vivanuncios.com.mx'],['Mercado Libre Inmuebles','mercadolibre.com.mx'],['Propiedades.com','propiedades.com'],['Lamudi','lamudi.com.mx']]],
 NI:['Nicaragua','NIO',[['Encuentra24','encuentra24.com'],['Casas en Nicaragua','casasennicaragua.bolsanica.com'],['Inmobiliaria.com Nicaragua','nicaragua.inmobiliaria.com'],['BuscoCasita Nicaragua','nicaragua.buscocasita.com']]],
 PA:['Panamá','USD',[['Encuentra24','encuentra24.com'],['Compreoalquile','compreoalquile.com'],['Propiedades PA','propiedades.pa'],['iCasas','icasas.com.pa']]],
 PE:['Perú','PEN',[['Urbania','urbania.pe'],['Adondevivir','adondevivir.com'],['LaEncontre','laencontre.com.pe'],['Nexo Inmobiliario','nexoinmobiliario.pe']]],
 PR:['Puerto Rico','USD',[['ClasificadosOnline','clasificadosonline.com'],['Klasificados','klasificados.net'],['ClasificadosPR','clasificadospr.com'],['Zillow','zillow.com'],['Realtor.com','realtor.com']]],
 PY:['Paraguay','PYG',[['InfoCasas','infocasas.com.py'],['Clasipar','clasipar.paraguay.com'],['Lo Encuentro','loencuentro.co'],['Casa Libre','casa-libre.com.py']]],
 SV:['El Salvador','USD',[['Encuentra24','encuentra24.com'],['MiCasaSV','micasasv.com'],['InmueblesSV','inmuebles.sv'],['Nestogar','nestogar.com'],['BuscaSV','buscasv.com']]],
 UY:['Uruguay','UYU',[['InfoCasas','infocasas.com.uy'],['Mercado Libre Inmuebles','mercadolibre.com.uy'],['Gallito','gallito.com.uy'],['Casasweb','casasweb.com']]],
 VE:['Venezuela','USD',[['Mercado Libre Inmuebles','mercadolibre.com.ve'],['Venmueble','venmueble.com'],['Viviaza','viviaza.com'],['Casa Libre Venezuela','casa-libre.com.ve']]]
};
export const markets=Object.fromEntries(Object.entries(config).map(([code,[name,currency,sources]])=>[code,{name,currency,sources}]));
export const marketOptions=Object.entries(markets).sort((a,b)=>a[1].name.localeCompare(b[1].name,'es'));
