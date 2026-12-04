# Preparación del checkout de pagos en Angular

**Estado:** cliente de API, panel visual y cargador seguro del SDK Web Core preparados; flujo POS aún no habilitado.

## Cliente API

`PaymentOrdersService` tipa los contratos ya existentes:
- crear, consultar y cancelar una orden;
- crear un intento para un ambiente explícito;
- consultar el estado de un intento.

Las consultas utilizan `Cache-Control: no-store` para evitar presentar como actual un estado de pago cacheado. Las claves de idempotencia se suministran explícitamente por operación.

## Panel visual

`PaymentCheckoutPanelComponent` presenta estados provider-neutral: preparación, espera, aprobación, rechazo, vencimiento, revisión y no disponibilidad. Recibe el QR como dato de presentación y solo muestra una imagen cuando el adaptador real la proporciona. Las acciones de actualizar/cancelar se emiten al contenedor; el panel no realiza transiciones de pago ni considera un callback de navegador como confirmación.

## Cargador Web Core

`IzipayWebCoreSdkLoader` carga de forma diferida el script oficial del ambiente asociado al intento:
- Sandbox: `https://sandbox-checkout.izipay.pe/payments/v1/js/index.js`
- Producción: `https://checkout.izipay.pe/payments/v1/js/index.js`

El cargador:
- evita cargas duplicadas para el mismo ambiente;
- impide mezclar scripts Sandbox y Producción en una misma sesión;
- elimina el script fallido y permite reintentar;
- no intenta acceder al DOM durante SSR;
- no instancia el SDK ni inventa parámetros de `LoadForm`.

## Límite deliberado

El panel no se conecta aún al modal POS y no se agrega Izipay QR a los medios de pago. El endpoint actual solo devuelve un intento local `Created`; no genera sesión ni QR. El contrato público confirma que Web Core requiere `authorization` y `keyRSA`, pero el contrato de afiliación debe precisar cómo obtener y correlacionar esos valores, la configuración de QR y la expiración. Habilitarlo en el POS antes de contar con el contrato del proveedor dejaría órdenes y reservas abiertas sin posibilidad de cobrar.

Cuando Izipay entregue Generate Token y la configuración de checkout, el contenedor POS podrá conectar este cargador y el panel con el adaptador backend sin cambiar sus responsabilidades visuales.
