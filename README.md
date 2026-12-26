# Ronin ASCII

Ronin ASCII es un mundo abierto de fantasía épica. Explora ruinas y mazmorras, descubre cofres ocultos y enfréntate a goblins, onis y monstruos en 3D o en modo mixto. En el modo mixto, los personajes, el combate, los edificios, los árboles y el pasto se dibujan con caracteres ASCII. El terreno, los caminos, el agua y el cielo conservan su acabado 3D.

Cada región y cada pueblo tienen su propia identidad visual. La estética samurái pertenece a personajes y lugares concretos. Los goblins de las guaridas llevan pieles, cuero remendado y amuletos de hueso.

**Jugar:** https://dr-ojos.github.io/ronin-ascii/

Hecho con [three.js](https://threejs.org), TypeScript y [Vite](https://vite.dev).

## Comandos

```bash
npm install        # la primera vez
npm run dev        # servidor de desarrollo con recarga instantánea (http://localhost:5173)
npm run typecheck  # comprobar tipos sin compilar
npm run build      # comprobar tipos + versión final en dist/
npm run preview    # servir dist/ para probarla
```

Con el servidor de desarrollo activo, abre el [bestiario de las guaridas](http://localhost:5173/tools/preview/guaridas.html) para inspeccionar las criaturas y sus animaciones.

## Estructura

- `index.html`: página, HUD y estilos.
- `src/main.ts`: punto de entrada y bucle de frames.
- `src/`: un módulo por responsabilidad (`ascii.ts` efecto ASCII, `world.ts` escenario,
  `player.ts` movimiento y ataques, `enemy-ai.ts` enemigos, `encounters.ts` guaridas, patrullas y emboscadas, `loot.ts` cofres y botín, `upgrades.ts` mejoras, `special.ts` carga y técnicas especiales, `score.ts` puntos y mon, `hud.ts` interfaz...).
- Tienda y aspecto: `shop.ts` la tienda de Masa dentro del santuario del inicio (se entra por la puerta; el tejado se oculta),
  `shop-view.ts` + `shop.css` + `shop-icons.ts` su pantalla (pestañas por grupo, filtros, ficha y cuenta),
  `weapons.ts` armas (cada una con su color, halo, estela y chispas en `katana-fx.ts`), `armor.ts` armaduras (`outfit.ts` las viste: peto, hombreras, casco y auras), `menu.ts` menús, `custom.ts` + `look.ts` personalizar al ronin (se guarda en el navegador).
  `state.ts` guarda el estado compartido y `types.ts` los tipos comunes.
- `src/samurai.ts` y `src/rig.ts`: personajes (procedural y con esqueleto de mocap); `nature.ts`: paisaje (los cerezos y los cedros crecen con el algoritmo de ramas de [EZ-Tree](https://github.com/dgreenheck/ez-tree) en `ez-tree.ts`; `?arboles-a-mano` en la URL vuelve a los de antes, y `tools/preview/trees.html` los compara); `audio.ts`: sonido.
- Mundo abierto (~1,4 km de lado, cerrado por montañas):
  - `map.ts`: el plano (lugares, caminos, lago, río y puentes, biomas del bosque, máscaras de hierba).
  - `terrain.ts`: relieve (colinas, explanadas bajo cada lugar, cuenca del lago, montañas del borde).
  - `structures.ts`: aldea, castillo, pagoda, senda de los mil torii, campamento, cementerio, puentes y farolillos.
  - `landmarks.ts`: guaridas (hoguera, tiendas, estandartes) y rincones de las tierras salvajes
    (hokoras, jizos, torii caídos, árboles sagrados, círculos de piedra, ruinas, campos de batalla).
  - `water.ts`: el río se puede vadear (te hundes hasta las rodillas y vas más lento) y el agua hace
    ondas allí donde la tocan pies, esquivas, tajos u onis que caen.
  - `chunks.ts`: el bosque se genera por zonas al acercarse y se descarta al alejarse (con semilla fija).
  - `lights.ts`: unas pocas luces reales se reparten cada frame entre los farolillos más cercanos.
  - `physics.ts`: colisiones en una rejilla espacial; `minimap.ts`: minimapa y mapa del mundo en ASCII.

## Controles

WASD moverse · SHIFT correr · ESPACIO saltar · clic / K combo · L golpe fuerte · clic derecho / V esquivar · E o tajo abrir cofre · E hablar con Masa o un maestro · I abrir el inventario · Q cambiar de arma · P usar técnica cargada · O cambiar de técnica · X beber poción · Z concentrar / liberar Ki · N mapa del mundo ·
C paleta · T alternar entre 3D y Mixto · G letras del ronin (sobre su superficie o en rejilla) · F modo foto · M sonido · + / - densidad de caracteres.

Pulsa **I** o haz clic en **Inventario** para equipar armas, armaduras y técnicas que hayas conseguido en la partida. También puedes consultar las mejoras pasivas de los cofres. El combate se pausa mientras el inventario está abierto. Pulsa **I** o **Esc** para volver.

- `public/`: modelos 3D y sonidos, copiados tal cual a `dist/`.

## Pociones y Ki

- **Pociones de curación (X):** empiezas cada partida con 3 (máximo 5). Cada una cura el 40 % de tu vida máxima: parte al instante y el resto en un segundo y medio. Los cofres dan más (1 los de jefe o guardián y los escondidos, 2 los tesoros de jefe y a veces 1 los de guarida).
- **Ki (Z):** la barra azul bajo la vida se llena al golpear onis (el doble con un crítico) y al recibir golpes. También puedes **mantener Z** quieto para concentrarlo (5 s de vacío a lleno). Con la barra llena, pulsa Z (o suéltala si la estabas concentrando) para **liberar el Ki**. Una onda empuja a los onis cercanos y un aura dorada te rodea mientras **tu daño se triplica durante 6 segundos**.

## Fusión de elementos raros

Cada elemento raro se funde con el arma equipada en la pestaña **Fusión** de la forja (Masa o la Fragua del Alba) y lleva un atributo al máximo para siempre, sin importar el temple ni los refinamientos:

| Elemento | Atributo |
| --- | --- |
| Corazón de meteorito | daño ×20 (o el tope propio del arma, si es mayor) |
| Pluma de tengu | velocidad: golpes un 40 % más cortos que los de serie (mínimo 0,42) |
| Escama de dragón | alcance: +1,6 m |

Los sueltan los grandes jefes (30 %), los subjefes (5 %), los tesoros de jefe y guardián (12 %) y los demás cofres (3 %). Se gasta uno por fusión. Código: `rare-elements.ts` (datos y probabilidades) y `fusion.ts`.

### Técnicas de fusión

En **Herrería → Técnicas**, con Masa o en la Fragua del Alba, elige una receta y confirma con **E**. Gastas una unidad de cada ingrediente al aprender la técnica. La conservas con esa clase. Puedes equiparla en **Inventario → Técnicas** o alternar las aprendidas con **Mayús + O** y **Mayús + P**.

| Técnica | Materiales | Efecto |
| --- | --- | --- |
| Fénix de Ceniza | Corazón de meteorito y pluma de tengu | Recorre 18 m, regresa y estalla en el punto de partida. |
| Fauces del Volcán | Corazón de meteorito y escama de dragón | Cinco erupciones buscan al enemigo más cercano. La última alcanza 6 m. |
| Corona de la Tempestad | Pluma de tengu y escama de dragón | Seis descargas en 5 s sobre hasta seis enemigos a tu alrededor. |
| Sol Negro | Los tres materiales | Atrae enemigos en 9 m durante 5 s y remata con una supernova. |

Para las cinco fusiones de templo debes conocer la técnica original. La herrería indica qué maestro te la enseña y cuánto jade cuesta. Al confirmar, conservas la técnica original y gastas una unidad de cada material indicado.

| Fusión | Técnica del templo | Materiales raros | Efecto |
| --- | --- | --- | --- |
| Siega del Firmamento | Guadañas del Céfiro | Pluma y meteorito | Ocho barridos atraen a los enemigos y el noveno los expulsa. |
| Dragones Gemelos | Aliento del Dragón | Escama y meteorito | Doce llamaradas dirigibles de fuego azul y dorado seguidas de una explosión. |
| Marea del Leviatán | Géiseres de Nácar | Escama y pluma | Seis surtidores recuperan hasta 36 de vida. Una ola remata la última erupción. |
| Juicio de los Cielos | Cadena del Trueno | Los tres materiales | Cinco cadenas de hasta ocho objetivos. El último rayo recorre el camino de vuelta. |
| Catedral de Hielo | Prisión de Escarcha | Los tres materiales | Seis pulsos de atracción y un derrumbe de 11 m al sexto segundo. |

[Créditos de los efectos](public/textures/techniques/CREDITS.md)

## Golpes de cada arma

**K** encadena tres golpes y **L** lanza el golpe fuerte propio del arma, que no se repite en el combo.

| Arma | K1 | K2 | K3 | L |
| --- | --- | --- | --- | --- |
| Katana | kesa-giri, en diagonal desde el hombro derecho | kiriage, tajo ascendente | giro completo | iai: embestida y desenvaine horizontal, con chiburi al final |
| Hojas dobles | uno-dos desde arriba | uno-dos ascendente | cruce en X que se abre | torbellino: salto con dos giros en el aire y caída clavando ambas hojas |
| Lanza | estocada | doble estocada | barrido | espiral: un giro completo con la lanza y estocada a fondo |
| Mandoble | diagonal derecha | diagonal izquierda | giro completo | parte-montañas: salto y tajo contra el suelo con onda expansiva |

Los saltos (torbellino y parte-montañas) te hacen intocable mientras estás en el aire.

## Técnicas de los templos

Los golpes del ronin dejan una **luna de tinta** (`ronin-moon.ts`): un trazo negro con filo de plata sobre el corte elemental. El remate de **K** y el golpe **L** sueltan la media luna hacia delante y la herida se abre un instante después de pasar la hoja; **K+L** parte en dos una luna llena. Es solo efecto visual y sonoro: no cambia el daño, el alcance ni los tiempos.

El ronin empieza con la **Danza de los Mil Tajos** en **O**. Al usarla con la carga llena, el ronin cruza el campo en destellos y atraviesa con la espada hasta a seis onis a 13 m, hiriendo también a quien esté en su camino. Al envainar, todos los cortados reciben un último golpe.

Los templos aparecen con un ◆ verde en el mapa. Cada cofre da al menos un sello de jade. Lleva los sellos al maestro correspondiente y pulsa **E** para aprender su técnica durante la partida. O y P tienen cargas independientes.

El **Rayo de Raijin** no se compra: se gana en el **Templo del Rayo**, al noreste de la Aldea de Kiri. Ikazuchi, su guardián, espera en el patio. Al vencerlo, el rayo queda aprendido y equipado, y el guardián no vuelve durante esa partida.

| Templo | Maestro | Técnica | Precio |
| --- | --- | --- | --- |
| Viento | Haru | Corte del Vendaval, un tajo que atraviesa onis en línea recta | 2 |
| Viento | Haru | Guadañas del Céfiro, tres filos que te siguen y barren hasta 8 m en tres viajes de ida y vuelta | 4 |
| Brasas | Enji | Anillo de Brasas, que aturde y empuja a los enemigos cercanos | 3 |
| Brasas | Enji | Cuatro Llamas, cuatro golpes simultáneos que queman. Si hay tres o más onis al alcance, las llamas se reparten entre los más cercanos | 5 |
| Brasas | Enji | Aliento del Dragón, un abanico de fuego que puedes dirigir durante 4 s | 5 |
| Marea | Nami | Marea Lunar, dos olas en abanico. La primera recupera vida al acertar | 4 |
| Marea | Nami | Géiseres de Nácar, cuatro erupciones que te devuelven 4 de vida por cada una que acierte | 4 |
| Rayo | Shiden | Rayo de Raijin, tres descargas y un rayo doble sobre los onis cercanos | vencer a Ikazuchi |
| Rayo | Shiden | Cadena del Trueno, tres descargas que saltan entre un máximo de cinco enemigos cada una | 5 |
| Hielo | Fuyuki | Prisión de Escarcha, tres pulsos que atraen a los enemigos antes de que estalle el hielo a los 4 s | 5 |

## Créditos

- Rostros: "Infinite, 3D Head Scan" de Lee Perry-Smith (CC BY 3.0, basado en una obra de www.triplegangers.com). Detalle en `public/models/head/CREDITOS.md`.
- Sonidos: ver `public/sounds/CREDITOS.md`.
