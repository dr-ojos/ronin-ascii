# Dirección de arte de personajes · Entregas A y B (piloto)

12–13 de diciembre de 2026 · rama `combate-peso-impacto` (trabajo de combate sin confirmar, preservado e intacto)

Plan: [PLAN-ARTE-PERSONAJES-CLAUDE.md](../PLAN-ARTE-PERSONAJES-CLAUDE.md)

## Entrega A · Banco de comparación reproducible

- `src/dev-hooks.ts` y `src/dev-capture.ts`: solo en desarrollo (`import.meta.env.DEV`, import dinámico desde `src/main.ts`; no entran en `vite build`). Añaden `__ronin.cap` con escena fija, tiempo congelado y avance por pasos fijos de 1/60 s, oni anclado, pase de silueta, capturas PNG y estadísticas por fotograma.
- `?seed=N` sustituye `Math.random` antes de construir el mundo: misma vegetación, mismas cintas, mismo reparto.
- `vite.config.ts`: un sumidero solo del servidor de desarrollo (`apply: 'serve'`) que guarda PNG e informes en `docs/arte/capturas/`.
- `tools/capture.mjs`: Chrome sin ventana con GPU (ANGLE/Metal), 840 × 700, DPR 2. El panel del navegador de la app queda en segundo plano y se estrangula a 2 fps; el Chrome sin ventana no.
- `tools/capture-suite.sh`, `tools/compare.sh`, `tools/luma.py`: batería por secciones, hojas antes/después y separación en grises medida con la silueta como máscara.

Encuadres del plan: jugador en (0, `surfaceY`, 4); vista de juego distancia 21, inclinación 0,92, giro 0; retrato 4,85 / 0,19 / −0,52; más frente, perfil, espalda, cenital y siluetas.

Captura: el WebGL compuesto sobre el fondo de la página, con la interfaz oculta (`hud: false`). Con `cap.scene({ hud: true })` sale la copia con la interfaz normal. Las dos baterías (antes/después) se tomaron con la misma semilla (`?seed=7`), el mismo equipo, la misma hora del día (`time = 40`) y con la misma resolución y DPR. Solo hay lluvia en la escena que la pide.

Las dos versiones se sirven desde **copias congeladas**, fuera del árbol de trabajo:

- **«antes»**: el árbol con el combate en curso y sin los cambios de arte, en el puerto 5180.
- **«después»**: `HEAD` más los cuatro archivos de esta ronda (`ronin-art.ts`, `oni-costume.ts`, `dev-capture.ts`, `capture-suite.sh`), en el puerto 5181.

Así, ningún cambio que se haga en el árbol de trabajo mientras dura una captura entra en las imágenes (ver «Trabajo ajeno en el árbol» más abajo).

Uso:

```bash
npm run dev          # puerto 5174
tools/capture-suite.sh "http://localhost:5174/?seed=7" despues kimono   # PARTS="vistas golpe" para secciones sueltas
tools/compare.sh antes despues                                          # hojas en capturas/comparativas/
python3 tools/luma.py <captura> <silueta> x y w h                       # separación en grises de la figura
```

Secciones de la batería:

- `vistas`: juego, cenital, retrato, frente, perfil, espalda y pareja, cada una también en gris.
- `siluetas`.
- `mov`: carrera, carrera de cerca, esquiva y recuperación.
- `modos`: híbrido y ASCII, de juego y de cerca.
- `golpe`: acierto a 1,9 m y fallo a 7 m, un fotograma cada 3 pasos. Escribe `kimono-registro.json` con daño, destello, pausa de impacto y tiempo de ataque por paso.
- `golpeancho`: el mismo acierto y fallo, con un plano abierto en diagonal donde el oni a 7 m queda dentro del encuadre. Escribe `kimono-registro-ancho.json`.
- `orient`: retrato en 8 orientaciones, cada 45°.
- `entornos`: lluvia, bosque (campamento en (−372, −318), sin sus enemigos) e interior del castillo Kuro.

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
- **Hombros caídos y aire entre codo y torso** (pasada de postura en `ronin-art.ts`, solo con la clase ronin): después del mezclador y antes de los rastros del arma, cada brazo hace tres cosas:
  1. La clavícula baja 0,13 rad (unos 18 mm en el hombro). Con el brazo casi estirado la bajada se reduce hasta que la mano sigue a su alcance.
  2. El codo gira 0,24 rad hacia fuera sobre la línea hombro–mano (30–50 mm).
  3. El codo y el brazo se resuelven midiendo, para que la mano vuelva a donde la puso la animación. Después se le devuelve su orientación.

  La mano, y con ella el arma, queda a 0,1 mm de su sitio en todas las poses medidas menos en las de brazo totalmente estirado al principio del corte, que llegan a 8–12 mm. Las rotaciones del mezclador no son unitarias (|q| entre 0,997 y 1,006) y además inclinan la cadena. La pasada las normaliza, así que el brazo queda rígido y la punta de un arma de 1 m se mueve 5–50 mm; en la mano izquierda, al correr, hasta 108 mm. El golpe no cambia: la lógica de combate usa la posición y el rumbo del jugador, no los huesos.

**Oni** (`src/oni-costume.ts`, `src/enemies.ts`):

- **Cuernos desiguales**: el derecho es más largo y va más hacia atrás; el izquierdo está roto en un muñón con tapa de hueso oscuro.
- **Hombro izquierdo protegido**: dos láminas en vez de una, más alto y más ancho.
- **Alcance**: los cuernos, el hombro y la masa superior solo se aplican al oni de maza común (`brute`). El bruto, el tambor y el resto vuelven a sus cuernos simétricos y su hombro de antes (comprobado en captura). Lo que sí comparten todos los oni es el color del hierro y del hueso.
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
| Golpe en plano abierto (oni en cuadro) | acierto [f09](capturas/comparativas/kimono-golpe-ancho-f09.jpg) · [f12](capturas/comparativas/kimono-golpe-ancho-f12.jpg) · fallo [f12](capturas/comparativas/kimono-fallo-ancho-f12.jpg) · [f18](capturas/comparativas/kimono-fallo-ancho-f18.jpg) |
| Modos | [híbrido](capturas/comparativas/kimono-modo-hybrid-cerca.jpg) · [ASCII](capturas/comparativas/kimono-modo-ascii-cerca.jpg) · [ASCII de juego](capturas/comparativas/kimono-modo-ascii.jpg) |
| 8 orientaciones (arriba antes, abajo después) | [kimono-orientaciones](capturas/comparativas/kimono-orientaciones.jpg) |
| Lluvia, bosque, castillo Kuro | [kimono-entornos-cerca](capturas/comparativas/kimono-entornos-cerca.jpg) · [lluvia](capturas/comparativas/kimono-lluvia-game.jpg) · [bosque](capturas/comparativas/kimono-bosque-game.jpg) · [Kuro](capturas/comparativas/kimono-kuro-game.jpg) |

### Qué se lee mejor en juego

- **Separación en grises**, medida con `tools/luma.py` en la vista de juego: luminancia media de la figura, con la silueta como máscara, frente a un anillo de fondo de 24 px.

  | Figura | Antes | Después |
  |---|---|---|
  | Ronin, kimono | 5,0 | **29,4** |
  | Ronin, lacado | 32,3 | **58,3** |
  | Oni común (con ronin kimono) | 21,1 | **25,4** |
  | Oni común (con ronin lacado) | 22,7 | **27,9** |

  Medido sobre las capturas de las copias congeladas; la primera ronda daba 29,5 / 59,1 / 27,6 / 27,5.

  El ronin con kimono por defecto apenas se separaba del camino en gris (5 niveles); ahora lo hace con claridad. El oni gana algo de contraste aunque deja de ser rojo saturado.
- La bufanda y el kimono se leen como tela oscura teñida y no como plástico claro: desaparece el halo ancho que aplanaba la figura.
- El bermellón del obi es el único acento cálido del ronin y marca la cintura desde la cámara de juego. Las caídas de tela añaden movimiento secundario al correr y esquivar.
- La silueta del oni pierde la simetría: muñón y cuerno largo, hombro izquierdo cargado, cabeza baja.
- En las 8 orientaciones la bufanda se lee oscura también de espaldas; antes se volvía gris. En lluvia, bosque y el interior del Kuro, el índigo se separa del fondo en los tres.

### Golpe acertado y fallido (registro por paso fijo de 1/60 s)

| | Antes | Después |
|---|---|---|
| Acierto (oni a 1,9 m) | daño, destello 0,9 y pausa 0,055 s en el paso 11 (`attackT` 0,183) | **idéntico** |
| Fallo (oni a 7 m) | sin daño, sin destello, sin pausa | **idéntico** |
| Plano abierto, acierto y fallo | registro de 30 pasos cada uno | **idéntico byte a byte** (`kimono-registro-ancho.json`) |

Durante la medición apareció una pausa de impacto de 0,055 s en el fallo. No era del juego: la batería no vaciaba la lista de enemigos entre escenas y el corte alcanzaba al oni de la prueba anterior, invisible a 3 m. El rastreo apuntó a `player.ts` como origen de la pausa, con dos enemigos en la lista. Está corregido en `dev-capture.ts` (`enemies.length = 0`) y las dos baterías se repitieron.

### Rendimiento

Chrome sin ventana, GPU Apple M5 (ANGLE/Metal), 840 × 700, vista de juego con ronin y oni, copias congeladas. Tres tandas de 20 s alternando «antes» y «después» por calidad. Los valores sirven solo para comparar: el Chrome sin ventana no es el navegador del jugador.

En esta ronda el fotograma ronda los 16,7 ms. El Chrome sin ventana va limitado a 60 Hz, así que las diferencias de fotograma son sobre todo fotogramas que pierden el refresco. El coste propio de la pasada de postura se midió aparte, ejecutándola 2000 veces sobre una pose fija:

- primera versión: 0,21 ms por fotograma;
- versión final: **0,035 ms**. Durante la resolución solo actualiza los cuatro huesos del brazo; dedos, arma y mangas se actualizan una vez al final.

La precisión de la mano no cambia, salvo en un fotograma de brazo estirado (8 → 11 mm).

| Calidad (DPR) | Fotograma mediana, antes → después | p95, antes → después | Llamadas de dibujo |
|---|---|---|---|
| alta (2) | 17,6 → 17,9 ms | 18,1 → 18,6 ms | 727 → 739 |
| media (1,5) | 17,0 → 17,3 ms | 17,6 → 18,0 ms | 723 → 735 |
| baja (1), primera versión de la postura | 16,8 → 17,9 ms | 17,4 → 19,1 ms | 720 → 732 |
| **baja (1), versión final** | 17,0 → **16,8 ms** | 17,6 → **17,2 ms** | 720–730 → 732 |

- Las tablas de alta y media son de la primera versión de la postura. El p95 sube un 2,3–2,8 %, dentro del límite de +5 %.
- En baja, la primera versión perdía refresco en 2 de 3 tandas (+10 % en p95). Repetida con la versión final, queda igual o por debajo del «antes».
- **Llamadas de dibujo: +12**, unas seis mallas nuevas (ala, nudo, caídas y piezas del oni) en el pase de color y en el de sombras. La primera ronda daba 739 = 739 porque el «antes» varía entre 727 y 739 según la tanda; en media y baja la diferencia es estable.
- Además: programas de sombreado +3 en alta (variantes `INK_CLOTH`) y +5 en media y baja, geometrías +6, ninguna textura nueva.
- La primera ronda, solo en calidad alta, daba un fotograma de 19,6 → 19,1 ms (mediana) y 20,6 → 20,2 ms (p95).

Los informes completos están en `capturas/perf/*.json` (`antes|despues-<calidad>-<n>`, `-baja-opt-<n>` para la versión final).

### Estabilidad

Diez cargas en frío de la copia «después», cada una con la misma secuencia: escena, 60 pasos corriendo, esquiva, 40 pasos y corte a 1,9 m.

- Las 10 dan el mismo resumen del registro de golpe (hash 908375705) con el primer impacto en el paso 11.
- Memoria del montón entre 337 y 385 MB, sin tendencia al alza.
- Ningún error de página.

Con la postura final se repitieron 3 cargas: mismo hash.

### Pruebas

- `npm run typecheck` y `npm run build`, sobre la copia congelada (`HEAD` + los archivos de esta ronda): sin errores, con el mismo aviso de tamaño de bloque que ya existía. En `dist/` no aparece nada de `dev-capture`, `__capture`, `unsilhouette`, `postureFX.err` ni el sumidero de capturas.
- Combate: registro de acierto y fallo idéntico antes y después, también en el plano abierto.
- ASCII e híbrido: glifos y clasificación por alfa intactos (hojas `modo-*`). El acabado tinta solo actúa en modo de detalle.

### Trabajo ajeno en el árbol

Mientras corrían las baterías, sobre las 00:28–00:37 del 13 de diciembre, aparecieron en el árbol de trabajo cambios que no son de esta entrega:

- **Archivos modificados**: `player.ts`, `camera.ts`, `main.ts`, `katana-fx.ts`, `nature.ts`, `structures.ts`, `villagers`, armas legendarias, tienda, entre otros.
- **Archivos nuevos**: `legendary*.ts`, `villager*.ts`, `skeleton-*.ts`, `equipment-ui.ts`…

No se han tocado ni confirmado. Las capturas del «después» tomadas a partir de esa hora se repitieron desde la copia congelada, y la estabilidad y el rendimiento se midieron también ahí.

Con esos cambios, `npm run typecheck` en el árbol de trabajo falla en `src/villagers.ts(173)`: `Property 'portrait' does not exist on type 'Resident'`. El error es de ese trabajo, no de esta entrega.

## Verificado y pendiente

**Verificado** con capturas o datos:

- Ronin: grosor e irregularidad del ala, nudo descentrado y caídas que se separan al correr, sombras índigo y luz mineral con el tinte del jugador.
- Postura: hombros caídos y codos separados del torso con la mano en su sitio.
- Separación en grises del ronin y del oni, en 8 orientaciones y en lluvia, bosque y el interior del Kuro.
- Oni: cuernos desiguales y hombro protegido, solo en el oni común.
- Combate sin cambios, también en el plano abierto. Estabilidad ×10.
- Coste en alta, media y baja; typecheck y build.

**Pendiente o no verificado**:

- **Contacto de manos y pies**: ni con el suelo ni con el arma, no medido. La pasada de postura no toca piernas ni pies.
- **Mano con el brazo totalmente estirado**: al principio del corte la mano llega a desviarse 8–12 mm, porque bajar el hombro la dejaría fuera de alcance y la bajada se reduce pero no del todo.
- **Sección 03**: mapas por material (rugosidad, normal) para la tela del ronin; solo hay color y sombreado.
- **Prueba de silueta de la sección 06 con otra persona**: no hecha.
- **Jerarquía de efectos visuales**: no se ha cambiado.
- **Hierro y hueso del oni**: el color nuevo lo comparten todos los oni, no solo el común. Hay que revisarlo en la entrega C.
- **Cambio de color predeterminado**: el índigo es nuevo predeterminado solo para partidas sin apariencia guardada.
- **Entregas C y D**: resto del reparto, sin empezar.

## Archivos

| Archivo | Cambio |
|---|---|
| `src/dev-hooks.ts` | nuevo, solo desarrollo: ganchos de paso fijo y semilla |
| `src/dev-capture.ts` | nuevo, solo desarrollo: banco `__ronin.cap` (secciones, entornos, orientaciones, plano abierto, acceso a la postura) |
| `src/ronin-art.ts` | nuevo: kasa, nudo y caídas, interruptor del acabado tinta, pasada de postura de los brazos |
| `src/main.ts` | +5 líneas, todas tras `import.meta.env.DEV` salvo el import de `dev-hooks` |
| `src/manga-art.ts` | acabado `INK_CLOTH` y uniforme `inkClothFX` |
| `src/outfit.ts` | +5 líneas: enganche de `ronin-art` |
| `src/look.ts` | tinte «índigo» añadido al final; predeterminado del ronin |
| `src/oni-costume.ts` | cuernos, hombro y masa superior (solo el oni común); hierro y hueso |
| `src/enemies.ts` | piel de arcilla del oni común |
| `vite.config.ts` | sumidero de capturas solo en `serve` |
| `tools/capture.mjs`, `tools/capture-suite.sh`, `tools/compare.sh`, `tools/luma.py` | nuevos: banco de captura y medida |

No se ha añadido ningún recurso externo. Toda la geometría y el color se generan en código.
