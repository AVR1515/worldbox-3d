# Plan v2 — Rediseño, rendimiento móvil y paridad de funciones

Fecha: 27-dic-2026. Objetivo: que el juego se sienta como un juego comercial (menú, HUD), corra fluido en móviles/tablets de gama media y cubra el abanico de funciones del género «god sandbox» que popularizó WorldBox.

**Principio:** se toma como referencia la *variedad de mecánicas* del género. Nombre, arte, iconos, textos e interfaz son propios (la app se llama **Your World**; el repositorio conserva su nombre).

## 1. Qué es WorldBox y por qué funciona (investigación)

Fuentes: [Steam](https://store.steampowered.com/app/1206560/WorldBox__God_Simulator/), [Wikipedia](https://en.wikipedia.org/wiki/WorldBox), [App Store](https://apps.apple.com/app/id1450941371), [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/Videogame/WorldBox). Buena parte viene de texto de marketing de la propia tienda.

- **Sin objetivos ni límites**: el jugador es un dios con poder casi ilimitado; muchos poderes no cuestan maná ni recursos. Es un juguete/sandbox, no una campaña.
- **Civilizaciones autónomas**: razas (humanos, orcos, elfos, enanos) fundan reinos, colonizan, navegan a otros continentes, hacen guerras, alianzas y sufren rebeliones. El jugador observa historias emergentes.
- **Criaturas con rasgos y necesidades**: animales buscan comida, reyes codiciosos quieren más tierra; hay criaturas fantásticas (demonios, esqueletos, zombis, dragones, OVNIs, un cangrejo gigante controlable).
- **Poderes agrupados en pestañas**: Creación de mundo (pinceles de terreno/biomas), Civilizaciones, Criaturas, Naturaleza y desastres, Destrucción (explosivos hasta nucleares, meteoritos, rayos, tornados, lluvia ácida, plaga, terremoto, volcán), Otros.
- **Capas de información** (mapa político, culturas, religiones), **leyes del mundo**, inspección de cualquier criatura/ciudad/reino, guardado de mundos.
- **Bucle de juego**: crear → observar → intervenir (bendecir o destruir) → ver consecuencias. Los «momentos de humo»: un meteorito sobre una ciudad enemiga, una guerra que estalla por una frontera.

## 2. Estado de Your World frente a ese catálogo

Ya existe (ver `FASE-A-COMPARACION-WORLDBOX.md`): 52 poderes, reinos/alianzas/guerras/conquista, clanes, familias y genes, culturas/idiomas/religiones emergentes, barcos, minerales, desastres, leyes del mundo, capas 3D, minimapa, 3 ranuras de guardado, ajustes de calidad, controles táctiles y mando.

Huecos prioritarios para sentirse «completo»:

| Prioridad | Hueco |
| --- | --- |
| Alta | Menú principal, creador de mundos y HUD con aspecto de juego real (iconografía propia, animaciones, pestañas de poderes claras) |
| Alta | Rendimiento en móvil/tablet (mundos grandes) |
| Alta | PWA instalable y offline ✅ (hecho) |
| Media | Panel de estadísticas con gráficas temporales; visor de genealogía; historial de guerras |
| Media | Edición manual de culturas/religiones/idiomas; edificios especiales (templos, escuelas, bibliotecas) |
| Media | Más criaturas fantásticas (dragón, demonio, OVNI, criatura gigante controlable), más rasgos individuales |
| Baja | Mutaciones/ascensión, reproducción alternativa, logros, variantes de lluvia |

## 3. Hoja de ruta por etapas

1. **PWA** ✅ — manifest, iconos (any + maskable + Apple), service worker con precarga del shell y caché bajo demanda de modelos, botón «Instalar app», accesos directos (Continuar / Nuevo), funciona sin servidor.
2. **Rendimiento móvil** — perfil de calidad automático según dispositivo (`navigator.hardwareConcurrency`, `deviceMemory`, GPU, pantalla táctil): sin sombras/AO/bloom, pixel ratio ≤1.25, menos distancia de dibujo de vegetación, tope de población por perfil, simulación en pasos más espaciados para entidades lejanas; medir con el panel F3 en un mundo Grande y Gigante.
3. **Menú principal y creador de mundos** — escena 3D viva de fondo (cámara orbitando un mundo generado), logo propio, transiciones, creador con tarjetas visuales y previsualización del mapa, presets («Isla tranquila», «Mundo en guerra», «Caos»).
4. **HUD del juego** — barra inferior de pestañas de poderes con iconos SVG propios, panel de poder activo con tamaño/forma de pincel, barra superior compacta (día, población, velocidad), paneles con estilo unificado, adaptativo a móvil/tablet.
5. **Profundidad de simulación** — estadísticas y gráficas, genealogía, edificios de culto/saber, criaturas fantásticas controlables, más rasgos.

## 4. Cómo se mide el éxito

- Mundo Grande a ≥30 FPS estables en un móvil de gama media (objetivo) y ≥55 en escritorio.
- Lighthouse PWA instalable; carga offline tras la primera visita.
- Menú y HUD revisados con capturas en 360×640, 820×1180 y 1920×1080.
