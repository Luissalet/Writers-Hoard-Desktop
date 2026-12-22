# Writers Hoard — Escritorio

La sonda de solo lectura `writer_link_health` comprueba la conexión HTTP autenticada del agente sin argumentos ni abrir proyectos, emitir eventos de auditoría ni actualizar el uso de la clave.

Una aplicación de escritorio local para escribir libros y construir mundos: manuscritos, un Códex de fichas, mapas, líneas de tiempo, tablas y una wiki sin conexión, con un puente de IA para que asistentes externos trabajen en el mismo proyecto.

[English](README.md) · [Empezar](#empezar) · [Conexión con Faustus](#conexión-con-faustus-y-la-familia-hoard) · [Puente de IA](docs/AI-BRIDGE.md) · [Autoría de mundos](docs/WORLD_AUTHORING.md)

## Qué es

Writers Hoard es una app Electron (React, Vite y Dexie, la misma base de código que la versión web) que guarda todo en tu ordenador. Supera el límite de almacenamiento del navegador, incluye descargadores de medios reales (`yt-dlp`, `gallery-dl`) y un motor de documentos en Rust, y no necesita ningún servidor aparte. Los proyectos son mundos: cada uno tiene sus manuscritos, su Códex, mapas, líneas de tiempo y herramientas, con épocas con nombre opcionales sobre una base compartida.

Es además el plugin Writer de la familia Hoard. Absorbe como módulos independientes las antiguas apps de ficción interactiva, biblioteca y edición, y expone un puente de IA local (MCP) con herramientas nativas para leer y editar el proyecto, con deshacer para lo que cambie un asistente.

## Qué hace

**Escritura**
- La página del capítulo: una hoja con la prosa en una letra de lectura, los motivos y las peticiones al margen, y la ficha del capítulo al lado. Una sola fila de mandos, hoja clara o de noche, página continua o paginada. El modo de escritura deja solo la hoja; se puede atenuar lo que no sea el párrafo o la frase, y mantener quieta la línea en la que se escribe. **Inicio** se abre por las últimas líneas escritas.
- La portada de cada proyecto: la última página que se tocó y el libro tendido, un trozo por capítulo, tan ancho como largo es y más claro u oscuro según esté terminado, en borrador o en idea. Las flechas lo recorren y cada trozo abre su capítulo.
- El esquema se escribe como un texto: Intro abre otra línea, Tab la mete dentro de la anterior y Mayús+Tab la saca; se arrastra, se pliega y cada línea lleva su estado y su capítulo. Las semillas se ven como tramos sobre la historia, de donde se plantan a donde se pagan, y el arco de un personaje, como el camino de lo que cree a lo que es verdad.
- Propuestas en el texto: lo que un agente quiere cambiar se ve en su frase, tachado lo que quita y en color lo que pone, con el motivo al margen. Se decide una a una o todas, con botones o con el teclado (J y K para pasar, A conserva, X descarta, Z deshace; desde el texto, con Alt), sin mover el cursor ni perder el formato. También en el título, la sinopsis, las fichas del Códice y el libro entero.
- Lo que un agente escribió directamente en un capítulo o una ficha queda apuntado frase a frase, con lo que había. **Cambios**, en el Hub, lo enseña y deshace lo que quieras, una frase o un encargo entero, sin tocar lo que hayas escrito después.
- Pedir un cambio al margen: se marca un pasaje, `Alt+O`, y se escribe qué debe cambiar. Lo hace el modelo en ese momento, el turno de noche de Faustus o el primer agente que mire el margen, y la respuesta llega como propuesta en ese mismo sitio. Lo que se deja para la noche espera si Faustus no está, y sale cuando vuelve. «Así no» (N) lo pide otra vez con lo que falló. Una pregunta se contesta al margen y no toca el texto. Lo que suena a escrito por una máquina se corrige antes de enseñarlo.
- Expedientes de producción de un personaje, una escena o un lugar en un capítulo, con hora, estilo visual, referencias aprobadas y detalles que se deben conservar. Pueden consultarse por MCP y enviarse como borrador al estudio.
- Editor de documentos enriquecido: estilos, fuentes, colores, tablas, notas al pie, saltos de página, un menú «/» con 26 bloques (llamadas, cajas de lectura en voz alta, mensajes, cartas, bloques de preparación de partida), capítulos con antetítulo e imagen de cabecera, varios manuscritos por mundo.
- Motor de documentos nativo (Rust) para DOCX, PDF y otros formatos, panel de Cambios con propuestas ancladas, estilos editoriales con nombre, encabezados y pies, ortografía local en español y gramática opcional (LanguageTool, requiere Java 17+), y una comprobación de documentos contra reglas de documentación.
- Por dónde ibas: al abrir un capítulo que llevas días sin tocar, el cursor vuelve a su sitio y un aviso dice la última frase que escribiste, qué te quedaba a medias y qué tenías abierto al lado (con el Hub de la familia en marcha).
- Continuación sugerida (texto fantasma): desactivada por defecto, solo con modelos locales, Tab para aceptarla.
- Notas con listas de tareas y tableros kanban, diario, storyboards, planificador de vídeo, lectura beta con personas y auditoría de punto de vista.
- Continuidad: los viajes de cada personaje comprobados contra las fechas del mundo de los capítulos con el motor de rutas (tramos imposibles marcados en el mapa y fecha mínima válida propuesta) y libro de estado por capítulo: dónde está cada personaje, qué sabe, qué lleva, su estado físico y si vive, con comprobación de contradicciones.
- Repaso de la prosa: subraya en el capítulo lo que suena a máquina (frases de molde, moralejas, enumeraciones, calcos), dice por qué al margen y deja conservar el arreglo, pedir otra redacción o descartar la marca. Con tu voz calculada de tus propios capítulos, en tu equipo y cuando lo pides, dice en qué se aparta cada página y escribe como tú. Ver [docs/PROSE.md](docs/PROSE.md).
- Voz por personaje: perfil de los diálogos de cada personaje sacado del manuscrito (longitud de frase, léxico propio, muletillas, tratamiento, registro), parlamentos que suenan a otro y prueba ciega de quién dice qué.
- Lectura con reparto: el capítulo leído con una voz para el narrador y otra para cada personaje, siguiendo el texto por frases. Distingue narración, diálogo y pensamiento, dice quién habla y se corrige a mano desde la propia barra. Las voces las pone Boltagon, se proponen según la ficha y se guardan en ella. Se empieza en el cursor, se salta, se repite, se cambia la velocidad y se exporta el capítulo a MP3, M4B, WAV u Opus con subtítulos y marcas.
- Quién sabe qué: qué ha visto, oído o leído en su ficha cada personaje hasta una página, con la cita. La frase que usa algo que su personaje no puede saber se subraya, y se resuelve allí mismo: se lo contaron fuera de escena, estaba delante, lo deduce o es a propósito.
- Personajes que hablan igual: cada pareja comparada con cifras (longitud de frase, tratamiento, signos, muletillas) y con las frases que podría decir el otro.
- Ensayo de escena: escribes el arranque, eliges quién está, qué quiere y qué calla, y los personajes la improvisan. Cada uno solo sabe lo que ha vivido hasta esa página y habla como en el libro; los demás no ven lo que piensa, y tú sí. Se pausa, se corrige a un actor («no lo diría así», «está mintiendo»), se mete un imprevisto, se cambia el objetivo, se vuelve atrás y se prueba otra rama. Al final lees las tomas en paralelo y eliges una, o la montas con turnos de varias; se cuenta con tu manera de narrar y va al capítulo como propuesta. También en voz alta.
- Lectores que no han leído el final: un grupo con gustos, paciencia y memoria distintos lee la novela en orden, y cada uno solo sabe lo que ha leído y aún recuerda. En el margen, junto a las palabras: dónde se pierden, dónde vieron venir el giro y por qué pista, qué promesa se quedó sin cerrar, a quién confunden con otro, qué se saltan, dónde dejarían el libro y en qué no están de acuerdo. Dos líneas, interés y comprensión, acompañan al texto. Al cambiar una escena la releen los mismos con lo que recordaban entonces, y se ve qué ha dejado de pasarles. Se les pregunta y contestan desde esa página. Pueden leer de noche. Ver [docs/BETA-READING.md](docs/BETA-READING.md).
- Radiografía de ritmo: diálogo, narración y descripción, longitud y densidad de acción por escena y capítulo, en una curva sobre los hitos del esquema que señala los tramos planos o desequilibrados; la tensión de cada escena se puede fijar a mano.
- Deriva del plan: cada capítulo escrito frente al hito del esquema que debía cumplir (quién, dónde, promesas), hitos sin capítulo, capítulos fuera del esquema y el hito actualizado desde el capítulo cuando el autor lo acepta.
- El cajón: lo que se corta de un capítulo (una frase, un párrafo, una escena o lo que quitó un agente) se guarda solo, con su sitio, su fecha y lo que tenía alrededor; el tecleo y las erratas, no. Se hojea por personaje, lugar, tono o capítulo, se busca, y cada pasaje puede volver al capítulo o empezar algo nuevo. Ver [docs/CUTS.md](docs/CUTS.md).
- Importaciones: carpetas Markdown de Obsidian, Notion, World Anvil y Campfire, documentos mixtos, texto pegado, PDF con texto y manuscritos ePub.

**Construcción de mundos**
- Códex de fichas tipadas con propiedades, alias, tipos privados, fichas congeladas, relaciones, grafo del mundo, genealogía y árboles familiares.
- Fichas por rasgo y capítulo: el aspecto, la ropa, la edad, la voz y el carácter cambian desde una página, y la ficha dice cómo es alguien en cualquier punto de la historia. Lo que el libro cuenta y la ficha no recoge («se había cortado el pelo», «el faro había ardido») se propone a su lado: lo encuentran reglas, sin modelo, y en un capítulo puede buscarlo también el modelo. **En las demás apps** reúne los retratos, voces, figuras y sprites hechos con una ficha, cada uno con su momento, dice cuáles ha dejado atrás un capítulo posterior y por qué, y los rehace al lado de los que había.
- Generador de mundos y cartografía: mundos generados con etiquetas editables, sellos, caminos, ríos, niebla por capítulo, viajes planificados con el ritmo propio del mundo, ciudades, hojas regionales, vista 3D y mapas clásicos dibujados o sobre imagen con chinchetas, regiones, rutas y herramienta de medición. El tiempo y el cielo siguen la semilla y el calendario del mundo; la ficha del lugar conecta relieve, materiales, alimentos, lenguas, mercados cercanos y escenario del capítulo. El tiempo de la fecha puede retrasar los viajes de forma opcional. Una simulación de historia por semilla levanta y derriba reinos a lo largo de los siglos, explica cada ruina y propone sus reinos, guerras y gobernantes como fichas del Códex y acontecimientos de la línea de tiempo. En Historia, Comparar años resalta en ámbar los territorios cuyo dominio cambia y permite localizar cada lugar y consultar sus acontecimientos. Los mapas intramundo dibujan lo que una cultura o un lugar conocía en una fecha, con sus propios nombres para los lugares ajenos, y se exportan a PNG, SVG y PDF o abren un capítulo. Las maquetas en relieve recortan un trozo del mundo (isla, rectángulo, círculo o hexágonos que encajan) y Vulcan lo convierte en una pieza para imprimir, con costa, ríos, poblaciones y nombres, y si quieres con el viaje hasta un capítulo y nubes sobre lo que aún no se conoce; si el mundo cambia, la maqueta lo dice y se rehace.
- Líneas de tiempo con calendarios propios, lunas, épocas, repeticiones, bandas y vistas guardadas; árboles de relaciones; gráficos de radar; diccionarios y glifos de lenguas inventadas; tablas tipadas y hojas de cálculo con fórmulas e importación y exportación de Excel.
- Anotaciones y comentarios con estado de lectura y chinchetas en tableros; tableros con fichas, audio y vídeo.
- SDK de herramientas locales: crea tus propias herramientas como documentos Source con campos, índices, tutoriales, iconos, traducciones y audio. Ver [docs/local-tool-sdk.md](docs/local-tool-sdk.md).

**Mesa de juego y ficción interactiva**
- Fichas de personaje de D&D 5e, Daggerheart y La llamada de Cthulhu 7e, compendio SRD 5.2 sin conexión, encuentros y seguimiento de combate, bandeja de dados, generadores de nombres y reglas por mesa.
- Juega tu novela: sé uno de sus personajes durante diez, veinte o cuarenta minutos. Lo que intentas con tus palabras puede fallar, los demás siguen con sus planes, los secretos salen si los buscas, se puede volver a cualquier página y lo que te guste vuelve al libro como propuesta. Ver [docs/PLAY.md](docs/PLAY.md).
- Ficción interactiva: mundos, continuidad, sesiones, dados, hilos, relojes, narración, voz e ilustraciones, cada uno con su propio interruptor. Ver [docs/FICTION.md](docs/FICTION.md).

**Investigación**
- Proyectos de investigación con fuentes graduadas y retractables, afirmaciones derivadas de extractos registrados, cronología con contradicciones, hipótesis rivales, búsquedas de entidades en Wikidata e informes en Markdown con comprobación de citas. Las personas privadas nunca se enriquecen.
- En Resumen → Producir → Citas, «Importar desde Mopple» permite elegir pasajes de una lista de lectura o pegar el paquete copiado. Cada pasaje conserva la cita literal, la fuente, la revisión y su ubicación. También se admiten dosieres de Coase y paquetes de fuentes y afirmaciones para citar en el manuscrito.

**Publicación y exportación**
- Wiki sin conexión con perfiles con nombre, 20 paletas, diseños de terminal, mapas con zoom y ediciones locales con lista de cambios.
- El manuscrito compuesto como libro impreso: cinco interiores con sus tipografías, pliegos sobre una misma rejilla que se mueven mientras escribes, un clic de la página a su párrafo, las marcas de un corrector de pruebas con las correcciones seguras a un botón, y un ajuste que cierra renglones abiertos y sílabas sueltas. Archivos: PDF para leer, PDF para imprenta (sangre, marcas de corte, solo tinta negra), la cubierta entera con el lomo calculado por páginas y papel, y EPUB 3. Ver [docs/SETTING-BOOKS.md](docs/SETTING-BOOKS.md).
- Exportación de libros a HTML, PDF, DOCX y ePub con portadas, estilos de libro y vistas previas por dispositivo; compilador de biblia del mundo; exportación del mundo entero a Markdown en un ZIP; exportación por ficha; copias de seguridad del proyecto en JSON y ZIP.
- Traducción del libro a otra lengua, entre las que quieras. Una carta por libro, sacada del manuscrito y corregible: narrador, tiempo verbal, medidas, comillas, quién trata de tú o de usted a quién y desde qué escena, y cómo habla cada personaje. Cada escena pasa por un borrador, un contraste con el original y una lectura de la traducción sola. Los dos textos se leen a la par, frase con frase, y al margen esperan los juegos de palabras y refranes con dos o tres salidas. Tocar una palabra enseña qué se decidió y dónde más sale; cambiarla propone el cambio en todo el libro. Si el original cambia, solo queda vieja la frase tocada. Sin modelo se comprueban frases que faltan, cifras, nombres, palabras decididas, diálogos que cambian de dueño, comillas y longitud. Sale a EPUB, DOCX y PDF, sola o con el original al lado o debajo. Un agente puede traducir con el modelo de la app o a mano, y traducir cualquier otro texto.
- Módulos de biblioteca y publicación con enlaces de lectura, papeleo y herramientas PDF (mediante Links Hoard y Kafka's Hoard), inicialmente apagados.

**Asistencia**
- Panel de copiloto de Faustus compartido en la app, ajustes de IA para el modelo de la familia a través del Hoard Hub (el que se usa hasta que elijas otro), proveedores por API, modelos locales y tu propia suscripción de Claude o Codex, estudio de imágenes, audio local (paisajes sonoros, sonidos del lector) y síntesis de voz.
- Temas del espacio de trabajo, cualquier herramienta abierta al lado del capítulo, en pestañas y con la división que se arrastra, visitas guiadas, biblioteca de recursos con seguimiento de uso y compresión, y actualizaciones automáticas.

## Empezar

Requisitos: Node.js y npm; Windows es la plataforma principal. La gramática necesita Java 17+; compilar el motor de documentos necesita la cadena de herramientas de Rust fijada.

```bash
npm install            # instalación única de dependencias
npm run fiction:setup  # worker de desarrollo; incluido en las versiones instaladas
npm run fetch:bin      # descarga yt-dlp + gallery-dl en resources/bin/
npm run verify:quick   # tipos de renderer/Electron, lint, conformidad
npm run dev:desktop    # servidor Vite + ventana Electron (HMR)
```

En Windows, `setup.bat` hace la preparación única y `run.bat` arranca la app sin reinstalar. `npm run dev` ejecuta solo la app web en el navegador. Los instaladores se generan con `npm run dist` en `release/`; las versiones y la actualización automática se describen en [docs/RELEASES.md](docs/RELEASES.md).

## Conexión con Faustus y la familia Hoard

- **Gestos comunes.** En cualquier lista (proyectos, capítulos, fichas, notas), **Espacio** enseña un vistazo, `Ctrl+K` abre una paleta con lo que se puede hacer con lo elegido, a dónde ir, lo que hay en la biblioteca con esas palabras y lo que se puede crear; arrastrar lleva la cosa a otra app o a la bandeja. Con capítulos elegidos, lo que se escribe en la paleta se les puede pedir como cambio. El módulo lo sirve la propia ventana; sin el Hub, siguen los gestos que no lo necesitan.
- **Plugin.** Writer se declara en [`faustus-plugin.json`](faustus-plugin.json) (id `writer`). El Hub arranca la copia de código fuente y activa el puente de IA en un perfil nuevo. Cambia el ajuste en **Ajustes > Puente de IA**. El puente escucha en `127.0.0.1:8766` por defecto y guarda el token en tu perfil. Faustus lanza el adaptador stdio de la compilación de código fuente.
- **Producción editorial.** El catálogo de puestos recoge el relevo del encargo al expediente, el manuscrito, el cotejo de continuidad y la maquetación a PDF o EPUB.
- **Herramientas MCP.** El puente expone herramientas `wh_*` que cubren la creación de proyectos y el contexto, escritos, fichas del Códex, notas, esquemas, mapas y generación de mundos, líneas de tiempo, tablas, tableros, anotaciones, recursos, importaciones y exportaciones, publicación, investigación, temas y el SDK de herramientas locales; más las herramientas de ficción. Las escrituras se comprueban por revisión y se pueden deshacer. Se pueden crear y revocar claves de acceso con nombre por cliente. Referencia completa: [docs/AI-BRIDGE.md](docs/AI-BRIDGE.md).
- **Copiloto de Faustus.** El copiloto de escritorio monta el panel de chat compartido de Faustus; Faustus gestiona conversaciones, modelos y memoria, y Writer aporta el proyecto, el manuscrito y la selección en vivo. `WH_FAUSTUS_URL` elige el servicio (por defecto `http://127.0.0.1:7000`). Ver [docs/FAUSTUS-COPILOT.md](docs/FAUSTUS-COPILOT.md).
- **Asistentes externos.** Claude Desktop, Codex o Gemini CLI pueden conectarse al puente; **Ajustes > Puente de IA** da la configuración de cada cliente. Ver [docs/ai-external-connection.md](docs/ai-external-connection.md) y [docs/ai-subscriptions.md](docs/ai-subscriptions.md).
- **Traspasos.** Un personaje del Códex puede enviarse a Prospero's Hoard como miembro del reparto, un storyboard como producción, y un mundo puede ir y volver de Scheherazade como documento neutro `hoard.world/1`. Las importaciones crean registros nuevos y se pueden deshacer.
- **Otros Hoards.** Links Hoard, Kafka's Hoard y el Hoard Hub se encuentran a través del hub; una barra indica si cada uno está en marcha y lo arranca. El Hub arranca Writer desde este código fuente (`scripts/dev-desktop.mjs --hub`): con la ventana ya compilada (`dist`) si el código no ha cambiado desde entonces y, si ha cambiado, desde el código, mientras la compila para la próxima vez (`node scripts/build-renderer.mjs` lo hace a mano). `npm run dev:desktop` abre siempre desde el código. Su adaptador MCP es la compilación del repositorio.
- **Skills.** La app lleva skills de la biblioteca de la familia para los agentes conectados: `manuscript-continuity-edit`, `writing-plans`, `notes-from-templates` y otras para sus módulos absorbidos.
- **Búsqueda en la biblioteca.** Writer Desktop consulta Mopple para buscar en carpetas y páginas guardadas. Verifica los pasajes con el índice local y conserva los originales, las citas y la lectura por página o sección. Si el servicio está desconectado o el índice aún difiere, responde la biblioteca local. Las conversaciones y los estantes ZIM se consultan en local. Tanto `library_search` como `GET /api/search` indican en `backend` qué motor ha respondido. En el módulo de biblioteca, `GET /api/knowledge/settings` muestra el ajuste y `PUT /api/knowledge/settings` acepta `{"backend":"mopple"}`, `local` para usar el índice local o `shadow` para comparar en segundo plano conservando la respuesta local. El ajuste guardado prevalece sobre `WH_KNOWLEDGE_DEFAULT`.
- **Obras de consulta sin conexión (ZIM).** La Biblioteca admite ficheros `.zim` (Wikipedia sin conexión, Wikibooks, manuales técnicos del catálogo de Kiwix) como estanterías de solo lectura: **Biblioteca > Fuentes > Consulta sin conexión** recibe la ruta del fichero, enseña su título, idioma, número de artículos y si trae índice de texto completo, y lo añade. El fichero se lee en su sitio; no se copia ni se reindexa. **Buscar** tiene el filtro «consulta sin conexión»; una búsqueda normal añade además hasta tres resultados de las estanterías, y un resultado de consulta abre el artículo junto a la lista en párrafos numerados (§n), situado en el que coincide, con la cita `[«Artículo» · obra · §n]` a un clic. Los agentes tienen `library_references`, `library_reference_add`, `library_reference_search` y `library_reference_read`, y `library_search` acepta `source="zim"`, así que la búsqueda federada de la familia y Faustus llegan a la enciclopedia sin salir a la web. REST: `POST /api/sources/zim`, `GET /api/sources/zim/describe`, `GET /api/sources/zim/search`, `GET /api/sources/zim/{id}/article`. Necesita `libzim` en el entorno de la biblioteca (`publishing/requirements.txt`). Pruebas: `tests/test_borges_zim.py`.
- **Valores por defecto.** Un perfil que nunca se ha usado arranca con la Biblioteca encendida (su servicio sigue sin arrancar hasta que se usa la Biblioteca por primera vez); un perfil existente conserva lo que tenía. En un perfil existente, activa el interruptor de **Biblioteca y publicación > Biblioteca**. `WH_PUBLISHING_DEFAULTS=off` deja apagado un perfil nuevo.
- **Estado de lectura para el Hub.** `GET /api/knowledge` en el puente (con token) responde `{ ok, knowledge }` con el motor seleccionado y los contadores de comparación (`backend`, `effective`, `comparisons`, `mean_overlap`, `errors`, `mopple_reachable`, `dropped` y `last_error` como código corto) cuando el servicio de la Biblioteca ya está en marcha, y `{ ok }` en cualquier otro caso. Nunca arranca el servicio ni enciende un módulo. El manifiesto lo declara como `x-family.status_path: {"library": "/api/knowledge"}`, así que el panel **Memoria central** del Hub lista el carril de la biblioteca de Writer.
- **Abrir por URI.** El Hub puede entregar a Writer una URI de la familia para que la muestre: `POST /api/family/open { uri, locator? }` en el puente (con token, sin `Origin`). Writer trae su propia ventana al frente (o la crea) y va directamente allí, esté abierta la vista que esté: `hoard://borges/document/<id>` abre el documento de la Biblioteca (un localizador `unit/<n>/chunk/<m>` abre esa unidad), `hoard://borges/collection/<id>` la lista de colecciones, `hoard://writer/project/<id>` el proyecto (con el localizador `engine/<nombre>`, como `engine/play`, se abre en ese motor, que se enciende si el proyecto lo tenía apagado; con `drawer` abre el cajón con lo que se ha quitado de sus capítulos; `book`, como libro impreso), `hoard://writer/<tipo>/<id>` un elemento de cualquier proyecto (`writing`, `codex`, `note`, `map`, `board`, `timeline`, `event`, `relationship`, `scene`, `world`, `outline`, `storyboard`, `biography`, `seed` o `citation`) y `hoard://scheherazade/world/<id>` el motor de historias. Un capítulo admite localizador: `quote/<palabras>` va a ese pasaje y `block/<id>` a una sección recibida. `{}` solo trae la ventana al frente. Solo se acepta una URI: el destino lo decide Writer con su propia tabla y cualquier otra cosa es un `400`. Abrir un documento de la Biblioteca la enciende si estaba apagada. El manifiesto declara `x-family.open_route` y los patrones `x-family.open`.
- **Borradores con citas.** Otra app (Coase, Hypatia, Nightingale, Drucker) puede entregar a un proyecto secciones con su texto, sus citas literales y sus figuras (`draft_from_evidence`). Se convierten en un capítulo de prosa normal y editable: una cita por cada pasaje, colocada tras las palabras que cita, y cada una abre su propia fuente en el sitio exacto. Cuando quien las envió entrega una revisión, se renuevan en su sitio las figuras y los párrafos que nadie ha tocado; el párrafo que has editado conserva tus palabras y la nueva redacción espera al lado para usarla o descartarla. **Fuentes y entregas**, junto al capítulo, lista las secciones, las sube y baja con sus citas y figuras, y abre cada fuente.
- **Enviar un capítulo.** Desde el mismo panel, un capítulo pasa a ser una presentación editable en Cicero, con sus citas y figuras por diapositiva, o se archiva como DOCX en un expediente de Kafka, enlazado con la versión archivada antes. El resultado queda en el capítulo y se abre desde él.
- **Enlaces de la familia.** Una referencia `hoard://` que muestra la app (los resultados de la búsqueda en bibliotecas de Investigación, los relacionados, los resultados de la memoria) es un enlace «App · título»: lo que es de esta app se abre aquí mismo y lo de otra app se abre en ella a través del Hub (si está parada, se arranca antes). `FamilyText` convierte en enlaces las URIs de un texto de solo lectura; nunca se monta sobre una superficie editable.
- **Relacionado en la familia.** La ficha de un documento de la Biblioteca y la página de proyecto listan lo que las otras apps tienen sobre lo que hay en pantalla. La página de proyecto sigue la dirección: un capítulo (`?writing=`) o una ficha del Códex, como un personaje o un lugar (`?entry=`), aporta su título; si no, se usa el título del proyecto. Solo se envía ese título o nombre (una línea, 200 caracteres como mucho), a través del Hub, a la memoria central de la familia. El texto del manuscrito, del Códex y de las notas no se lee para esto ni se envía nunca. Las respuestas se reutilizan dos minutos; si la memoria no está en marcha se dice una vez y no se vuelve a preguntar sola.
- **Búsqueda en la memoria de la familia.** `Ctrl+Mayús+M` (`⌘⇧M`), o el botón de red de la barra superior, busca en la memoria central de la familia desde cualquier vista. Solo se envía lo que escribas. Un resultado abre su lugar exacto: aquí si es de Writer, en su app si es de otra.

## Pantallas

<details>
<summary>Mapas generados</summary>

![Mapa de un mundo generado](docs/worldgen/ejemplos/mundo.png)

![Una región de un mundo generado](docs/worldgen/ejemplos/region.png)

![Una ciudad portuaria](docs/worldgen/ejemplos/ciudad-portuaria.png)

![Vista 3D cercana de un mundo generado](docs/worldgen/ejemplos/3d-cercano.png)

</details>

## Estructura del proyecto

| Ruta | Contenido |
| --- | --- |
| `src/` | Renderer React: páginas, componentes, i18n y `engines/` (una carpeta por área funcional: escritos, códex, mapas, worldgen, líneas de tiempo, tablas, ficción, investigación, publicación y más) |
| `electron/` | Proceso principal, preload, servicio de medios integrado, puente de IA, actualización automática |
| `native/` | Motor de documentos en Rust propio y otros módulos nativos |
| `publishing/` | Motor editorial y de publicación |
| `scripts/` | Scripts de compilación, descarga, pruebas y conformidad |
| `tests/` | Fuentes de las pruebas |
| `docs/` | Guías de puente de IA, autoría de mundos, editor, publicación, ficción, SDK y versiones |
| `skills/` | Procedimientos para los agentes conectados |
| `resources/` | Binarios incluidos (los descarga `fetch:bin`) y recursos |

## Desarrollo

| Script | Qué hace |
| --- | --- |
| `dev` / `dev:desktop` | Solo app web / Vite + Electron con recarga en caliente |
| `build` / `build:desktop` | Comprueba tipos y compila el renderer / compilación completa de escritorio |
| `typecheck:renderer`, `typecheck:electron` | Comprobaciones de tipos |
| `lint:shipping` | Lint contra la base de referencia versionada (los problemas nuevos fallan) |
| `conformance` | Comprueba registro de motores, esquema, idiomas, copias de seguridad y declaración de binarios |
| `verify:quick` | Ambas comprobaciones de tipos, lint y conformidad |
| `verify:release` | Auditoría de dependencias, comprobaciones rápidas, pruebas críticas, compilación de producción y presupuesto de bundle |
| `test:critical` | Pruebas aisladas de Electron para migración, copias, recuperación y renderizado |
| `test:inquiry`, `test:family`, `test:ghost`, `test:subscriptions`, `test:worldgen` | Suites específicas por área |
| `test:press` | El motor de libros: páginas, pruebas, cubierta, archivo de imprenta y EPUB, y su ventana |
| `test:packaged` | Prueba de humo de la app de escritorio compilada con un perfil temporal |
| `fetch:bin` | Descarga `yt-dlp` y `gallery-dl`, verificados contra sumas fijadas |
| `dist` / `dist:publish` | Genera un instalador / firma y publica una versión |

La integración continua (`.github/workflows/ci.yml`) verifica, prueba y compila en cada push. Las versiones publicadas para Windows exigen credenciales de firma de código; `npm run dist` local genera instaladores sin firmar.

## Datos y licencia

Los datos del proyecto viven en el perfil de la app (IndexedDB más medios), con copias ZIP rotativas en `%APPDATA%/writers-hoard/backups`; los módulos nativos pueden reubicarse en `data/native/<módulo>`. La sincronización con Google Docs es opcional; todo lo demás funciona sin conexión. Los avisos de terceros están en [`THIRD_PARTY/`](THIRD_PARTY) y el contenido SRD se acredita bajo CC BY 4.0.
