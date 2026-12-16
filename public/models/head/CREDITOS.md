# Créditos de la cabeza escaneada

Los rostros del ronin y de Masa usan **"Infinite, 3D Head Scan"** de **Lee Perry-Smith**, con licencia
[Creative Commons Atribución 3.0 Unported (CC BY 3.0)](https://creativecommons.org/licenses/by/3.0/).
Basado en una obra de [www.triplegangers.com](http://www.triplegangers.com). Permisos más allá de esta
licencia: [ir-ltd.net](http://www.ir-ltd.net/).

Archivos tomados de los ejemplos de three.js (`examples/models/gltf/LeePerrySmith/`, versión r160):
`LeePerrySmith.glb`, `Map-COL.jpg` (color de piel) e `Infinite-Level_02_Tangent_SmoothUV.jpg` (relieve).
La licencia original está en `LeePerrySmith_License.txt`.

Cambios hechos en el juego (`src/real-head.ts`): se recorta el busto bajo el cuello, se pinta el pelo y la
barba sobre la malla, se agregan ojos abiertos (el escaneo tiene los ojos cerrados), se tiñe la piel por
personaje y se genera un menpo a partir de la cara.

Jin y Lumen también usan este escaneo. En `src/hero-portrait.ts` se remodelan la mandíbula, la nariz,
los pómulos, el arco de las cejas y las orejas. Se añaden mechones, cejas, ojos y acabados de piel
propios de cada personaje.
