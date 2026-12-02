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
| Personalización | `LanguageId`, `ThemeId`, `DateFormatId`, `TimeZoneId`, `NotificationId` | Usuario | Migrar a preferencias personales gestionadas por la API. |
| Preferencias de interfaz | `UI_ShowThumbnails`, `UI_CompactView` (actualmente `Preferences` local MAUI) | Usuario | Migrar a preferencias persistentes por usuario; no copiar `Preferences` ni usar almacenamiento global compartido. |
| Auditoría / finanzas | `ApplyLateFee`, `GraceDays`, `LateFeePercentage` | Empresa | Migrar a configuración empresarial. Mantener validación de valores y autorización administrativa. |
| Correo | `SmtpEmail`, `SmtpPassword`, `SmtpApproverEmail`, prueba de conexión | Empresa | Migrar a configuración SMTP empresarial. La contraseña nunca se devuelve en lecturas; se almacena protegida y se permite reemplazarla o eliminarla de forma explícita. |
| Pagos | `QrBilletera` | Empresa | Migrar como dato privado de la empresa; verificar permisos de lectura y edición. |
| Operación de inventario | `UseBarcodes`, `GenerateCodes`, `CalculateDevaluation`, `SharedActivity` | Empresa / operación compartida | Migrar tras verificar consumidores actuales y definir si cada indicador controla una función activa de OmniStock. |
| Valores por defecto | `SalesModeId`, `CurrencyId`, `MeasurementUnitId` | Empresa | Tratar como valores por defecto empresariales; validar contra catálogos y confirmar cómo se aplican a inventarios y artículos. |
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
2. `UserCredentialMailer` y el alta de usuarios buscan credenciales SMTP entre los perfiles de la empresa. La selección de un perfil cualquiera no constituye un modelo empresarial único.
3. `ProfileWriteDto` y `UpdateProfileAsync` actualizan campos personales y empresariales juntos. Un cliente parcial podría sobrescribir configuraciones no incluidas.
4. La lectura actual no devuelve la contraseña SMTP (solo `HasSmtpPassword`); esa protección debe mantenerse.

## Modelo destino

### Preferencias de usuario

Se actualizan exclusivamente en el ámbito del usuario autenticado. La API deriva `UserId`, `CompanyId` y el nombre de usuario de los claims / registro autenticado, nunca del cuerpo enviado por Angular.

Primera versión del contrato personal:

- `LanguageId`
- `ThemeId`
- `NotificationId`
- `DateFormatId`
- `TimeZoneId`
- `ShowThumbnails`
- `CompactView`

La operación debe actualizar solo esos campos, validar las referencias de catálogo y preservar cualquier configuración empresarial existente en perfiles legacy.

### Configuración empresarial

Debe residir en un agregado empresarial único por `CompanyId`, no en el perfil arbitrario de un usuario. Su alcance inicial comprende SMTP, reglas financieras, QR de pagos y preferencias operativas/defaults que se confirmen como empresariales.

La configuración SMTP debe:
- Mantener secreto cifrado en reposo.
- No exponer contraseña ni valor descifrado en DTO de lectura.
- Devolver un indicador `HasSmtpPassword`.
- Distinguir entre conservar, reemplazar y eliminar contraseña.
- Autorizar prueba y edición para el rol / permiso empresarial correspondiente.
- Ser consumida por el correo de credenciales y demás flujos que envían mensajes.

La configuración financiera debe ser la fuente única para mora y otros cálculos empresariales.

### Seguridad

- Preferencias personales: solo el usuario autenticado puede consultar y modificar sus preferencias.
- Configuración empresarial: se protege con la política administrativa correspondiente y se valida el `CompanyId` obtenido del token.
- Ningún endpoint confía en identificadores, empresa o permisos enviados por el cliente.
- Nunca devolver secretos de SMTP, claves 2FA ni datos privados de otra empresa.

## Política de transición de datos

No se moverán automáticamente valores empresariales desde un perfil seleccionado al azar. Como el diseño actual permite varios perfiles por empresa y no garantiza que todos tengan valores consistentes, una migración automática podría escoger SMTP, mora o QR incorrectos.

Antes de retirar la lectura legacy:
1. Identificar perfiles por empresa y comparar los valores empresariales almacenados.
2. Detectar divergencias y registros sin datos.
3. Definir una política explícita de consolidación o presentar los conflictos al administrador.
4. Mantener compatibilidad de lectura durante la transición.
5. Cambiar todos los consumidores a la nueva configuración empresarial.
6. Retirar campos legacy solo después de comprobar que no quedan consumidores ni datos sin migrar.

## Fases de implementación

1. **Contratos y preferencias personales:** DTO dedicados, lectura/actualización propia, validación de catálogos, persistencia de miniaturas/densidad y pruebas de aislamiento.
2. **Configuración empresarial:** entidad única por empresa, migración de base de datos, DTO/servicio/controlador, protección SMTP y permisos.
3. **Migración de consumidores API:** correo de credenciales, prueba SMTP, cálculo de mora y opciones operativas consumen la configuración empresarial nueva; añadir pruebas de tenant e integración.
4. **Experiencia Angular:** una página de Configuración con secciones por ámbito; preferencias personales disponibles al usuario y bloques empresariales condicionados por permisos.
5. **Temas y preferencias de interfaz:** introducir tema claro/oscuro mediante tokens y overrides compartidos, sin redefinir estilos por vista; integrar miniaturas/densidad.
6. **Verificación y retiro legacy:** comparar datos, probar recarga/sesión/cambio de empresa, CI completa, estados responsive y accesibilidad; retirar campos y rutas obsoletas cuando corresponda.

## Criterios de aceptación

- Cada preferencia tiene ámbito y propietario definido.
- Un usuario no puede escribir preferencias de otro usuario ni de otra empresa.
- Un cambio personal no modifica SMTP, mora, QR ni defaults empresariales.
- Un cambio empresarial no modifica preferencias personales.
- El frontend reutiliza los componentes estándar y pasa `check:ui-standardization`.
- Ningún PR aumenta la baseline de deuda CSS.
- Las pruebas cubren autorización, aislamiento multiempresa, actualización parcial, secretos, valores inválidos y persistencia.
- No se ejecuta ni fusiona ningún cambio directamente sobre `main`; cada entrega se revisa mediante PR.
