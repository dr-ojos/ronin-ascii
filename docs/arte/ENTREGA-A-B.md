# Dirección de arte de personajes · Entregas A y B (piloto)

12 de diciembre de 2026 · rama `combate-peso-impacto` (trabajo de combate sin confirmar, preservado e intacto)

Plan: [PLAN-ARTE-PERSONAJES-CLAUDE.md](../PLAN-ARTE-PERSONAJES-CLAUDE.md)

## Entrega A · Banco de comparación reproducible

- `src/dev-hooks.ts` y `src/dev-capture.ts`: solo en desarrollo (`import.meta.env.DEV`, import dinámico desde `src/main.ts`; no entran en `vite build`). Añaden `__ronin.cap` con escena fija, tiempo congelado y avance por pasos fijos de 1/60 s, oni anclado, pase de silueta, capturas PNG y estadísticas por fotograma.
- `?seed=N` sustituye `Math.random` antes de construir el mundo: misma vegetación, mismas cintas, mismo reparto.
- `vite.config.ts`: un sumidero solo del servidor de desarrollo (`apply: 'serve'`) que guarda PNG e informes en `docs/arte/capturas/`.
- `tools/capture.mjs`: Chrome sin ventana con GPU (ANGLE/Metal), 840 × 700, DPR 2. El panel del navegador de la app queda en segundo plano y se estrangula a 2 fps; el Chrome sin ventana no.
- `tools/capture-suite.sh`, `tools/compare.sh`, `tools/luma.py`: batería por secciones, hojas antes/después y separación en grises medida con la silueta como máscara.

Encuadres del plan: jugador en (0, `surfaceY`, 4); vista de juego distancia 21, inclinación 0,92, giro 0; retrato 4,85 / 0,19 / −0,52; más frente, perfil, espalda, cenital y siluetas.

Captura: el WebGL compuesto sobre el fondo de la página, con la interfaz oculta (`hud: false`). Con `cap.scene({ hud: true })` sale la copia con la interfaz normal. Las dos baterías (antes/después) se tomaron con la misma semilla (`?seed=7`), el mismo equipo, la misma hora del día (`time = 40`), sin lluvia y con la misma resolución y DPR. La versión «antes» es una copia congelada del árbol de trabajo, con el combate en curso incluido y sin los cambios de arte, servida en el puerto 5180.

Uso:

```bash
npm run dev          # puerto 5174
tools/capture-suite.sh "http://localhost:5174/?seed=7" despues kimono   # PARTS="vistas golpe" para secciones sueltas
tools/compare.sh antes despues                                          # hojas en capturas/comparativas/
python3 tools/luma.py <captura> <silueta> x y w h                       # separación en grises de la figura
```

Secciones de la batería: `vistas` (juego, cenital, retrato, frente, perfil, espalda y pareja, cada una también en gris), `siluetas`, `mov` (carrera, carrera de cerca, esquiva, recuperación), `modos` (híbrido y ASCII, de juego y de cerca) y `golpe` (acierto a 1,9 m y fallo a 7 m, un fotograma cada 3 pasos, más `kimono-registro.json` con daño, destello, pausa de impacto y tiempo de ataque por paso).

## Entrega B · Ronin y oni común

### Cambios

**Ronin** (`src/ronin-art.ts`, nuevo; enganchado en `src/outfit.ts`):

- **Kasa**: el ala tiene grosor real. Un cono inferior más oscuro cierra el borde en una cuña de paja de ~1,2 cm. El borde es irregular, con tres lóbulos suaves y una ligera caída hacia un lado, y los anillos del ala siguen la misma deformación. El ala proyecta sombra sobre la cara.
- **Obi**: el nudo bermellón (0xe4573d, papel `lacquer`) va descentrado en la cadera izquierda. Dos caídas de tela de distinta longitud (0,46 m y 0,36 m) usan el `HangingCloth` existente y se separan al correr y al esquivar. El nudo torus anterior está oculto, no borrado.
- **Color y acabado** (`src/manga-art.ts`): un acabado «tinta» para la tela teñida (kimono, mangas, hábito, bufanda):
  - sombras índigo profundas y luz azul mineral, con el contorno fino en lugar del borde ancho;
  - especular apagado y brillo cálido teñido con el tinte, para que la bufanda negra no se vuelva gris a contraluz;
  - pliegues pintados bajo el obi, en el cuello, detrás de las rodillas y en la cara interna del codo.
  Va detrás de `#define INK_CLOTH` con su propia clave de caché (`|ink-cloth<n>`) y solo actúa en el modo de detalle (3D e híbrido). Como el sōhei, el xiákè y el hwarang comparten hábito y cuerpo, un uniforme lo enciende solo cuando la clase es ronin.
- **Tintes**: `src/look.ts` añade «índigo» (0x34558c) **al final** de la lista de telas y lo hace predeterminado del ronin. Las apariencias guardadas almacenan índices, así que conservan el tinte que eligió el jugador.

**Oni** (`src/oni-costume.ts`, `src/enemies.ts`):

- **Cuernos desiguales**: el derecho es más largo y va más hacia atrás; el izquierdo está roto en un muñón con tapa de hueso oscuro.
- **Hombro izquierdo protegido**: dos láminas en vez de una, más alto y más ancho.
- **Masa superior**: el oni de maza común (predicado `brute`) lleva la cabeza hundida 3 cm y adelantada, y el torso del traje un 12 % más ancho.
- **Materiales**: piel de arcilla cocida (0x66301f en lugar del rojo 0x8e1d14); hierro oxidado (0x4d4038, metalidad 0,72, óxido y suciedad con el desgaste hacia el acero en los cantos); hueso marfil (0xe4d6b4).

No se ha tocado nada de daño, alcance, ventanas de impacto, colisiones, controles ni duración de acciones. Tampoco los archivos del combate en curso (`rig.ts`, `player.ts`, `samurai.ts`…), ni las etiquetas ni los parches de `src/materials.ts`, ni el modelo alternativo de `src/samurai.ts`.

### Antes / después (misma escala, mismo encuadre)

Hojas en [`capturas/comparativas/`](capturas/comparativas/): antes a la izquierda, después a la derecha.

| Qué | Hoja |
|---|---|
| Cámara inicial de juego | [kimono-game](capturas/comparativas/kimono-game.jpg) · [detalle](capturas/comparativas/kimono-game-detalle.jpg) · [lacado](capturas/comparativas/lacado-game-detalle.jpg) |
| Retrato / primer plano | [kimono-portrait](capturas/comparativas/kimono-portrait.jpg) · [gris](capturas/comparativas/kimono-portrait-gris.jpg) · [lacado](capturas/comparativas/lacado-portrait.jpg) |
| Perfil, espalda, frente | [profile](capturas/comparativas/kimono-profile.jpg) · [back](capturas/comparativas/kimono-back.jpg) · [front](capturas/comparativas/kimono-front.jpg) |
| Pareja ronin + oni | [kimono-pareja](capturas/comparativas/kimono-pareja.jpg) · [lacado-pareja](capturas/comparativas/lacado-pareja.jpg) |
| Siluetas | [game](capturas/comparativas/kimono-silueta-game.jpg) · [profile](capturas/comparativas/kimono-silueta-profile.jpg) · [back](capturas/comparativas/kimono-silueta-back.jpg) |
| Movimiento | [carrera](capturas/comparativas/kimono-carrera-cerca.jpg) · [esquiva](capturas/comparativas/kimono-esquiva.jpg) · [recuperación](capturas/comparativas/kimono-recuperacion.jpg) |
| Golpe acertado | [f09](capturas/comparativas/kimono-golpe-f09.jpg) · [f12](capturas/comparativas/kimono-golpe-f12.jpg) · [f15](capturas/comparativas/kimono-golpe-f15.jpg) · [f21](capturas/comparativas/kimono-golpe-f21.jpg) |
| Golpe fallido | [f09](capturas/comparativas/kimono-fallo-f09.jpg) · [f12](capturas/comparativas/kimono-fallo-f12.jpg) · [f18](capturas/comparativas/kimono-fallo-f18.jpg) |
| Modos | [híbrido](capturas/comparativas/kimono-modo-hybrid-cerca.jpg) · [ASCII](capturas/comparativas/kimono-modo-ascii-cerca.jpg) · [ASCII de juego](capturas/comparativas/kimono-modo-ascii.jpg) |

### Qué se lee mejor en juego

- **Separación en grises**, medida con `tools/luma.py` en la vista de juego: luminancia media de la figura, con la silueta como máscara, frente a un anillo de fondo de 24 px.

  | Figura | Antes | Después |
  |---|---|---|
  | Ronin, kimono | 5,0 | **29,5** |
  | Ronin, lacado | 32,3 | **59,1** |
  | Oni común (con ronin kimono) | 21,1 | **27,6** |
  | Oni común (con ronin lacado) | 22,7 | **27,5** |

  El ronin con kimono por defecto apenas se separaba del camino en gris (5 niveles); ahora lo hace con claridad. El oni gana algo de contraste aunque deja de ser rojo saturado.
- La bufanda y el kimono se leen como tela oscura teñida y no como plástico claro: desaparece el halo ancho que aplanaba la figura.
- El bermellón del obi es el único acento cálido del ronin y marca la cintura desde la cámara de juego. Las caídas de tela añaden movimiento secundario al correr y esquivar.
- La silueta del oni pierde la simetría: muñón y cuerno largo, hombro izquierdo cargado, cabeza baja.

### Golpe acertado y fallido (registro por paso fijo de 1/60 s)

| | Antes | Después |
|---|---|---|
| Acierto (oni a 1,9 m) | daño, destello 0,9 y pausa 0,055 s en el paso 11 (`attackT` 0,183) | **idéntico** |
| Fallo (oni a 7 m) | sin daño, sin destello, sin pausa | **idéntico** |

Durante la medición apareció una pausa de impacto de 0,055 s en el fallo. No era del juego: la batería no vaciaba la lista de enemigos entre escenas y el corte alcanzaba al oni de la prueba anterior, invisible a 3 m. El rastreo apuntó a `player.ts` como origen de la pausa, con dos enemigos en la lista. Está corregido en `dev-capture.ts` (`enemies.length = 0`) y las dos baterías se repitieron.

### Rendimiento

Chrome sin ventana, GPU Apple M5 (ANGLE/Metal), 840 × 700, DPR 2, calidad alta, vista de juego con ronin y oni. Tres tandas de 20 s alternando base y piloto. Los valores sirven solo para comparar: el Chrome sin ventana no es el navegador del jugador.

| | Base (mediana de 3) | Piloto (mediana de 3) | Diferencia |
|---|---|---|---|
| Fotograma, mediana | 19,6 ms | 19,1 ms | dentro del ruido |
| Fotograma, p95 | 20,6 ms | 20,2 ms | dentro del límite de +5 % |
| CPU por fotograma, mediana | 19,3 ms | 18,9 ms | dentro del ruido |
| Llamadas de dibujo | 739 | 739 | 0 |
| Triángulos | 3,63–3,76 M | 3,63 M | la escena varía entre tandas; lo añadido es del orden de cientos |
| Programas de sombreado | 128 | 131 | +3 (variantes `INK_CLOTH`) |
| Geometrías | 563 | 569 | +6 (ala, nudo, caídas) |
| Texturas | 59 | 56 | sin texturas nuevas |

Los informes completos están en `capturas/perf/*.json`.

### Pruebas

- `npm run typecheck`: sin errores antes de empezar y sin errores al final.
- `npm run build`: correcto, con el mismo aviso de tamaño de bloque que ya existía. En `dist/` no aparece nada de `dev-capture`, `__capture`, `unsilhouette` ni la semilla.
- Combate: registro de acierto y fallo idéntico antes y después (ver arriba).
- ASCII e híbrido: glifos y clasificación por alfa intactos (hojas `modo-*`). El acabado tinta solo actúa en modo de detalle.

## Verificado y pendiente

**Verificado** con capturas o datos: grosor e irregularidad del ala, nudo descentrado y caídas que se separan al correr, sombras índigo y luz mineral con el tinte del jugador, separación en grises del ronin y del oni, cuernos desiguales y hombro protegido, combate sin cambios, coste dentro del límite, typecheck y build.

**Pendiente o no verificado**:

- **Aire entre codos y torso**: no se ha modificado. La pose de brazos vive en `rig.ts` y en las poses de arma, que forman parte del combate en curso.
- **Contacto de manos y pies con el suelo y el arma**, y **8 orientaciones**: no medidos.
- **Hombros caídos**: no se ha tocado el esqueleto ni las proporciones.
- **Plano interior en el Kuro** (`kuroCastle.enter()`): no capturado. Tampoco lluvia ni bosque.
- **Sección 03**: mapas por material (rugosidad, normal) para la tela del ronin; solo hay color y sombreado.
- **Prueba de silueta de la sección 06 con otra persona**: no hecha.
- **Estabilidad ×10** y calidades media y baja: no medidas.
- **Jerarquía de efectos visuales**: no se ha cambiado.
- **Alcance del oni**: el hombro protegido afecta a todos los oni que no son pesados, colosales ni de neón, y los cuernos desiguales a todas las cabezas de cuerno simple, no solo al oni común. Hay que revisarlo en la entrega C.
- **Cambio de color predeterminado**: el índigo es nuevo predeterminado solo para partidas sin apariencia guardada.
- **Golpe fallido**: el oni queda a 7 m, fuera del encuadre de pareja; la hoja muestra el corte en vacío.
- **Tamaño de las capturas**: unos 530 MB de PNG en `capturas/antes|despues`. Conviene no confirmarlos y guardar solo `comparativas/` (33 MB) y los JSON.
- **Entregas C y D**: resto del reparto, sin empezar.

## Archivos

| Archivo | Cambio |
|---|---|
| `src/dev-hooks.ts` | nuevo, solo desarrollo: ganchos de paso fijo y semilla |
| `src/dev-capture.ts` | nuevo, solo desarrollo: banco `__ronin.cap` |
| `src/ronin-art.ts` | nuevo: kasa, nudo y caídas, interruptor del acabado tinta |
| `src/main.ts` | +5 líneas, todas tras `import.meta.env.DEV` salvo el import de `dev-hooks` |
| `src/manga-art.ts` | acabado `INK_CLOTH` y uniforme `inkClothFX` |
| `src/outfit.ts` | +5 líneas: enganche de `ronin-art` |
| `src/look.ts` | tinte «índigo» añadido al final; predeterminado del ronin |
| `src/oni-costume.ts` | cuernos, hombro, masa superior, hierro y hueso |
| `src/enemies.ts` | piel de arcilla del oni común |
| `vite.config.ts` | sumidero de capturas solo en `serve` |
| `tools/capture.mjs`, `tools/capture-suite.sh`, `tools/compare.sh`, `tools/luma.py` | nuevos: banco de captura y medida |

No se ha añadido ningún recurso externo. Toda la geometría y el color se generan en código.
