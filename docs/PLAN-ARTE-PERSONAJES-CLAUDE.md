# Ronin ASCII · Dirección de arte de personajes

**Encargo para Claude Code · 12 de diciembre de 2026**

> Trabaja en el repositorio de Ronin ASCII. Implementa este plan por entregas verificables. Empieza con el Ronin de viaje y un oni en el camino del santuario. Haz que se reconozcan de espaldas, que la ropa tenga espesor y peso y que se entienda el instante del impacto. Conserva el arte ASCII, los personajes tridimensionales y el combate actual. Compara cada cambio con la misma escena original antes de extenderlo al resto del reparto.

## 01 · El objetivo visual

**Fantasía oscura de tinta, seda y acero.** Desde arriba se lee la figura por el sombrero, la línea de hombros y el movimiento de la ropa. Al acercarse aparecen el grano de la paja, la tensión de las costuras, las pequeñas pérdidas de laca y el brillo de los cantos. Durante un golpe, la mirada viaja de la mano al punto de contacto. Al terminar, vuelve a verse la postura del enemigo.

Toma de Diablo IV la disciplina de [diseñar para la cámara de juego y para el primer plano](https://news.blizzard.com/en-us/article/23665024/diablo-iv-quarterly-updatejune-2021), la [respuesta de los materiales a la luz](https://news.blizzard.com/en-us/article/23964183/peeling-back-the-varnish-the-graphics-of-diablo-iv) y la [jerarquía de los efectos de combate](https://news.blizzard.com/es-mx/article/23746639/actualizacion-trimestral-de-diablo-iv-diciembre-2021). Crea diseños originales para este mundo. Conserva los cerezos luminosos, la tinta y los glifos.

### Lo que se ve hoy

Capturas de desarrollo en Chrome, 840 × 700, sin interfaz, en el camino del santuario. Son observaciones de escenas preparadas. Repite la comparación en la versión local que encuentres.

- **A distancia**, el Ronin mide aproximadamente 55 px de alto en la toma con Shiden. La ropa clara y la piedra tienen luminosidades parecidas. Primero separa cabeza, espalda y piernas.
- **De cerca**, las ondas del kimono y el cinturón ya dan identidad al Ronin. El borde luminoso compite con el tejido y el sombrero oculta casi toda la cara. Conserva el misterio en combate y deja ver parte del rostro en la presentación.
- **En el reparto**, Xiákè y Hwarang comparten el contorno de mangas, faldón y piernas. En Hwarang se pierden pliegues en las zonas blancas. En Jin la línea cian se lee muy bien, pero varias capas oscuras se funden.
- **En el ataque**, cintas, arco de glifos y trazos blancos coinciden alrededor del cuerpo y el blanco. Revisa la secuencia a velocidad normal y cuadro a cuadro antes de modificarla. Una captura aislada no demuestra un desfase.

## 02 · Primer encargo ejecutable

**Entrega A · Comparación reproducible.** Revisa `git status --short --branch`, `git diff` y los archivos nuevos. Al redactar el plan había trabajo activo de animación, impactos y efectos en `combate-peso-impacto`. Preserva esos cambios. Identifica las rutas activas antes de editar. Ejecuta `npm run typecheck` y guarda cualquier error previo.

1. Levanta `npm run dev`. Aprovecha `window.__ronin` de `src/main.ts` en desarrollo. Prepara una escena repetible con el mismo equipo, pose, iluminación, resolución, DPR y semilla para ambas versiones. Guarda los controles de prueba fuera de la compilación de producción.
2. Sitúa al jugador en x = 0, z = 4 con la altura de `surfaceY`. Para la vista de juego usa distancia 21, inclinación 0.92 y giro 0. Para el retrato usa distancia 4.85, inclinación 0.19 y giro −0.52 radianes. Añade perfil, espalda y una toma en un interior de Kuro.
3. Registra reposo, carrera, esquiva, ataque al aire, impacto y recuperación. Captura el resultado compuesto del navegador. Mantén una copia con la interfaz normal para evaluar avisos. Mide el rendimiento antes de tocar los materiales.

**Entrega B · Ronin y oni.** Trabaja primero con el Kimono de viaje (`kimono`), luego prueba el Dō lacado (`lacado`). Usa un oni común (`oni`) para contrastar peso, material y escala.

1. **Forma.** Renderiza ambos como siluetas sólidas en vistas frontal, trasera y elevada. Dale al Ronin un ala de paja de espesor visible y leve irregularidad, hombros en pendiente, faja con nudo desplazado y dos caídas de tela que se separan al correr. Deja aire entre codos y torso. Al oni dale una masa superior ancha, cuello hundido, cuernos desiguales y un hombro más protegido. Revisa la sombra proyectada.
2. **Volumen.** Marca la superposición del cuello, la compresión bajo la faja y los pliegues que nacen de cadera, rodilla y codo. Corrige las uniones con el cuerpo en ocho orientaciones. Comprueba que el pie apoyado quede en el suelo y que las manos mantengan el contacto durante toda la animación.
3. **Color.** Propón índigo profundo para las sombras del Ronin, azul mineral en las caras iluminadas, paja tostada y un acento bermellón en la faja. Conserva los tintes elegidos por el jugador. Para el oni usa piel de arcilla, hierro oxidado y hueso marfil. Comprueba la separación en escala de grises.
4. **Acabado.** Aplica los materiales y los efectos de las secciones 03 y 04 solo a esta pareja. Compara las vistas 3D, híbrida y ASCII. Corrige el piloto hasta superar las pruebas de la sección 06. Después reutiliza las soluciones que hayan funcionado.

**Resultado mínimo de la primera entrega jugable** — una comparativa antes y después desde la cámara inicial, otra de cerca, una secuencia de golpe acertado y fallido, datos de rendimiento y una lista de problemas pendientes. Conserva el encuadre original para juzgar la mejora.

## 03 · Modelado, texturas e iluminación

Construye el detalle en tres escalas. La malla define la silueta, los solapes y los bordes que proyectan sombra. Los mapas de color, normales y rugosidad describen la superficie. El tejido fino y los arañazos aparecen al acercarse y se atenúan a distancia para evitar parpadeo.

| Superficie | Tratamiento propuesto | Prueba al girar la luz |
| --- | --- | --- |
| Lino e índigo | Pliegues amplios, trama direccional, desteñido en codos y bajo. Concentra las ondas en el tercio inferior. | Sombra suave entre capas. El dibujo sigue el pliegue. |
| Seda | Reflejo estrecho en el sentido de la fibra, bordado localizado, borde doblado. | El reflejo recorre el tejido sin blanquear la manga. |
| Laca | Base profunda, capa lisa y pequeñas pérdidas en cantos expuestos. | Se distingue del hierro incluso con el mismo tinte. |
| Hierro y latón | Variación de rugosidad, desgaste en salientes y óxido en juntas. | Un canto recoge la luz mientras el plano conserva su tono. |
| Paja y cuero | Trenzado radial en el ala, costura perimetral, cuero comprimido bajo hebillas. | Se leen el grosor del ala y la sombra sobre la cara. |
| Piel y cabello | Medios tonos cálidos, sombra de párpados, mechones agrupados y raíces oscuras. | Las facciones sobreviven a la luz lateral y se distinguen de la tela. |

- Reutiliza `src/class-armor.ts` y `src/weathering.ts`. Comprueba los UV y la escala de cada pieza. Usa sRGB para color y datos lineales para normales, rugosidad y metalicidad. Aprovecha mapas compartidos y mipmaps. Evita aumentar resolución sin una mejora visible a igual encuadre.
- Si una pieza necesita una forma que la malla actual no admite, modela únicamente esa pieza en 3D, ajusta sus pesos al esqueleto existente y verifica deformación y coste. Documenta procedencia y licencia de cualquier recurso adicional. Conserva el modelo alternativo de `src/samurai.ts`.
- Ajusta primero el acabado por material en `src/manga-art.ts`. Compara por separado iluminación de forma, borde, emisión y color base. Recupera medios tonos de ropa blanca y separa los negros de Jin. Valida las sombras de contacto bajo cuello, cinturón y calzado. Mantén la exposición del paisaje.
- Comprueba el resultado tras clonar materiales y equipar otra armadura. Preserva los parches de shader, sus claves de caché y las etiquetas de `src/materials.ts`. El canal alfa interviene en la clasificación ASCII. Verifica en particular la laca si cambia su respuesta metálica.

## 04 · Movimiento y efectos

**Un gesto dominante por acción.** Reserva el máximo contraste para un peligro inminente y el instante en que se confirma el golpe. Las auras pasivas quedan en segundo plano. La dirección, la forma y el ritmo deben comunicar la acción incluso sin color.

| Momento | Qué debe verse | Qué comprobar |
| --- | --- | --- |
| Reposo | Respiración leve en torso y hombros. El tejido termina de asentarse. | La silueta se reconoce con las partículas apagadas. |
| Preparación | Cambio de peso, giro del torso y espacio libre para leer la intención. | El aviso enemigo permanece visible, incluso entre aliados. |
| Recorrido | Una estela principal que sigue el movimiento real, con inicio fino y cola que se disipa. | Los trazos secundarios tienen menos intensidad y no cruzan la cara. |
| Contacto | Acento breve en el punto de impacto y reacción en la dirección correcta. Polvo en tela, destello en placa, señal distinta al bloquear. | Un fallo conserva el movimiento pero carece de confirmación de daño. |
| Recuperación | Caída de mangas, retraso del faldón y retorno de la postura. | El efecto se despeja antes de ocultar el siguiente aviso. |

Parte de los tiempos existentes en `src/attack-timing.ts` y del evento efectivo de contacto. Revisa `src/katana-fx.ts`, `src/fx.ts`, `src/combat-strokes.ts` si existe, `src/vfx-art.ts`, `src/enemy-reactions.ts` y `src/hit-feel.ts`. Evita duplicar destellos, pausas o sacudidas. Conserva daño, alcance, ventanas de impacto, colisiones, controles y duración de las acciones.

Para las telas, prueba aceleración, frenada y cambio de dirección en `src/cloth.ts`, `src/outfit.ts` y `src/rig.ts`. Distingue el retraso de una cinta liviana del de un faldón pesado. En habilidades múltiples conserva un acento por impacto real y limita las partículas residuales. Usa las capas de efectos existentes y respeta la profundidad de escena.

## 05 · Extensión al reparto

**Entrega C · Seis identidades jugables.** Extiende primero el trabajo a Xiákè y Hwarang, que comparten `buildSwordsman` en `src/outfit.ts`. Después revisa Sōhei, Jin y Musashi. Mantén compatibles los equipos y la personalización de las cuatro clases configurables, así como el vestuario fijo de Jin y Musashi.

| Personaje | Rasgo reconocible desde arriba | Acabado y movimiento propios |
| --- | --- | --- |
| Ronin · `ronin` | Sombrero bajo, espalda triangular y nudo bermellón lateral. | Ondas índigo, paja gastada y corte de tinta con filo claro. |
| Xiákè · `xia` | Sombrero cónico de ala ancha, línea diagonal del manto y caída asimétrica. | Seda verde jade, bordado de nube y trayectorias finas que convergen. |
| Hwarang · `hwarang` | Copa alta del gat, hombros definidos y faldones simétricos con ribete oscuro. | Marfil en semitono, ciruelo bordado y pétalos que siguen el giro. |
| Sōhei · `sohei` | Masa compacta, estola ocre cruzada y cuentas grandes sobre un hombro. | Lino áspero, madera pulida por el uso y ondas concéntricas al sonar la campana. |
| Jin · `monarca` | Capucha cerrada y línea cian continua. Placas separadas de la tela por brillo y valor. | Grafito, obsidiana y glifos secos. Conserva el barrido circular ASCII y evita el efecto líquido. |
| Musashi · `vagabundo` | Moño alto, cuello abierto, mangas anchas y volumen asimétrico a la cintura. | Índigo lavado, hakama de pliegues pesados y pincelada corta de tinta. |

Sigue el recorrido desde `src/classes.ts`, `src/class-select.ts` y `src/avatar.ts` hasta `dressUp()`. Para Jin comprueba `src/jin-outfit.ts`, `src/jin-head.ts` y `src/jin-outline.ts`. Para Musashi revisa `src/hero-models.ts`. Confirma qué constructor se usa realmente antes de modificarlo.

**Entrega D · Adversarios y secundarios.**

- **Shiden, el Filo de Neón** (`shidenNeon`) mantiene glifos ASCII visibles incluso en 3D. Conserva penacho rojo, hierro de trazos duros, tejido de diagonales y vapor cian pequeño. Comprueba `glyphIn3d` tras clonar materiales en `src/hunter-model.ts`, junto con `src/shiden-costume.ts` y `src/surface-glyphs.ts`.
- **Familias de onis.** Diferencia al bruto por su torso adelantado, al arquero por su perfil abierto y al hechicero por mangas suspendidas. Reserva para cada jefe una silueta propia, un material dominante y una señal de peligro inequívoca. Prueba primero un grupo mixto en `src/oni-costume.ts`, `src/oni-motion.ts` y `src/enemies.ts`.
- **Bestias, acompañantes y NPC.** Aplica la biblioteca de materiales donde corresponda. Distingue pelaje, escamas y caparazón por su distribución de masas y reflejos. Los aliados dejan libre el contorno del jugador y los avisos enemigos. Revisa `src/beast-art.ts`, `src/companion-art.ts`, `src/temple-monks.ts` y `src/smith.ts`.

## 06 · Pruebas para cerrar cada entrega

| Prueba | Criterio de aceptación propuesto |
| --- | --- |
| Silueta | Presenta las seis clases sin nombres, color ni destellos a 64 y 128 px. Busca al menos cinco aciertos de seis en una prueba con otra persona. Si falta esa prueba, declárala pendiente. |
| Materiales | En la misma luz se distinguen tejido, laca y metal. Al girar 360° no aparecen costuras abiertas, textura deslizante ni parpadeo de glifos. |
| Animación | Revisa reposo, carrera, esquiva, salto, ataque ligero, fuerte y técnica. Sin piezas flotantes, intersecciones persistentes ni pérdida de contacto de manos o pies. |
| Combate | En reproducción a 60 fps, el acento visual coincide con el impacto registrado con tolerancia de un fotograma. Prueba fallo, bloqueo, crítico, varios impactos y una emboscada de 12 a 20 enemigos. |
| Modos | Valida 3D, híbrido y ASCII, glifos sobre superficie y rejilla donde aplique, además de tienda, selección y modo foto. Verifica a Shiden en 3D y el contorno de Jin detrás de obstáculos. |
| Entornos | Repite en piedra clara, bosque, lluvia y Kuro. El protagonista y los avisos se localizan sin depender de un contorno blanco universal. |
| Coste | Prueba alta, media y baja en el mismo equipo y navegador. Compara tres recorridos de 30 s tras calentar. Propón como límite inicial un aumento del 5 % en el tiempo de fotograma p95 frente a la base por escena. Registra mediana, llamadas de dibujo, triángulos y texturas. |
| Estabilidad | Alterna diez veces clase y equipo tras precargar. Los recursos se estabilizan. Sin errores nuevos de consola, WebGL o TypeScript. Ejecuta `npm run typecheck` y `npm run build`. |

Para medir todas las pasadas, acumula las estadísticas de `renderer.info` por fotograma completo en desarrollo. Si el coste aumenta, reduce primero partículas lejanas, detalle subpíxel y materiales duplicados. Protege las siluetas, los glifos distintivos y las señales de peligro. Los límites anteriores son objetivos propuestos, no mediciones actuales.

**Informe para el usuario.** Por cada entrega muestra el antes y el después a igual escala, explica qué se ve mejor al jugar, indica archivos modificados, resultados de pruebas, coste y limitaciones. Distingue lo comprobado de lo pendiente. No publiques ni mezcles trabajo ajeno en los cambios.
