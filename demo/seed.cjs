const uid='10000000-0000-4000-8000-000000000001';
const p='20000000-0000-4000-8000-000000000001', p2='20000000-0000-4000-8000-000000000002', o='30000000-0000-4000-8000-000000000001', b='30000000-0000-4000-8000-000000000002', d='40000000-0000-4000-8000-000000000001';
const dates = n => new Date(Date.now()+n*86400000).toISOString();
const row=(id,data)=>({id,user_id:uid,created_at:dates(-3),updated_at:dates(-1),...data});
function fixtures(){
 const property = row(p,{title:'Casa Jardín · inmueble de ejemplo',detail:'Ejemplo ficticio de captación en Asunción.',description:'Una vivienda de demostración con jardín, tres dormitorios y galería. Las ilustraciones y todos los datos son ficticios.',property_type:'Casa',operation:'Venta',status:'Disponible',price:980000000,currency:'PYG',built_area:180,land_area:350,bedrooms:3,bathrooms:2,parking:2,area:'Mburucuyá',city:'Asunción',country:'Paraguay',owner_id:o,cover_asset_id:'60000000-0000-4000-8000-000000000001'});
 return {
 leads:[row(o,{title:'Valeria · propietaria de ejemplo',name:'Valeria · propietaria de ejemplo',detail:'Quiere vender la Casa Jardín.',email:'propietaria@example.invalid',type:'Propietario',done:false}),row(b,{title:'Diego · comprador de ejemplo',name:'Diego · comprador de ejemplo',detail:'Busca 3 dormitorios con jardín.',email:'comprador@example.invalid',type:'Comprador',done:false})],
 activities:[row('a1',{title:'Visita a Casa Jardín',detail:'Visita de ejemplo el próximo martes a las 16:00.',done:false}),row('a2',{title:'Llamada de seguimiento al propietario',detail:'Revisar el informe semanal.',done:true})],
 field_notes:[row('f1',{title:'Prospección ficticia en Mburucuyá',detail:'Zona para preparar un análisis comparativo de mercado.',done:false})],
 properties:[property,row(p2,{...property,id:p2,title:'Apartamento Mirador · ejemplo',property_type:'Apartamento',area:'Villa Morra',built_area:95,land_area:null,bedrooms:2,price:690000000,cover_asset_id:null})],
 property_assets:[row('60000000-0000-4000-8000-000000000001',{property_id:p,kind:'photo',path:'fictional/casa.svg',filename:'casa-de-ejemplo.svg',name:'Casa ficticia'}),row('60000000-0000-4000-8000-000000000002',{property_id:p2,kind:'photo',path:'fictional/casa.svg',filename:'apartamento-de-ejemplo.svg',name:'Ilustración ficticia'})],
 profiles:[row(uid,{display_name:'Agente de demostración',brand_name:'ONE · Inmobiliaria de ejemplo',job_title:'Asesoría inmobiliaria',brand_color:'#df1732',brand_secondary:'#101013',brand_tertiary:'#ffffff',brand_aux1:'#aeb2bb',brand_aux2:'#d4af37',business_email:'agente@example.invalid',signature_text:'Agente de demostración · datos ficticios'})],
 commercial_deals:[row(d,{title:'Expediente Casa Jardín',reference:'DEMO-001',owner_id:o,property_id:p,country:'PY',currency:'PYG',stage:'comercializacion',next_action:'Presentar informe al propietario',next_action_at:dates(1),summary:'Ejemplo de comercialización con mandato, distribución y propuesta.'})],
 commercial_tasks:[row('t1',{deal_id:d,title:'Revisar comparables',due_at:dates(2),done_at:null})],
 commercial_events:[row('e1',{deal_id:d,kind:'nota',detail:'Se realizó una evaluación inicial ficticia.'})],
 commercial_mandates:[row('m1',{deal_id:d,country:'PY',status:'vigente',start_on:dates(-10).slice(0,10),end_on:dates(30).slice(0,10),kind:'exclusiva',fee_pct:5})],
 commercial_offers:[row('of1',{deal_id:d,buyer_id:b,amount:950000000,currency:'PYG',status:'open',expires_at:dates(6),terms:'Ejemplo de oferta no vinculante.'})],
 property_visits:[row('v1',{property_id:p,lead_id:b,client_id:b,visited_at:dates(2),status:'Programada',detail:'Visita ficticia de 30 minutos.'})],
 one_crm_requests:[row('demo-agency',{provider:'other',office:'Agencia de ejemplo · conexión simulada'})],one_crm_inbox:[row('demo-inbox',{request_id:'demo-agency',kind:'contact',external_id:'sample-contact',title:'Contacto ficticio autorizado',email:'agencia@example.invalid'})],one_crm_outbox:[]
 };
}
module.exports={uid,fixtures};
