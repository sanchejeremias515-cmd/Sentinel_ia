# Laboratorio Bug Bounty — Sentinel AI

Este directorio agrega un catálogo reproducible de herramientas de código abierto para investigación **autorizada**. No modifica el funcionamiento del panel Sentinel AI ni ejecuta escaneos automáticamente.

## Herramientas oficiales

| Herramienta | Uso | Código fuente oficial |
|---|---|---|
| Nuclei | Comprobaciones basadas en plantillas | https://github.com/projectdiscovery/nuclei |
| Nuclei Templates | Plantillas de detección | https://github.com/projectdiscovery/nuclei-templates |
| Subfinder | Descubrimiento pasivo de subdominios | https://github.com/projectdiscovery/subfinder |
| httpx | Identificación de servicios HTTP(S) | https://github.com/projectdiscovery/httpx |
| Katana | Rastreo/crawling web | https://github.com/projectdiscovery/katana |
| Naabu | Descubrimiento de puertos | https://github.com/projectdiscovery/naabu |
| OWASP ZAP | Análisis de seguridad de aplicaciones web | https://github.com/zaproxy/zaproxy |
| OWASP Amass | Mapeo de superficie de ataque | https://github.com/owasp-amass/amass |

Los proyectos mantienen sus propios términos de licencia, dependencias y métodos de instalación. Este repositorio conserva el manifiesto y los procedimientos; **no copia ni suplanta el código fuente de terceros**. Para usar una herramienta, se obtiene desde su repositorio oficial y se revisa su licencia y versión.

## Flujo de trabajo

1. Elegir un programa Bug Bounty y leer sus reglas vigentes.
2. Registrar el dominio o activo exacto y confirmar que aparece en el alcance permitido.
3. Revisar exclusiones, límites de velocidad, automatización y pruebas prohibidas.
4. Empezar por reconocimiento pasivo. No lanzar escaneos activos hasta confirmar que están permitidos.
5. Guardar comandos, fecha, versión, salida y evidencia no sensible.
6. Validar manualmente cada indicio antes de llamarlo vulnerabilidad.
7. Preparar un borrador. El envío a HackerOne es una acción separada y requiere decisión humana.

## Clasificación de resultados

- 🔴 Crítico confirmado: evidencia reproducible y validada.
- 🟠 Alto confirmado: evidencia reproducible y validada.
- 🟡 Posible: señal automática o hipótesis aún no validada.
- 🟢 Sin vulnerabilidad identificada durante la revisión realizada.

El estado del informe se registra por separado: **no preparado**, **borrador**, **enviado con comprobante**. Nunca marcar como enviado sin evidencia real del envío.

## Requisitos y advertencias

- No guardar tokens, contraseñas, cookies, datos personales ni secretos en Git.
- No probar dominios de terceros fuera del alcance.
- No asumir que un dominio raíz autoriza todos sus subdominios, IP, APIs o servicios.
- No ejecutar explotación, pruebas destructivas, fuerza bruta ni pruebas de denegación de servicio.
- Los resultados de escáneres pueden ser falsos positivos; requieren validación humana.

Plantilla de alcance: [scope-template.txt](scope-template.txt). Catálogo estructurado: [tools.json](tools.json).
