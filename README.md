# SENTINEL AI

Panel web para organizar investigaciones de Bug Bounty autorizadas, consultar programas, analizar material aportado y preparar borradores técnicos.

## Funciones implementadas

- Panel de administración con autenticación por contraseña, sesiones y cookie HttpOnly/SameSite.
- Registro local de investigaciones, programas, activos, alcance declarado y hallazgos.
- Confirmación declarativa de autorización antes de registrar una investigación.
- Cuatro agentes secuenciales conectados a Gemini: analista, investigador documental, redactor y preparador de envío.
- Análisis limitado al texto, la política y la evidencia que aporta la persona usuaria. Los agentes no visitan objetivos, no hacen solicitudes HTTP de prueba ni escanean o explotan sistemas.
- Generación y almacenamiento de borradores de informes, pendientes de revisión humana.
- Consulta de programas HackerOne mediante la Hacker API oficial, en modo lectura, si se configuran credenciales API válidas.
- Generación de fichas de oportunidad a partir de datos devueltos por la API. Una ficha de oportunidad no es un hallazgo ni un informe de vulnerabilidad.
- Historial local de trabajos, fichas y envíos registrados.

## Requisitos

- Node.js 20 o superior.
- `ADMIN_PASSWORD`: contraseña de administración de al menos 12 caracteres.
- `SESSION_SECRET`: secreto aleatorio de al menos 32 caracteres.
- `GEMINI_API_KEY`: opcional; habilita el análisis de los cuatro agentes y el asistente IA.
- `HACKERONE_USERNAME` y `HACKERONE_API_TOKEN`: opcionales; habilitan las consultas autenticadas a HackerOne y el endpoint de envío protegido.

## Ejecutar localmente

1. Copiá `.env.example` a `.env`.
2. Configurá los valores privados requeridos.
3. Ejecutá `npm start`.
4. Abrí `http://localhost:3000`.

No subas el archivo `.env`, contraseñas, tokens ni claves reales al repositorio. No pegues secretos en notas, prompts, evidencias ni informes.

## Pruebas automáticas

Ejecutá `npm test` con Node.js 20 o superior. El proyecto también incluye comprobaciones de sintaxis y pruebas automatizadas en GitHub Actions.

Las pruebas automatizadas no sustituyen una prueba funcional de extremo a extremo con credenciales válidas. La integración real con Gemini y HackerOne debe comprobarse desde un entorno autorizado, sin exponer claves.

## Despliegue en Render

- Crear un servicio Web Service conectado a este repositorio.
- Build command: `npm install`.
- Start command: `npm start`.
- Configurar como variables privadas `ADMIN_PASSWORD`, `SESSION_SECRET` y `DATA_DIR`.
- Para conservar los datos JSON entre reinicios y despliegues, configurar un Persistent Disk montado en la ruta indicada por `DATA_DIR` (por ejemplo, `/var/data`). Sin almacenamiento persistente, los datos locales pueden perderse.
- Agregar `GEMINI_API_KEY` y, opcionalmente, `GEMINI_MODEL` para habilitar Gemini.
- Agregar `HACKERONE_USERNAME` y `HACKERONE_API_TOKEN` únicamente si la cuenta dispone de acceso API.

El plan Free de Render puede suspender servicios inactivos y no garantiza disponibilidad continua 24/7. Un teléfono Android no reemplaza un servidor de producción siempre disponible.

## Seguridad, validación y límites

Los hallazgos generados son borradores. No deben considerarse vulnerabilidades confirmadas hasta contar con evidencia suficiente, reproducción autorizada y validación humana. Nunca se deben inventar vulnerabilidades, impacto, severidad, CVE, pasos de reproducción ni evidencia.

No incluyas contraseñas, tokens, datos personales, cookies, cabeceras de autorización ni otra información sensible en notas o evidencias. Redactá cualquier secreto presente en registros o capturas antes de compartirlos.

El registro de autorización es una declaración de la persona usuaria, no una verificación externa del permiso. Antes de cualquier prueba manual, verificá en la página oficial del programa el activo exacto, el alcance, las exclusiones, las técnicas permitidas y las reglas vigentes.

Los agentes de análisis no ejecutan pruebas contra objetivos: evalúan únicamente el material pegado en el panel. No realizan escaneos, explotación, extracción de datos ni solicitudes HTTP a los activos.

El endpoint de consulta de programas HackerOne es de solo lectura. El código también contiene una ruta de envío de informes a HackerOne; requiere un hallazgo guardado, evidencia mínima, confirmación de que es real, autorización y la frase explícita `ENVIAR A HACKERONE`. No debe utilizarse sin revisar personalmente el informe, el scope y las reglas. La protección contra envíos duplicados es local al proceso y no elimina todos los riesgos de reintento si la respuesta de la API se pierde.

## Integración con HackerOne

La consulta usa `GET /v1/hackers/programs` de la Hacker API oficial. Requiere nombre de usuario y token API habilitados para la cuenta. El acceso puede depender de los permisos y requisitos vigentes de HackerOne.

La API puede devolver estado, información de programa, alcance estructurado, exclusiones y categorías de debilidad. Los datos pueden estar incompletos o paginados; verificá siempre la página y política oficiales. Que un programa ofrezca recompensas no garantiza que un reporte sea aceptado ni que se pague una recompensa.

El flujo programado de GitHub Actions está definido para intentar generar fichas de oportunidad diariamente a las 08:00 de Argentina. Para que funcione, debe existir el secreto de repositorio `SENTINEL_ADMIN_PASSWORD`, la aplicación debe estar disponible y las credenciales de HackerOne deben estar configuradas en Render. La existencia del workflow no demuestra que haya corrido correctamente: verificá sus ejecuciones en la pestaña Actions.

## Estado y tareas recomendadas antes de producción

SENTINEL AI tiene una versión inicial funcional del panel y del pipeline de cuatro agentes. La ejecución real de Gemini debe probarse de extremo a extremo con una cuenta y una clave válidas.

Antes de producción se recomienda:

- Migrar el almacenamiento JSON a una base de datos administrada y persistente, con copias de seguridad.
- Reforzar la protección CSRF/origen: rechazar solicitudes mutantes sin un origen válido y evaluar tokens CSRF.
- Añadir auditoría estructurada, retención y controles de acceso.
- Revisar la gestión de sesiones y límites de intentos de autenticación en despliegues con varias instancias.
- Diseñar idempotencia duradera para los envíos a HackerOne y reconciliar estados ambiguos antes de permitir reintentos.
- Verificar HTTPS, variables privadas, almacenamiento persistente, permisos API y alertas de despliegue.

SENTINEL AI no garantiza operación 24/7, aceptación de informes ni recompensas. La revisión y aprobación humana siguen siendo obligatorias.
