# Writer publishing workspace

En Source compartido, pegar varios párrafos en bloques de texto raíz consecutivos o dentro de un mismo elemento de lista conserva el texto de ambos extremos y el formato del portapapeles. Si pegas en un encabezado, el primer bloque conserva su nivel y los siguientes son párrafos normales. Un solo Deshacer recupera el contenido anterior. El pegado lee la selección visible al llegar el evento, aunque acabe de cambiar con el teclado.

## Family layer: read status, open by URI, links, related and memory search

- `GET /api/knowledge` (bridge, token): the library's backend and comparison counters when its worker is already up, `{ ok }` otherwise. Never starts a worker or a module (`PublishingService.knowledgeBlock()`, 800 ms limit, reused 10 s). Declared as `x-family.status_path: {"library": "/api/knowledge"}`.
- `POST /api/family/open { uri, locator? }` (bridge, token, no `Origin`): brings the window forward (creates it when there is none) and shows the item at once. Destinations come from one table (`src/services/familyOpen/targets.ts`): library document and unit, collections list, project, any project item (`WRITER_ITEMS`: writing, codex, note, map, board, timeline, event, relationship, scene, world, outline, storyboard, biography, seed, citation; its project is looked up when it opens), story engine. A chapter takes the locators `quote/<words>` and `block/<id>`. `{}` only focuses. Declared as `x-family.open_route` plus `x-family.open` patterns.
- Internal route `/open?uri=&locator=`: the same table, from inside the app.
- IPC (main window only): `family:pendingOpen`, `family:open` (another app's item through the Hub, `POST /api/open` with `start: true`), `family:recall` (`GET /api/open/recall`, the central memory; it is never started from here).
- `FamilyLink` / `FamilyText`: `hoard://` references as links «App · title» in read-only views.
- «Related across the family»: library document view (title only, `borges` items left out) and project page (title of the project, or of the chapter or Codex entry the address names; `writer` items left out). No manuscript, Codex or note text is read or sent.
- Family memory search from any view: `Mod+Shift+M` or the top-bar button; only the typed query is sent.
- Defaults: a never-used profile starts with the Library on; `knowledge.backend` reads as `mopple` in Writer Desktop until a value is stored. An existing profile: one click on the Library's power switch.
- Tests: `npm run test:family-open` (main-process rules and service, the two bridge routes over HTTP, the renderer components) and `tests/test_borges_mopple_shadow.py`.

## Traducción del libro

- Motor `translation`. Una traducción (`translations`) guarda la carta y las palabras decididas; cada capítulo (`translatedChapters`), sus frases con el original del que salieron. Se compara al leer: solo queda vieja la frase cuyo texto cambió, aunque se muevan las demás.
- Pasadas por escena: borrador, contraste con el original (recibe lo que ven las reglas), lectura de quien solo ve la traducción y última palabra. Se puede parar y seguir; el mismo fallo tres veces la detiene y lo dice.
- Nada pisa una frase escrita por el autor: llega como propuesta, para conservar, descartar o deshacer.
- `hoard://writer/translation/<id>` abre los dos textos. La familia la lista como libro traducido y la recibe en EPUB, DOCX, PDF y Markdown. `wh_translate_text` traduce un texto suelto de cualquier app.
- Herramientas en [docs/AI-BRIDGE.md](docs/AI-BRIDGE.md#4-catálogo-de-herramientas). Código en `src/services/translation/` y `src/engines/translation/`; prueba: `npm run test:translation`.

## Expedientes de producción

En «Editar proyecto» se guarda el estilo visual del mundo. En los metadatos
del capítulo se guardan la hora local y los detalles que se deben conservar,
uno por línea. «Expediente de producción» envía una escena, personaje o lugar
como borrador con sus referencias aprobadas. La app de escritorio usa el
puente de la familia, y permite deshacer el traspaso mientras el borrador
siga intacto.

Desde MCP, `wh_create_project` da de alta el proyecto. `wh_production_dossier`
compila el expediente, y `wh_production_to_prospero` prepara el borrador.
El [contrato del expediente](docs/AI-BRIDGE.md#expedientes-de-producción)
describe los campos y su procedencia.

## Secciones recibidas con sus fuentes y envío de capítulos

- `draft_from_evidence` recibe el sobre de la familia (`v, request_id, flow_id, origin, scope, project, payload`) con `payload.project` (`hoard://writer/project/<id>`, con `locator: writing/<id>` para escribir en un capítulo) y `payload.sections` (`key, heading, body, citations[], figures[]`). Crea un capítulo o renueva el que ya tiene esas secciones (misma `origin.uri` y `key`). `family_delivery_get {request_id}` devuelve el resultado sin repetirlo. Códigos: `request_mismatch`, `project_missing`, `writings_off`, `sections_empty`, `atlas_unavailable`, `revision_unavailable`, `writing_changed`.
- Una revisión renueva los párrafos que siguen como llegaron, las figuras (conservan ancho, marco y alineación) y la revisión de cada cita. El párrafo editado se queda y la redacción nueva espera en `pending`. Lo que el autor quitó no vuelve.
- `wh_get_evidence_draft {id}` lee las secciones en su orden actual, con el estado de cada párrafo y la fuente de cada cita. `wh_edit_evidence_draft {id, action: move|take|keep, section, before?, part?}` las ordena o resuelve lo que espera. Todo se deshace.
- `wh_send_chapter {id, destination: cicero|kafka, atlasProject?, dossier?, newDossier?}` envía el capítulo con sus citas y figuras. Los archivos pasan por un proyecto de Atlas. Un capítulo sin cambios no se envía dos veces; en Kafka cada versión enlaza la anterior.
- La interfaz es el panel «Fuentes y entregas», junto al capítulo. Código en `src/services/evidenceDraft/`; prueba en `tests/evidence-draft.browser.ts`.

## Evidencia de un puesto de investigación

`wh_import_evidence` archiva el paquete de evidencia de un puesto de
investigación: con `coaseReportId` pide el dosier a Coase por el Hub; con
`pack` acepta fuentes y afirmaciones con su cita literal. Cada afirmación
queda como evidencia de su fuente, sin tocar la cita, y se cita en un
capítulo con `wh_edit_writing_editorial` (`insertCitation` con `sourceId` y
`evidenceId`) sin reescribir el texto. Si el mismo paquete vuelve con
afirmaciones nuevas, se añaden a su fuente sin tocar las anteriores.
Deshacer quita las fuentes creadas y las afirmaciones añadidas.

Para una lista de lectura, pasa a `wh_import_evidence` el `projectId` y el
`moppleListId` (id o URI de `mopple_reading_lists` con `action=list`).
Devuelve los pasajes archivados con su URI, localizador y revisión, y
`skipped` señala las referencias que no se han podido recuperar.
En Resumen → Producir → Citas, «Importar desde Mopple» permite seleccionar pasajes
antes de guardarlos o pegar un paquete copiado. «Abrir origen» lleva a la
aplicación de origen, que puede mostrar la versión actual. La revisión
citada y el texto literal quedan guardados en el proyecto. El enlace de
Mopple vuelve a la lista. «Procedencia y revisión» muestra las direcciones
y la revisión completa.

Con `nightingale` (`{chart_id}` o `{dataset, columns?, filter?}`) pide a Nightingale por el Hub la tabla de un
gráfico o de un conjunto de datos con su procedencia: una fuente por versión y huella de los datos, una
afirmación por fila con la fila tal como la escribió Nightingale, y la tabla guardada en la fuente.
`insertDataTable` (en `wh_edit_writing_editorial`) la inserta en el capítulo con su cita, sin reescribir
ninguna cifra; deshacer la quita.

## Continuidad del manuscrito: viajes y libro de estado

Panel «Continuidad» junto al capítulo abierto (debajo del Juez), con dos pestañas.

- **Viajes.** Cada personaje aparece donde lo ponen los sucesos de historia del mapa que lo nombran y, en capítulos
  sin suceso, las ubicaciones del libro de estado con punto de mapa. Cada tramo entre apariciones seguidas se calcula
  con el motor de viajes del mundo (terreno, modo habitual del personaje, estación de la fecha, ritmo y perfil del
  mundo) y se compara con los días del calendario propio: imposible, muy justo (más del 75 % de los días), holgado o
  sin datos (capítulo sin fecha, otro mundo, sin ruta, mundo generándose). Enlaces al capítulo, al mapa y a la ficha;
  un tramo imposible ofrece la fecha mínima del capítulo de destino y «Usar esa fecha» (con Deshacer). Un tramo se
  marca como intencionado con una nota. En el mapa, `?trail=<id de ficha>` (botón «Mapa») dibuja el rastro del
  personaje con los tramos imposibles en rojo y los justos en ámbar. En la línea de tiempo (vista Carriles), cada
  viajero tiene un carril de solo lectura «Viajes · <nombre>» con una banda por tramo, del día de salida al de
  llegada, en el color del veredicto (gris si es intencionado); un clic abre el capítulo de destino.
- **Épocas.** Con una época con nombre activa, el informe lee los capítulos y fichas de esa época y el libro de estado
  escribe en su versión de la ficha (Deshacer en la misma época). Un tramo sin ruta posible para el medio de viaje
  cuenta como problema y se puede marcar como intencionado. El filtro admite fichas creadas solo en la época.
- **Estaciones.** El calendario del mundo dice cuándo empieza cada estación: el año en cuartos por días empezando por el
  invierno (por defecto), cada estación desde un mes, hemisferio sur (invierno y verano cambiados) o sin estaciones
  (se viaja como en verano). Se ajusta en «Calendario del mundo» (sección Estaciones).
- **Libro de estado.** Por personaje y capítulo: está en, aprende, actúa sabiendo, consigue, pierde o entrega (a otro
  personaje), usa, estado físico, muere, revive, aparece. Las líneas viven en la ficha del personaje y se acumulan
  hasta el capítulo elegido: dónde está, qué sabe, qué lleva, estado físico y si vive. Comprobaciones: usa o entrega
  un objeto que no lleva, aparece tras morir (también en sucesos del mapa y tras sucesivas muertes y resurrecciones),
  actúa sabiendo algo antes de aprenderlo (también con dos posiciones explícitas en el mismo capítulo),
  dos sitios a la vez. Los hallazgos se marcan como intencionados con nota. La ubicación del libro alimenta los viajes;
  su punto de mapa se elige entre los que ya usa la historia, buscando cualquier lugar con nombre del mundo (atlas,
  rótulos y sellos propios, sin tildes) o escribiendo `x, y`.
- **Duplicar proyecto.** Las marcas de intencionado y los sucesos de historia del mapa (quién está y en qué capítulo)
  siguen a los ids nuevos de mundos, fichas y capítulos.
- **Juez.** El modo Estado de la historia puede proponer una línea del libro por hallazgo; solo se escribe al pulsar
  «Añadir al libro», o se descarta.
- **MCP.** `wh_travel_check`, `wh_character_state`, `wh_state_ledger`, `wh_state_ledger_add`,
  `wh_state_ledger_remove` y `wh_continuity_mark` (las de escritura, con Deshacer). Detalle en `docs/AI-BRIDGE.md`.

## Voz por personaje

Panel «Voz por personaje» junto al capítulo abierto (debajo de Continuidad) y sección «Voz por personaje» en la ficha
de personaje del Códex; los dos leen el mismo informe.

- **Parlamentos.** Rayas de diálogo (—…—dijo X—) y comillas («», “”, ""), con los incisos fuera del texto hablado.
  Se atribuyen por el nombre o alias ligado al verbo de habla, el párrafo narrativo anterior que nombra a un solo
  personaje o el turno de un intercambio a dos voces. Un pronombre como «ella» se contrasta con el turno y con un
  campo de ficha «Género» o «Sexo» cuando la atribución es inequívoca. Los bloques de Dialog Scene usan su personaje.
- **Perfil.** Parlamentos y palabras, frase media y dispersión, porcentaje de exclamaciones, preguntas y puntos
  suspensivos, tratamiento (tú, usted, vos) y el dominante, registro, léxico propio frente al resto del reparto
  (log-odds, sin artículos ni preposiciones) y muletillas (aperturas y cierres repetidos). Determinista.
- **Fuera de perfil.** Parlamentos que suenan más a otro personaje, con frases mucho más largas o cortas de lo
  habitual, o con el tratamiento que el personaje no usa. «Ir al texto» selecciona esa aparición en el capítulo,
  aunque otro personaje haya dicho la misma frase.
- **Prueba ciega.** 6, 10 o 20 parlamentos sin atribución repartidos entre los personajes; el autor elige quién habla
  y el resultado da los aciertos y a quién confunde con quién.
- **Descripción.** Opcional: el modelo global la redacta a partir de las cifras y unas líneas; el autor la edita y la
  guarda en la ficha (`codexEntries.voice`), con Deshacer.
- **Épocas y MCP.** El panel y la ficha usan la época activa. `wh_voice_profile`, `wh_voice_outliers` y
  `wh_voice_describe` admiten `eraId`. Guardar o quitar una descripción se deshace en la misma ficha.

## Lectura con reparto

El altavoz del editor abre una barra bajo la página que lee desde el cursor. Cada frase suena con la voz de quien la dice y se
marca en el texto mientras suena.

- Botones: frase anterior y siguiente, pausa, repetir, desde el cursor, velocidad, reparto, exportar y ver el guion.
- El desplegable de la barra dice quién habla en la frase que suena; al cambiarlo, el resto del capítulo se recalcula.
- «Reparto» propone una voz por personaje según su ficha; se prueba con una frase suya y se guarda en la ficha.
- «Cuenta la historia» elige al personaje que narra en primera persona, en el capítulo o en todo el libro.
- Si Boltagon está cerrado, la barra ofrece abrirlo o leer con la voz del sistema.
- Las frases que el texto no aclara salen en «Voz por personaje», pestaña «Quién habla»; allí se asignan a mano o se le
  preguntan al modelo, y lo que propone queda por aceptar.

Herramientas: `wh_reading_script`, `wh_reading_set_speaker`, `wh_reading_cast`, `wh_reading_set_voice`, `wh_reading_export`.

## Rasgos y mundo compartido

La ficha del Codex tiene dos caras más. «En la historia» enseña los rasgos por partes (aspecto, ropa, edad, voz, carácter, papel…)
en el capítulo que se elija, y cuándo cambia cada uno. Un cambio vale desde su capítulo, o desde su párrafo; antes sigue lo anterior.

- Lo que el texto dice y la ficha no recoge sale con su frase («en la ceja izquierda tenía ahora una cicatriz», «el faro había ardido»), también en
  lugares y objetos: se pone en la ficha o se descarta.
  También en Continuidad, pestaña «Rasgos», para todo el libro; ahí «Leerlo con el modelo» repasa un capítulo en busca de
  lo que las reglas no ven, y «Leer todo el libro», los que aún no ha leído. Las reglas solo ven las formas más corrientes de decirlo.
- «En las demás apps» reúne lo que existe de esa ficha: el retrato y la voz de lectura de aquí, y lo que han hecho las demás apps. Cada cosa dice de
  qué momento es, si vale y, si no, qué rasgo ha cambiado y desde cuándo. Se rehace una o todas; lo nuevo llega al lado y se elige con cuál quedarse.
- Cambiar los ojos no deja vieja la voz: cada resultado depende solo de las partes que usa.
- Las demás apps reciben la ficha tal como es en un momento con `hoard://writer/character/{id}#at:{capítulo}` y `character/json`.

Herramientas: `wh_traits`, `wh_trait_set`, `wh_trait_remove`, `wh_trait_findings`, `wh_trait_finding_decide`, `wh_world_links`, `wh_world_redo`,
`wh_world_decide`. Para otro módulo de la app: `characterTraitsAt` en `src/services/cardTraits/store.ts`. Detalle en `docs/AI-BRIDGE.md`.

## Ensayo de escena

En el capítulo, «Más» › «Ensayar la escena» abre un ensayo desde el cursor; «Ensayar desde aquí» y la lista de los que hay están en «Capítulo», a la derecha.

- Al empezar se elige quién está, qué quiere y qué calla cada uno, dónde y qué hay a mano. «Proponer» da tres parejas de querer y callar por personaje; quien empieza sin nada que querer recibe algo que choca con lo de los demás, y se cambia pulsándolo, a la izquierda.
- Quién está sale del arranque: a quien nombra la narración o llaman los demás. De quien solo se habla no está, y quien ha muerto según su ficha tampoco. «Alguien sin ficha» mete a un camarero o a una vecina con su nombre y una frase. En una novela en primera persona se averigua quién dice «yo» (se cambia en «Lo cuenta»): ha vivido todo lo contado así y lo que piensa no lo sabe nadie más.
- Cada personaje es una llamada aparte con su ficha, lo que ha vivido hasta esa página, sus frases y una conversación suya del libro, y lo que ha visto y oído en la sala. Nada de lo que otro quiere, calla o piensa entra en ella.
- «Seguir», «Pausa» y «Un turno». El director lleva el ritmo y corta; se puede seguir después del corte.
- Al pulsar un turno: qué ha notado y qué se guarda, «No lo diría así», «Otras maneras», «Otra vez», «Editar», «Está mintiendo», «Volver aquí» y «Dejar fuera». Una réplica corregida enseña a ese personaje cómo habla, en este ensayo y en los siguientes; se ven y se quitan en su ficha.
- Abajo: pasa algo (y quién lo nota), un turno que escribe el autor (lo que va entre paréntesis se hace, lo demás se dice), al oído de un personaje o a todos («más deprisa»), quiere otra cosa, entra, sale.
- «Tomas»: cada rama, dónde se separa y cuánto se distingue de las demás, y las medidas de la que se ve. «Para mirar» señala los turnos que no se sostienen con la escena entera a la vista; con el modelo de la casa sale solo al cortar, y se repite con «Repasar la escena».
- «Leer al lado» pone dos tomas en paralelo desde donde se separan.
- «Coger» en un turno, también desde ahí, y «Poner aquí detrás» en otro montan una toma con lo mejor de varias. La toma de la que vienen se queda como estaba.
- «Contarla» la pasa a páginas de tres maneras; se rehace, se corrige o se deja fuera cada párrafo. «Llevar al capítulo» la deja allí como propuesta.
- Un ensayo es una cosa más de la familia: se busca, se ve de un vistazo y se entrega como texto, sin lo que nadie piensa.
- El altavoz dice cada réplica con la voz de su personaje, si Boltagon está abierto.

Herramientas: `wh_rehearsal_list`, `wh_rehearsal_create`, `wh_rehearsal_suggest`, `wh_rehearsal_get`, `wh_rehearsal_play`, `wh_rehearsal_direct`, `wh_rehearsal_retry`, `wh_rehearsal_go`, `wh_rehearsal_mend`, `wh_rehearsal_tell`, `wh_rehearsal_to_chapter`, `wh_rehearsal_remove`.

## Propuestas en el texto y peticiones al margen

Cualquier herramienta de escritura llamada en modo propuesta (`X-Hoard-Mode: propose`, o dentro de una propuesta abierta con `proposal_open`) deja el capítulo o la ficha como están y guarda los cambios aparte, en `<perfil>/proposals.db`.

- En el capítulo, cada cambio se dibuja en su frase y su motivo va al margen. `src/engines/writings/proposals/` lleva el texto plano con `*cursiva*` y `**negrita**` a posiciones del documento y vuelta; `src/components/editor/proposals/` lo pinta como decoraciones, así que nada de lo propuesto está en el documento hasta que se conserva.
- Conservar escribe en el editor abierto (o en la biblioteca si no lo está) sin mover el cursor. Si el autor cambia la frase, la propuesta queda suelta y dice por qué.
- En el libro entero se ven las de todos los capítulos cargados; en una ficha, campo a campo.

**Peticiones al margen** (`src/services/marginOrders/`, `src/components/editor/orders/`). Son anotaciones ancladas a un pasaje con un campo `order`: qué se pide, quién la atiende (`now`, `tonight`, `later`) y los intentos anteriores.

- `Alt+O` sobre una selección o un párrafo. Intro la pide ya al modelo de la app, Ctrl+Intro la deja en la cola de la noche del Hub, y «Dejar apuntado» la deja para quien mire el margen.
- El modelo recibe el pasaje por párrafos numerados, lo de alrededor, las fichas de quien aparece, la voz del proyecto y lo que ya se intentó. Contesta solo los párrafos que cambian, con su motivo, y cada uno es un cambio de una propuesta. `prose.js` repasa lo escrito una vez antes de enseñarlo.
- Una propuesta que llega de fuera con las palabras de la petición (la del turno de noche) queda colgada de ella. Al decidir su último cambio, la petición se cierra; al deshacer, vuelve.

Herramientas: `wh_margin_orders` (las que esperan, con su pasaje, su contexto y sus intentos), `wh_margin_order_answer` (`changes: [{n, text, why}]` o `note`), `wh_margin_order_add` (`writingId`, `words`, `quote?`, `when`).
## Lectores que no han leído el final

En «Lectura beta». «Proponer cinco lectores» los elige por el género; en «Lectores» se cambia quién es cada uno, cuánto aguanta, cuánto recuerda, qué se huele y si confunde los nombres parecidos.

- «Que lean» los pone a leer en orden, escena por escena. Cada uno es una llamada aparte con la escena, quién es y lo que recuerda; nada de lo que viene después entra en ella. Se puede parar y seguir.
- A la izquierda, lo que les ha pasado, por clases. Al pulsar una línea el texto va a esas palabras y se ve quién lo dice, las pistas del giro o quién no está de acuerdo. J y K las recorren; Escape suelta. «Está así a propósito» la guarda.
- Arriba, interés y comprensión de cada escena, sacados de lo que hicieron (seguir, saltarse un párrafo, perderse) y no de una nota que pongan. La misma línea baja junto al texto, párrafo a párrafo.
- Al pulsar una nota: qué recordaba ese lector al empezar la escena, qué quería saber y qué creía. Se le pregunta ahí y contesta desde esa página.
- Lo que no cambia no se vuelve a leer. «Que relean lo cambiado» lo hace con la memoria que tenían entonces y dice qué ha dejado de pasarles.
- «Esta noche» lo deja para el turno de noche de la familia, con el Hub en marcha.
- En el capítulo que se escribe, el botón de las personas pone sus notas al margen, de todos o de uno.
- «Personas» es la lectura beta de siempre: un archivo para enviar y sus comentarios de vuelta. Los abiertos salen también al margen de la lectura y del capítulo, y ahí se dan por resueltos.

Son reacciones: ni consejos, ni notas sobre diez, ni elogios. Herramientas: `wh_beta_readers`, `wh_beta_readers_propose`, `wh_beta_reader_save`, `wh_beta_reader_remove`, `wh_beta_read`, `wh_beta_read_status`, `wh_beta_read_stop`, `wh_beta_reading`, `wh_beta_notes`, `wh_beta_ask`, `wh_beta_finding_set`. Lo leído es una cosa de la familia, `hoard://writer/reading/<proyecto>:<libro>`, y se entrega en Markdown. Detalle en `docs/BETA-READING.md`.

## Quién sabe qué

Tercera pestaña de «Continuidad». Muestra las frases del capítulo que su personaje no podía decir, con el pasaje que lo prueba, y
lo que cada personaje sabe o no puede saber hasta el cursor o hasta el final del capítulo.

- Sale del manuscrito (quién está en cada escena, quién oye cada frase), de las fichas y del libro de estado.
- «Se lo contaron fuera de escena», «Estaba delante» y «Lo deduce» apuntan un `learns` en el libro de estado; «Es a propósito»
  solo quita el aviso. Todo se deshace.
- La lectura en voz alta para antes de esas frases, si la opción del reparto está puesta.
- «Se parecen», en «Voz por personaje», compara cómo hablan dos personajes.

Herramientas: `wh_knowledge`, `wh_knowledge_check`, `wh_knowledge_clear`, `wh_voice_similarity`.

## Radiografía de ritmo

Panel «Radiografía de ritmo» junto al capítulo abierto (debajo de Voz por personaje).

- **Escenas.** Cada capítulo se parte en escenas por sus separadores (la línea horizontal del editor, `***`, `#`, `⁂`).
  Por escena: palabras, parte de diálogo, narración y descripción (frases de estado e imperfecto), verbos de acción por
  cada 100 palabras de prosa, palabras por frase y un ritmo de 0 a 1 (diálogo, acción y frases cortas lo suben).
  Los capítulos promedian sus escenas por palabras.
- **Curva.** La tensión manual o el ritmo calculado de cada escena a lo largo del manuscrito (por palabras),
  con los hitos de los esquemas en morado (en su capítulo enlazado o su posición en la historia) y los tramos
  planos sombreados en ámbar.
  Clic en un punto, en una escena o en un aviso selecciona su comienzo en el capítulo; clic en un hito abre el esquema.
- **Avisos.** Tramo plano (4 o más escenas seguidas dentro de una banda de 0,04 en la curva), escena casi toda
  descripción o casi todo diálogo, escena larga sin diálogo, escena tres veces más larga que la mediana.
- **Tensión.** El autor puede guardar un valor del 0 al 100 % por escena, dejarlo en blanco para usar el ritmo
  calculado y deshacer el último ajuste. El capítulo y la tensión se leen y guardan en la época activa. El valor
  sigue a la escena al moverla si conserva un extremo reconocible.
- **MCP.** `wh_pacing` lee el informe y `wh_pacing_set_tension` fija o borra el valor, con Deshacer.

## Deriva del plan

Panel «Deriva del plan» junto al capítulo abierto (debajo de Radiografía de ritmo): el camino de vuelta de «escribir
el capítulo de este hito».

- **Comparación.** Cada hito de los esquemas de historia frente al capítulo enlazado: personajes, lugares y otras
  fichas del Códex que nombra el hito (nombre o alias), y las semillas y pagos enlazados al hito; en el capítulo, los
  nombres del texto, los sucesos del mapa contados en él y las promesas por enlace o por su título en el texto.
  Estado: lo cumple, se ha desviado (menos de la mitad de lo que nombra el hito) o sin capítulo. Dice qué falta y qué
  trae además el capítulo. Determinista, sin modelo. Capítulos, fichas y sucesos del mapa se leen en la época
  activa. Los hitos y las promesas pertenecen al esquema compartido del proyecto.
- **Vistas.** «Este capítulo» (sus hitos) y «Todo el esquema» (hitos desviados, sin capítulo o con propuesta, y los
  capítulos que ningún hito enlaza), con enlaces al hito y al capítulo.
- **Actualizar el esquema desde el capítulo.** Propuesta con el antes y el después: el título del capítulo si el hito
  se ha desviado (si no, el del hito) y una descripción hecha con la sinopsis del capítulo (o su comienzo) y quién y
  dónde aparece. Solo se escribe al pulsar «Actualizar el hito», con Deshacer.
- **MCP.** `wh_plan_drift` (lectura) y `wh_plan_drift_apply` (escritura, con Deshacer).

## Portada del proyecto y esquema escrito línea a línea

- **Portada** (`/project/<id>`): cifras del proyecto, la última página que se tocó y el libro tendido, con un trozo por
  capítulo (ancho según sus palabras, tono según su estado). Izquierda y derecha lo recorren; Intro abre el capítulo.
- **Esquema**: cada hito es una línea que se escribe en su sitio. Intro abre la siguiente, Tab y Mayús+Tab cambian su
  nivel, las flechas pasan de una a otra, se arrastra y se pliega. Quitar una línea pregunta antes y
  deja lo que colgaba de ella en su sitio. Por el puente: `wh_create_beat`, `wh_update_beat` y `wh_move_beat` (con todo
  lo que cuelga, bajo otra línea o a otro puesto; con Deshacer).
- **Documentos de un motor** (esquemas, líneas temporales, mapas, mundos, storyboards, biografías, tableros): una sola fila
  arriba para pasar de uno a otro, crear, cambiar el nombre (o doble clic en él) y borrar. Por el puente: `wh_rename`.
- **Semillas**: tramos sobre la historia, del capítulo donde se plantan al capítulo donde se pagan. **Arcos**: de la
  creencia a la verdad, con los momentos entre medias.

## El libro impreso

«Maqueta», en la lista de escritos, enseña el manuscrito como libro: pliegos enfrentados, pruebas, interior, preliminares, cubierta y
archivos. En el editor, la pestaña «Página» enseña la página donde está el cursor y se vuelve a componer al escribir.

- Pulsar en la página lleva a ese párrafo del manuscrito; «Ver el libro» abre el pliego donde estás.
- **Pruebas.** En la página: renglones abiertos o apretados, guiones seguidos, particiones feas, párrafos que acaban en una sílaba,
  calles, viudas, huérfanas y páginas enfrentadas desiguales. En el texto: rayas, comillas, espacios, signos sin pareja y palabras
  repetidas. «Corregir» arregla en el manuscrito las que solo tienen un arreglo posible y se deshace.
- **Ajustar** aprieta o abre párrafos en milésimas para quitar marcas de la página. No cambia el texto; «Quitar ajustes» lo devuelve.
- **Interiores:** Aldina, Meseta, Bolsillo, Ensayo y Lámina, con formato, cuerpo, interlínea, capitulares, notas e idioma a elegir. Cada
  ilustración del texto puede quedarse en su sitio, abrir la página a sangre, ocuparla entera o cruzar dos; un mapa del proyecto puede ir delante.
- **Archivos:** PDF para leer, PDF para imprenta, cubierta con lomo y EPUB 3. La familia recibe ese mismo PDF cuando pide el libro.
- Los ajustes se guardan con el proyecto, uno por manuscrito, y se copian al duplicarlo.

Herramientas: `wh_book_settings`, `wh_book_set`, `wh_book_proofs`, `wh_book_compose`, `wh_book_correct`, `wh_book_export`.
Motor, medidas y límites: [docs/SETTING-BOOKS.md](docs/SETTING-BOOKS.md).

## El libro impreso

«Maqueta», junto a la cubierta en la portada del relato, enseña el manuscrito como libro: pliegos enfrentados, pruebas, interior, preliminares, cubierta y
archivos. En el editor, la pestaña «Página» enseña la página donde está el cursor y se vuelve a componer al escribir.

- Pulsar en la página lleva a ese párrafo del manuscrito; «Ver el libro» abre el pliego donde estás.
- **Pruebas.** En la página: renglones abiertos o apretados, guiones seguidos, particiones feas, párrafos que acaban en una sílaba,
  calles, viudas, huérfanas y páginas enfrentadas desiguales. En el texto: rayas, comillas, espacios, signos sin pareja y palabras
  repetidas. «Corregir» arregla en el manuscrito las que solo tienen un arreglo posible y se deshace.
- **Ajustar** aprieta o abre párrafos en milésimas para quitar marcas de la página. No cambia el texto; «Quitar ajustes» lo devuelve.
- **Interiores:** Aldina, Meseta, Bolsillo, Ensayo y Lámina, con formato, cuerpo, interlínea, capitulares, notas e idioma a elegir. Cada
  ilustración del texto puede quedarse en su sitio, abrir la página a sangre, ocuparla entera o cruzar dos; un mapa del proyecto puede ir delante.
- **Archivos:** PDF para leer, PDF para imprenta, cubierta con lomo y EPUB 3. La familia recibe ese mismo PDF cuando pide el libro.
- Los ajustes se guardan con el proyecto, uno por manuscrito, y se copian al duplicarlo.

Herramientas: `wh_book_settings`, `wh_book_set`, `wh_book_proofs`, `wh_book_compose`, `wh_book_correct`, `wh_book_export`.
Motor, medidas y límites: [docs/SETTING-BOOKS.md](docs/SETTING-BOOKS.md).

## Historia simulada del mundo

Pestaña «Historia» en el panel del mapa del mundo, junto a «Comercio».

- **Simulación determinista.** Misma semilla y mismos ajustes, misma historia. El autor elige semilla, siglos (1–30),
  agresividad y el año del mapa actual. Los reinos de hoy nacen en sus capitales y crecen por el terreno y los
  caminos entre lugares; reinos antiguos nacen donde hoy hay ruinas y desaparecen al llegar al mapa actual. Hay guerras entre
  vecinos, conquistas, saqueos, fundaciones, cambios de dinastía, caídas y migraciones que llevan una lengua a otra
  región. Al final las fronteras coinciden con las del mapa actual (cesiones por tratado donde hace falta).
- **Mapa.** Un deslizador de años (con reproducción) pinta el territorio de cada reino en ese año, con su nombre.
- **Cronología** fechada con el calendario del mundo, filtrable por tipo; «Llevar a la línea de tiempo» crea una
  línea de tiempo la primera vez y después solo añade lo que falte.
- **Ruinas.** Cada ruina muestra la causa y la fecha de su caída y enlaza al acontecimiento y a la ficha
  del reino si está aceptada en el Códex. También hay topónimos de sustrato y reinos con dinastías y gobernantes.
- **Hechos fijados.** «Este reino existe en tal año» y «esta ciudad cae en tal año» (con conquistador opcional); la
  simulación aplica el año exacto, incluido el último, y avisa si el hecho no puede cumplirse.
- **Fichas del Códex propuestas** (reinos, dinastías, gobernantes, guerras, tratados, ruinas): nada se escribe hasta
  aceptarlas, una a una o todas las de la lista; las aceptadas se conservan al volver a simular y no se duplican.
- **Épocas.** Historia funciona con los mundos de Base y con los propios de cada época. Usa el calendario activo
  y guarda en esa época los ajustes, las fichas aceptadas y su línea temporal.
- **Comparar años.** En Historia, el año inicial y el del mapa se pueden intercambiar. El ámbar marca celdas que cambian de dominio. Busca lugares o reinos en la lista, centra el mapa en una diferencia y abre sus acontecimientos en la crónica. Solo se listan diferencias entre los extremos.
- **MCP.** `wh_world_history_simulate`, `wh_world_history`, `wh_world_history_compare`, `wh_world_history_proposals`, `wh_world_history_accept` y
  `wh_world_history_to_timeline` (las de escritura, con Deshacer). Detalle en `docs/AI-BRIDGE.md`.
- **Mapa cilíndrico.** Las fronteras históricas se dibujan en estas vistas. Las proyecciones curvas y la edición
  de topónimos figuran en `OBJETIVOS.md`.

## Comprobación de documentos Markdown y términos exactos en Borges

Comprobación de documentos: panel «Comprobar documento» en las herramientas del documento del editor y herramienta MCP `wh_check_markdown_document` (el resultado trae `passed`, no `ok`, porque `ok` es la bandera del despachador). Reglas KND001-003, DUP001, VOL001, PTR001, FIN001, SUP001-002 en el módulo puro `src/engines/docCheck/checker.ts`; la convención y la sintaxis `<!-- doccheck: allow ... -- motivo -->` siguen a seiso (MIT, aviso en `THIRD_PARTY/NOTICE`), sin copiar su código. El panel comprueba el capítulo abierto; la comparación de hechos duplicados con otros capítulos solo la hace la herramienta MCP con `id`. Pruebas: `node scripts/run-doc-check-tests.mjs`, `tests/doc-check-ui.browser.tsx` (`testDocCheckUi`).

Búsqueda de la biblioteca: pata de términos exactos en la fusión híbrida (`publishing/borges/exact_terms.py`), parámetro `exact` en `library_search` y `GET /library/api/search`, casilla «Términos exactos» en Buscar. Pruebas: `tests/test_borges_exact_terms.py`, `tests/library-exact-terms.browser.tsx` (`testLibraryExactTerms`).

## Obras de consulta sin conexión (ZIM) en Borges

Estanterías `zim` de la biblioteca (`publishing/borges/zim_source.py`): un fichero `.zim` (Wikipedia sin conexión, Wikibooks, manuales) se busca con su propio índice de texto completo (o de títulos) y se lee en su sitio, sin copiarlo. Artículo en párrafos numerados (§n) con cita `[«Artículo» · obra · §n]`. Herramientas MCP `library_references`, `library_reference_add`, `library_reference_search`, `library_reference_read`; `library_search` acepta `source="zim"` y, sin filtro, suma hasta tres resultados de consulta (así llegan la búsqueda federada y Faustus). Interfaz: formulario en Fuentes, filtro en Buscar y panel de artículo (`components/ZimArticle.jsx`). Dependencia `libzim==4.1.0`. Pruebas: `tests/test_borges_zim.py`. Tarea Ágora darwin #5071, propuesta Darwin 1252.

## Tiempo por fecha y ficha del lugar

Worldgen añade tiempo determinista por punto y fecha exacta del calendario propio,
con temperatura, precipitación, viento, nubes, fenómenos, salida y puesta del sol,
fases de todas las lunas y luz nocturna relativa. El panel Lugar y Viaje comparte
la fecha activa. La opción de aplicar el tiempo a un viaje empieza desactivada,
conserva su itinerario y recalcula duración y noches; el plan guardado conserva
su calendario y fecha. La captura creativa reutiliza ese contexto.

La ficha «Estar allí» amplía las tarjetas de lugar existentes: relieve, vegetación,
sustrato y materiales posibles, alimentos del bioma, lengua y ascendencia del árbol
existente, mercado con producción/precios y asentamientos y ruinas a 150 km.
Los datos derivados no sustituyen las decisiones culturales del autor. El puente
expone `wh_get_world_weather` y `wh_describe_world_presence`, con el mismo ámbito
de proyecto/época y estado pendiente que las demás consultas Worldgen.

Modelo ficticio con inclinación axial fija y horas solares locales. La estación del
calendario gobierna la temperatura y la luz solar según la latitud. La luz lunar es
relativa, sin cálculo de salidas de luna ni posiciones sobre el horizonte. El componente de capítulo
`ChapterWorldContext` usa su fecha y vínculos explícitos al mapa, sin extraer lugares
de la prosa. [Contrato y límites](src/engines/worldgen/PLACE-CARDS.md).

## Mapas intramundo

En el Generador de Mundos se puede guardar una perspectiva fechada de una cultura o lugar, vincularla a una ficha del Codex y corregir qué zonas aparecen. El alcance, la deformación, la niebla por capítulo y el estilo son propios de cada lámina. Desde el mapa se puede descargar en PNG, SVG o PDF e insertar una copia PNG al principio de un capítulo local.

Faustus lista orígenes y láminas, guarda, exporta, inserta y elimina láminas por el puente (seis herramientas `wh_*_in_world_map*` y `wh_list_cartographers`); guardar, eliminar e insertar se deshacen con wh_undo.

## Maquetas en relieve

En el Generador de Mundos, «Maquetas en relieve» recorta un trozo del mundo (isla, rectángulo, círculo o hexágonos), enseña el relieve antes de hacerlo y guarda la receta con el mundo. Si el mundo tiene historia, «Historia» elige hasta qué capítulo llega, el viaje sale en cordón o en banderas que se clavan y unas nubes tapan lo que aún no se conoce. Vulcan hace la pieza a través del Hub; el linaje del Hub dice si el mundo ha cambiado desde entonces, y se rehace con un botón. La familia ve cada receta como `hoard://writer/relief/ID`; un mundo y un mapa clásico con imagen también salen en `place/relief`.

Por el puente: `wh_list_relief_models` (con `state`, lo hecho y si se ha quedado viejo), `wh_save_relief_model`, `wh_make_relief_model` y `wh_remove_relief_model`; guardar y eliminar se deshacen con wh_undo.

## Partidas dentro de la novela

Para jugar con el autor o probar una situación de su mundo: `wh_play_openings` propone comienzos, `wh_play_start` prepara uno y `wh_play_act` hace lo que intenta su personaje. Cuéntale la página tal como llega (`read[0].text`) y ofrécele las tres `choices`, y `couldEnd` cuando llegue: es lo que cierra la historia, y decide él; no añadas hechos ni reveles lo que solo sale con `author: true`. `wh_play_take` propone páginas a la novela sin escribirlas: las conserva o descarta el autor. Detalle en `docs/PLAY.md`.

## Herramientas locales, tablas y mapas por dentro

Cómo se guardan y se comparten las tablas, los mapas, las hojas finitas, el sonido y el texto rico de las herramientas propias está en [docs/LOCAL-TOOLS-INTERNALS.md](docs/LOCAL-TOOLS-INTERNALS.md). Para escribir una herramienta nueva, [docs/local-tool-sdk.md](docs/local-tool-sdk.md).

## El cajón: lo que se quita de los capítulos

Todo lo que se corta de un capítulo queda guardado sin pedirlo, con su sitio, su fecha, quién lo quitó y lo que tenía alrededor. En **Escritos → Cajón** se hojea por personaje, lugar, tono, forma o capítulo, se busca, se marca y se anota; un pasaje vuelve al capítulo en un borrador paralelo o empieza una idea nueva. **Buscar en lo de antes** recorre el historial y las versiones que Writer ya guardaba.

- Leer: `wh_cuts_list`, `wh_cuts_get`, `wh_scene_drafts`, `wh_scene_draft_get`, `wh_sentence_history`.
- Escribir: `wh_cuts_update` y `wh_cuts_begin` (se deshacen), `wh_cuts_bring_back` y `wh_scene_mix` (dejan un borrador paralelo; el capítulo no cambia), `wh_cuts_collect` (sin `confirm` solo cuenta).
- Los borradores de una escena, su comparación, la mezcla de dos y la historia de una frase se usan por ahora desde estas herramientas; no tienen pantalla.
- Cómo funciona y pruebas: [docs/CUTS.md](docs/CUTS.md).

## Skills for the agents that connect

This app carries procedures from the skill library of the family's workspace for the agents that connect to it: writer: `manuscript-continuity-edit`, `writing-plans`, `notes-from-templates`; borges: `read-later-digest`, `deep-research`, `web-to-clean-markdown`, `notes-from-templates`; gutenberg: `hallmark-page-design`, `web-accessibility-design`, `docs-release-review`; scheherazade: `manuscript-continuity-edit`, `game-design-document`. They are named in what an agent reads on connecting, read with `skills_list` and `skill_read`, searched and assigned with `skills_library` and `skills_assign`, and offered as prompts. The person chooses them on the skills page (`/api/agent/skills/page`) or in the hub's Skills tab; the `skills` block of `faustus-plugin.json` holds what the app asks for by default. Over MCP stdio the adapter (`electron/aibridge/skills.ts`, used by `mcpStdio.ts`, also for `--publishing-module` and the story/core connections) reads the copy the hub keeps in `<data>/skills/` (`WH_SKILLS_DIR`, which the manifests set to `{DATA_DIR}/skills`; without it `backups/skills` beside the token folder), adds `skills_list` and `skill_read` to the tools, names the skills at the end of the instructions and offers them as `skill-<slug>` prompts; with no copy or `HOARD_SKILLS=0` nothing changes. The manifests launch the adapter built in this repository (`node electron/build.mjs`), not the one inside the installed app.
