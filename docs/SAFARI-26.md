# Safari 26 (iOS) — bordes de pantalla

Reglas leídas en el código de WebKit (`Source/WebCore/page/LocalFrameView.cpp`, `fixedContainerEdges`, y `Source/WebKit/UIProcess/API/Cocoa/WKWebView.mm`, `_updateFixedColorExtensionViews`), no deducidas de artículos. Skills instaladas: `safari26-liquid-glass` y `mobile-native` (`.agents/skills/`).

## Cuándo Safari pinta una barra sólida

- Para cada borde (arriba y abajo) hace un hit-test en el centro, 4 px dentro del rect de layout de los `fixed`, ignorando inicialmente `pointer-events`, y sube por los ancestros del elemento que encuentra.
- Compara las dimensiones de cada ancestro `fixed`/`sticky` con el viewport: < 90 % es `Smaller`, de 90 % a < 105 % es `Similar`, y ≥ 105 % es `Larger`. `Similar` en ambos ejes es `IsViewportSizedCandidate`; `Smaller` en ambos es `TooSmall` y sigue subiendo. Con un candidato viewport-sized, Safari pinta la barra con el fondo de la capa o con una muestra de 2 px. También descarta capas demasiado grandes, candidatos viewport-sized con z-index negativo y capas ocultas o casi transparentes.
- Una capa sin fondo, sin backdrop-filter, sin hijos y no reemplazada se considera oculta, igual que `visibility: hidden` u opacidad < ~0,1. Si la capa descartada como oculta tiene `pointer-events: none`, repite el hit-test respetando esa propiedad.
- Si no la encuentra, el borde queda translúcido (el «liquid glass»): se ve la página pasando por debajo.
- `theme-color` no interviene en Safari 26. Sí tiñe la barra en Safari 15–18 y en Chrome de Android. Que una escena esté fijada no obliga por sí solo a tener barras sólidas: depende del candidato encontrado por el hit-test.
- Lo que se ve al tirar más allá de los extremos de la página es el fondo del documento (`body` sobre `html`).
- **Safari recuerda el último color** (`Page::updateFixedContainerEdges`). Si ya no hay candidato, conserva el color mientras el último elemento siga en el documento y sea visible; si es un `<header>` (arriba) o un `<footer>` (abajo), aunque esté oculto. Por eso ninguna caja de la cabecera debe ser candidata ni un instante.
- Con `backdrop-filter` en el candidato no toma su color: pinta la barra con el fondo del documento.

## Lo que se ve fuera del viewport de layout (grabación del iPhone, 24-12-2026, Safari 26, 402×874)

- La página se ve unos 62 pt por encima (bajo la hora) y hasta unos 94 pt por debajo (tras la barra). Un marco `sticky; top: 0` se pega al borde del viewport de layout, así que encima de él asoma lo que haya allí.
- **WebKit recorta al viewport de layout las capas `fixed` y `sticky` que cuelgan directamente de la capa de la página** (`RenderLayerCompositor::viewportConstrainedSublayers`, `ClippingAndAnchor`). Si entre medias hay un ancestro con capa propia, no las recorta (`Anchor`). Era la causa de las franjas negras del hero: el BMW no las tenía porque su sección ya estaba en una capa. `overflow` y `clip-path` no intervienen.
- Para dar capa a un ancestro: `transform: translateZ(0)` si dentro no hay nada `fixed`; `will-change: opacity` si lo hay (un `transform` lo desfijaría). `will-change` tiene un tope de superficie y WebKit lo ignora si se pasa: solo en cajas pequeñas.
- Donde no hay candidato, el velo bajo la hora toma el fondo del documento (`_updateTopScrollPocketCaptureColor`).
- Con `scrollY <= 0`, WebKit recorta la página en el borde superior del viewport de layout (`y = 62 pt`) y encima solo se ve el fondo del documento, liso; en el rebote arriba (`scrollY < 0`) la página baja y el borde superior del hero queda en positivo.
- Una capa que desborda la caja que la pinta puede dejar restos al cambiar su opacidad (la sombra bajo el logo).

## Cómo lo aplica la web

- **Cabecera y cristal:** sus cajas fijas miden el 87 % del ancho (`--header-inset: 6.5vw`), también con el menú abierto, así que nunca son candidatas. `.header-inner` y `.header-backdrop::before` vuelven a ocupar el 100 %.
- **`.site-edges`** envuelve la cabecera y tiene capa propia en móvil y tableta. Así la hoja de la cabecera sube `--header-rise` (100 px) por detrás de la hora, sin depender del color de Safari. En esos tamaños la hoja es opaca: dentro de esa capa el desenfoque no ve la página. Escondida, solo `.header-backdrop` sube esos 100 px; la cabecera se mueve `-.75rem` y `.header-inner` se desvanece en su sitio para no cruzar la hora.
- **Final de página:** `.page-end`, en la misma capa, sigue el negro del pie por debajo del documento. `lib/pageBackground.ts` la enseña solo al llegar al final (`data-page-end`).
- **Fondo de contraste de la cabecera:** `.header-inner::before` existe siempre en su propia capa y solo cambia su opacidad. En móvil empieza transparente, para no cortar bajo la hora.
- **Menú abierto:** en el borde de arriba Safari encuentra `.mobile-nav` (papel) y no la fila de la cabecera, que se oculta sin ocultar su contenido. Al cerrarse queda `visibility: hidden` y Safari olvida el color; la fila vuelve 80 ms después (`MENU_CLOSE_MS`).
- **Pantalla de carga:** mide justo la pantalla, a propósito: las barras salen del mismo blanco y se olvidan al quitarla.
- **Escenas de la Home:** Hero, Process y BMW son secciones en flujo normal, cada una con capa propia (`translateZ(0)`), y un marco `position: sticky` de al menos 118lvh, que por alto es `Larger` y no puede ser candidato. **Ninguna caja `fixed` o `sticky` nueva debe medir el 90 % del ancho o más, salvo que se quiera una barra sólida.**
- **Encima de los marcos** cada escena pinta al menos `--above-frame` (12lvh y no menos de 100 px, `tokens.css`):
  - Hero: en móvil, tableta y táctil, `.hero-wall__above` pinta `var(--page-top)` liso y `.hero-wall::after` funde la pared hacia arriba en `30cqh`, sin línea contra el fondo del documento (en escritorio con ratón se mantiene la pared en espejo);
  - BMW: mientras hace sol se ve el amanecer; cuando cambia el tiempo lo tapa `.car-handoff__above`, el mismo cielo en espejo con las mismas luces;
  - Process: oscuro sobre oscuro, no necesita nada.
- **`theme-color` (Safari 15–18 y Chrome de Android) y fondo del documento (Safari 26):** el mismo color, el de lo que hay arriba en la pantalla (`lib/themeColor.ts`, en octavos para no repintar en cada píxel). Antes de cargar el JS vale `--page-top`. En el rebote arriba (top positivo del hero), `homeThemeColor()` mantiene el color de la pared mientras el hero siga en pantalla y `Header.tsx` suma `Math.max(0, -scrollY)` al muestreo de contraste para no perder el tono ni `data-hero-surface`.
- Comprobado en WebKit y Chromium de escritorio, emulando las dos franjas. Ninguno reproduce el recorte ni las barras de iOS: **falta confirmarlo en un iPhone real.**
- **Historial en un iPhone real (23-10-2026, Safari 26.6.1 y Chrome iOS):** con los pins, dos guardas fijas de 8 px arriba y abajo no funcionaron; sobre Hero, Process y CarHandoff las barras seguían sólidas. Una réplica del hit-test decía lo contrario: en el dispositivo Safari parece muestrear dentro de las barras (bajo la hora y sobre la barra inferior), donde las guardas de 8 px no llegan. Probado y descartado: pins fijos con borde transparente hasta 115lvh (23-10, peor en el iPhone) y escenas `sticky` de 115lvh en táctil (23-10; el usuario prefirió dejar la Home como estaba, 24-10; en diciembre pidió que la Home fuera un solo plano y se retomaron con otra composición). Lo único validado en el iPhone es una capa fija aislada de `calc(100lvh * 1.15)` en una página de laboratorio.
