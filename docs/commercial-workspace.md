# Expedientes comerciales de TRAZO ONE

En Inicio, **Hoy · Expedientes** reúne próximos pasos, tareas, encargos, ofertas y visitas. **Más → Expedientes** permite crear, buscar, vincular propietario e inmueble, anotar y archivar sin borrarlos. **Estudio → Mercado** abre el mismo expediente.

- **Captación y ACM:** encargo versionado, vigencia, exclusividad, revisión de documentos y análisis con fuentes ingresadas. El rango no combina precios de oferta y cierre, ni monedas o superficies incompatibles. PDF en web y resumen compartible en móvil.
- **Difusión y demanda:** estado por canal, ficha de datos públicos para exportar, confirmación manual de publicación/cambio/retirada, demanda estructurada y cruces con motivos. Reaprovecha las visitas y los informes existentes. Los datos de origen se atribuyen al contacto cuando existe ese dato, no a una campaña confirmada.
- **Ofertas y cierre:** oferta, contraoferta, aceptación, reserva y cierre diferenciados; checklist, constancia de firma externa, entrega y posventa; honorarios y cobros manuales en la moneda de la operación. La aceptación no da por vendida la propiedad ni cobra automáticamente.
- **Documentos:** carpeta privada por expediente, con enlaces firmados de corta duración y archivo reversible. PDF e imágenes en web; imágenes en app nativa. El registro de firma externa no genera una firma electrónica.

No se añadieron credenciales, automatizaciones de WhatsApp, publicaciones reales, procesamiento de pagos o firma externa. El acceso directo de los portales exige una integración autorizada: mientras tanto la operación es asistida, no automática. No certifica una reserva de Calendar ni equivale a aprobación de Google OAuth.

## Despliegue reproducible
Aplicar en orden los cinco archivos `database/migrations/20261213*.sql`, el núcleo primero. En producción es posible agrupar los cuerpos en una sola transacción y una entrada de historial (`commercial_workspace_20261213`): eliminar los delimitadores `begin;` / `commit;` de cada archivo y conservar los bloques de funciones. No reemplazar tablas anteriores ni ejecutar borrados. Confirmar las 14 tablas nuevas con RLS y validar la restricción del bucket privado. Verificar los RPC de cierre como una cuenta sintética, no como rol de servicio, y comparar con otra cuenta.

`node --test test/*.cjs test/*.mjs` prueba acceso, moneda, fechas, comparables, cruce y contratos principales. `npm run build` genera el sitio web. La regresión de negocio requiere un expediente ficticio: captación, vencimiento visible en Hoy, ACM con tres fuentes compatibles, publicación marcada manualmente, visita/reporte, oferta con versión, reserva, cierre, documento privado y cobro simulado.
