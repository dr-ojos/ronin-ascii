# Jefes de eventos · rediseño de arte, armas, movimiento y efectos

Alcance: los siete jefes colosales de los eventos (`KINDS` con `look.colossal` y `look.crown` en
`src/enemies.ts`): Gashadokuro (eclipse), Susanoo (tempestad), Amaterasu ceniza (forja/solar),
Tsukuyomi (hielo), Orochi (veneno), Bishamonten (oro) y Kurogane (vacío).

Objetivo pedido: un acabado profesional, del nivel de los ARPG oscuros actuales, con diseños
propios (sin recursos ni diseños de otros juegos); armas menos desproporcionadas; movimientos más
fluidos; efectos más cuidados. Daño, alcance, ventanas de impacto, colisiones, duraciones y
controles no cambian.

## Dirección de arte

| Antes | Después |
|---|---|
| Cuerpos pastel de plástico (piel = color de la máscara ×0.92, hakama = tinte ×1.8) | Paleta propia por jefe: piel carbonizada, hierro ennegrecido, metal envejecido, tela pesada, hueso |
| Halos de toro finos y rombos brillantes flotando | Coronas esculpidas en el cráneo, una silueta distinta por jefe |
| Armas de «palo luminoso», muy grandes | Armas forjadas (acero oscuro, cuero, virolas, guarda maciza) con una sola línea de luz y 20–30 % menores |
| Estandartes planos | Capa pesada (+20 % ancho, +12 % largo) en tela del jefe, con su simulación de tela |
| Aura de luz 4.8 que lavaba el cuerpo | Aura 3.4: el cuerpo conserva su valor oscuro; los destellos de cambio de fase siguen igual |
| Tambores que temblaban (`sin(t·18)`) en cada golpe | Insignias de espalda sobre un muelle amortiguado: siguen los giros, retroceden una vez y se asientan |

### Firma de cada jefe

- **Gashadokuro (eclipse)**: sol negro de hierro con corona de púas de hueso y medialuna roja,
  cuernos de hueso, costillar de hueso sobre la coraza y espina de púas en la espalda. Venas rojas.
- **Susanoo (tempestad)**: cuernos de hierro bifurcados con puntas de luz, cresta de rayo, crin de
  hojas; arco de tambores de guerra laqueados con aros y clavos de hierro y un tomoe de luz. Venas cian.
- **Amaterasu ceniza (forja)**: corona de chimeneas de horno encendidas, cuernos de bronce, núcleo
  fundido en la frente, dos chimeneas tras los hombros; kanabō de hierro con grietas de brasa.
- **Tsukuyomi (hielo)**: diadema y abanico de hielo macizo (material físico brillante), banda de
  plata; báculo con cristal sujeto por garras de hielo.
- **Orochi (veneno)**: cuatro cuellos de serpiente con escamas, aletas y ojos encendidos que salen de
  la espalda; cuernos de dragón y cresta de aletas.
- **Bishamonten (oro)**: kuwagata dorados altos, maedate de llama, mandorla de llama (kaen kōhai)
  tras los hombros; escudo octogonal dorado con cara laqueada, tachones y gema.
- **Kurogane (vacío)**: cuernos de obsidiana, arco de esquirlas sobre la corona y anillo de esquirlas
  flotantes con un hilo de luz; espada con doble línea de neón.

### Materiales y sombreado

- `src/boss-art.ts` (nuevo): paletas y geometría de coronas, torso y espalda, todo generado en código.
- `src/oni-costume.ts`: un kit de materiales por jefe (armadura, metal, hueso, tela, cuero,
  láminas, máscara, hielo) con los mapas procedurales existentes y `weather()`; sustituye a los
  materiales compartidos solo cuando `look.colossal`. El resto de oni no cambia.
- `src/manga-art.ts`:
  - `BodyPaint.glow` pinta la piel del titán carbonizada y partida por venas de su luz
    (`#ifdef TITAN`, clave de caché `|titan`).
  - `userData.titanSurface` adelgaza el contorno «hero sunset» y lo tiñe del color del material, y
    devuelve el brillo cálido al color propio (`#ifdef TITAN_SURF`, clave `|titan-surf`). Sin él, el
    contorno ancho y el brillo blanco convertían todo material oscuro en gris plata.
  - Las claves existentes no cambian; solo se añaden sufijos cuando el material lo pide.
  No se usa canal alfa nuevo en superficies opacas.

## Armas (solo tamaño visual; el alcance de juego no cambia)

| Arma | Antes (escala) | Después |
|---|---|---|
| Odachi (eclipse, vacío) | 2.05 × 2.05 × 2.25 | 1.62 × 1.62 × 1.75 |
| Kanabō (forja) | 2.1 × 1.65 × 2.1 | 1.52 × 1.24 × 1.52 |
| Yari (Orochi, Bishamonten) | 1.55 × 1.38 × 1.55 | 1.22 × 1.0 × 1.22 |
| Báculo (hielo) | 1.45 | 1.18 |
| Guadaña (tempestad) | 1.5 × 1.55 × 1.5 | 1.12 × 1.1 × 1.12 |
| Escudo (Bishamonten) | radio 0.38 | radio 0.33 |

La llama de partículas de la odachi se limita ahora a la hoja real (antes sobresalía de la punta).

## Movimiento (solo colosales)

- El cuerpo visual sigue los giros del jefe con un retardo más pesado fuera del ataque
  (decaimiento 12 → 7 por segundo; en ataque sigue en 24, para que el golpe coincida con su zona).
- La entrada al golpe se mezcla en 0.22 s con *smootherstep* (antes 0.14 s, *smoothstep*): sin
  tirón al empezar ni al llegar a la pose.
- Insignias de espalda (tambores, serpientes, esquirlas) sobre un muelle amortiguado.
- Los tiempos de la IA, el giro del jefe y las ventanas de daño no cambian.

## Insignias flotantes en partículas ASCII

Todo lo que flota detrás de las cabezas deja de ser sólido y pasa a ser una nube semitransparente de
caracteres ASCII (`#*+=%@&$o0x:;-~^`) muestreada sobre la forma:
- el sol negro del eclipse;
- el arco de tambores (tempestad, forja);
- la mandorla de llama (Bishamonten);
- el abanico de hielo (Tsukuyomi);
- el arco y el anillo de esquirlas (Kurogane).

Cada carácter cambia de letra y parpadea. Dos tercios se quedan sobre el contorno, para que la forma
se lea; un tercio se desprende hacia fuera como chispa y se apaga. El color es el de la pieza
original, lavado hacia la luz del jefe.

Detalles técnicos:
- Las piezas se marcan con `userData.glyphHalo` en `boss-art.ts`. `packed()` (`oni-costume.ts`) las
  convierte con `glyphHalo()` (`boss-fx.ts`) en lugar de fundirlas como malla.
- Es un `THREE.Points` por pieza con un atlas de glifos en canvas, en la capa de efectos de combate.
- Siguen la animación del grupo que las lleva: el muelle de las insignias, la cabeza.
- Los cuellos de Orochi y las chimeneas de la forja siguen sólidos: están unidos al cuerpo, no flotan.

## Capas

Antes, los cinco paneles de la capa se fundían por material al empaquetar el traje. Quedaban dos
láminas de 4 puntos de ancho estiradas sobre toda la espalda, que la simulación movía como dos tablas
y apenas se separaban de su pose (`drape` 7 / 2.5).

Ahora, en los colosales, la capa es una sola tela de 11 × 10 puntos (`rig.ts`):
- curvada sobre la espalda, más ancha hacia abajo, con pliegues hondos que se abren hacia el bajo y
  un bajo rasgado irregular;
- cae libre (`drape` 2.2 en reposo / 1.6 en movimiento, `drag` 1.5): se arrastra en los giros y se
  tiende hacia atrás en las cargas;
- `cloth.ts` gana dos opciones nuevas, apagadas por defecto, así que la túnica y las mangas del ronin
  no cambian:
  - `flutter`: una brisa que la mantiene viva en reposo;
  - `ceiling`: la tela nunca sube por encima de la línea de la que cuelga, para que no se dé la vuelta
    sobre la cabeza en una carga.

## Efectos

- `src/boss-fx.ts` (nuevo): estela de corte, una cinta en espacio de mundo barrida por el filo
  durante la liberación del amago y el golpe; caliente y casi blanca en el filo, se enfría al color
  del jefe y se desvanece. Mezcla aditiva, sin sombras, en la capa de efectos de combate.
- Llama del arma en los colosales: menos lenguas y más finas (tasa 1000 → 560, intensidad ×0.75).
  La estela lleva el golpe; la llama, la amenaza.
- Halos de toro luminosos de las armas sustituidos por virolas y guardas de metal.

## Medidas

Banco reproducible: rutinas de desarrollo en `src/dev-capture.ts`, fuera de producción.
- `cap.bosses(label)` toma siete vistas por jefe.
- `cap.bossAttack(label, kind)` toma fotogramas de un ataque.
- `cap.bossMotion(kind, s)` mide la fluidez.

Todo se lanza con `tools/capture.mjs`. «Antes» = árbol en `2a5f93e`; «después» = este cambio; mismo
equipo (Apple M5, Chrome sin ventana, calidad alta).

### Hojas antes / después

En `docs/arte/capturas/comparativas/jefe-<tipo>.jpg`: fila superior antes, inferior después; vistas
3/4, espalda, cabeza y cámara de juego. Las PNG en bruto (`jefes-antes/`, `jefes-despues/`) se
regeneran con el banco y no se versionan.

### Fluidez (`perf/jefe-mov-*.json`, 30 s de combate a 60 Hz fijos)

Aceleración angular del pecho (rad/s²) y aceleración / sacudida (*jerk*) de la mano del arma
(unidades del jefe / s², / s³); mediana / p95.

| Jefe | Pecho acel. | Pecho jerk p95 | Mano acel. | Mano jerk |
|---|---|---|---|---|
| Gashadokuro antes | 6.1 / 254 | 8 665 | 4.5 / 168 | 120 / 10 329 |
| Gashadokuro después | **1.4 / 129** | **5 636** | **0.7 / 81** | **14 / 6 091** |

Gashadokuro luchó de forma continua en ambas pasadas: el después reduce a la mitad los picos de
aceleración y en un 40 % la sacudida. Amaterasu y Susanoo apenas entraron en combate durante la
medición, en ninguna de las dos versiones (valores 10–100 veces menores): sus cifras, en `perf/`, no
son concluyentes. Como la IA usa azar, cada pasada es un combate distinto.

### Rendimiento (`perf/jefe-*-antes|despues.json`, 12 s, calidad alta)

| Escena | Fotograma mediana / p95 (ms) | Draw calls mediana | Triángulos | Programas |
|---|---|---|---|---|
| Amaterasu antes | 18.8 / 19.9 | 755 | 3.83 M | 140 |
| Amaterasu después | 19.1 / 20.4 | 750 | 3.83 M | 138 |
| Kurogane antes | 19.2 / 20.7 | 692 | 3.83 M | 140 |
| Kurogane después | 18.4 / 19.0 | 655 | 3.69 M | 139 |

Coste neutro: las diferencias de tiempo están dentro del ruido; las insignias en glifos ahorran
draw calls frente a la geometría sólida.

## Verificado

- `tsc --noEmit` limpio en el árbol real y en la copia piloto; `vite build` limpio. Las rutinas del
  banco no aparecen en el paquete de producción.
- Datos de combate sin tocar: en `enemies.ts` y `enemy-ai.ts` solo cambia la intensidad de reposo
  del aura (4.8 → 3.4). Daño, alcance, `windup`, movimientos, colisiones y controles, idénticos. El
  tamaño visual del arma no interviene en el juego.
- Los oni que no son colosales usan los mismos materiales, geometría, animación y claves de shader
  que antes: todo lo nuevo depende de `look.colossal` / `bossPalette()`.
- Claves de caché de shader: solo se añaden sufijos (`|titan`, `|titan-surf`) en los materiales que
  los piden.

## Pendiente / no verificado

- Fluidez medida de forma concluyente solo en un jefe (Gashadokuro); sería mejor repetir con más
  jefes y combates más largos.
- Revisión en los modos ASCII e híbrido: las capturas son del modo 3D. Las insignias de glifos van
  en la capa de efectos de combate, como la llama del arma.
- Revisión en juego real por una persona: sensación del peso, legibilidad de las chispas a la
  distancia de la cámara de juego.

## Procedencia

Todo el arte nuevo (geometría, paletas, atlas de glifos, sombreado) se genera en código en este
repositorio. No se añade ningún recurso externo.


## Armadura de placas de los héroes en los titanes y octavo jefe

### Placas sobre el esqueleto (como Igris)
- Los ocho colosales visten la armadura de placas de `warden.glb`, la misma que Igris. Se ajusta a su propio
  esqueleto con el retarget de `hero-skin.ts` (`bindSkeleton`, extraído de `heroSkin` sin cambiar a los héroes):
  cada miembro gira y se estira sobre su hueso y conserva su sección (ancho 1.1; 1.17 el monarca).
- `titanSkin` recorta el yelmo (la cabeza tallada y la corona ocupan su lugar) y los guanteletes (se ven las garras).
- Sombreado propio (`paintTitan`): base casi negra de la paleta del jefe, filos gastados en su metal, malla y correas
  en su cuero, mapas PBR de Poly Haven (normal, desgaste y oquedades) y venas finas de su luz, quemadas alrededor.
  Las venas laten con la fase, el amago y el golpe (`pulse`).
- Las placas rígidas del traje (dō, hombreras de láminas, faldones, faja) desaparecen cuando el jefe lleva la
  armadura; coronas, insignias, cadena, capa y armas se conservan. El cuerpo de captura bajo las placas se descarta
  en el sombreado (`TITAN_PLATE`), salvo cuello y manos, para que no asome en las articulaciones.

### Cabezas en proporción
- Los titanes con placas llevan la cabeza a un 80 % y sin el ensanchado 1.18 × 1.07 × 1.15: unas dos tercios de su
  anchura anterior, en proporción con los hombros acorazados.

### Azrakh, Monarca de la Llama Violeta (`monarcaAbismo`, evento `abismo`, tecla de desarrollo `-`)
- Cabeza descubierta: rostro negro con ojos y garganta encendidos en un rugido, cuernos negros en media luna con el
  filo interior de luz y una melena de fuego violeta en tres tonos (violeta, lila y núcleo rosa pálido), con lenguas
  vivas de partículas encima.
- Músculo de luz (`TITAN_LUMEN`): pectorales, vientre, bíceps y muslos arden en lila y se oscurecen a violeta en los
  surcos entre músculos.
- Hombreras de cuchillas negras en abanico, como alas rasgadas, con una línea de luz; cuchillas en los antebrazos.
- Gran hacha: asta negra con anillos de luz, cubo forjado con púa, hoja en media luna de fuego violeta con corazón
  oscuro y grietas, espolón trasero. Usa las animaciones y golpes de la guadaña (enganche, cortes en arco, temblor).
