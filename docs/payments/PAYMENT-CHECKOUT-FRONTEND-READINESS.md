# Preparación del checkout de pagos en Angular

**Estado:** cliente de API y panel visual reutilizable preparados; flujo POS aún no habilitado.

## Cliente API

`PaymentOrdersService` tipa los contratos ya existentes:
- crear, consultar y cancelar una orden;
- crear un intento para un ambiente explícito;
- consultar el estado de un intento.

Las consultas utilizan `Cache-Control: no-store` para evitar presentar como actual un estado de pago cacheado. Las claves de idempotencia se suministran explícitamente por operación.

## Panel visual

`PaymentCheckoutPanelComponent` presenta estados provider-neutral: preparación, espera, aprobación, rechazo, vencimiento, revisión y no disponibilidad. Recibe el QR como dato de presentación y solo muestra una imagen cuando el adaptador real la proporciona. Las acciones de actualizar/cancelar se emiten al contenedor; el panel no realiza transiciones de pago ni considera un callback de navegador como confirmación.

## Límite deliberado

El panel no se conecta aún al modal POS y no se agrega Izipay QR a los medios de pago. El endpoint de creación de intentos actual solo devuelve un registro local `Created`; no genera sesión ni QR. Habilitarlo en el POS antes de contar con el contrato del proveedor dejaría órdenes y reservas abiertas sin posibilidad de cobrar. Cuando Izipay entregue Generate Token, configuración QR, expiración y consulta de estado, el contenedor POS podrá conectar este cliente y panel con el adaptador real.
