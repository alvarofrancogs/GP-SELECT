# Safari 26 (iOS) — bordes de pantalla

Reglas leídas en el código de WebKit (`Source/WebCore/page/LocalFrameView.cpp`, `fixedContainerEdges`, y `Source/WebKit/UIProcess/API/Cocoa/WKWebView.mm`, `_updateFixedColorExtensionViews`), no deducidas de artículos. Skills instaladas: `safari26-liquid-glass` y `mobile-native` (`.agents/skills/`).

## Cuándo Safari pinta una barra sólida

- Para cada borde (arriba y abajo) hace un hit-test en el centro, 4 px dentro del rect de layout de los `fixed`, ignorando inicialmente `pointer-events`, y sube por los ancestros del elemento que encuentra.
- Compara las dimensiones de cada ancestro `fixed`/`sticky` con el viewport: < 90 % es `Smaller`, de 90 % a < 105 % es `Similar`, y ≥ 105 % es `Larger`. `Similar` en ambos ejes es `IsViewportSizedCandidate`; `Smaller` en ambos es `TooSmall` y sigue subiendo. Con un candidato viewport-sized, Safari pinta la barra con el fondo de la capa o con una muestra de 2 px. También descarta capas demasiado grandes, candidatos viewport-sized con z-index negativo y capas ocultas o casi transparentes.
- Una capa sin fondo, sin backdrop-filter, sin hijos y no reemplazada se considera oculta, igual que `visibility: hidden` u opacidad < ~0,1. Si la capa descartada como oculta tiene `pointer-events: none`, repite el hit-test respetando esa propiedad.
- Si no la encuentra, el borde queda translúcido (el «liquid glass»): se ve la página pasando por debajo.
- `theme-color` no interviene en Safari 26. Sí tiñe la barra en Safari 15–18 y en Chrome de Android. Que una escena esté fijada no obliga por sí solo a tener barras sólidas: depende del candidato encontrado por el hit-test.
- Lo que se ve al tirar más allá de los extremos de la página es el fondo del documento (`body` sobre `html`).

## Cómo lo aplica la web

- **Cabecera:** su caja fija mide el 87 % del ancho (`--header-inset: 6.5vw`). `.header-inner` vuelve a ocupar el 100 %, así que el logo, el menú y los idiomas no se mueven. Resultado: arriba el borde es translúcido en todas las páginas.
- **Menú abierto:** la cabecera vuelve al 100 % (`.site-header--menu`), y las dos barras quedan de papel sólido, como una hoja.
- **Escenas de la Home (24-12-2026):** ya no hay pins ni guardas. Hero, Process y BMW son secciones en flujo normal con un marco `position: sticky` de al menos 118lvh, que por alto es `Larger` y no puede ser candidato viewport-sized. Lo que sobra del marco por abajo continúa la escena, así que nunca asoma un fondo distinto. **Ninguna caja `fixed` o `sticky` nueva debe medir entre el 90 % y el 105 % de la pantalla en los dos ejes.** Comprobado en WebKit de escritorio; falta confirmarlo en un iPhone real.
- **`theme-color` (Safari 15–18 y Chrome de Android):** sigue el color de lo que hay arriba en la Home (`lib/themeColor.ts`) y vuelve a papel en el resto.
- **Al tirar (y «tirar para recargar», activo de nuevo):** `#root` pinta la página, y el fondo de `body` sigue el scroll (`animation-timeline: scroll(root)`):
  - en la parte de arriba, el color de lo que hay arriba (el cielo del hero en la Home, papel en el resto);
  - en el último 1 %, el negro del pie.

  En Safari anterior al 26 queda siempre el color de arriba. Con «reducir movimiento» se mantiene, porque no es movimiento.
- **Historial en un iPhone real (23-10-2026, Safari 26.6.1 y Chrome iOS):** con los pins, dos guardas fijas de 8 px arriba y abajo no funcionaron; sobre Hero, Process y CarHandoff las barras seguían sólidas. Una réplica del hit-test decía lo contrario: en el dispositivo Safari parece muestrear dentro de las barras (bajo la hora y sobre la barra inferior), donde las guardas de 8 px no llegan. Probado y descartado: pins fijos con borde transparente hasta 115lvh (23-10, peor en el iPhone) y escenas `sticky` de 115lvh en táctil (23-10; el usuario prefirió dejar la Home como estaba, 24-10; en diciembre pidió que la Home fuera un solo plano y se retomaron con otra composición). Lo único validado en el iPhone es una capa fija aislada de `calc(100lvh * 1.15)` en una página de laboratorio.
