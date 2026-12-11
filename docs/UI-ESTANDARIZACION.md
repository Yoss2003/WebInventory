# Estándar de interfaz OmniStock

Este documento es el contrato de referencia para toda vista nueva o modificación visual de WebInventory. Los componentes compartidos son la implementación ejecutable; una vista no debe volver a definir por su cuenta el comportamiento que ya ofrece uno de ellos.

## 1. Estructura de página

- Las vistas del dashboard parten de `inv-core-page` o del tipo de página compartido que corresponda.
- El encabezado utiliza `app-ui-page-heading`; las acciones quedan en la vista que las ejecuta.
- Los paneles de trabajo reutilizan `inv-page-workspace`. El modificador `inv-page-workspace--flush` se reserva para diseños que necesitan llegar hasta el borde del panel.
- La navegación principal anima solo el contenido del Router. El menú lateral, la barra superior y las notificaciones permanecen estables.
- La vista completa no debe introducir scroll de página por tablas o listas. El scroll vertical pertenece al viewport de tabla o al cuerpo del modal que contiene el contenido.
- El shell principal usa una composición flex con altura limitada: barra superior fija y contenido de ruta ocupando el espacio restante. El contenedor de ruta no debe generar un segundo scroll de página.
- El ancho del menú lateral se administra desde Angular Material; al cambiarlo dinámicamente, el contenedor debe recalcular los márgenes del contenido. No fijar esos márgenes con selectores CSS forzados.

## 2. Botones y acciones

- Botones de acción: `appUiButton` con tono `primary`, `secondary`, `danger`, `ghost` o `close`. El tamaño se define con `uiButtonSize` (`default`, `compact` o `large`) y el ancho completo con `uiButtonBlock`; no añadir clases locales para esas variantes.
- Acciones compactas de filas: `appUiTableAction`; no reproducir tamaños, iconos ni estados manualmente.
- Los botones que ejecutan una petición muestran el indicador compartido con spinner y texto mediante `uiButtonLoading` y `uiButtonLoadingText`.
- El estado de carga conserva la geometría del botón y el texto accesible. El botón debe quedar deshabilitado mientras se ejecuta la operación.
- Los botones informativos usan `inv-info-button` con tooltip y etiqueta accesible.
- Las pestañas son controles de selección, no botones de acción. Deben utilizar el patrón visual de pestañas compartido.

## 3. Formularios y controles

- Los controles de texto nativos usan `appUiControl`; los selectores de formularios usan `app-ui-select`. Los controles internos de componentes compartidos (por ejemplo, `app-ui-search`) mantienen su plantilla y estilos propios, pero deben seguir siendo accesibles y utilizar tokens compartidos.
- Los controles nativos de paginación (tamaño de página y navegación) también aplican las directivas compartidas; no se consideran una excepción visual.
- No añadir un ComboBox nativo o Material directamente si el flujo puede resolverse con `app-ui-select`.
- Las etiquetas, errores, asteriscos de obligatoriedad y ayudas deben conservar su asociación y ubicación.
- Los controles de un mismo formulario respetan las alturas definidas en tokens y estilos compartidos.
- Las acciones integradas en campos reutilizan `ui-v2-input-action` junto con `appUiButton`; el selector especializado debe tener especificidad suficiente para convivir con las variantes del botón, sin `!important`.
- Los estados inválidos de `app-ui-select` se expresan mediante las variables de tema de Angular Material, no mediante overrides directos de los bordes internos del componente.
- Los formularios de creación, edición y detalle se abren en modales; los filtros y las búsquedas permanecen en la vista cuando forman parte de su flujo natural.

## 4. Modales

- Apertura mediante `ModalStandardService.open` u `openTemplate`. No llamar `MatDialog.open` directamente desde una vista, ni siquiera pasando manualmente `createDialogConfig`.
- El contenido utiliza `app-modal-shell`, salvo excepciones de plataforma que estén documentadas.
- El tipo de modal se elige del catálogo: `mainForm`, `wizard`, `detail`, `selector`, `confirmation`, `informative`, `subInfo`, `subTask` o `filters`.
- Las duraciones proceden exclusivamente de `MODAL_STANDARDS`; cada vista puede personalizar ancho, alto, foco, datos y comportamiento, pero no la duración de entrada o salida.
- El encabezado, navegación de secciones, footer, orden de acciones y estado ocupado son responsabilidad de `app-modal-shell`. El título se registra con `mat-dialog-title`; las secciones usan `tablist`/`tab` y el cuerpo se asocia al tab activo como `tabpanel`.
- La cabecera conserva una sola fila en escritorio, tablet y teléfono: título a la izquierda, cierre a la derecha y, cuando hay secciones, la navegación en el espacio flexible entre ambos. El título no se parte ni cambia de tamaño por las pestañas; el scroll horizontal solo aparece dentro de la navegación si sus botones no caben en ese espacio.
- Cuando no hay pestañas de sección visibles, se muestra la `X` en la cabecera y se omite `Cancelar` del footer. El cierre respeta el bloqueo de una operación en curso. En modales con pestañas se mantienen las acciones de footer definidas para el flujo.
- Los identificadores de las acciones estructurales del footer son únicos; la política compartida descarta duplicados para evitar botones con la misma identidad.
- El scroll se mantiene dentro del cuerpo del modal. No debe aparecer scroll horizontal del panel.

## 5. Tablas y paginación

- Las tablas de listados se presentan dentro de `app-ui-table-panel`.
- Una tabla vacía conserva su elemento `<table>` y las cabeceras. En tablas HTML nativas, el mensaje utiliza `tr[appUiTableEmptyRow]` dentro de `<tbody>` con el `colspan` igual al número real de columnas visibles. No se reemplaza la tabla por un estado vacío externo.
- En tablas Angular Material, el estado vacío se declara con `*matNoDataRow` y una celda que abarque las columnas visibles; debe mantener la misma presentación visual y permanecer dentro de la propia tabla.
- El panel de tabla de un listado no se condiciona a que existan registros: permanece montado después de la carga inicial, incluso cuando la búsqueda o los filtros no devuelven resultados. El mensaje vacío solo se muestra cuando la carga terminó y no existe un error de consulta.
- La paginación visible utiliza `app-ui-pagination`; no crear paginadores locales por vista.
- Listados jerárquicos pueden paginar cada nivel con instancias del mismo componente.
- El viewport de tabla gestiona el scroll; los encabezados permanecen visibles cuando el panel lo permite.
- Los estilos de encabezados, filas, acciones, bordes y estados se heredan de `_tables.scss` y del panel compartido. La vista solo define requisitos específicos como ancho mínimo de columnas o contenido particular.
- El espacio de paginación se reserva desde el host compartido (`_table-pagination.scss`), no mediante márgenes locales en cada vista. El scroll de datos vive en el viewport proyectado; la paginación permanece fuera de ese scroll.
- Las tablas dentro de modales reservan una altura para la cabecera y tres registros; al superar ese espacio, el scroll queda dentro del viewport de esa tabla. La paginación de un modal puede ocupar más de una línea para no recortar el resumen. Esta regla solo aplica a tablas de modales y no cambia la altura de las tablas principales de las vistas.

## 6. Estados, avisos y feedback

- **Todo mensaje temporal dirigido al usuario** —error, advertencia, éxito, información o resultado/confirmación de una acción— se muestra exclusivamente mediante `ToastService`. No se permiten banners, alertas, tarjetas, párrafos destacados, bloques de error ni contenedores de éxito/advertencia dentro de páginas o modales.
- Las vistas y diálogos pueden conservar estados de carga, estados vacíos, indicadores persistentes de estado de un registro y ayudas neutrales. No deben reutilizarlos para comunicar el resultado de una operación ni para mostrar errores de consulta.
- La validación de formularios marca los controles inválidos y comunica el motivo al intentar avanzar o guardar mediante un toast; no agrega mensajes de error embebidos debajo de los campos o en paneles.
- La capa de notificaciones mantiene como máximo cuatro avisos, identifica cada elemento por un ID estable y limpia los temporizadores tanto de expiración como de salida cuando se retira.
- El contenedor compartido de toast aplica `role="alert"` a errores y `role="status"` a los demás tipos. Es el único lugar donde se admiten esos roles para comunicar notificaciones. Con `prefers-reduced-motion: reduce`, la salida es inmediata y no deja una demora invisible.
- Las confirmaciones que solicitan una decisión explícita y bloquean el flujo —por ejemplo, confirmar una eliminación— utilizan `ConfirmationDialogService`; el resultado de la decisión y la operación se informa mediante toast.
- Estados vacíos utilizan `app-ui-empty-state`; estados de registro utilizan `app-ui-status`.
- Las cargas iniciales de tablas utilizan el skeleton del panel cuando corresponda; las recargas conservan el contenido y muestran el indicador dentro de la acción de actualización.

## 7. Colores, temas y movimiento

- Todo color de interfaz utiliza tokens semánticos `--inv-*`; los estilos de cada vista no deben introducir fondos, textos, bordes o sombras oscuros fijos que impidan adaptar el modo claro.
- La identidad de empresa y el tema de apariencia son independientes. `--inv-company-accent` conserva el color original configurado por la empresa y se utiliza en superficies de marca, acciones primarias, selección y elementos que deben representar esa identidad.
- `--inv-company-on-accent` determina automáticamente el texto de contraste sobre superficies sólidas de marca. No fijar blanco o negro en botones corporativos.
- El texto e iconografía que usan el acento como color de primer plano deben emplear `--inv-brand-ink`. `CompanyThemeService` calcula sus variantes claras y oscuras para mantener contraste suficiente sin alterar el color corporativo original.
- Fondos suaves, bordes y foco de marca utilizan `--inv-brand-soft`, `--inv-brand-border` y `--inv-brand-focus`, respectivamente. No reutilizar el token de texto de marca para definir bordes.
- Las interacciones comparten `--inv-interactive-hover-bg`, `--inv-interactive-selected-bg` y `--inv-interactive-pressed-bg`. Los estados hover, seleccionados y pulsados deben mostrar un tinte visible de la marca o del estado semántico; no usar blanco/gris neutro como fondo de selección.
- Los fondos de iconos que identifican secciones utilizan `--inv-section-icon-bg` y `--inv-section-icon-text`. Las etiquetas de éxito, advertencia, error e información utilizan sus tokens `--inv-*-bg`, `--inv-*-border` y `--inv-*`; no crear fondos casi blancos ni colores fijos en cada vista.
- Las superficies y el contenido neutros utilizan `--inv-bg`, `--inv-surface`, `--inv-panel`, `--inv-panel-raised`, `--inv-panel-subtle`, `--inv-panel-head`, `--inv-input-bg`, `--inv-text`, `--inv-muted`, `--inv-border` y `--inv-line`. Esos tokens cambian con el tema claro/oscuro.
- El modo claro deriva cada superficie de su color base del modo oscuro mediante mezclas controladas con blanco. No se permite sustituir la paleta de OmniStock por una paleta neutra o blanca independiente: fondo, superficie, panel, panel elevado, cabecera, controles y bordes deben conservar el matiz original y su jerarquía de luminosidad. Los textos se ajustan para mantener contraste, sin alterar los colores corporativos de cada empresa.
- La paleta clara aprobada usa estos tokens: fondo `#DCE5EB`, superficie `#D5E0E7`, panel `#CEDBE3`, panel elevado `#C5D4DE`, panel secundario `#D3DFE6`, cabecera `#C3D3DD`, control `#E5ECF1`, borde `#A5B7C4`, borde fuerte `#879DAD` y separador `#BAC8D2`; texto fuerte `#14212B`, texto `#223442`, texto secundario fuerte `#3D5260` y texto secundario `#4A5A67`.
- En modo claro, los tintes corporativos usan 12 % para superficie suave, 8 % para hover, 14 % para selección, 18 % para pulsado, 35 % para borde y 55 % para foco. El color de marca original no se mezcla ni reemplaza en superficies sólidas corporativas.
- Los colores semánticos claros son: peligro `#9E2938` / fondo `#F1DFE2` / borde `#D9ABB3`; advertencia `#754900` / fondo `#F3E9D7` / borde `#D9C398`; información `#125982` / fondo `#DFEBF2` / borde `#ABC6D6`; éxito `#155F35` / fondo `#DFECE3` / borde `#AFCBB8`; neutro `#465766` / fondo `#E3E9ED` / borde `#BBC7CE`. Los iconos de moneda y el plan máximo tienen tokens dedicados en `_tokens.scss`.
- Las sombras del tema claro usan tinte azul grisáceo y una opacidad reducida respecto al oscuro. Los skeletons emplean la escala clara definida en tokens. Los lienzos blancos de QR, imágenes, logotipos y documentos permanecen blancos cuando forman parte del recurso y no de la superficie de interfaz.
- Los estados no dependen del color de la empresa: éxito usa `--inv-success`, advertencia `--inv-warning`, error/peligro `--inv-danger` e información `--inv-info`, junto con sus variantes `*-bg` y `*-border`.
- Botones primarios conservan el color sólido exacto de la empresa; los botones secundarios, ghost, close y danger usan sus tokens de variante para que su jerarquía no desaparezca al activar el tema claro.
- Los selectores nativos y Angular Material heredan el esquema activo. Las variables `--mat-sys-*` se sincronizan con la paleta corporativa y los tokens semánticos en `src/styles.scss`; no definir paletas Material paralelas dentro de componentes.
- Los overrides de Angular Material que deban atravesar encapsulación viven en `_material-overrides.scss` y deben estar limitados por un selector raíz de componente. No duplicar esos overrides en SCSS de componentes.
- Los fondos blancos de QR, logotipos, imágenes o visores multimedia pueden conservarse cuando representan un lienzo de imagen o una condición del recurso; no deben usarse como sustitutos de los paneles de interfaz.
- Las animaciones respetan `prefers-reduced-motion`; las notificaciones también ajustan su ciclo de vida, no solo el CSS.
- Las transiciones de página, pestaña, modal y selector usan sus mecanismos compartidos. Una vista no declara una segunda animación para un componente que ya está animado globalmente.

## 8. Excepciones

Se permiten excepciones cuando responden a una necesidad funcional concreta. La excepción debe conservar tokens, accesibilidad, scroll y comportamiento comunes y no duplicar un componente compartido.

Excepciones de cascada: no se mantienen declaraciones activas de `!important` en `src/app`. No introducir usos nuevos. El control de baseline busca apariciones textuales y también cuenta menciones en comentarios; por eso no equivale al número de reglas CSS activas.

Excepciones de controles documentadas: entradas de archivo y selector de color visualmente ocultas cuando un botón accesible controla su apertura, `inv-info-button` (acción informativa con tooltip), `modal-shell__section-tab` (navegación interna del modal), `menu-item` (navegación segmentada del editor de artículos), `media-card` (superficie accesible para abrir un visor multimedia), botones con `role=tab` dentro de `inv-secondary-tabs`, acciones `mat-menu-item` y el selector nativo de color del editor de tema. Los controles internos de componentes compartidos también pueden conservar una plantilla propia. Estas excepciones no autorizan a crear nuevos controles visuales aislados.

## 9. Puerta de cumplimiento

El script `npm run check:ui-standardization` revisa todas las plantillas HTML de `src/app` para detectar botones sin directiva o excepción documentada, controles de texto sin `appUiControl`, selectores nativos sin la directiva compartida y aperturas de modales fuera de `ModalStandardService`. La CI ejecuta esta comprobación antes de las pruebas y la compilación.

La comprobación estática revisa las plantillas de toda la aplicación y los archivos TypeScript de `src/app`; la única llamada directa permitida a `MatDialog.open` es el adaptador interno de `ModalStandardService`. Complementa, pero no sustituye, la revisión visual de responsive, scroll, foco, teclado, carga, error, vacío y movimiento reducido. Antes de cerrar una tarea de UI, revisar todos esos estados en las vistas modificadas.


## 10. Baseline de deuda CSS

La CI ejecuta `npm run check:css-baseline` en los pull requests. La comprobación compara el número total de apariciones de `!important` y `::ng-deep` en archivos CSS/SCSS del HEAD contra la rama base del PR; al ser una búsqueda textual también cuenta menciones en comentarios. Falla únicamente si cualquiera de los dos totales aumenta.

Este control es un baseline de no-regresión, no una aprobación automática de cada excepción: los PRs deben seguir justificando los usos nuevos o conservados y procurar reducir los conflictos estructurales. La comprobación requiere el historial completo del repositorio en Actions.

## 11. Migración progresiva a capas CSS

Se reserva el orden de cascada `tokens, material, base, components, pages` en `src/styles.scss`. La declaración de orden no implica que todas las reglas existentes ya estén dentro de capas. Los estilos actuales permanecen sin capa mientras se migra cada grupo de forma controlada, porque los estilos normales no encapsulados tienen prioridad sobre las reglas normales dentro de capas y los estilos encapsulados de Angular/Material requieren validación específica.

Los overrides globales de Angular Material que se migren deben ubicarse en `shared/ui/styles/_material-overrides.scss`, preservando el orden de emisión y comprobando los overlays reales antes de eliminar las reglas originales.

En la revisión del frontend se encontraron usos existentes de `::ng-deep` en SCSS de módulos y layout. Se consideran deuda heredada bajo el baseline, no excepciones que puedan copiarse en vistas nuevas. Al tocar esos estilos, mover los overrides necesarios al archivo compartido y limitar cada regla con un selector raíz estable.


## 12. Adaptación responsive

- La experiencia de escritorio es la referencia funcional y no debe cambiar su distribución por los ajustes móviles.
- El shell usa un menú lateral superpuesto (`over`) hasta 900 px; en escritorio conserva el menú lateral permanente (`side`). En móvil, navegar a una opción cierra el menú y el contenido utiliza todo el ancho disponible.
- Los ajustes se organizan en estilos compartidos y tokens. No duplicar breakpoints ni crear reglas específicas en cada vista cuando el componente compartido puede resolver el comportamiento.
- Los breakpoints base son 900 px (navegación compacta/tablet), 560 px (teléfono) y orientación horizontal con altura máxima de 520 px (teléfono apaisado).
- El contenido de página debe mantener `min-width: 0`; el scroll horizontal, cuando una tabla lo necesita, pertenece a su viewport/panel y nunca al documento completo.
- Formularios y paneles deben reorganizarse sin ocultar campos, acciones ni información funcional. Los modales conservan `ModalStandardService`, `app-modal-shell`, los límites del viewport y el orden estándar de acciones.
- Los controles interactivos deben seguir siendo accesibles mediante toque, teclado y lector de pantalla. No reducir el tamaño de los controles compartidos para ganar espacio.
- Toda adaptación debe respetar tokens `--inv-*`, temas claro/oscuro, color corporativo, transiciones existentes y `prefers-reduced-motion`.
- Validar como mínimo escritorio, teléfono vertical, teléfono horizontal y un ancho intermedio antes de fusionar.


### 12.1. Comportamiento responsive de modales y vistas

- Todo modal que utilice `ModalStandardService` y `app-modal-shell` debe respetar el viewport visible en portrait y landscape. No se permiten anchos fijos que provoquen recorte; los límites de ancho/alto se aplican en el overlay compartido.
- La cabecera de `app-modal-shell` conserva la misma fila en portrait, landscape y escritorio: el título permanece anclado a la izquierda, la `X` al extremo derecho y la navegación ocupa el espacio flexible entre ambos. Las pestañas no bajan a una segunda fila ni provocan que el título se encoja o se parta; solo la navegación se desplaza horizontalmente cuando sus botones no caben.
- El cuerpo del modal concentra el scroll vertical. En los flujos con pestañas, el footer mantiene el orden estándar: acción anterior a la izquierda y cancelar/acción principal a la derecha. En los modales sin pestañas visibles, la cabecera muestra `X` y el footer no presenta `Cancelar`.
- En landscape de poca altura, el cuerpo y el footer pueden compactarse; la fila de cabecera conserva la misma distribución y el contenido puede desplazarse verticalmente. No se ocultan campos, secciones ni acciones para ganar altura.
- Los formularios con grids de dos columnas pasan a una columna en teléfono vertical. En landscape pueden mantener dos columnas cuando el ancho lo permite, sin imponer un mínimo que desborde.
- Las vistas apilan encabezados, acciones y búsqueda en portrait; en landscape mantienen una composición horizontal compacta. Los paneles y tablas nunca fuerzan el ancho del documento.
- Las tablas conservan todas sus columnas e información. Si no caben, el desplazamiento horizontal debe quedar dentro del contenedor de tabla correspondiente, nunca en la página completa.
- Los cambios responsive deben mantener los tokens, tooltips, skeletons, estados de carga, paginación, tamaños táctiles, tema claro/oscuro, color de empresa y duraciones del catálogo de modales.


### 12.2. Checklist de auditoría móvil por familias de vistas

La adaptación transversal debe cubrir tanto páginas basadas en `ui-v2-screen` como las vistas que aún usan `inv-core-page` o `inv-secondary-page`. Antes de cerrar una adaptación móvil, revisar estas familias:

- **Inventario y artículos:** Maestro de artículos, artículos, categorías/subcategorías, marcas, proveedores, artículos fuera de stock/asignados y directorio de maestros.
- **Movimientos:** entradas, salidas/ventas, traspasos, asignaciones y sus historiales/detalles.
- **Administración:** gestión de usuarios, personal, clientes, inventarios, inventarios maestros, compartir inventario y gestión Dev.
- **Catálogos y consultas:** catálogo general, parámetros, consultas SUNAT/RUC/tipo de cambio e historial general.
- **Configuración y acceso:** configuración empresarial, preferencias, login y recuperación de cuenta.

Para cada familia y sus modales se verifica en portrait y landscape:

1. Sin desbordamiento horizontal del documento ni recorte de encabezados, acciones o campos.
2. En portrait, búsqueda/filtros y formularios se reorganizan sin ocultar controles; grids de varias columnas se apilan.
3. En landscape de poca altura, el contenido del modal puede desplazarse verticalmente dentro del cuerpo y encabezado/footer mantienen accesibilidad.
4. Las tablas conservan columnas y acciones; el desplazamiento horizontal se limita a su viewport. Paginación y tamaño de página siguen accesibles.
5. Imágenes, previews, selectores, listas jerárquicas, pestañas y botones conservan sus flujos y no exceden el ancho del contenedor.
6. Se mantienen tema claro/oscuro, tokens corporativos, estados de skeleton/loading/empty/error, foco de teclado, áreas táctiles y movimiento reducido.
7. La revisión incluye ancho intermedio y escritorio para detectar regresiones de distribución.

Los estilos añadidos a `_responsive.scss` son una red de seguridad compartida para estructuras comunes, no sustituyen la revisión visual real de cada pantalla. Si un módulo utiliza una estructura singular, debe corregirse en su componente o en un componente compartido existente, evitando nuevos estilos duplicados por vista. No se declara validación visual física del dispositivo sin evidencia de prueba en el POCO X7 Pro.
