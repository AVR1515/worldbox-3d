# Historial de versiones

> El juego se llamó brevemente «Génesis 3D» (v1.0.0–v1.1.0); desde v1.2.0 se llama **Your World**.

Formato: `vMAYOR.MENOR.PARCHE`. De ahora en adelante cada mejora sube la versión en `package.json` (única fuente de verdad: el juego la muestra y `version.json` la publica en cada build).

- **MAYOR**: cambio grande de jugabilidad o de formato de guardado.
- **MENOR**: función o mejora visible nueva.
- **PARCHE**: correcciones y ajustes.

## v1.53.0 — Ventanas acopladas a la derecha

- Imperios, historia, leyes, capas, partidas guardadas, diagnóstico y la ficha de inspección se abren como panel lateral a la derecha (entre las acciones de arriba y el minimapa) en lugar de ventanas centrales; una sola columna, con desplazamiento si hace falta. Ajustes, ayuda y pausa siguen siendo pantallas de menú.
- Mismo tratamiento adaptado al teléfono apaisado (panel estrecho, títulos compactos).

## v1.52.0 — Orden del layout: grupos con nombre

- Arriba a la izquierda, el estado del mundo (día, población, aldeas, imperios). Arriba a la derecha, una sola tarjeta con dos grupos separados por un filete: **Cámara** (foto, aérea, caminar, pantalla) y **Mundo** (capas, imperios, historia, leyes); cada botón lleva su nombre.
- Abajo: «Menú» con rótulo, filete entre menú/tiempo, categorías con nombre (Mundo, Seres, Poderes, Reino) y pincel separado por otro filete.
- Teléfono: el botón «…» abre una tarjeta con el estado del mundo y una cuadrícula de acciones con nombre, agrupadas en Cámara y Mundo.

## v1.51.0 — Sin medallón central

- Se elimina el medallón y la joroba de la barra inferior: queda solo la barra. En Explorar las categorías van centradas con el pincel a su derecha; en Poderes las categorías pasan al borde izquierdo y la tira de herramientas ocupa el resto. Para cerrar la paleta se vuelve a tocar la categoría activa o se toca el mapa.

## v1.50.0 — La barra inferior se transforma; empezar explorando

- Modo **Explorar** (por defecto): barra baja con menú, velocidad, categorías, medallón con la herramienta actual y pincel/minimapa.
- Modo **Poderes** (al tocar una categoría o el medallón): la barra crece una fila y se convierte en la paleta — subcategorías arriba y herramientas en una tira con desplazamiento horizontal. Ya no se abre ningún panel en mitad de la pantalla; en el teléfono ocupa ~18 % de la altura. Al elegir una herramienta vuelve a Explorar.
- Cada partida (nueva o recreada) empieza con la mano: volar, mirar y moverse; modificar el terreno o añadir seres queda a un toque de distancia en las categorías.

## v1.49.0 — Layout «dock»: todo abajo, el mapa despejado

- Barra inferior continua con una joroba central de la que sale un medallón con la herramienta actual (abre/cierra el panel de poderes). Izquierda: menú y velocidad; centro: categorías | medallón | pincel; derecha: minimapa circular que también sobresale.
- El panel de poderes se abre encima del medallón, centrado y horizontal, en lugar de ocupar el lado izquierdo de la pantalla.
- Arriba solo quedan las esquinas (estadísticas a la izquierda, acciones a la derecha); la ficha de «poseer» pasa a la esquina izquierda, y los joysticks y botones de acción se elevan sobre la barra.
- Ajustes para tableta estrecha y teléfono apaisado (menos botones de velocidad, pincel compacto).

## v1.48.0 — Interfaz «Obsidiana» (`theme-hud.css`)

- Nuevo tema que se carga el último y sustituye el aspecto de cristal claro: superficies oscuras de grafito con borde fino, esquinas de latón en ventanas grandes, botones rectangulares biselados y rótulos en mayúsculas espaciadas. Misma disposición que antes.
- Acento dorado/latón en lugar de blanco: botón principal dorado, selección (herramientas, pestañas, velocidad, opciones) con recuadro y barra luminosa.
- Menú principal alineado a la izquierda: título «YOUR / WORLD», filete dorado y lista vertical de opciones con indicador al pasar el cursor; viñeta oscura sobre el mundo.
- Creador de mundos, pausa, ajustes, historia, imperios, minimapa (marco con esquinas), poseer y joysticks adaptados al nuevo estilo.

## v1.47.0 — Murallas, puertas y torres con detalle (`js/city-walls.js`)

- Sustituyen a las piezas grises del pack por geometría procedural con color por vértice: plinto, hiladas de sillares, moldura y adarve, merlones a ambos lados y troneras.
- Puerta con vano de arco escalonado, rastrillo y merlones; torre cónica con zócalo, ménsulas, parapeto, suelo de madera, tejadillo y bandera.
- Siguen siendo instancias (un draw call por tipo) y conservan el tinte/altura/grosor por raza; ya no dependen de cargar archivos .glb.

## v1.46.0 — Edificios singulares rehechos con más detalle (`js/city-landmarks.js`)

- Muros y cimientos con sillares/revoco moteado, tejados con bandas de tejas y cumbrera, ventanas con marco, dintel y alféizar, puertas con arco de medio punto, jambas y aldaba, escalones, faroles, barriles, cajas y sacos.
- **Humano:** capilla con contrafuertes, rosetón y campanario con campana y aguja de tejas; molino con aspas de celosía, balcón y sacos; salón entramado con diagonales, postigos, chimenea y estandartes.
- **Elfo:** santuario-árbol con raíces, copa de 6 masas, faroles colgantes y cristales; pabellón de hierbas con parterres y manojos colgantes; pabellón del concejo con columnas talladas y cubierta escalonada.
- **Enano:** forja con horno, yunque y chimenea; castillete de mina con polea, vagoneta sobre raíles y escombros; gran salón con almenas, portón con rejas y braseros.
- **Orco:** tótems con caras y collares de cráneos, fogata; tambor de guerra con cuerdas, antorchas y cráneos; casa larga de troncos horizontales con techo de pieles y astas.

## v1.45.0 — Bordes limpios, menos caminos sobrantes y sin objetos solapados

- **Ríos:** la orilla ya no sale borrosa ni en dientes de sierra. La línea de costa se calcula con un campo suavizado de la máscara del río (curva continua) en lugar del contorno por celdas; el agua poco profunda es más opaca con un borde nítido, la espuma de orilla es una franja fina, la superficie del agua sigue plana más allá de la máscara (sin peldaños ni cuadrados azules sobre la arena) y hay muchas menos hojas y troncos flotantes (y más pequeños).
- **Caminos:** el borde de la senda ya no es un tramado de puntos (`discard` por ruido) sino una transición corta con borde irregular suave. Las calles dejan de cuadricular cada manzana: solo se traza la calle de fachada de cada casa, más los ejes y las puertas.
- **Terreno:** el ruido de grano/relieve proyectado en planta se atenúa en laderas, donde se estiraba en rayas borrosas.
- **Colisiones visuales:** los puestos, huertos, setos y el pozo ya no se colocan sobre agua, puentes ni dentro de otra casa, y las casas nuevas no se levantan sobre un puente.

## v1.44.0 — Árboles y casas con más detalle

- **Palmeras:** fronda real (cinta arqueada con borde en V, 11 por palmera cerca) y cocos, en lugar de una corona plana.
- **Cipreses:** masas más suaves y tarjetas de hojas; **abedules/cipreses:** base del tronco sin el «macetero» ancho; **corteza** con surcos verticales.
- **Casas:** revoco y cimientos con moteado por sillares, sillares de esquina; ventanas con marco, dintel, alféizar y travesaño (jardineras con flores en algunas); puerta con tablones, jambas, dintel, aldaba y farol; tejado con 9 bandas de tejas; buhardilla en las casas altas; barril o pila de leña junto a la fachada.
- Coste: unos cientos de triángulos más por casa; las casas se instancian, así que el coste por casa extra es solo de vértices compartidos.

## v1.43.1 — Los NPC esquivan árboles, arbustos y rocas grandes

- Las criaturas terrestres autónomas ya no atraviesan troncos, arbustos ni rocas grandes: si el siguiente paso choca, rodean el obstáculo girando el paso (lado alternado al azar); si quedan atrapadas más de 1,5 s, se reconsidera la ruta.
- Cerca del destino final (<1,6) la esquiva se desactiva para poder talar, recolectar o atacar pegado a un árbol. Aves/dragones y peces no se ven afectados.
- Comprobado con NPC que caminan hacia un destino al otro lado de un árbol aislado: lo rodean y llegan.

## v1.43.0 — Animales modelados con geometría orgánica (nuevo `js/animal-builder.js`)

- Ciervo, lobo, jabalí, oso, dragón y peces se rehacen con la misma técnica que los humanoides: cuerpo por secciones suavizadas (grupa, cintura, costillar), cuello inclinado, cabeza con hocico, nariz y ojos, orejas por especie, patas con corvejón y pezuña/garra, cola propia y contracolor ventral.
- Rasgos: cornamenta ramificada (ciervo), gola y cola poblada (lobo), colmillos y cerdas (jabalí), joroba y orejas redondas (oso), cuernos, dientes, espinas y alas de membrana (dragón), aletas y cola articulada (pez).
- Misma API de animación (patas, cola del pez); geometría compartida por aspecto.

## v1.42.0 — Humanoides modelados de verdad (nuevo `js/humanoid-builder.js`)

- **Se acabaron las figuras pegadas.** Los humanoides se generan ahora con geometría orgánica: torso, piernas y brazos son tubos de secciones elípticas suavizadas con splines (cintura, pecho, deltoides, muslo, gemelo, bota), con normales suaves y color por vértice. Proporciones realistas (~6 cabezas; antes ~3).
- **Articulaciones:** cadera, rodilla, hombro y codo. Al caminar las rodillas y los codos se doblan (`creatures.js`).
- **Cabeza esculpida:** arcos superciliares, nariz con puente y punta, cuencas, pómulos, mandíbula, barbilla y labios; cejas, rubor y labios pintados por vértice; ojos con párpado, esclerótica, iris y pupila; orejas.
- **Manos** con palma, dedos y pulgar; **botas** con caña, vuelta y pie; ropa por capas (faldón, cinturón con hebilla, cuello, mangas con puños, deltoides).
- **Peinados** (corto, flequillo, puntas, moño, largo) con mechones por vértice. Por raza: elfos (orejas largas, diadema, carcaj), enanos (casco con ribete y cuernos, barba con trenzas y cuentas, piqueta), orcos (mandíbula y arco superciliar marcados, colmillos, hombreras con pinchos, collar de huesos, taparrabos), magos (túnica larga, sombrero curvo), esqueletos (costillas, pelvis, articulaciones), demonios (cuernos curvos), hadas (alas translúcidas), aliens, fantasmas y zombis.
- Coste: ~4,4–5 mil triángulos por humanoide (era ~700). Para compensarlo, el modelo completo solo se usa a menos de 40 unidades de la cámara (antes 66); más lejos se usa el modelo simple instanciado. Geometría compartida por aspecto (caché) y ~3–4 ms de construcción por aspecto nuevo.
- Vista humana: la cámara sube un poco (polar 1,12), el claro de pasto alrededor del personaje es mayor (radio 4,4) y la comprobación de la cámara contra árboles es más generosa.
- Los animales (ciervo, lobo, jabalí, oso, dragón, peces) siguen con el modelo anterior.

## v1.41.0 — Modelos humanoides y colisiones

- **Modelos de humanoides rehechos** (humano, elfo, enano, orco, mago, hada, demonio, zombi, esqueleto, alienígena, fantasma): cara con blanco del ojo, pupila, cejas, boca y orejas; manos, puños, botas altas con vuelta, faldón, botonadura, cuello y hombreras; cabello con varios peinados (corto, flequillo, puntas, moño, largo) y patillas. Por raza: humanos con alforja o capa; elfos con diadema, carcaj y hojas en los hombros; enanos con casco con ribete y remaches, bigote, barba trenzada y piqueta; orcos con arco superciliar, taparrabos, collar de huesos y hombreras con pinchos; esqueletos con torso fino y costillas.
- Cada humanoide pasa de ~20 mallas a 5 (cuerpo + 4 extremidades) con color por vértice y geometría compartida por aspecto: menos draw calls y menos memoria con más detalle.
- **Colisiones del ser controlado:** árboles, arbustos y rocas grandes lo bloquean (el pasto no). Desliza por el eje libre. Si ya está dentro de uno puede salir. Comprobado: se detiene a radio del cuerpo + radio del obstáculo (0,48 de un tronco, 1,03 de un arbusto de radio 0,81).
- Los NPC autónomos todavía pueden cruzar árboles y arbustos (solo evitan edificios y murallas).

## v1.40.5 — La cámara se acerca sola

- En Vista humana, si un árbol (tronco abajo, copa arriba) o una loma se interpone entre la cámara y el ser controlado, la cámara se acerca hasta quedar delante (mínimo 1,3). Se acerca rápido y vuelve a alejarse despacio (sin tirones). Se comprueba a lo largo del rayo cámara–personaje con la rejilla de árboles y la altura del terreno (sin raycast contra mallas, coste insignificante).
- Los árboles a menos de 1,3 del propio personaje no cuentan.

## v1.40.4 — Anillo del ser controlado

- Anillo blanco bajo el ser que controlas, dibujado sin prueba de profundidad: se ve aunque un árbol o el pasto lo tapen. Comprobado en un bosque denso, donde además se ve el claro que el pasto deja alrededor.

## v1.40.3 — Rutas fallidas

- Un destino intransitable (agua, lava, edificio) se rechaza al instante en A* en vez de explorar hasta el tope de nodos para devolver «sin camino».
- Memoria de fallos: un destino que acaba de fallar desde la misma zona (celdas de 4×4) y con la misma revisión del mundo no se vuelve a buscar durante ~5 s simulados. El creador de la petición recibe «sin camino» al instante, como antes, y sigue contando fallos para abandonar el objetivo.
- Medición (3 partidas de 610–798 criaturas, ~90 s simulados): tiempo total en `findPathGrid` de 655–1724 ms a 95–162 ms. Las partidas no son idénticas, así que es orden de magnitud, no una cifra exacta.

## v1.40.2 — Recálculo de rutas

- Cuando cambiaba la revisión de navegación del mundo (una casa nueva, un puente, terreno), todos los NPCs con ruta la recalculaban. Ahora, si los próximos 12 nodos siguen siendo transitables, la ruta se conserva y solo se actualiza la revisión.
- `traversalCost` (se llama por cada nodo vecino de A*) ya no crea arrays por celda ni consulta puentes si el mundo no tiene ninguno.
- Medición (partidas de ~300–550 criaturas, mundos distintos cada vez): ~1200 búsquedas A* cada 90 s simulados, casi todas cortas; el coste de `traversalCost` bajó de ~5–6 % a ~3–4 % del perfil. El número de búsquedas no cambió en estas partidas: la mayoría las provocan destinos nuevos y rutas fallidas, no cambios del mundo.

## v1.40.1 — Consulta de obstáculos de los NPCs

- `isNavigationBlockedGrid` (la usan la búsqueda de rutas y el movimiento) hacía una consulta espacial por celda cada vez. Ahora consulta un mapa de celdas bloqueadas (1 byte por vértice) que se reconstruye solo cuando cambian casas, murallas, torres o edificios. En el perfil de una partida con ~550 criaturas, `queryRadius` y `isNavigationBlockedGrid` pasaron de ~15 % del tiempo propio a no aparecer entre los primeros.
- Mismo criterio de bloqueo que antes (radio de cada obstáculo, tope 1,05).

## v1.40.0 — Rendimiento de NPCs, modo NPC y color del pasto

- **Rendimiento:** el perfil de la simulación mostraba la consulta de puentes (`bridgeHeightAtWorld`) como lo más caro (~35 % del tiempo propio entre ella y su función auxiliar), porque cada celda guardaba el puente entero y recorría todos sus puntos por cada criatura y cada nodo de ruta. Ahora cada celda guarda solo sus tramos cercanos, la búsqueda usa una rejilla y la comparación de distancia no usa `Math.hypot`. Tras el cambio esa función cae a ~2,5 % del perfil.
- **Jugar como NPC:** el ser controlado se dibuja 1,5× más grande, la cámara lo encuadra más alto y algo más lejos (6,2 en Vista humana; la Posesión manual ya no se aleja más de 9), y el pasto se agacha en un círculo suave alrededor para no taparlo (en el shader, sin coste de CPU).
- **Color del pasto:** raíz menos negra (#3b5c27), punta menos clara (#7ea64b) y menos variación amarillenta/brillo: ya no hay briznas casi negras ni casi fluorescentes junto al terreno.

## v1.39.1 — Rendimiento del pasto

- Doble nivel de detalle: las matas a más del ~45 % del alcance usan una versión simple (13 briznas anchas, 13 triángulos) y solo las cercanas la completa (52). En una escena de bosque medida (1114 matas visibles) pasa de ~58 000 a ~36 000 triángulos (-38 %); el ahorro crece con campo abierto.
- Recorte de la lista de matas por frame: 0,05 ms medidos; solo se sube a la GPU el rango visible de cada malla.

## v1.39.0 — Roca nítida y pasto en macizos

- **Roca:** el patrón de la roca se proyectaba con un salto entre ejes que lo estiraba y lo volvía borroso en los riscos. Ahora usa proyección triplanar (dos planos verticales mezclados solo en las esquinas) con bloques irregulares, juntas, fisuras y grano de alta frecuencia, y un relieve (normal) coherente con ese patrón. Se ve a más distancia.
- **Pasto:** varias matas por celda (1 a 4 según calidad) agrupadas en macizos densos con zonas más ralas, matas más grandes y de 46 briznas más anchas. Capacidad ×2,6; lejos se muestra la mitad de las matas y solo se sube a la GPU el rango visible.
- Corregido: el turf de aldea ya no pinta de verde la nieve.

## v1.38.1 — Caminos y murallas

- **Los caminos ya no atraviesan murallas:** al crecer una ciudad, todo camino que toque su recinto (como extremo o de paso) se repara: los extremos se anclan a la puerta actual, los nodos que quedan dentro del recinto se descartan y los tramos que cruzarían una ciudad se rodean. Antes solo se movía el extremo y el resto del trazado original podía cruzar la ciudad ya crecida.
- Comprobación en dos partidas de prueba (8 cuentas de caminos): todos los extremos coinciden con una puerta y ningún tramo cruza una pieza sólida de muralla.

## v1.38.0 — Plano orgánico y edificios singulares (tercera fase del rediseño)

- **Plano orgánico:** una deformación suave de baja frecuencia (`organicWarp`) curva las manzanas; casas y calles usan la misma, así siguen alineadas. La plaza central no se mueve y el efecto crece con la distancia.
- **Edificios singulares por raza** (`js/city-landmarks.js`), en tres parcelas reservadas junto a la plaza: templo (nivel 1), molino (nivel 2) y salón mayor (nivel 3). Humanos: capilla con campanario, molino de viento, salón con estandartes. Elfos: santuario-árbol, pabellón de hierbas, pabellón del concejo. Enanos: santuario-forja, castillete de mina, gran salón de piedra. Orcos: tótems, tambor de guerra, casa larga con cuernos.
- Los edificios son deterministas (no añaden campos al guardado): una partida antigua con casas en esas parcelas simplemente no los dibuja. Cada uno nivela su terraza al subir de nivel.
- Aún sin colisión de navegación (las criaturas pueden atravesarlos).

## v1.37.0 — Casas con más detalle (segunda fase del rediseño)

- Tejado a dos aguas con tejas en bandas de dos tonos, aleros con fascia y cumbrera (antes un prisma liso).
- Porche con dos postes sobre la puerta y postigos junto a cada ventana.
- Ala lateral más baja en algunas variantes: la casa tiene silueta en L en vez de ser una caja.
- Aplica a las cuatro razas (cada una con su paleta y proporciones).

## v1.36.0 — Ciudades adaptadas al terreno (primera fase del rediseño)

- **Ya no se aplana todo el círculo:** el relieve del sitio se conserva. Solo se limita la pendiente entre celdas (`World.limitSlope`) y se nivela la plaza central; cada casa y cada campo nivelan su propia terraza al construirse, así unas casas quedan más arriba que otras y los desniveles se suavizan entre terrazas.
- **Casas con cimiento:** el modelo base baja bajo el suelo y la casa se apoya en el punto más alto de su huella; en una ladera ya no queda ninguna esquina en el aire.
- **Murallas sobre el relieve:** cada pieza se apoya en la altura más alta de su tramo y lleva un cimiento de piedra hasta la más baja (antes flotaba sobre risco). Las torres llevan un zócalo.
- **Caminos que llegan a la puerta:** al crecer la ciudad o levantarse la muralla, el extremo de cada carretera se vuelve a anclar a la puerta actual (antes quedaba la traza original y el camino acababa contra el muro).
- Fundar una aldea ya rechaza crestas y barrancos (v1.33).

## v1.35.0

- **Cabañas sueltas en las afueras:** cada aldea con 3+ casas suma hasta 9 cabañas dispersas con pajar y huerto, con los colores de su raza. Son decoración determinista (sin parcelas, sin colisión, no se guardan) y solo se colocan en sitio llano, seco, sin árbol y lejos de otros asentamientos.

## v1.34.1

- **Muralla élfica visible:** la muralla estaba completa (mismas piezas que las demás razas) pero era tan baja y de un verde tan parecido al pasto que parecía incompleta. Ahora es más alta y de piedra crema.

## v1.34.0

- **Murallas y torres por raza** (mismo modelo, distinto tinte, altura y grosor, sin coste extra de dibujado): elfos (bajas, piedra clara verdosa, torre esbelta), enanos (altas y gruesas, piedra oscura azulada, torre ancha), orcos (empalizada pardo-rojiza, torre alta). Humanos sin cambios.

## v1.33.0

- **Casas por raza:** elfos (esbeltas, tejado verde muy inclinado, madera clara), enanos (bajas y anchas, piedra gris, tejado de pizarra, chimenea grande, ventanas doradas) y orcos (madera oscura, tejado empinado pardo-rojizo, colmillos en la cumbrera). Las humanas no cambian. Los índices de variante nuevos se añaden al final: las partidas guardadas siguen cargando.
- Arreglo: al cargar una partida, los asentamientos élficos volvían a casas de seta; ahora conservan su casa.
- **Pendientes fuertes al fundar:** una aldea ya no se funda en una cresta o barranco (la altura a 7 unidades en 8 direcciones no puede diferir más de 3,2 del centro), así no hay que cortar acantilados al aplanar.

## v1.32.0

- **Ciudades en pendiente:** al subir a Gran ciudad el terreno se aplana con un radio que cubre toda la muralla (antes las esquinas quedaban sobre la ladera y el terreno se veía cortado bajo ella).
- Al subir de nivel, primero se aplana y después se recolocan casas, campos y defensas sobre la nueva altura (antes las defensas se levantaban sobre el relieve viejo).
- **Campos de cultivo orgánicos:** contorno redondeado y ondulado, cada campo con su giro, tamaño y desplazamiento (surcos en direcciones distintas).

## v1.31.0

- **Distribución de casas:** las puertas miran a la avenida central más cercana (también en los flancos este/oeste, antes todas miraban al eje E-O).
- Centro denso y ordenado, bordes más sueltos: el giro y el desplazamiento de cada casa aumentan con la distancia al centro.

## v1.30.0

- **Murallas orgánicas:** las esquinas del recinto se desplazan hacia fuera y a lo largo del muro (determinista, nunca hacia las casas); los tramos con puerta se mantienen rectos y alineados con las avenidas. Deja de verse una caja escalonada perfecta.

## v1.29.0

- **Aldeas más naturales (primera pasada):** las calles ya no son una cuadrícula perfecta: las esquinas de manzana se desplazan de forma determinista y los tramos secundarios serpentean (las dos avenidas centrales y el centro cívico siguen rectos).
- Cada casa gira un poco, tiene su propia escala y se desplaza dentro de su parcela (solo visual; la huella lógica no cambia).
- El césped de la aldea se mezcla con el pasto natural en lugar de ser un color plano con borde recto.

## v1.28.0

- **Variación de color a escala de región:** zonas de pasto lima y de verde profundo (≈25 celdas) además de las manchas pequeñas; el verde ya no es uniforme en áreas enormes.
- **Nieve con relieve:** ventisqueros anchos, sombras azuladas en las hondonadas, destellos de cristales de cerca y más relieve en la normal.
- **Roca:** menos contraste en veta y grano (menos manchas oscuras).
- **Mar:** menos bandas a distancia (oleaje regular atenuado, más ondulación irregular).
- **Orillas de lago/mar:** la espuma ya no sale punteada (ruido en lugar de dos senos de alta frecuencia); espuma de río menos continua (sin «contorno»).
- Menos piedras sueltas (6 % en vez de 9 %).

## v1.27.0

- **Sin pixelación en laderas y roca:** el patrón de cuadros era acné del mapa de sombras en las pendientes; se sube el sesgo (`bias` −0.0003, `normalBias` 0.07). Las sombras de contacto de piedras pequeñas son algo más suaves.
- Hash de ruido de terreno, río y mar sin `sin()` (estable con coordenadas grandes).

## v1.26.0

- **Reflejos del agua:** ríos y mar reflejan el cielo según el ángulo de vista (fresnel con degradado horizonte/cénit); mirando de frente se ve el fondo, rasante se ve el cielo.
- **Cascadas:** bruma y salpicaduras (partículas aditivas suaves) en la base de cada salto cercano a la cámara, mancha de espuma atenuada y chorro con vetas largas y más blanco en el agua que cae.

## v1.25.0

- **Mar sin bandas:** relieve de oleaje con ruido que se desplaza en dos direcciones y manchas anchas claras/oscuras; se acabaron las líneas paralelas regulares.
- **Laderas rocosas:** roca de dos tonos (gris frío / arenisca cálida) con veta fina, grietas y musgo en los rellanos, sin las motas oscuras de antes.
- **Árboles secos (acacias/sabana):** ramas curvas desde el tronco y racimos planos de hojas en lugar de discos macizos.

## v1.24.0

- **Paleta más viva (estilo juego de fantasía clásico):** verdes más saturados en praderas y bosques, manchas de color por hue (verde-amarillo / verde-azulado) en lugar de manchas crema, exposición algo mayor y viñeta más suave.
- **Árboles más frondosos:** más hojas por copa, esferas interiores más oscuras para que los huecos lean como sombra, ramilletes de agujas en cada piso de los pinos y hojas en las frondas de las palmeras.
- **Agua:** color más turquesa y franja de espuma de orilla más fina.
- **Menos piedras sueltas** y más oscuras en el suelo (antes puntos blancos muy visibles desde lejos).

## v1.23.0

- **Sin rayas en V:** el patrón del agua ya no se rota según la dirección local de la corriente; ahora es ruido isotrópico arrastrado a lo largo del flujo (sin costuras entre celdas).
- **Cascadas:** en los tramos de montaña con más desnivel (≥1.1 en 8 celdas) la lámina cae en un escalón de hasta 2.4 y queda una poza plana aguas abajo con el lecho excavado. Espuma y bruma en la base del salto y más espuma de agua rápida. Los tramos casi verticales siguen siendo barranco seco.
- Test de hidrología: la tolerancia de monotonía admite el escalón de una cascada.

## v1.22.0

- **Rocas en el río:** rocas colocadas de forma determinista dentro del cauce (solo donde hay fondo y agua alrededor), con una mancha de espuma aguas abajo que rompe la corriente.

## v1.21.0

- **Agua de río rehecha:** la malla ya no se recorta contra el terreno celda a celda. Se extiende 2 celdas más allá del cauce y el shader calcula la profundidad real de cada píxel (agua − terreno suavizado): orilla continua, transparencia gradual sobre el fondo, color por profundidad y franja de espuma en la orilla.
- **Corriente sin rayas:** campo de flujo mucho más suave y advección más corta (sin cizalla entre celdas).
- **Costa suave:** la franja de playa se suaviza al generar el terreno (curva continua, no escalera).
- **Atmósfera:** gradación final (sombras frías / luces cálidas, contraste suave, viñeta ligera).
- **Troncos:** troncos con segmentos curvos y afinado, raíces abiertas en la base y ramas bifurcadas con ramitas.
- Tests de malla de río adaptados al nuevo diseño (el agua fuera del cauce no flota más de 10 cm sobre el suelo).

## v1.20.0

- **Árboles con hojas detalladas:** las copas de frondosas (redondo, abedul, roble, otoño, palmera…) llevan tarjetas de hojas con alfa sobre las masas de volumen, con un atlas de follaje generado en canvas (sin descargas). Rompen la silueta de bloques; sombras con recorte por alfa. Solo en los niveles de detalle cercanos.
- **Orillas suaves:** la línea de orilla del río sale de un campo de agua suavizado de la máscara (curva continua, no zigzag de celdas); el agua nunca queda bajo el suelo. Campo de corriente más suave (sin rayas bruscas).

## v1.19.0

- **Ríos con corriente real:** campo de flujo derivado de la pendiente del agua; la superficie usa normales animadas que avanzan con la corriente (dos capas con fases opuestas), reflejo del cielo por fresnel, brillo especular del sol y espuma en orillas y tramos rápidos. Se acabaron los anillos de la versión anterior.
- **Física del agua:** hojas y troncos flotan y son arrastrados por la corriente; quien nada en un río (p. ej. el ser que controlas) es arrastrado y avanza más lento.
- **Hierba nueva:** briznas finas y curvadas con degradado de raíz oscura a punta clara, normales hacia arriba.
- **Suelo:** grano fino y variación de tono por píxel de cerca, tierra desnuda en laderas medias y guijarros.

## v1.18.1

- **Rendimiento en mapas grandes:** el terreno lejano se dibuja a media resolución, con los bordes de cada bloque a resolución completa para que no haya grietas. En el mapa de 720 el terreno baja de 1,04 M a 0,28 M de triángulos (el total de la escena de ~2,1 M a ~1,3 M). Solo se activa en mapas de 300 o más.
- Menos palmeras en las playas.

## v1.18.0

- **Tormentas:** al llover el cielo se vuelve gris, la niebla se acerca, la luz baja y caen relámpagos ocasionales. La lluvia ahora son trazos que siguen a la cámara (antes eran puntos sueltos por todo el mapa).

## v1.17.1

- **Variedad de seres:** cada animal y cada raza elige su aspecto (pelajes de ciervos, lobos, jabalíes y osos; tonos de piel, pelo, ropa y barba de humanos, orcos, elfos y enanos).

## v1.17.0

- **Cobertura del suelo:** arbustos (praderas, bosques, selvas, tundra, pantanos, desierto) y flores de colores en praderas húmedas, repartidos de forma determinista y solo dibujados de cerca.

## v1.16.1

- **Terreno:** relieve fino en la superficie (irregularidades del suelo y grietas en la roca) que solo se calcula de cerca y se desvanece con la distancia.

## v1.16.0

- **Ríos:** el agua comparte vértices (sombreado liso, sin facetas) y los tramos demasiado empinados quedan como barranco seco en vez de caer en escalones.
- **Vuelo vertical:** los botones ▲ / ▼ junto a la palanca de movimiento suben y bajan la cámara (teclas T / G). Sustituyen a los botones de zoom (el pellizco sigue haciendo zoom).

## v1.15.1

- **Mirar como en un juego real:** la palanca derecha (y Q/E/R/F) gira la cabeza sobre el sitio: la cámara conserva su posición y cambia hacia dónde apunta, incluso un poco por encima del horizonte. Antes orbitaba alrededor de un punto fijo del mapa.

## v1.15.0

- **Palancas táctiles estilo videojuego:** palanca izquierda para moverse en cualquier dirección y palanca derecha para mirar (girar e inclinar), ambas analógicas (más inclinación, más velocidad), más botones de zoom + / −. Sustituyen a los botones de flechas.

## v1.14.1

- **Ríos:** la lámina de agua se suaviza (sin picos ni escalones), queda hundida en el cauce y en la desembocadura toma el color del mar. Sombreado de superficie simplificado.
- **Controles táctiles:** botones de 66 px (52 px en teléfono) y un segundo panel para girar, inclinar (mirar desde arriba / al horizonte) y acercar o alejar. Teclado: Q/E girar, R/F inclinar, Z/X zoom.

## v1.14.0

- **Terreno más realista:** erosión hidráulica (valles en V, laderas suavizadas), cordilleras con crestas y collados, costas con bahías y penínsulas.
- **Ríos nuevos:** red real de cuencas con afluentes que desembocan en el mar, cauces excavados con orillas, lagos de cuenca y llanuras aluviales. Agua con color según profundidad, corriente animada con espuma y orillas de suelo húmedo.
- **Árboles:** tres variedades nuevas (palmera, ciprés, roble de copa ancha) repartidas por clima, altitud y cercanía al agua. Las partidas guardadas siguen funcionando.
- **Paneles apaisados:** Historia, Diagnóstico, Leyes, Capas, Imperios y Partidas usan todo el ancho en columnas, sin scroll cuando caben.

## v1.13.0 — 28-dic-2026 · «Estabilidad de la GPU»
Nacido de un informe real desde un iPad: el diagnóstico mostró que Safari **perdía el contexto WebGL** (el parpadeo negro) con ~1,9 M de triángulos y 8.000 árboles.
- **Recuperación automática:** si la GPU descarta el contexto, el juego se recupera solo y entra en «modo seguro»: baja la resolución interna (×0,8) y reduce a la mitad el mapa de sombras, con un aviso.
- **Menos memoria de GPU:** el efecto de oclusión ambiental (SSAO) ya no reserva tres buffers a resolución completa si la calidad no lo usa (solo Ultra).
- **Menos triángulos en bosques grandes:** los sectores de árboles que ocupan menos de ~5 px no se dibujan (mapa 720: 1,85 M → 1,27 M triángulos).
- El informe de diagnóstico incluye ahora tamaño de mapa, resolución real, sombras, pérdidas de GPU y si el AO está activo.

## v1.12.0 — 28-dic-2026 · «Esculpir mejor»
- Nuevo poder **Aplanar** (Mundo ▸ Relieve): nivela el terreno hacia la altura donde empiezas el trazo; arrastrar mantiene ese nivel. Se puede deshacer.
- Nuevo poder **Volcán** (Poderes ▸ Naturaleza y desastres): alza un cono de roca con cráter de lava; su tamaño sigue al del pincel. Se puede deshacer el relieve.
- Iconos propios para ambos.

## v1.11.0 — 28-dic-2026 · «Mover primero»
**Controles**
- El juego arranca con la **mano** (mover/inspeccionar) y el panel de herramientas **cerrado**, en vez de con Elevar abierto. Un dedo o el botón izquierdo del ratón arrastran el mapa; pulsar sin arrastrar inspecciona; dos dedos hacen zoom, giro y desplazamiento. Si controlas una criatura, un dedo orbita a su alrededor.
- La franja del pincel solo aparece con herramientas de pincel; los botones deshacer/rehacer salieron de la barra superior (que se solapaba con el contador) y quedan en esa franja y en `Ctrl+Z`.
- **Arreglo:** la cruceta táctil podía dejar la tecla «pulsada» si el gesto se cancelaba o perdía la captura, y la cámara seguía moviéndose sola. Ahora cualquier fin de gesto, cambio de pestaña o pérdida de foco la suelta.
**Diagnóstico**
- El panel de errores (menú ▸ Rendimiento, o `F3`) registra también `console.error`/`console.warn` y la pérdida del contexto WebGL, agrupa repeticiones (×N), muestra hora y pila desplegable, y tiene **Copiar informe** (versión, dispositivo, FPS, GPU y errores) y **Limpiar**. Un punto rojo en el botón de menú avisa si hay errores.
- Corregido: el diagnóstico y los guardados mostraban siempre la versión 0.8.0; ahora usan la de `package.json`.

## v1.10.0 — 28-dic-2026 · «Modo foto»
- Nuevo botón **📷 Modo foto** (barra superior): oculta toda la interfaz, deja la cámara libre y guarda la imagen como PNG (botón o `Espacio`, destello al capturar). `Esc` o la ✕ salen del modo.
- La captura usa la resolución interna del juego; en calidades Media/Alta o Ultra sale con más detalle.

## v1.9.0 — 28-dic-2026 · «Razas y acciones»
- **Gráfica de población por raza** (humanos, elfos, enanos, orcos) en «Historia del mundo», con leyenda de valores actuales; se guarda con la partida.
- **Acciones propias al controlar una criatura** (tecla `G` o botón): los civilizados **talan** árboles (+3,5 de madera para su aldea), herbívoros y jabalíes **pastan** (bajan el hambre y recuperan algo de vida). Cazar con carnívoros y osos sacia el hambre.
- **Rendimiento en mapas grandes:** las rocas se reparten en sectores con descarte por vista y sombra; el agua usa menos segmentos en calidad Media/Alta (200/260 en vez de 320).

## v1.8.0 — 28-dic-2026 · «Deshacer»
- **Deshacer y rehacer el esculpido** de terreno (Elevar / Bajar): hasta 30 trazos, con `Ctrl+Z`, `Ctrl+Shift+Z` / `Ctrl+Y`, botones en la barra superior y en la franja del pincel (táctil).
- Cada trazo guarda solo las celdas que cambió; al deshacer se recalculan ríos, bioma, clima, árboles y minerales de esas celdas.

## v1.7.0 — 28-dic-2026 · «Ser otro»
**Experiencia al controlar una criatura**
- Botón **🎮 Controlar** en la ficha de cualquier ser (antes solo con el poder Poseer o «Vista humana»).
- Nuevo panel con nombre, especie, **barras de vida y hambre** en vivo (se marca en rojo con poca vida) y botón para soltar.
- **Atacar** (tecla `F` o botón): golpe cuerpo a cuerpo con alcance según el tamaño, cono frontal, enfriamiento, empuje y bajas contadas; sacudida y sonido al impactar.
- Botones de **Saltar**, **Correr** (alterna) y **Atacar** accesibles en pantalla.
- **Palanca virtual** en táctil: movimiento analógico relativo a la cámara; empujarla al máximo corre.
- Aviso al morir la criatura controlada; la cámara de inclinación `R`/`F` ya no choca con la tecla de ataque.

## v1.6.0 — 28-dic-2026 · «Rendimiento y cámara»
**Rendimiento** (un mapa mediano pasó de ~1,25 M a ~0,33 M triángulos por fotograma)
- Árboles rediseñados: ~10× menos triángulos (pino 2.982 → 296; árbol redondo 1.776 → 610) con mejor aspecto: copas irregulares con facetas, pinos de capas caídas, troncos cónicos con base ensanchada, abedules con corteza marcada, acacias de copa plana.
- Cada árbol tiene su propio matiz y brillo; los árboles lejanos no proyectan sombra.
- Rocas ~6× más ligeras (envolvente simplificada).
- El terreno se dibuja en bloques que se descartan por cámara y por luz (la selección y la edición siguen usando la malla completa).
- Mapa de sombras actualizado un fotograma de cada dos (salvo Ultra).
- En pantallas táctiles la resolución interna se limita a 1,5× (un iPad dibujaba casi 4 millones de píxeles).
- La resolución dinámica reacciona antes (objetivo ≥ 35 FPS).
**Cámara**
- Movimiento suavizado (arranque y frenada graduales), zoom multiplicativo hacia el puntero, arrastre 1:1 con el terreno y pivote que sigue la altura del terreno.
- Táctil: pellizco = zoom, girar dos dedos = rotar, arrastrar dos dedos = mover.
- Teclado: `Shift` = más rápido, `Q`/`E` = girar, `R`/`F` = inclinar.
**Controlar criaturas:** aceleración y frenada suaves, giro progresivo y deslizamiento a lo largo de obstáculos.
**Terreno:** paleta más natural (verdes y arena menos amarilla) con manchas de color a gran escala; el hielo marino se desvanece hacia el borde del mundo.

## v1.5.2 — 28-dic-2026
- **Corregido el parpadeo negro**: el ajuste de resolución dinámica redimensionaba el lienzo *después* de dibujar y se presentaba un fotograma vacío. Ahora ocurre antes del dibujado, con saltos más pequeños (mínimo 65 %) y más espera entre ajustes.
- **Corregido el parpadeo del terreno/costas con la cámara lejos** (z-fighting entre agua y arena): el plano cercano de la cámara crece con la altura.
- **Corregidos los parches de terreno que aparecían y desaparecían** con la cámara alta o en vista aérea: eran las nubes del cielo dibujándose por debajo de la cámara, encima del mapa. Ahora se ocultan a esa altura.
- La plataforma poco profunda del borde del mundo ya no termina en un bloque pálido y recto sobre el mar: el fondo se hunde suavemente cerca del límite.
- Las tabletas arrancan en calidad Media (Baja solo con poca memoria).

## v1.5.1 — 28-dic-2026
- **Perfil de calidad automático** en el primer arranque según el dispositivo (teléfono → Baja/Media, tableta → Media, PC → Media/Alta) con límite de población acorde; los ajustes del jugador mandan después. Nuevo `js/device-profile.js` con pruebas.
- **Panel de historia: población por especie** con barras (peces, herbívoros, humanos, orcos, elfos, dragones…).
- Al abrir un panel desde la barra superior se cierra el panel de herramientas.

## v1.5.0 — 28-dic-2026 · «El mapa manda»
- **HUD rediseñado** (un único diseño horizontal para PC, tableta y teléfono): se acabaron las 3 filas de opciones abajo.
  - **Riel de categorías** a la izquierda (Mundo, Seres, Poderes, Reino) con iconos.
  - **Panel de herramientas** desplegable junto al riel, con pestañas de sección y casillas con nombre; se cierra al elegir una herramienta o al tocar el mapa. Abierto al inicio solo en pantallas grandes.
  - **Franja delgada abajo** con la herramienta activa y el tamaño del pincel; minimapa circular abajo a la derecha; cruceta táctil abajo a la izquierda.
- El botón flotante y la bandeja inferior del teléfono desaparecen: el teléfono usa el mismo diseño, compactado.
- Solo horizontal: en vertical se muestra «Gira tu dispositivo», se pausa la simulación y se intenta bloquear la orientación.

## v1.4.1 — 28-dic-2026 · «Todo en horizontal»
- **Creador de mundos en dos columnas** (resumen y acciones a la izquierda, opciones a la derecha): ya no se sale de la pantalla ni corta los botones.
- **Pausa en dos columnas**, ayuda en dos columnas y ajustes adaptados; todas las ventanas respetan las zonas seguras del iPad (barra de estado) y se ajustan a iPad, escritorio y teléfono apaisado.
- Estadísticas centradas arriba, sin chocar con la barra de velocidad.
- Nuevo documento `docs/IDEAS-MEJORAS.md` con la lista de mejoras propuestas.

## v1.4.0 — 28-dic-2026 · «Cristal II»
- **Interfaz igual que la maqueta**: iconos de línea propios (`js/ui-icons.js`) en lugar de emojis en herramientas, pestañas, estadísticas, velocidad, acciones, ventanas, pausa y ajustes; cristal claro y esmerilado; herramientas en círculos sin rótulo (el nombre va en el tooltip y junto al pincel); solo la pestaña activa muestra texto.
- Ayuda, creador de mundos y ajustes sin emojis decorativos.
- **Rendimiento (solo se dibuja lo que se ve)**: la hierba se descarta también por el campo de visión de la cámara (antes solo por distancia); no se dibuja el mundo bajo la ventana de Ajustes y con el menú de pausa abierto se dibuja 1 de cada 4 fotogramas.

## v1.3.0 — 28-dic-2026 · «Cristal»
- **Nuevo diseño «Cristal minimalista»** (elegido entre tres propuestas): paneles translúcidos, tipografía fina Outfit, botones en píldora y círculo, acción principal en blanco, sin dorado ni colores por categoría. El mapa es el protagonista.
- Menú principal centrado: logo «your world», botón principal grande y opciones secundarias en fila (Continuar · Opciones · Cómo jugar).
- Minimapa circular, ventanas, ajustes, creador de mundos y pausa rediseñados en cristal.
- Rendimiento: el desenfoque de fondo solo se activa con ratón; en táctil se usan fondos más opacos.
- Nuevo archivo `theme-glass.css` (sustituye visualmente a `theme-game.css`).

## v1.2.0 — 27-dic-2026 · «Your World»
- **Nuevo nombre: Your World** (menú, pausa, ayuda, PWA, README).
- Casillas de poder y pestañas con **color por categoría** (Mundo verde, Seres azul, Poderes naranja, Reino turquesa), brillo y relieve.
- Logo nuevo con contorno limpio y cinta dorada; menú con nubes y destellos animados, botones que entran en cascada.
- Sonidos de interfaz (clics suaves, respetan el ajuste de sonido), animaciones de entrada en ventanas y paneles, viñeta cinematográfica sobre el mapa.

## v1.1.0 — 27-dic-2026
- **Solo horizontal**: en vertical aparece un aviso «Gira tu dispositivo» y la simulación se pausa; el manifest de la PWA fija la orientación a horizontal.
- **Interfaz «el mapa manda»**: franja superior fina (menú, velocidad, resumen y acciones), barra inferior de pestañas que abre el panel de poderes y lo cierra al elegir uno; el resumen de estadísticas se despliega al tocarlo; minimapa pequeño.
- **Nuevo diseño visual** (sin pixel art): tipografías Lilita One + Nunito, paneles de cristal verde-azulado con acentos dorados, sin violeta.
- Nueva isla de fondo en el menú principal, generada con el propio motor.

## v1.0.0 — 27-dic-2026 · «Génesis»
- Nueva identidad: **Génesis 3D** y tema de interfaz estilo videojuego.
- Menú principal y HUD rediseñados.
- App instalable (PWA): icono propio, funciona sin conexión.
- Número de versión visible en el juego y botón **Buscar actualizaciones**.

## v0.9.2 — 27-sep-2026
- Navegación de menús con el mando (D-pad + A) y corrección en el HUD (PR #1, #2).

## v0.9.1 — 26-sep-2026
- Empaquetado para Hostinger (copia de assets al build, scripts de instalación, workflow de zip).

## v0.9.0 — 17-sep-2026
- Versión móvil: UI dedicada a teléfono (bandeja de herramientas colapsable, barra superior colapsable), cámara táctil, orientación horizontal.

## v0.8.1 — 17-sep-2026
- Mejoras visuales: tutorial, filtros, cielo, árboles, campos, comerciantes y escaleras.

## v0.8.0 — 16-sep-2026
- Base del proyecto: mundo procedural, 17 tipos de criaturas, civilizaciones, 52 poderes, guardado versionado.
