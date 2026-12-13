# Marketing Studio de TRAZO ONE

La entrada principal es **Estudio → Marketing** y también **Cartera → Crear material de marketing** (precarga el inmueble). La referencia funcional fue el módulo Marketing del proyecto CRM RE/MAX Executive: seis pestañas de contenidos (Inmuebles, Flyers, Anuncios Meta, Marca personal, Open House y Biblioteca), generador editable de textos/guiones, selección de fotos por pieza y propuestas publicitarias. ONE usa el perfil, los datos de cartera y la biblioteca de cada agente. No importa logo, diseño interno, cuentas ni registros de Executive.

| Área | En ONE |
| --- | --- |
| Flyers | Venta y alquiler filtrados por operación; captación y marca personal sin inmueble; portada y selección de toda la galería; orden, recorte, plantillas, proporciones, vista previa, PNG y exportación de conjuntos. |
| Textos y guiones | Instagram, Facebook, Stories y LinkedIn; Reel/TikTok/Shorts con gancho, secuencias, voz, texto y lista de tomas; contenido personal y Open House; IA opcional y plantilla base; borradores locales, copia explícita en Biblioteca privada. |
| Canva | Guardar, buscar y editar enlaces de Canva y canva.link; compatibilidad con enlaces de plantillas y vídeo; adjuntar PNG/JPG exportados. Canva conserva la edición y sus permisos. |
| Vídeo | Montaje con fotos inmobiliarias o personales, retrato y marca propios, orden de escenas, duración, título y llamada a la acción. Renderizado web, descarga/compartir en formatos compatibles; la app nativa puede compartir el brief. |
| Meta | Variantes y vista orientativa, presupuesto total o diario, calendario, ubicación amplia, creatividad y propuesta descargable. No se crean campañas ni se realizan cargos. |
| Eventos y biblioteca | Creatividades, invitaciones, Stories, guion y checklist; recuperación de textos y piezas guardadas. No se invita ni programa publicación automáticamente. |

**Límites:** esto no es una sincronización de capas o de permisos de Canva ni la migración de las plantillas internas de RE/MAX. No cambia WhatsApp, las conexiones de Meta ni las credenciales de los CRM. Captura comercial y campañas externas se mantienen bajo control del agente. No se hacen publicaciones ni envíos durante las pruebas. No se requiere migración de datos: se reutiliza el bucket privado `marketing-media` y la tabla `marketing_creatives`.

## Pruebas
Ejecutar `node --test test/*.cjs test/*.mjs` y `npm run build`. En el navegador con cuenta de prueba: generar un flyer con portada y otras fotos, un flyer personal sin inmueble, guardar un enlace Canva corto, preparar un guion y guardar su copia, reproducir un vídeo con imágenes de prueba, y comprobar que el borrador Meta no genera una publicación.
