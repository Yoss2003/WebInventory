# Migración del sistema de configuración de OmniStock

**Estado:** diseño aprobado para ejecución por fases  
**Fecha:** 1 de diciembre de 2026  
**Repositorios:** `WebInventory`, `ApiInventory`; `ControlInventarioMovil` se conserva solamente como referencia funcional.

## Objetivo

Migrar a OmniStock Web las capacidades vigentes de la pantalla de configuración de MAUI, adaptándolas a la arquitectura Angular + .NET y a los estándares compartidos actuales. No se trasladan pantallas XAML, almacenamiento local MAUI ni dependencias de SQLite/offline. No se mantiene compatibilidad con MAUI como cliente de desarrollo.

La configuración no será una réplica de la pantalla MAUI. Se separa por ámbito, responsabilidad, autorización y persistencia.

## Inventario funcional

| Área MAUI | Campos / comportamiento de referencia | Ámbito destino | Decisión |
| --- | --- | --- | --- |
| Personalización | `LanguageId`, `ThemeId`, `NotificationId` | Usuario | Preferencias personales gestionadas por la API. |
| Preferencias de interfaz | `UI_ShowThumbnails`, `UI_CompactView` (actualmente `Preferences` local MAUI) | Usuario | Migrar a preferencias persistentes por usuario; no copiar `Preferences` ni usar almacenamiento global compartido. |
| Regional y operación | `DateFormatId`, `TimeZoneId` | Empresa | Criterios compartidos para presentación e interpretación de fechas y horas. No definen el formato de los archivos de intercambio. |\n| Auditoría / finanzas | `ApplyLateFee`, `GraceDays`, `LateFeePercentage` | Empresa | Migrar a configuración empresarial. Mantener validación de valores y autorización administrativa. |
| Correo saliente | `Email:SmtpHost`, `Email:SmtpPort`, `Email:SenderEmail`, `Email:SmtpUser`, `Email:SmtpPassword`, `Email:EnableSsl` | Plataforma / servidor | Configuración global en secretos del backend. No se guarda en `Profiles` ni `CompanySettings`, no se envía desde Angular y se consume mediante un único `IEmailSender`. Las claves `PasswordRecovery:Smtp*` se mantienen como alias de transición para los despliegues existentes. |
| Pagos | `QrBilletera` | Empresa | Migrar como dato privado de la empresa; verificar permisos de lectura y edición. |
| Operación de inventario | `UseBarcodes`, `GenerateCodes`, `CalculateDevaluation`, `SharedActivity` | Sin ámbito activo confirmado | No migrar como configuración empresarial: no se encontraron consumidores activos. Los campos se retiraron del contrato API en ApiInventory PR #62; las columnas legacy se conservan temporalmente. |
| Valores por defecto | `SalesModeId`, `CurrencyId`, `MeasurementUnitId` | Fuentes funcionales existentes / sin default global | `CurrencyId` se reemplaza por el parámetro empresarial `MonedaBase`; las unidades se definen por categoría mediante `CategoryMeasurementUnit`; `SalesModeId` pertenece a cada venta y no tiene consumidor activo como default global. ApiInventory PR #63 retira estos campos del DTO, conservando por ahora sus columnas. |
| Seguridad de cuenta | Activación / desactivación de 2FA y confirmación de código | Usuario | Reutilizar los endpoints de Users y la experiencia 2FA existente en el login; no duplicar autenticación dentro de Configuración. |
| Permisos por rol | Selección de rol y permisos dinámicos | Administración global / desarrollador | Ya existe en Gestión de usuarios mediante `RolePermissionsDialogComponent`. No duplicar. |
| Divisas / tipos de cambio | Consulta USD/EUR y valores informativos | Consulta pública / datos de referencia | Reutilizar Consultas y los servicios de tipos de cambio existentes. No crear otra sección con datos duplicados. |
| Diagnóstico local | Exportación de crash log MAUI mediante compartir archivo y gesto secreto | Plataforma / diagnóstico | No migrar como preferencia de usuario. Evaluar observabilidad y exportación de logs web por separado. |
| Autenticación heredada | `UseAuthentication` está comentado en la pantalla MAUI | Sin ámbito confirmado | No migrar hasta localizar consumidores y confirmar si sigue teniendo efecto. |

## Estado actual verificado

### WebInventory

Ya existe una base común para nuevas vistas:

- Navegación lazy-loaded mediante `app.routes.ts` y el `MainLayoutComponent`.
- Encabezados, controles, botones, selects, estados, tablas y paginación compartidos en `shared/ui`.
- `ModalStandardService` + `app-modal-shell` para flujos que realmente son modales.
- `ToastService` y `ConfirmationDialogService`.
- `CompanyThemeService` gestiona el acento corporativo, pero no implementa todavía tema claro/oscuro global.
- `check:ui-standardization` valida controles y aperturas de modales en CI.
- `check:css-baseline` impide incrementar el número total de `!important` y `::ng-deep` en PR.

Toda vista nueva debe usar estos componentes; no crear variantes locales que repliquen capacidades compartidas.

### ApiInventory

La tabla `Profiles` y sus DTO actuales contienen preferencias personales y valores empresariales en un mismo registro identificado por usuario y empresa. El endpoint `GET /Profiles/user/{username}` permite leer el perfil propio; `PUT /Profiles/{id}` exige `ManageMaster` y recibe un DTO que contiene campos de ámbitos diferentes.

No existe todavía una operación específica y segura para que cualquier usuario actualice únicamente sus preferencias personales.

Otros acoplamientos que requieren tratamiento:

1. `AccountReceivableService` busca un perfil mediante `GetByIdAsync(companyId)`, aunque el identificador de perfil no representa el identificador de empresa. Cambiarlo a un `FirstOrDefault` por empresa tampoco sería suficiente si existen perfiles diferentes con valores financieros distintos.
2. El envío de credenciales, la recuperación de contraseña y las notificaciones de activación deben utilizar un único servicio global de correo. Ninguna ruta selecciona credenciales de correo desde un perfil o desde `CompanySettings`.
3. `ProfileWriteDto` y `UpdateProfileAsync` actualizan campos personales y empresariales juntos. Un cliente parcial podría sobrescribir configuraciones no incluidas.
4. La lectura de perfiles no debe exponer información privada ni datos de autenticación.

## Modelo destino

### Preferencias de usuario

Se actualizan exclusivamente en el ámbito del usuario autenticado. La API deriva `UserId`, `CompanyId` y el nombre de usuario de los claims / registro autenticado, nunca del cuerpo enviado por Angular.

Primera versión del contrato personal:

- `LanguageId`
- `ThemeId`
- `NotificationId`
- `ShowThumbnails`
- `CompactView`

La operación debe actualizar solo esos campos, validar las referencias de catálogo y preservar cualquier configuración empresarial existente en perfiles legacy.

### Correo saliente global

El correo no es un ajuste de cada empresa. El backend mantiene una única configuración protegida por entorno:

- Preferidas: `Email:SmtpHost`, `Email:SmtpPort`, `Email:SenderEmail`, `Email:SenderName`, `Email:SmtpUser`, `Email:SmtpPassword`, `Email:EnableSsl`.
- Compatibilidad temporal: `PasswordRecovery:SmtpHost`, `SmtpPort`, `SenderEmail`, `SmtpUser`, `SmtpPassword` y `EnableSsl`.
- `PasswordRecovery:DeveloperEmail` y `PasswordRecovery:FrontendBaseUrl` siguen siendo valores de servidor para el circuito de recuperación.

`GET /api/Email/status` muestra si el backend tiene una configuración completa (no prueba conectividad). `POST /api/Email/test` envía un mensaje real a la dirección indicada y está reservado al rol desarrollador. El envío real debe comprobarse con un buzón que puedas revisar; que el servidor SMTP acepte el mensaje no garantiza que el destinatario no lo clasifique como spam.

Flujos que comparten `IEmailSender`: envío de credenciales al crear usuarios, reenvío de credenciales, notificación de activación y recuperación de contraseña. Si un reenvío de credenciales no se confirma, la API restaura el correo y el hash anteriores para no bloquear al usuario. Si falla el correo de activación, la cuenta permanece activada y se informa que no pudo enviarse la notificación.

### Configuración empresarial

Debe residir en un agregado empresarial único por `CompanyId`, no en el perfil arbitrario de un usuario. Su alcance comprende formato de fecha, zona horaria, reglas financieras, QR de pagos y parámetros operativos/defaults que se confirmen como empresariales. El correo saliente queda fuera de este agregado y pertenece a la plataforma.

El servicio global de correo debe:
- Leer host, puerto, remitente, usuario, contraseña y TLS exclusivamente desde la configuración segura del backend.
- No recibir credenciales SMTP desde Angular, DTOs, perfiles ni configuración empresarial.
- Centralizar el transporte y los mensajes para altas, reenvíos, recuperación y activación.
- Exponer diagnóstico de configuración y una prueba de envío exclusiva para el desarrollador.
- Registrar errores técnicos en la API sin devolver detalles del proveedor ni secretos al cliente.
- Mantener compatibles durante la transición las variables `PasswordRecovery:Smtp*` existentes, priorizando las nuevas claves `Email:*`.

La configuración financiera debe ser la fuente única para mora y otros cálculos empresariales.

### Seguridad

- Preferencias personales: solo el usuario autenticado puede consultar y modificar sus preferencias.
- Configuración empresarial: se protege con la política administrativa correspondiente y se valida el `CompanyId` obtenido del token.
- Ningún endpoint confía en identificadores, empresa o permisos enviados por el cliente.
- Nunca devolver secretos de SMTP, claves 2FA ni datos privados de otra empresa.

## Política de transición de datos

No se moverán automáticamente valores empresariales desde un perfil seleccionado al azar. Como el diseño actual permite varios perfiles por empresa y no garantiza que todos tengan valores consistentes, una migración automática podría escoger reglas de mora o QR incorrectos.

Antes de retirar la lectura legacy:
1. Identificar perfiles por empresa y comparar los valores empresariales almacenados.
2. Detectar divergencias y registros sin datos.
3. Definir una política explícita de consolidación o presentar los conflictos al administrador.
4. Mantener compatibilidad de lectura durante la transición.
5. Cambiar todos los consumidores a la nueva configuración empresarial.
6. Retirar campos legacy solo después de comprobar que no quedan consumidores ni datos sin migrar.

## Fases de implementación

1. **Contratos y preferencias personales:** DTO dedicados, lectura/actualización propia, validación de catálogos, persistencia de miniaturas/densidad y pruebas de aislamiento.
2. **Configuración empresarial:** entidad única por empresa, migración de base de datos, DTO/servicio/controlador y permisos. El correo saliente se administra por separado a nivel de plataforma.
3. **Migración de consumidores API:** correo de credenciales, notificaciones y recuperación consumen el servicio global; cálculo de mora y opciones operativas consumen la configuración empresarial nueva; añadir pruebas de tenant e integración.
4. **Experiencia Angular:** una página de Configuración con secciones por ámbito; preferencias personales disponibles al usuario y bloques empresariales condicionados por permisos.
5. **Temas y preferencias de interfaz:** introducir tema claro/oscuro mediante tokens y overrides compartidos, sin redefinir estilos por vista; integrar miniaturas/densidad.
6. **Verificación y retiro legacy:** comparar datos, probar recarga/sesión/cambio de empresa, CI completa, estados responsive y accesibilidad; retirar campos y rutas obsoletas cuando corresponda.

## Criterios de aceptación

- Cada preferencia tiene ámbito y propietario definido.
- Un usuario no puede escribir preferencias de otro usuario ni de otra empresa.
- Un cambio personal no modifica las reglas de mora, el QR ni otros defaults empresariales; el correo global no depende de preferencias personales.
- Un cambio empresarial no modifica preferencias personales.
- El frontend reutiliza los componentes estándar y pasa `check:ui-standardization`.
- Ningún PR aumenta la baseline de deuda CSS.
- Las pruebas cubren autorización, aislamiento multiempresa, actualización parcial, secretos, valores inválidos y persistencia.
- No se ejecuta ni fusiona ningún cambio directamente sobre `main`; cada entrega se revisa mediante PR.


---

## Estado de implementación y auditoría posterior (1 de diciembre de 2026)

### Fases completadas

- **Preferencias personales:** API en ApiInventory PR #60 y página Angular en WebInventory PR #88.
- **Configuración empresarial:** agregado/API en ApiInventory PR #61 y sección Angular en WebInventory PR #89.
- **Documentación base:** WebInventory PR #87.

Los PR #60, #61, #87, #88 y #89 están fusionados. La configuración empresarial actualmente soportada en Angular/API es:
- Mora: activar, porcentaje diario y días de gracia.
- Formato de fecha y zona horaria compartidos.
- QR de billetera (la carga/lectura de imagen se desarrollará en una fase posterior).

El correo se centraliza en el backend: la configuración SMTP ya no forma parte de la empresa ni de la pantalla Angular. El endpoint de diagnóstico global queda reservado al desarrollador.

2FA, permisos por rol y consultas de tipo de cambio se mantienen en sus flujos existentes; no se duplicaron en Configuración.

### Auditoría de los campos operativos heredados

La auditoría confirma que estos campos no tienen consumidores activos en WebInventory/API. Los cinco indicadores ya no se exponen en los DTO de Profile desde ApiInventory PR #62. Sus propiedades de persistencia y columnas se mantienen temporalmente para no perder valores históricos:

- `SharedActivity`
- `UseBarcodes`
- `CalculateDevaluation`
- `GenerateCodes`
- `UseAuthentication` (en la pantalla MAUI estaba comentado; no equivale a 2FA)

Por ahora **no se migran como controles empresariales**. Antes se debe confirmar si representan funcionalidad vigente o solo residuos heredados. No se debe guardar una preferencia sin un consumidor real.

### Defaults que ya tienen otra fuente en OmniStock Web

- **Moneda base:** el formulario de artículos consulta el parámetro empresarial `MonedaBase` para determinar la moneda inicial. No debe duplicarse con `Profile.CurrencyId`.
- **Unidad de medida:** las categorías relacionan sus unidades mediante `CategoryMeasurementUnit` y `SelectedUnitIds`; no se debe introducir un único `Profile.MeasurementUnitId` como default global sin definir el comportamiento esperado.
- **Modo de venta:** `SalesModeId` aparece en el perfil legacy y en las ventas registradas, pero no se encontró una aplicación activa del valor de perfil como default global en WebInventory. Requiere una definición funcional antes de migrarse.

### Siguiente etapa: retirar residuos legacy con seguridad

No retirar aún columnas ni campos legacy de `Profile` salvo las columnas SMTP, que dejan de ser parte del producto y se eliminan con una migración dedicada. La lectura de transición de `CompanySettingsService` resuelve mora y QR desde un único perfil heredado cuando no existe configuración empresarial.

La retirada física de columnas debe ser un PR separado y verificable que:
1. Confirme que no quedan consumidores legacy.
2. Asegure la consolidación de mora y QR en `CompanySettings`, con revisión manual cuando haya perfiles divergentes. Las credenciales SMTP quedan exclusivamente en la configuración de entorno del backend.
3. Revise los valores almacenados en las columnas legacy de cada base de datos y obtenga respaldo antes de eliminarlas.
4. Añada una migración EF explícita para las columnas retiradas, alineada con el snapshot; no se debe asumir que `Down` recupera valores eliminados.
5. Incluya pruebas de lectura legacy, empresa con múltiples perfiles y ausencia de regresiones.

ApiInventory PR #63 retira `CurrencyId`, `MeasurementUnitId` y `SalesModeId` de los DTO y deja de mapearlos en `ProfileService`. Los ocho campos obsoletos quedan temporalmente en la entidad y en la base de datos; el PR no elimina columnas ni modifica datos. La migración de configuración regional mueve `DateFormatId` y `TimeZoneId` desde el agregado personal a `CompanySettings`, conserva lectura de transición desde `Profiles` y retira ambos campos de `UserPreferences`.

No se eliminarán datos de configuración empresarial ni se seleccionará arbitrariamente un perfil para resolver conflictos.
