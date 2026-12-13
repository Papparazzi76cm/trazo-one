const trim = value => String(value ?? '').trim();
const key = value => trim(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const countryKey = value => ({py: 'paraguay', es: 'espana', spain: 'espana'}[key(value)] || key(value));
export const CURRENCIES = ['PYG', 'USD', 'EUR'];
export const OPERATIONS = ['Venta', 'Alquiler'];
export const PROPERTY_TYPES = ['Casa','Apartamento','Terreno','Local comercial','Oficina','Depósito','Edificio','Otro'];
export const FINANCING = ['Sin calificar','Contado','Preaprobada','Pendiente'];
export const URGENCY = ['Flexible','Este mes','Esta semana'];
export const PUBLICATION_LABEL = {
  draft: 'Borrador', ready: 'Preparado para publicar', published: 'Publicado (constatado)',
  price_pending: 'Cambio por aplicar', withdraw_pending: 'Baja por aplicar', withdrawn: 'Retirado (constatado)', rejected: 'Rechazado'
};
export const SHORTLIST_LABEL = {
  shortlisted: 'Preseleccionado', shared: 'Compartido manualmente', interested: 'Interesado', not_interested: 'No interesado', withdrawn: 'Archivado'
};
export const DEMAND_LABEL = {active:'Activa',paused:'Pausada',closed:'Cerrada'};

export function amount(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 && value <= 1e15 ? value : null;
  let str = trim(value).replace(/[\s\u00a0]/g, '');
  if (!str) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(str)) str = str.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(str)) str = str.replace(/,/g, '');
  else str = str.replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(str)) return null;
  const n = Number(str);
  return Number.isFinite(n) && n <= 1e15 ? n : null;
}
export function normalizePortalUrl(value) {
  const raw = trim(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (!/^https:\/\//i.test(raw) || url.protocol !== 'https:' || !url.hostname.includes('.') || url.username || url.password || raw.length > 1500 || /[\s\\]/.test(raw)) return null;
    return url.href;
  } catch { return null; }
}
export function portalNames(country) {
  return countryKey(country)==='espana'
    ? ['idealista','Fotocasa','Web propia','Otro canal']
    : ['InfoCasas','Clasipar','Web propia','Otro canal'];
}

export function matchDemand(demand, property, dealCountry) {
  const reasons = [], review = [], excluded = [];
  if (!property) return { state:'review', reasons, review:['Inmueble no vinculado'], excluded };
  if (demand?.status !== 'active') excluded.push('Demanda no activa');
  if (key(property.status) !== 'disponible') excluded.push('Inmueble no disponible');
  const op = key(property.operation), wantedOp = key(demand.operation);
  if (!op) review.push('Operación no indicada en la cartera');
  else if (op !== wantedOp) excluded.push('Venta/alquiler no coincide');
  else reasons.push(demand.operation);
  const c = countryKey(property.country || dealCountry);
  if (!c) review.push('País del inmueble sin indicar');
  else if (c !== countryKey(demand.country)) excluded.push('País distinto');
  else reasons.push(demand.country);
  const type = key(property.property_type), wantedType = key(demand.property_type);
  if (wantedType && !type) review.push('Tipo de inmueble por confirmar');
  else if (wantedType && wantedType !== type) excluded.push('Tipo de inmueble distinto');
  else if (wantedType) reasons.push(demand.property_type);
  const zones = trim(demand.areas).split(/[,;\n]+/).map(key).filter(Boolean);
  if (zones.length) {
    const inventory = [property.area,property.city,property.department].map(key).filter(Boolean);
    const matched = zones.find(z=>inventory.includes(z));
    if (matched) reasons.push('Zona: '+matched);
    else if (!inventory.length) review.push('Zona del inmueble sin indicar');
    else review.push('La zona no coincide exactamente; revisar barrios y alrededores');
  }
  const p = amount(property.price), low = amount(demand.budget_min), high = amount(demand.budget_max);
  if (!property.currency || !demand.currency || p == null || p <= 0 || high == null || high <= 0) review.push('Precio, presupuesto o moneda por confirmar');
  else if (property.currency !== demand.currency) excluded.push('Moneda distinta; no se convierte automáticamente');
  else if ((low != null && p < low) || p > high) excluded.push('Fuera del presupuesto en '+demand.currency);
  else reasons.push('Dentro del presupuesto en '+demand.currency);
  for (const [minimum,current,label] of [[demand.bedrooms_min,property.bedrooms,'Dormitorios'],[demand.area_min,property.built_area,'Superficie construida']]) {
    const min = amount(minimum), actual = amount(current);
    if (min == null) continue;
    if (actual == null) review.push(label+': dato no disponible');
    else if (actual < min) excluded.push(label+': no alcanza el mínimo');
    else reasons.push(label+': cumple el mínimo');
  }
  if (trim(demand.requirements)) review.push('Revisar requisitos cualitativos');
  return {state:excluded.length?'excluded':review.length?'review':'match',reasons,review,excluded};
}

export function publicationAttention(publication, property) {
  if (!property || !['published','price_pending','withdraw_pending'].includes(publication.status)) return null;
  if (property.status && key(property.status) !== 'disponible') return 'La cartera no está disponible. Revisa la baja o la actualización del anuncio en el canal.';
  if (publication.status==='withdraw_pending') return 'Baja pendiente de ejecutar y comprobar en el canal.';
  if (publication.status==='price_pending') return 'Cambio pendiente de ejecutar y comprobar en el canal.';
  const current=amount(property.price), observed=amount(publication.observed_price);
  if (current==null || observed==null || !property.currency || !publication.observed_currency) return 'Precio externo sin verificar.';
  if (current!==observed || property.currency!==publication.observed_currency) return 'El precio o la moneda difieren de la cartera.';
  return null;
}

export function listingExport(property) {
  const money = amount(property.price);
  return [
    trim(property.title),
    [trim(property.operation),trim(property.property_type)].filter(Boolean).join(' · '),
    [trim(property.area),trim(property.city),trim(property.department),trim(property.country)].filter(Boolean).join(', '),
    money!=null && property.currency ? `Precio: ${money} ${property.currency}` : '',
    amount(property.built_area)>0 ? 'Superficie construida: '+amount(property.built_area)+' m²' : '',
    amount(property.land_area)>0 ? 'Terreno: '+amount(property.land_area)+' m²' : '',
    amount(property.bedrooms)!=null ? 'Dormitorios: '+amount(property.bedrooms) : '',
    amount(property.bathrooms)!=null ? 'Baños: '+amount(property.bathrooms) : '',
    trim(property.description),
    trim(property.features)
  ].filter(Boolean).join('\n\n');
}

export function activityByOrigin(visits, offers, contacts) {
  const sources = new Map(contacts.map(c=>[c.id,trim(c.source)||'Sin origen registrado']));
  const counters = new Map();
  function add(contactId,keyToAdd) {
    const source=sources.get(contactId)||'Sin origen registrado';
    const grouped=key(source);
    if(!counters.has(grouped)) counters.set(grouped,{source,visits:0,offers:0});
    counters.get(grouped)[keyToAdd]++;
  }
  for(const visit of visits) if(visit.status==='Realizada')add(visit.lead_id,'visits');
  const seen=new Set();
  for(const offer of offers){
    const group=offer.offer_group||offer.id;
    if(!group||seen.has(group))continue;
    seen.add(group);
    add(offer.buyer_id,'offers');
  }
  return [...counters.values()].sort((a,b)=>(b.visits+b.offers)-(a.visits+a.offers));
}
