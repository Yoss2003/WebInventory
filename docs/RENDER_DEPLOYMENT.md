# Despliegue de WebInventory (Angular SSR) en Render

## Tipo de servicio

La aplicación usa Angular 22 con renderizado del lado del servidor. Debe publicarse como **Web Service Node**, no como Static Site.

- Runtime: Node.js 22.22.3 o superior dentro de la rama 22 (versión fijada en .node-version), requisito mínimo de Angular CLI 22.
- Build command: `npm ci && npm run build:render`
- Start command: `npm run serve:ssr:omnistock-web`
- Health check path: `/health/live`
- El servidor SSR consume el puerto `PORT` proporcionado por Render.

## Configuración declarativa

El archivo raíz `render.yaml` define los dos servicios del proyecto OmniStock / Production:

- `omnistock-api`: Web Service Docker desde el repositorio ApiInventory.
- `omnistock-web`: Web Service Node desde este repositorio.

Ambos quedan en Ohio y en el plan Free para la etapa de validación inicial. Los despliegues automáticos están desactivados mientras se termina la configuración de PostgreSQL, CORS y credenciales. La configuración se aplica mediante el Blueprint de Render después de revisar y aprobar su plan.

**El plan Free es solo para pruebas:** Render apaga los servicios web tras 15 minutos sin tráfico y el siguiente arranque puede tardar alrededor de un minuto. No debe considerarse la configuración final para producción ni para flujos de pago.

## URL de la API

La variable `OMNISTOCK_API_ORIGIN` se alimenta desde el hostname público de `omnistock-api` mediante una referencia del Blueprint. Render proporciona el hostname sin esquema; `scripts/build-render.mjs` lo normaliza a HTTPS, valida el origen y lo inyecta en la compilación Angular.

El build falla explícitamente si falta la variable o si el origen no es válido. No se usa una dirección localhost en producción.

## CORS

El Blueprint también entrega el hostname público de `omnistock-web` al backend. La API normaliza ese hostname como origen HTTPS antes de configurar CORS. Así no se fijan dominios temporales en el repositorio.

## Verificaciones antes de abrir al público

- Conectar una base PostgreSQL válida antes de desplegar la API: el backend valida la cadena de conexión al iniciar y ejecuta migraciones EF Core.
- Verificar que la API responde desde su dominio público.
- Confirmar CORS con el origen exacto del frontend y credenciales.
- Probar SSR y recarga directa de rutas.
- Probar login, renovación de sesión y cookies cross-origin con HTTPS.
- Confirmar que las solicitudes del navegador ya no apuntan a localhost.
- Cambiar ambos servicios a planes de producción que no entren en suspensión antes de habilitar pagos reales.
