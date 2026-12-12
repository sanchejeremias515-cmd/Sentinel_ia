# SENTINEL AI

Panel web para organizar investigaciones de Bug Bounty autorizadas, documentar hallazgos y exportar informes Markdown.

## Funciones incluidas

- Acceso de administración con sesión y cookie HttpOnly.
- Registro de investigaciones, programas, activos y alcance declarado.
- Confirmación explícita de autorización antes de registrar una investigación.
- Registro de hallazgos con severidad, descripción, evidencia y remediación.
- Exportación de borradores de informe en Markdown.
- Asistente IA opcional mediante la API de OpenAI.
- Consulta de solo lectura de programas HackerOne mediante la Hacker API oficial (requiere credenciales API autorizadas).
- Almacenamiento JSON local configurable mediante `DATA_DIR`.

## Requisitos

- Node.js 20 o superior.
- Una contraseña de administración larga.
- Un secreto de sesión aleatorio de al menos 32 caracteres (obligatorio; el servidor no inicia si falta o es débil).

## Ejecutar localmente

1. Copiá `.env.example` a `.env`.
2. Configurá `ADMIN_PASSWORD` y `SESSION_SECRET` con valores privados y fuertes.
3. Ejecutá `npm start`.
4. Abrí `http://localhost:3000`.

No subas el archivo `.env` ni claves reales al repositorio.

## Pruebas automáticas

Ejecutá `npm test` con Node.js 20 o superior. Las pruebas verifican el inicio, el panel, la autenticación, la protección de origen, el cierre de sesión, la configuración segura del secreto y el comportamiento de la integración HackerOne sin credenciales.

## Despliegue en Render

- Crear un servicio Web Service conectado a este repositorio.
- Build command: `npm install` (no hay dependencias externas).
- Start command: `npm start`.
- Configurar variables privadas: `ADMIN_PASSWORD`, `SESSION_SECRET` y `DATA_DIR=/var/data`.
- Añadir un Persistent Disk montado en `/var/data`. Sin disco persistente, los datos locales pueden perderse al reiniciar o redeplegar.
- Opcional: agregar `OPENAI_API_KEY` y `OPENAI_MODEL` como variables privadas para habilitar el asistente IA.

## Seguridad y límites

SENTINEL AI no realiza escaneos, explotación, pruebas automáticas ni envía reportes a plataformas. El registro de autorización es una declaración del usuario, no una verificación externa del permiso. Confirmá siempre el programa, alcance, exclusiones y reglas vigentes antes de cualquier prueba.

Los hallazgos son borradores: no se consideran vulnerabilidades confirmadas hasta contar con evidencia suficiente y validación humana. No incluyas contraseñas, tokens, datos personales ni información sensible en notas o evidencias.

## Integración futura

La consulta de programas usa `GET /v1/hackers/programs` de la Hacker API oficial y requiere un usuario y token API habilitados para tu cuenta. Solo consulta y muestra programas; no ejecuta pruebas ni envía informes. La API de HackerOne puede tener requisitos de plan y permisos. La disponibilidad de programas y recompensas debe verificarse en su página y reglas vigentes.

## Estado

Versión inicial funcional del panel. Para producción, se recomienda migrar el almacenamiento JSON a una base de datos persistente administrada, añadir protección CSRF/origen y auditoría, y verificar la configuración HTTPS del despliegue.