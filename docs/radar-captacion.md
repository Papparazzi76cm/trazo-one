# Radar de captación
En ONE: **Más → Radar de captación**. No requiere cuenta adicional. El radar de prueba de Asunción queda separado: no se copian sus anuncios ni su seguimiento.

- Elige país/mercado, municipio y opcionalmente barrio. Ningún portal está seleccionado por defecto. Se ofrecen cuatro o cinco por país y se puede introducir otro dominio HTTPS público.
- La búsqueda web de OpenAI solo recibe el país, municipio, zona, tipo y los dominios. No recibe ningún dato de clientes, cuenta o seguimientos. Admite hasta cinco dominios, doce resultados verificados y ocho búsquedas iniciadas por día UTC. Un portal que no exponga fichas públicas puede no devolver resultados. El sistema exige evidencia explícita de particular, abre la ficha pública para descartar redirecciones o anuncios retirados y conserva los anuncios de propietarios que no quieren agencias, marcando esa preferencia; el anunciante puede cambiar y debe revisarse su anuncio.
- No se importan nombres, teléfonos ni direcciones exactas del anunciante. Solo se guardan las fichas que el agente selecciona o las que confirma manualmente. El seguimiento es exclusivo de su cuenta; no se crea nada en Cartera, Agenda, Expedientes ni WhatsApp.
- La migration `20261219123900_radar_prospects.sql` es aditiva. La API utiliza el `OPENAI_API_KEY` existente en producción, con `gpt-5.4-mini` por defecto. `RADAR_SEARCH_MODEL` solo se debe configurar con un modelo que soporte web search con filtros de dominio.
- Pruebas: `node --test test/radar.test.mjs`, `node test/radar-db.mjs` (PGlite), `npm run build`.
