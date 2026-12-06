# Despliegue de WebInventory (Angular SSR) en Render

## Tipo de servicio

La aplicación usa Angular 22 con renderizado del lado del servidor. Debe publicarse como **Web Service Node**, no como Static Site.

- Runtime: Node.js 22 LTS (versión fijada en .node-version).
- Build command: npm ci && npm run build:render
- Start command: npm run serve:ssr:omnistock-web
- Health check path: /health/live
- Puerto: Render define PORT y el servidor SSR lo consume automáticamente.

## URL de la API

El origen de la API no debe quedar fijado a localhost ni recompilarse manualmente con cambios de código.

Configurar la variable de entorno de build:

- OMNISTOCK_API_ORIGIN=https://<dominio-publico-de-inventoryapi>

El script scripts/build-render.mjs valida que sea una URL HTTPS sin ruta y la inyecta en la compilación Angular. Si falta o es inválida, el build falla explícitamente en lugar de generar una web que apunte a localhost.

Cuando la API esté creada y tenga su URL pública definitiva, configurar esta variable en Render y ejecutar un nuevo deploy del frontend.

## Configuración en Render

1. Crear un Web Service dentro del proyecto OmniStock, entorno Production.
2. Conectar Yoss2003/WebInventory, rama main.
3. Seleccionar runtime Node.
4. Usar los comandos de build e inicio indicados arriba.
5. Configurar OMNISTOCK_API_ORIGIN con la URL pública HTTPS de InventoryAPI.
6. Configurar el health check en /health/live.
7. Mantener el frontend y la API en regiones compatibles; la región Ohio es la referencia prevista por la base Supabase existente.

## Verificaciones antes de abrir al público

- Confirmar que la API responde desde el dominio configurado.
- Verificar CORS en la API con el origen HTTPS exacto del frontend.
- Probar SSR y recarga directa de rutas.
- Probar login, renovación de sesión y cookies cross-origin. El backend debe permitir credenciales y usar los atributos de cookie apropiados para HTTPS entre dominios.
- Confirmar que las solicitudes del navegador ya no apuntan a localhost.
