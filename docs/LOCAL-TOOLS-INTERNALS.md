# Local tools, tables and maps from the inside

Reference notes for whoever extends or reviews the local tools: how each kind of data is stored, shared, undone and copied, with its limits. What Writer offers to an agent is in [FAUSTUS.md](../FAUSTUS.md).

## Imágenes en documentos Source compartidos

El perfil optativo de imágenes admite PNG en el cuerpo raíz. El editor y el SDK conservan la fuente y el tamaño por separado, con Deshacer por autor. Compartir contenido envía los archivos a la otra biblioteca antes de mostrar el cambio. El ZIP conserva las versiones necesarias para recuperar imágenes. MCP importa y consulta los bytes y captura cambios por canal con el mismo writer Source. El perfil optativo de 2161 añade un canal de alineación izquierda, centro o derecha y su acción `rich-image-align`. Deshacerlo conserva tamaño y fuente de otras personas. El perfil 2164 permite PNG, JPEG y WebP con sus bytes originales en el editor, el SDK y MCP. 2167 inserta también en una celda lógica mediante `rich-table-cell-image-insert` y la captura de celda.

## Campos nuevos en herramientas Source

`sourceAdditive` declara un campo escalar y un valor por defecto para el origen Source indicado. Cambiar de versión no escribe el documento. SDK y MCP usan el mismo guardado para la primera edición y el mismo Deshacer de sesión. El historial se conserva al reabrir.

## Ancho de columna en tablas compartidas

En el perfil optativo de anchos, arrastra el borde derecho de una celda o elige un ancho con el teclado. Deshacer restaura al instante la medida y el valor guardable. El ancho sigue al ID de la columna; al guardar, el lector y la reapertura mantienen la presentación. El SDK y MCP comparten la misma operación.

## Filas y columnas en tablas compartidas

Las herramientas Source que optan por el perfil de ejes pueden añadir o retirar filas y columnas, escribir en sus celdas y deshacer conservando las aportaciones ajenas representables. Las celdas vacías no crean bloques hasta la primera escritura. El editor, SDK y MCP usan el mismo documento.

## Ediciones de wiki por enlace propio

El Códex puede servir una edición guardada de la wiki en una dirección estable, pública o con enlace privado. Los cambios del mundo no sustituyen el HTML de la edición hasta elegir otra para esa dirección. Retirar el enlace no borra las ediciones. Desde Inicio puedes listar y retirar los enlaces aunque su proyecto ya no exista. MCP usa el mismo servicio y permite listar todas las publicaciones con `allProjects: true`. Al publicar o actualizar el enlace, puedes adjuntar o quitar una portada local para la vista previa. La portada comparte el acceso del enlace; la edición guardada conserva sus bytes. Puedes iniciar un lector local separado para que estas mismas direcciones sigan disponibles al cerrar Writer.

## Ediciones de manuscrito por enlace propio

Ediciones publicadas → **Enlace de lectura de esta edición** sirve la edición congelada en `/read/<ruta>`, pública o con enlace privado, con el mismo servidor, registro CAS, tokens y lector separado que la wiki, sin tocar sus filas: `/read/x` y `/wiki/x` conviven. El dueño se deriva de la edición guardada (relato y era); otro relato, otra era o una revisión obsoleta no escriben. El enlace puede pasar a otra edición del mismo dueño y se retira desde la edición o desde Inicio (**Enlaces de lectura publicados**, también sin proyecto). MCP: `wh_published_edition_host_list`, `wh_published_edition_host_publish`, `wh_published_edition_host_withdraw`. Pruebas: `node --test tests/published-editions-hosting.node.cjs`. [Uso y contrato](published-editions.md#reading-links).

## Imágenes en menciones del Códex

Las menciones enlazadas de Notas y Escritura permiten mostrar u ocultar la imagen local de la ficha en cada aparición, con el mismo texto, enlace, marcas y Deshacer. La imagen sigue siendo una vista del avatar en su proyecto y época. El lector, la wiki y el documento como imagen usan las referencias incluidas en su ámbito de captura; MCP comparte la preferencia de Escritura.

## Tablas compartidas de tamaño fijo

Las herramientas Source que optan por `blocks-tree/3` y `writers-blocks/2` pueden insertar tablas fijas, editar texto/marcas/enlaces por celda, mover/quitar la tabla y Deshacer conservando las contribuciones representables de otro autor. `examples.shared-tables` muestra ese perfil junto a hermanos estrictos. SDK y `wh_local_tool_state_apply` usan `rich-table-insert` con la captura estructural normal; lectura/export, Manual/Auto y Source siguen los mismos mecanismos. El perfil se declara por campo, selecciona motor5 y no migra historias antiguas al abrirlas.

La tabla necesaria puede sobrevivir a Undo de creación por texto o movimiento ajeno; ocultarla explícitamente sigue siendo otra acción y el último Undo de la aportación superviviente retira su soporte. Las Notas mantienen la barra contextual2009 y su TableKit existente. Writer, manifest y MCP no cambian.

## Controles contextuales de tablas normales

Diez acciones junto a la celda comparten TableKit, selección y Undo del editor normal; conservan el menú y añaden filas/columnas antes. Alt+F10, flechas/Home/End, Enter/Espacio y Escape; se retiran al salir, pasar a readonly o cambiar editor. `wh_edit_writing_document` incorpora `toggleHeaderRow` con CAS y Undo normales.

## Enlaces en historias compartidas existentes

**Activar enlaces** actualiza explícitamente el borrador de la pareja conocida3→4, conserva historial/propietario y continúa en la misma sala. Manual requiere Guardar; salir sin guardar recarga sólo la biblioteca local. SDK, `wh_local_tool_live_control action:adopt` y `wh_local_tool_convergence_adopt` usan los mismos editores y writer Source. No hay adopción por leer o montar.

## Contenido local compartido

La opción **Compartir también el contenido del documento** antes de Crear/Unirse intercambia todos los campos sobre las réplicas y Undo existentes; personas y cursores siguen siendo la opción predeterminada. Guardar escribe sólo en esta biblioteca. Salir sin guardar aquí concilia únicamente el Save ya iniciado y recarga el Source actual, conservando el borrador de otras vistas.

SDK y cuatro herramientas registradas operan sobre esa misma instancia abierta: query/capture de lectura, batch atómico y control undo/redo/save/leave. Consultar en frío no crea una vista ni sala.

No se repiten sus escrituras.

## Deshacer con aportaciones de otra persona

Deshacer la creación de un contenedor conserva los párrafos activos de otro autor, con texto, formato e identidades; sólo mantiene el soporte causal necesario y respeta ocultaciones y retiradas independientes. Rehacer y Guardar conservan el mismo writer.

## Editor, bloques y borradores

El perfil compartido añade H1–H3, listas anidadas, citas y toggle sobre el mismo writer/identidades/Undo; la publicación de campos de borrador es opt-in por instancia Source, separada de la consulta guardada habitual.

Enter sobre un item vacío ya sale de la lista con la misma hoja y un único Undo. Conserva texto ajeno, numeración actual y los casos anidados aceptados.

El estado de guardado: un editor limpio no aparece guardando; guardar inmediatamente después de editar conserva la última edición y los borradores en recuperación siguen pendientes.

Los documentos Source permiten crear o unirse a una sesión local mediante vínculo y perfiles elegidos expresamente. Una persona conserva sus conexiones distintas sin aparecer duplicada; el SDK añade presencia opcional y MCP la consulta sin unirse. El host muestra punteros, Follow y carets/selecciones reconocidos por la vista receptora; una posición desconocida se oculta sin importar ni guardar texto. Esta información efímera no forma parte del documento, Save, Undo o historial. Usa el servidor local existente, sin servicio de pago; el intercambio vivo de contenido y el hosting siguen separados.

Incorpora hojas finitas rectangulares o verticales, cambio real de terreno con nueve anclas y relleno mar/tierra, preparación cancelable y Undo compatible. Solape caliente14 buffers RAW; codec frío con pérdidas previas. el caller separado renderCartography conserva un residuo estático, sin certificar Carta/export completo.

Las apps locales componen Host y Surface sobre documentos Source reales, estado/CAS, releases, épocas, Undo y router existentes. Comparten documentos entre instancias con clientes de montaje independientes, retienen borradores declarados ante separación o cambio compatible de versión y exportan capturas mediante Wiki.

La ampliación 1526 añade `client.icons.resolveSvg?` y `wh_local_tool_icon_svg` readonly sobre el catálogo propio existente. Devuelve SVG estándar 24/currentColor con avisos de licencia, o null para IDs desconocidos; los errores del resolver se propagan. Metadata/fake siguen puros sin geometría implícita; el runtime real la carga sólo para un ID conocido solicitado. Cuaderno de iconos permite Descargar SVG sin guardar notas ni modificar estado/ledger; desmontar, cambiar cliente o cambiar selección revoca respuestas tardías, incluso A→B→A, mientras editar notas conserva el pedido. El acuerdo 1650 no certifica igualdad fotométrica.

El SDK local expone el catálogo propio de símbolos mediante `client.icons` opcional: `get`, `search` paginado y `packs` devuelven metadatos desprendidos; `LocalToolIcon` dibuja el ID con el pintor existente y fallback, también desde clientes World/Owned. `wh_local_tool_icons` ofrece las mismas lecturas sin necesitar proyecto/época ni escribir datos, y el transporte conserva el `null` de un ID desconocido. El ejemplo importable Cuaderno de iconos guarda icono y notas por acciones separadas, sin guardar el borrador al buscar o elegir. El corte1523 no instalaba/habilitaba código ni añadía SVG, packs externos o formato de prosa/preview.

El SDK local añade lectura opcional de destino: `refs.resolve(reference,{includePath:true})` conserva identidad, título efectivo, disponibilidad y procedencia, y añade `path:string|null` del ámbito Base/época del cliente. Comparte la resolución de `openDocument`, sin despachar navegación, hacer flush ni escribir; un documento disponible puede tener ruta nula si su adaptador no emite destino. `wh_local_tool_reference_resolve` transmite la opción booleana y sigue siendo de lectura. Omitido, `{}` o false conservan la forma anterior. El valor es una ruta de aplicación, sin dominio ni adaptación al alojamiento; no cambia las guardas, los paneles ni las aperturas existentes.

El cliente de herramientas locales admite `openDocument(kind,id,{placement:'beside'})` y el selector conserva Abrir junto a Ver al lado. Reutiliza resolución efectiva, ámbito y navegación lateral existentes; las llamadas sin opciones y `refs.open` mantienen su contrato. Source principal conserva su documento al consultar B; un Source lateral queda montado, oculto y recuperable al abrir otro motor. Los pendientes usan el flush normal y Códex presenta su Modal global habitual. `Promise<void>` confirma resolución y despacho, sin ACK del guard asíncrono ni garantía de flush completado. No añade herramientas MCP, servicios, permisos, tablas o dependencias.

La luz del mapa Worldgen se guarda desde el selector existente en cuanto se elige: `off`, `dawn`, `morning`, `noon`, `afternoon`, `dusk`, `night` o `journey`. Los mundos antiguos sin campo se leen como `off` sin escribirlo. El control mantiene una operación en vuelo, CAS y recuperación con Reintentar explícito; un conflicto conserva los ajustes ganadores y descarta sólo la intención propia. Getter/setter, ámbito Base/época, recibo de Deshacer y render existentes comparten el campo opcional `mapHour`; `journey` conserva sólo el modo, sin guardar ticks ni compartir reloj entre montajes. No añade ABI host de lenses, herramienta de itinerarios ni lavado 3D/Carta.

**Archivo de recursos** permite previsualizar audio y vídeo locales sin abrir otro motor: Resumen → Producir → Archivo de recursos → Abrir → Play en los controles nativos. El panel sobre la lista tiene nombre completo y Cerrar; no reproduce automáticamente, duplica archivos ni guarda la selección. Cambiar de recurso/proyecto, filtrarlo fuera o reemplazar sus bytes retira la fuente anterior. La biblioteca permanece Base; las lecturas MCP de catálogo/usos siguen disponibles, sin reproductor headless nuevo.

El editor Source y el editor antiguo de herramientas pueden ofrecer menús contextuales opcionales mediante clic derecho, Shift+F10/ContextMenu o Acciones. Contador contextual conserva las acciones planas y botones Incrementar/Restablecer, y añade Más acciones → Incrementar y Cuenta → Restablecer dentro de esa rama. La apertura es explícita; Atrás/Izquierda/Escape vuelven un nivel, y Tab cierra todo para continuar. Navegar no guarda datos; las hojas comparten funciones MCP y Deshacer/Rehacer explícitos por recibos. Los ejemplos deben habilitarse; los bloques propios/mundiales, sólo lectura y pantalla completa no reciben este puerto.

La ficha guardada del Códex incorpora **Exportar**: Markdown individual, ZIP opcional con los adjuntos locales consumidos, PDF/PNG en Desktop y vista imprimible en Browser. La copia de autor se captura en sólo lectura para Base o la época efectiva; no incluye borradores, anotaciones ni toda la galería. Las herramientas MCP existentes añaden selección individual optativa y conservan sus formatos predeterminados.

Las herramientas fuente pueden declarar recorridos opcionales en su editor Source o antiguo. **Ayuda** permite iniciarlos o reanudarlos; los pasos avanzan manualmente, tras una acción confirmada o cuando aparece un elemento en esa instancia. El progreso sigue la estructura ordenada del recorrido y el idioma sólo cambia sus textos. Contador guiado es el ejemplo ejecutable. Los bloques propios, bloques mundiales, vistas de sólo lectura y pantalla completa no reciben este puerto.

Las fechas del mundo añaden mes anterior/siguiente, Borrar y campos separados de año/mes/día con Aplicar/Cancelar, junto al texto libre y la cuadrícula existente. Navegar conserva la fecha escrita. Hoy usa el día civil local del ordenador sólo con una correlación terrestre completa y utilizable; eventos y capítulos mantienen sus reglas de guardado.

Tablero: Archivos en Recursos y soltar archivos permiten importar audio/vídeo local a la biblioteca del ámbito y crear su referencia; El botón Imagen sigue limitado a imágenes y conserva Galería/portapapeles. Añadir/arrastrar recursos existentes, Referencia e importar desde la biblioteca siguen disponibles. Los nodos comparten archivo, usan controles nativos sin autoplay y liberan la reproducción al ocultar/cerrar; Deshacer/Rehacer conserva el recurso. MCP compone importación y referencia existentes con recibos separados, sin nuevo tool/kind/tabla ni atomicidad conjunta. El SDK general y otros huecos del tablero siguen parciales.

Los bloques propios de una herramienta fuente pueden optar por evolución aditiva del codec: una versión compatible añade campos al mismo bloque sin modificarlo al elegirla o leerlo. La primera edición efectiva guarda datos, codec y preview portable juntos; Deshacer de acciones restaura el envelope anterior completo. La compatibilidad estricta sigue siendo predeterminada, el estado Source conserva su migración existente y el SDK general sigue siendo parcial.

Las notas enriquecidas admiten imágenes de Archivo o Galería del proyecto. Puede ajustar ancho, marco y alineación, sustituir una imagen conservando sus ajustes o quitarla y usar Deshacer/Rehacer. También puede guardar y reabrir notas formadas sólo por una imagen.

Los lugares de Worldgen admiten una imagen local copiada de archivo o Galería, con sus colores o con la tinta del mapa. Al retirarla vuelve el gráfico disponible y después el símbolo o edificio conservado; cambiar o borrar el original de Galería no altera la copia. Maps y los retratos vinculados al Códex conservan su comportamiento.

Los lugares de Worldgen también ofrecen un catálogo gráfico con búsqueda y categorías: 1688 geometrías propias y 1689 nombres en el selector (Wand2 se guarda como WandSparkles). Celdas, selección, mapas, 3D proyectado, hojas regionales y PNG comparten el mismo dibujo numérico. La imagen local preparada tiene prioridad; al quitarla vuelve el gráfico y, al quitar éste, el modelo/símbolo conservado. Elegir un modelo en el inspector retira expresamente los overrides activos. Es una capacidad offline acotada.

Los campos de una herramienta fuente pueden optar por prosa enriquecida: títulos, listas, enlaces textuales e imágenes raster locales copiadas usan el editor nativo y siguen legibles sin el módulo de autor. El informe se guarda explícitamente; un bloque propio requiere después guardar su documento padre y el dock exige Guardar/Descartar el hijo antes de salir. Es edición local string+CAS, sin colaboración por caracteres; el SDK general sigue siendo un subconjunto parcial.

Las bandas del calendario admiten estandartes guardados por cronología, vínculos vivos, copias independientes y vuelta al estilo manual conservado. Trama cruzada, cuadrícula y mosaicos raster locales tienen tamaño y opacidad opcionales; editar el estandarte repinta sus eventos vinculados sin reaplicarlo. Los traslados conservan su cronología propietaria. Controles normales, MCP nativo, Deshacer por ámbito, épocas y copias portables comparten contrato. En aquella entrega de estandartes la prosa enriquecida seguía en investigación; su ampliación posterior tiene evidencia separada.

Un mismo mundo puede contener varios relatos de autoría independientes, con capítulos, metadatos, cubierta y lectura propios. Conservan las identidades compartidas del Códex, mapas y cronologías. La biblioteca, el editor de libro, la importación, los perfiles de publicación y las copias usan el relato seleccionado; el principal antiguo sigue implícito. MCP añade catálogo y edición con revisión y Deshacer. Los archivos se eligen por documento o instalación y se conservan en lectura/copias sin conexión; la biblioteca y la vista del relato muestran cubierta, resumen y fecha de sus capítulos.

El audio del SDK da niveles digitales RMS/pico por voz y canales, y panorama estéreo sobre el grafo real de reproducción. Sonidos locales ofrece sus controles normales; MCP consulta niveles y modifica el mismo panorama por ámbito. El manual tiene su recibo propio415UTF16/revisión/relectura. Siguen siendo firmas propias y reproducción del SDK, con panorama estéreo; no3D, medición del altavoz ni transporte stdio final nuevo.

The graph offers optional spacing/type areas, preserved pins and portable display/hidden/saved views. Project-wide settings remain separate from effective era cards.

Optional fiveEAttack metadata coexists with generic/spell rows and requires explicit opt-in. Attack/Damage uses native sheet history, scoped CAS/Undo and existing dice; no AC, critical adjudication or resource spending. Labels identify action/name/type, use ES in the editor and canonical EN through MCP, and abbreviate only derived context within the existing label limit while preserving Unicode and complete source rows. Existing history is not migrated. Discard/Reload reuse contextual native confirmations; actual Delete remains unchanged. Existing Age37/Height1.72m custom properties were saved/reopened/printed without new code. No final-source stdio or universal parity claim.

En **Fichas → Adversario Daggerheart → Partida**, el **Rango de poder** 1–4 muestra el nivel del grupo: 1, 2–4, 5–7 u 8–10. El selector de tipo conserva el texto libre anterior hasta que se elige otro valor. La ficha mantiene dificultad, umbrales grave/severo, bonificador y ataque estándar, alcance, daño, motivos y tácticas, y marcas de PV/Estrés. Las experiencias tienen nombre y modificador entero; los rasgos, nombre, tipo Pasivo/Acción/Reacción y texto. Guardar aplica los cambios a Base o a la era efectiva y conserva las filas libres existentes. Papel y JSON incluyen estos datos.

Para editar por MCP, lee la ficha y su revisión con `wh_sheet_get`; envía la ficha completa y esa revisión a `wh_sheet_update` en el mismo ámbito. `rows[].daggerheartAdversary` admite `{kind:'experience',modifier:-2}` o `{kind:'feature',category:'reaction'}`; conserva el ID de fila y usa `name` y `detail` para el nombre y el texto. Las filas sin ese campo siguen siendo libres. Se conserva el Deshacer de ficha; una revisión desfasada o metadatos inválidos rechazan la escritura.

Optional Plain/Ribbon/Bunting/Scallop stays separate from fill patterns; the shared editor, native create/update/list, normal Undo and era/JSON/ZIP paths preserve that distinction. Year view stays points and wiki stays an event list.

The selected-day event button uses its existing owner-timeline editor/current pane era, keeps Calendar mounted and returns month/day/focus; save errors retain draft/retry. Existing MCP/range/recurrence is unchanged.

Optional client.audio/hooks own local scoped handles; five buses/focus/fades only share SDK sounds in this renderer, leaving legacy Soundscape/Reader separate. Native wh_local_audio_status/control expose real status/stop/bus; play validates media and returns started:false, queued:false, gesture-required. Do not claim MCP audible playback or hardware recording. API signatures are Writer's own; resource defaults were outside that audio-only source and are covered by the separate delivery below. Spatial/getLevels measured and a unified legacy graph remain outside this PARTIAL contract.

The SDK adds native tool resources: bundled image/audio defaults, document → installation → package selection, Revert, scoped asset MCP tools and portable references. AssetPad uses the normal owned-block menu. Own SDK signatures remain partial; installation has CAS/Revert without Undo, the d542 cut had font/data Blob defaults without a generic picker (local import/choice was added later; current contract), and wiki may apply its own SVG frame. Native audio play with a source-slot ref still reports started:false, queued:false, gesture-required.

`richHtml` stores sanitized native editor HTML; `text` stays coherent for ordinary search/AI/Copy. Rich writes derive text, metadata preserves formatting, plain text replacement clears rich content, and native MCP/Undo restores both fields and optional absence within the existing scope/era contract. Read does not migrate plain notes. Enter/bare capture stays plain. Captured wiki/local raster images, document-image sources and JSON/ZIP/clone are covered by focused tests; no blanket claim covers every editor control or interactive embed.

Native `wh_create_place_card {worldId,key,type?}` reuses scoped creation/link operations and atomic Undo; project JSON carries/remaps optional entityLinks.

Writer adds opt-in saved CoC summaries/roster and linked compact embeds; full paper, rules, defaults and ink remain intact. `wh_sheet_get` exposes `derived.summary`; `wh_sheet_list` opts in with `includeSummary:true`, preserving the ordinary list shape otherwise. Featured skill IDs (up to five summary slots) are separate from development marks. Owned live editable embeds dispatch native source rolls with saved-revision CAS and normal Undo receipts; readonly About/Reader/export have no roll controls or writes. Codex About now hydrates saved tool/source blocks and references through readonly pipelines; player projections keep reveal/private-field policy and remove nested cached atoms before textual projection.

The additive SDK hooks `useLocalToolWorldList`/`useLocalToolWorldRead` subscribe to committed scoped reads, reject stale results and expose error/retry with cleanup; the author fake publishes only committed changes, not intermediate/aborted writes.

Live-table follow-up adds five missing filter operators to the shared UI/MCP query: negative containment, prefix, suffix and inclusive numeric bounds. Existing operators and data remain intact.

Normal search includes declared list/map values. Focused tool documents/owned blocks/legacy views gain scoped keyboard Undo/Redo without swallowing native text Undo or global commands. CoC paper/read-only projection retains investigator play state, derived/manual values, development marks and linked pushes; the original paper/ink coordinates stay intact. Non-destructive sheet actions have matching confirmations. This source delivery does not update the installed executable.

Writer retains its document editor, origin5174/IndexedDB and independent fiction worker. Library, reading, paperwork and publishing are four independently controlled modules; reading and paperwork call Links Hoard (5181) and Kafka's Hoard (5200) by reference through Hoard Hub instead of carrying their engines (`publishing/fusion/external.py`; REST `/api/external`, MCP `wh_publishing_external_hoards` / `wh_publishing_external_start`; UI bar with Start with Hoard Hub / Check / Open); the embedded copies `publishing/links_native`, `publishing/kafka_hoard` and `publishing/native/pdf` were retired the same day. Initial catalogue/status is cold; API/MCP/UI share the 422 publishing tools (links/paperwork entries refreshed from the running apps with scripts/refresh-external-catalog.py; paperwork view has Dossiers) and native IDs/formats. Real profiles/tokens/conversations are not migrated by source changes. Cicero remains separate; Borges belongs to Writer, not Hypatia. Home/Cook and People/Dorian remain separate.

ON/new native requests are rejected until explicit Retry OFF succeeds. Four factories expose cleanup checkpoints; EOF retries only cleanup. Kafka owned client closure propagates failure without editing SDK; editorial sessions remain retained through complete joins. Native DOM stays mounted while an owner is retained.

See docs/PUBLISHING.md. No installed app, personal data/model/Hub or original source repository was changed.

HTTPX closure: is_closed is not proof of released resources. The owned wrapper snapshots actual default/proxy transports and HTTPcore connections before a pool can consume its list, then checkpoints each physical close. Tests cover a real SDK twin poisoned by early HTTPX CLOSED, two failing OFFs, a held third close with consumer cancellation, and an actual HTTPcore/HTTP11 pool path. SDK files remain unchanged.

The final transport close does not invoke completed connection closes again.

## Local world-authoring tool context

Use [WORLD_AUTHORING](WORLD_AUTHORING.md) for current capabilities and limits; this extension preserves the native publishing factories and their lifecycle above. UI and MCP reuse scoped product operations. Read the current project, document and optional era before writing; omitting `eraId` means Shared base. Do not infer a pane's scope from another open pane, guess revisions after a conflict, or overwrite an author's unsaved draft to make a retry succeed.

Maps: read before writing. `wh_get_world_presentation` and `wh_get_world_travel_settings` return revisions to pass as `expectedRevision`; `wh_list_labels`, `wh_list_stamps` and `wh_list_map_versions` return the keys and ids that `wh_update_label`, `wh_move_place`/`wh_rename_place`/`wh_remove_place` and `wh_link_map_version` take. A painted label or stamp key is where it was first placed (`label:x,y`, `stamp:x,y`, with `#n` for a second one in the same cell), never its current position. The reader's-eye fog is separate from the world: paint it with `wh_paint_reader_fog` (seen/heard/hide, optional chapter), check what the reader knows with `wh_reader_view` before describing a place as known, and render it with `wh_render_world_map` `readerView`/`readerChapter`. Story events (`wh_list_story_events`, `knownByChapter`) say what happened where and when, in which order inside a chapter and who was there (`who` Codex ids, `whoNames`), and `wh_story_chapters` gives the story chapter by chapter with how much of the map the reader knows by each; read them before describing what a character could know, and keep planned events apart from happened ones. For trade, famine or prices in a scene, ask `wh_world_economy` for that month and settlement instead of inventing figures; it is deterministic for the world. To add a river that follows the ground, use `wh_add_spring_river` from its source (`dryRun` first to see where it ends) instead of drawing one by hand; when a story lives on one island or one country, create the world with `wh_create_world` preset `island`, `country` or `continent` (and `landmassKm` for another size) instead of carving it out of a planet; when the story says a ford washed out or a bridge fell, close that crossing with `wh_set_river_crossing` (`blocked: false` opens it again) and let `wh_plan_journey` find the way round (it reports `fords`, `bridges` and `frozenRivers`); to change the ground of an area (a fungal forest, an ash plain) use `wh_paint_biome` and check it with `wh_place_at`'s `ground`; to tell a journey in a scene, use `wh_plan_journey`'s `passes`, `roads`, `clock` (set `setOffHour` when the text says when they leave) and each night's `shelter` rather than inventing towns, roads or hours; to show the whole world in 3D as a tabletop model or as a landscape set `stage3D` (maqueta/paisaje) with `wh_set_world_presentation`, and `skin3D: "pintado"` for a hand-painted relief map; on a classic map, `wh_set_map_layers` shows pins as their entries' portraits and every pin name; move the sea level or snowline with `wh_set_world_levels` only when the author asks; to name a region, sea, range or town label, offer names from `wh_roll_name` (in the world's own languages, at the spot when you have one) instead of inventing them; for a lake use `wh_add_lake` (`dryRun` first, `size` only when the author gives one) and `wh_drain_lake` to remove one; a place marked `locked: true` is the author's to move: do not unlock it with `wh_lock_place` unless asked; copy a town with `wh_duplicate_place`; to lay a road between two places use `wh_add_world_road` (`dryRun` first; `width`, `pattern` only when the author asks for a look). For a story set on one island or country, keep the land on its own sheet (the default for those presets; `worldKm` only when the author gives a size); name regions the author describes with `wh_add_zone`; change relief with `wh_shape_terrain` (`volcano`, `height` with `heightM`) and rivers with `wh_draw_river` / `wh_reverse_river` only when asked. Use the world's own ways (`profile.ways`, `wh_plan_journey way`) for how a party travels, `wh_render_world_map hour` to see a scene's light, and link a story event to its chapter (`writingId`). On a classic (image) map, positions are percent of the picture: list shapes with `wh_list_map_features` before changing one, leave a comment about a spot with `wh_annotate` `at`, and before replacing the picture call `wh_preview_map_ground`; only use `fit: "stretch"` in `wh_change_map_ground` when the author wants shapes stretched. For distances or travel times on a classic map use `wh_measure_map` (it needs the map's scale; set one with `wh_set_map_scale` only when the author gives it), and name lettered pins from a key with `wh_name_map_pins_from_key` (`dryRun` first).

Writing (wave C): read before writing here too. To put a rules box in a chapter, call `wh_codex_rules_card` without `writingId` first to see which slots it filled and which it left empty, and fix the mapping with `slots` rather than inventing values for empty ones. `wh_extract_block_to_card` moves a block: list the blocks with `list: true` and pass `expectText`. Use `wh_text_effect` only when the author asks for an effect; effects are for the screen and print plain. Dates: in a calendar with a leap month, a date in that month exists only in leap years; ask `wh_world_date` instead of computing it, and with a Gregorian correlation use its `earth`/`earthDate`. Change a calendar with `wh_world_calendar_set` without `redate` first: it refuses a calendar that would strand events and says which; `redate: true` moves them to the nearest date that exists (undoable). In sheets, inserting or removing rows and columns moves formula references; a reference to a removed cell reads `#REF!`. Book layout belongs to the publishing profile (`bookStyle`), not to the chapters' HTML.

Tabletop (wave D1): rules facts come from the bundled SRD 5.2 compendium (`wh_compendium_search`/`get`), not from memory; add an entry to the world only when asked. Run fights through `wh_encounter_action` with the revision read last. Roll with `wh_dice_roll` instead of inventing results, and say natural 20s and 1s as they came. Offer names from `wh_name_generate` (with the author's brief) and make a card only on request. Tasks and boards (`wh_todo_*`, `wh_kanban`) are the author's: add or change them when asked. In sheets, formulas may use Spanish or English function names. Calculated table columns and Codex properties also support IFERROR, with a lazy fallback for recoverable formula errors. Calculated tables accept structured column references for whole-column formulas. Excel import/export preserves explicit positive column widths, including empty columns, with a Calibri 11 / 96 dpi conversion basis. Renaming a column retains its saved width. Other formatting, fonts and merged cells are not imported; the import report lists detected losses. See `docs/verification-xlsx-widths.md` for verification and scope.

For Library creation, read `wh_workspace_library_get`, then pass `folderId` and `expectedLibraryRevision` to `wh_create_codex_entry`. An empty folder ID means Unfiled; omitting placement options keeps ordinary card creation. A conflict requires a fresh read and explicit review, not an unfiled fallback.

The `wh_writing_tool_dock_*` family reads/applies layout and block operations and Undo/Redo with observed versions and receipts. Its owner is the real Project or chapter; the dock is authoring metadata, not manuscript or exported reader prose. `wh_project_duplicate_preview` returns the source version and asset findings. `wh_project_duplicate` needs that version and a stable caller operation ID; reuse it after interruption and inspect `complete`/`unfinished` rather than creating another destination. `wh_project_duplicate_undo` preserves edited copies and shared originals. It does not upgrade legacy JSON clone coverage.

Local source tools execute trusted built React code, not downloaded arbitrary JavaScript. Recognition/search needs prepared cached models; text generation uses the configured global runtime. Neither these tools nor this documentation activates a module or model. The production entry is 1589.09 kB, below the blocking 1600 kB budget; lazy/total size advisories remain. Production dependency audit reports 0 vulnerabilities. Native document-service tests pass 14 with 0 skipped.

The inherited full development audit still reports 13 findings, and the optional `resources/bin` packaging warning remains. Installation, the real user profile and total feature parity are not certified.

## Session and picture-map preparation

The outline planner groups table sessions by prep/next/live/played and exposes revision-checked status/date/note operations. Check, encounter and handout blocks use the same editor, gallery and combat operations as the UI. Comments expose read state and positioned pins on boards and maps. Picture-map exploration is a visual mask; the exported asset still contains the complete picture. Wiki map navigation, artwork and audio are opt-in. Named MCP keys support independent revocation while preserving the existing Principal token.

## Preparation without a connection

Source extends named wiki profiles with10additional page kinds, explicit/bulk/nested curation and immutable captured source policy. Home adds real monthly document counts, normal-operation quick creation and contextual guidance. Native fiction uses a companion preparation table, original19contracts intact,3additive tools, attendance/manual recap and explicit retired status; private notes stay out of default agent/context/recap. Library context bookmarks use CAS Undo/session opens;4appearance effects obey motion/performance. See docs/OFFLINE-PREPARATION.md for exact tests and narrower gaps. Existing installed executables/profiles are not updated by source integration.

## Textos propios de las herramientas

Las herramientas fuente pueden declarar sus catálogos y usar `useLocalToolT(client)` para etiquetas, interpolación, plurales y formatos Intl. Cambiar el idioma normal de la aplicación conserva las notas escritas; el ejemplo Libreta traducida permite edición Source y Propio con guardado explícito. Guarda una tarjeta nueva del Códex antes de insertar su bloque propio y guarda después el hijo y el documento padre por separado. Es una ampliación offline acotada del SDK; separan comprobación técnica e integración.

## Preferencias compartidas de herramientas locales

El SDK opcional `client.defaults` y `useLocalToolDefaults` separa preferencias JSON por mundo/herramienta/clave del estado de los documentos. `wh_local_tool_default_get` consulta y `wh_local_tool_default_update` ejecuta set/undo/redo con snapshots y recibos propios. Base y épocas comparten el dato mundial, manteniendo las comprobaciones de contexto. Cuaderno de iconos distingue Guardar favorito de Usar favorito; las notas se guardan aparte. Ausencia y null son distintos; conflictos conservan propuesta y permiten recarga/reintento explícitos.

## Tema resuelto de herramientas locales

`client.theme?` y `useLocalToolTheme` leen nueve colores y el modo efectivo por proyecto/época; `wh_workspace_appearance_get` añade `resolved:{mode,tokens}` a su respuesta existente. No son nuevos escritores. El modo sigue el contraste real del fondo, que puede diferir del modo solicitado. El icono Canvas del espacio normal se invalida junto al commit que aplica el estilo de su propio panel; una lectura de datos anticipada no certifica que ese CSS ya esté aplicado. Borradores y color explícito se conservan.

## Presentación persistente de animaciones de modelos

El visor 3D permite guardar etiquetas y ordenar todos los clips originales sin reescribir el modelo ni sus archivos fuente. `wh_model_animation_get` devuelve índices de origen, nombres, etiquetas, orden y versión sin binarios; `wh_model_animation_action` renombra, mueve por posición o restablece con la versión observada. Base/época, conflicto conservador y Deshacer normal comparten el writer de la interfaz. Reader/wiki y vistas compactas usan esa presentación sin editor. No hay una nueva herramienta `wh_undo`: el transporte nativo conserva su Undo HTTP habitual mediante audit_index. ManualGoogle+329UTF16 y continuidad común están verificados, con sus bloqueos liberados.

## Filas, vínculos, intensidad y concentración

Tablas y hojas ofrecen Insertar fila encima, Subir/Bajar y asa de puntero, con IDs/celdas conservados y Deshacer normal. Ordenar/agrupar sigue separado del orden manual. Mayús+clic amplía la selección por rango de filas visibles. En tablas normales, las flechas y Tab recorren las celdas visibles. Mayús+flecha o Mayús+clic amplía el rectángulo desde su celda inicial. Intro o doble clic abre una celda editable. Con el foco en la cuadrícula, Ctrl+C copia un rango como TSV y Ctrl+V pega un bloque con un solo Deshacer. Suprimir o Retroceso vacía las celdas editables seleccionadas con un solo Deshacer. En una hoja, escribe para reemplazar la celda o pulsa Intro para editarla y otra vez para guardar y bajar. Copia fórmulas como TSV, pega dentro de los bordes de la hoja y vacía un rango con un solo Deshacer. Las columnas numéricas de la hoja muestran un total para todas sus filas, incluidos los resultados numéricos de fórmulas. Las tablas vivas del Códex también admiten orden manual de filas por ámbito Base/era. El inspector de lugar reutiliza el buscador normal de fichas por título o alias y conserva los enlaces a escenas/escritos/sucesos. Zonas añade intensidad0–100; cero conserva zona y rótulo.

Source y editor antiguo reciben `context.focusMode` opcional y hook de concentración: chrome oculto/inert pero montado, borradores/clientes retenidos y salida explícita/Escape; Pantalla completa independiente. MCP get/set usa hosts reales, sin guardado implícito y con IDs efímeros.

## Pantalla completa en Tablas y hojas

Desde la barra del documento, **Pantalla completa** amplía la cuadrícula dentro de Writer. Conserva el ámbito Base/era, la agrupación, los filtros, la selección y el borrador. En vista dividida se amplía el panel dueño; el otro queda montado, sin recibir interacción. Pulsa **Salir de pantalla completa** o usa Escape si ningún editor de celda, menú o diálogo lo está usando. Cambiar la pestaña compañera mientras su tabla está ampliada restaura la vista dividida y conserva la cuadrícula anterior en su pestaña.

`wh_workspace_focus_get` y `wh_workspace_focus_set` usan el mismo estado de la interfaz para destinos montados y visibles con `namespace: 'tables'`. Los IDs de host son efímeros y se resuelven en el proyecto, la era y el documento efectivos. Un destino oculto o revocado no está disponible y la solicitud no queda en cola. Es un cambio de vista sin guardado implícito ni Deshacer de documento. La concentración del editor Source conserva su comportamiento.

## Pantalla completa del Grafo del Códice

En **Códice → Grafo**, **Pantalla completa** amplía el panel del grafo dentro de Writer. Se conservan el lienzo, la cámara, la selección y los filtros. El panel vecino queda montado e inactivo mientras se amplía el grafo. **Controles del grafo** abre los mismos filtros y ajustes; desde ellos, Escape cierra los controles primero y devuelve el foco al botón. Otro Escape o **Salir de pantalla completa** recupera la disposición anterior. Ampliar o salir no guarda el proyecto; el espaciado, los ajustes y las posiciones fijadas siguen guardándose por proyecto.

`wh_workspace_focus_get` y `wh_workspace_focus_set` usan el destino visible `world-graph` por proyecto y Base/era, sin `documentId`. Usa el `hostId` efímero observado en el mismo ámbito. Un panel oculto no admite acciones; volver a Fichas revoca el destino del grafo.

## Viajes desde lugares y decisiones duraderas de candidatos

El inspector Worldgen fija origen o destino desde el lugar efectivo; la selección normal completa el otro extremo y el guardado del itinerario usa el flujo existente. `wh_plan_journey` conserva su función de lectura. El lector común hace efectivo un projectId explícito en Base, sin exigirlo cuando se omite y manteniendo primero la guarda histórica de conversación. Native final3 usa dos claves y el perfil LVXQWp, no la ejecución anterior2.

`wh_entity_candidate_dismissals` consulta decisiones y `wh_entity_candidate_dismissal_action` descarta, recupera o deshace con la identidad estructural del propietario/época/borrador y CAS por clave. Administran metadatos y funcionan también con Códex apagado; las herramientas históricas de detectar/crear conservan su guarda. Los receipts de Undo son de sesión. No se promete ABA universal tras volver a ausencia con versión vacía. La prosa, aliases y fechas del documento no se reescriben por descartar. JSON/ZIP y Duplicate transportan/remapean la metadata; las salidas de lectura la omiten.

Native YNArl3 acredita68llamadas de tool/72RPC/68IPC con dos claves reales; no inferencia positiva. Los spans controlados del editor tampoco son un modelo. Three C01–C07 prueba la capacidad existente del autor Source con imports dinámicos y loaders; no añade tools binarias, fachada upstream o instalación runtime de paquetes. Fuente45 comprometida47d448bfac8d8441f07943d4c032aca1ad674e3d; Browser frío del descarte ya está acreditado con inferencia controlada; la conexión del nuevo runtime NER real y su prueba de modelo permanecen separadas y pendientes.

## Clasificador Browser y viewport de Timeline

UI y puente usan el selector común del detector: conserva la API Electron cuando existe y usa Worker Browser CPU/WASM cuando falta. `wh_entity_detection_status` lee preparación sin cargar modelo; `wh_entity_detection_prepare` prepara los assets fijados y `wh_entity_detect` devuelve spans UTF-16 exactos, excluyendo nombres/alias y decisiones duraderas del ámbito actual. `jobId` identifica prepare/detect antes de iniciarlos; `wh_entity_detection_cancel` cancela sólo ese trabajo Browser, activo o en cola. Un Desktop sin cancelación real responde supported:false. Crear ficha sigue siendo explícito y crea título/tipo con prosa/campos vacíos.

`wh_timeline_view_get` enumera hosts SwimLane montados y visibles del proyecto/época exactos. `wh_timeline_view_fit` usa su hostId efímero e invoca el mismo Fit que la interfaz, sin persistir cámara ni editar documentos. Host ausente, oculto o revocado no se encola. El cliente SDK público lo alcanza por tools/callTool existentes.

NER real ya tiene inferencia CPU/WASM y dos claves16tools/20RPC/18IPC con2Undo HTTP reales. El primer Native Timeline16/20/16 es histórico anterior al clamp; el formal frescoJj9Qlr y MainV7ztgv repiten16/20/16 sobre la fuente final, conservando formulario/datos y cleanup0. El manual51 ya tiene recibo verificado; commit documental y continuidad se consultan en los registros separados ROOT-delivery51.json/ROOT-continuity51.json, según su emisión. No se declara paridad general.

## Frente editorial capturado y jacket físico

`includeCover` opt-in usa el frente real 1200×1800 del renderer existente antes de título/capítulos en HTML/EPUB/DOCX y el PDF nativo derivado de HTML. Es independiente de Reader.showAtStart. Preparación asíncrona captura datos/etiquetas/reloj antes de await y mantiene compatible el compositor síncrono; los writers consumen el IR congelado sin consultar DB. MCP set/list de perfiles incorpora el flag y Undo normal; compile añade complete y HTML con portada completo automáticamente, preservando el modo previo de 200k explícitamente truncado.

`wh_reader_cover_export` conserva PNG/SVG canónicos y añade spread físico PDF/PNG/JPEG mediante printLayout y dpi opcional (300 por defecto). Comparte captura/render con el diseñador, no guarda el draft y devuelve archivo completo con dimensiones/densidad/cajas. El PDF es un pliego RGB de una hoja.

## Escala física de una hoja existente

WorldView añade Escala de este mapa: ancho físico, alto/celda derivados y Aplicar/Cancelar/Restablecer/Deshacer, separados del formulario generativo. `mapWidthKm` y `scaleRevision` son metadatos del mundo, no cambios en params, semilla o arrays. El writer común drena ediciones/regiones pendientes, vuelve a resolver el dueño y fusiona sólo escala/revisión/updatedAt con CAS. Era heredada escribe Base; variante propia escribe su documento. Undo conserva otros campos y rechaza una calibración posterior o un propietario archivado.

`wh_get_world_scale` y `wh_set_world_scale` exponen el mismo contrato normal. El getter no genera terreno; setter acepta ancho positivo finito representable y null para recuperar la receta, con expectedRevision del getter. Medidas, rutas y áreas leen la escala efectiva; el canon y el ruido conservan la receta original. El objeto runtime y sus buffers no se sustituyen por calibrar. JSON/ZIP/Duplicar conservan la escala, incluidas variantes y ausencia tras Reset.

Los recibos de documentación/manual/comunes permanecen separados. Una miniatura automática anterior puede materializar una variante al abrir una era; no se atribuye al writer de escala.

## PDF de libro Browser y preparación multiformato

Writer prepara Markdown, HTML, EPUB, DOCX, PDF de libro seleccionable/buscable y PDF de cubierta física desde una captura de sólo lectura del manuscrito y época efectivos. La UI conserva resultados por formato, cancelar y reintentar pendientes sobre esa misma copia; descargar uno o los listos en ZIP requiere una acción explícita. Preparar no guarda el borrador. Los márgenes físicos enfrentados y el número inicial son opcionales para PDF/Word; el EPUB no adquiere paginación fija.

MCP añade `wh_publishing_export` y `wh_publishing_cancel_export`: una llamada devuelve archivos completos por salida, y otra detiene sólo el operación activo del mismo proyecto. Cada llamada nueva de exportación recaptura datos persistidos; no recupera la copia privada de la UI. El catálogo observado tiene 958 herramientas, sin atribuir sus transportes a todas ellas.

El manual ya está actualizado y verificado en ROOT-manual54-receipt.json.

## Rótulos y consumidores finitos

El inspector normal de rótulos pintados de Worldgen añade negrita, cursiva, mayúsculas de dibujo, tinta y familia del catálogo existente, con herencia individual y reset conjunto reversible. Los cinco overrides conservan false explícito, grafía Unicode, preset, forma e identidad; el reset elimina sólo formato. Atlas, Carta y los dos modos3D consumen esos atributos. Las tres tools de rótulos existentes exponen los mismos campos/null, sin otro servicio o writer.

Se verificaron Base/épocas, Undo real, JSON/Duplicate/ZIP y recorte/ampliación conservando atributos y todos los bytes de los14 buffers solapados del caso caliente. Native propio e independiente usan dos claves reales y los mismos cuatro grupos; No son certificaciones de todos los archivos de fuentes, plataformas o píxeles3D.

El consumidor separado renderCartography de dots/trail y las copias finitas de sucesos tienen ahora RED/GREEN causales propios. Las familias públicas de coordenadas/road tienen cobertura acotada y errores exteriores antes de redondear. separa autorías, capas y controles legacy. No presentar estos resultados como prueba universal de todos los consumidores cartográficos.

El manual ya está actualizado y verificado.

Los nueve fallos ABS reservados para57 se conservan aparte: dos keys de AddPlace/Duplicate y siete criterios de Story (listado local, prosa y reorder), con16criterios/9fallos y controles legacy/Undo sanos.

## Identidades y sucesos de hojas finitas

La entrega corrige la clave devuelta por `wh_add_place`/`wh_duplicate_place`: coincide con la identidad ABS de los listados, manteniendo x/y públicos locales. Story lista centros locales y las actualizaciones de prosa y orden conservan posiciones durables, IDs y texto de ambos hermanos. El lector de landmarks deriva canonical/alias histórico desde el origen ABS sin desplazar sus coordenadas locales; label/stamp conservan la segunda marca#2.

Uso, causalidad y límites:16criterios originales GREEN,69comprobaciones de cuatro familias y Native independiente de dos claves20criterios/32tools/36RPC/16Undo/48IPC. La regresión pura añadida26aserciones usa fixture explícita en la rama generada y helpers normales de adopción, alias/precedencia/move/style/remove y dos bounds; el prefijo legacy6324B es literal.

Los gates143 anteriores siguen históricos. Sin migración de claves locales ambiguas ni reparación automática de posiciones antiguas ya dobladas. El nombre visible por defecto de landmark pintado (`Volcán`) sigue como residuo separado. Fog/zones13fallos medidos y wrap3 quedan para58.

## Zonas y niebla de capítulos en hojas finitas

Los controles normales de zonas y niebla trabajan sobre la hoja actual sin sumar dos veces su origen. Renombrar una zona conserva el polígono; el área usa la escala física vigente. Una zona ancha mantiene su forma y el pincel de un borde no revela el opuesto. Mapa y Carta dibujan una sola copia en hojas finitas; los mapas cilíndricos conservan su comportamiento anterior. Las mismas operaciones siguen disponibles por las herramientas MCP existentes.

 El manual56 conserva su recibo anterior, sin otra modificación atribuida a58.

## Paquetes locales runtime

El gestor normal de versiones permite inspeccionar e instalar un archivo con una app y sus herramientas documentales sin reconstruir Writer. El inventario es global; instalar no activa motores ni elige versiones del proyecto. Aplicar versión, actualizar y volver a una anterior reutilizan pins/CAS, Source y sus documentos. Exportar devuelve el archivo completo. El CLI existente produce el formato runtime propio y conserva Source/1 separado.

Se verificaron hooks/Host/Surface y activo Unicode reales, Native con dos claves (30tools/34RPC/29IPC), carga fría dev en proceso nuevo, v2/rollback/aislamiento P-Q y conservación del borrador Tiptap hasta Discard con el cliente anterior revocado. Los cuatro proyectos QA de Browser y el inventario de prueba se conservan intencionadamente.

Crítica397 PASS142311ms corresponde a r2, anterior a dos ajustes de tipos y dos comentarios del Panel. Se usaron index/CSP sin transformación y49recursos dist exactos/MIME/0fallos; sólo GSI opcional suprimido y registrado. El informe formal independiente conserva sus pruebas propias y sus límites.

Actualiza el hueco de evidencia PNG del checkpoint58; no reescribe sus primeros gates ni demuestra Browser, eras/portables o todas las proyecciones.

## Probar, Conservar, Descartar y Uso

El gestor de paquetes instalados permite Probar en un proyecto normal nuevo con versiones explícitas. La franja Conservar quita sólo el marcador de prueba: mantiene ruta, IDs, pins, datos guardados y borrador/editor real. Descartar resuelve escrituras mediante sus controles normales y borra sólo el proyecto marcado; un pendiente no resuelto conserva el proyecto y muestra el conflicto. El paquete global y los proyectos hermanos permanecen. No otro writer ni inventario.

Uso consulta sólo datos guardados y pins actuales por namespace, incluyendo motores deshabilitados y cinco procedencias: estado legado, estado propio de época, documento, variante de época y archivo. Una fila heredada no se cuenta otra vez por cada época; no se cuentan montajes ni histories como instancias.

Se conservan RED y errores de observación anteriores; el área restante suma9PASS con runner correcto, no una consola global limpia. UsoUI Browser mostró tres documentos retenidos y no el descartado; su enlace abrió el editor Unicode y cerró el gestor. Finish independiente SHIP acotado; detector estático=[] sobre dos componentes, no UIglobal.

Corte r3 SHA5946164825cf02003a27f9630b1e02573db35b553d6bf3db8f310c2de7978d27,26rutas propias/148Source/204code, sobre59/documentos ya integrados. Quick final r3 PASS133786ms/204code y foreign exactos. Errorfeed61/hosting/CRDT y los demás residuos continúan.

## Errores de paquetes locales durante la sesión

UI y MCP comparten historial efímero por identidad verificada/fase/montaje/operación, tipo/count y texto fijo del host. Consulta readonly/clear no evalúan código ni cambian DB/pins/disponibilidad; clear no significa reparación. Fallo de un hijo conserva el Rich vecino; Retry agrupa y recupera. Operación autoral fallida conserva rollback; Source compilado se excluye. F1 corregido: el error sigue al componente realmente retenido, manteniendo autoridad/readonly del pin actual.

Gates y casos previos se atribuyen al r1, sin repetir pruebas/build por ese formato. Native/área/Browser conservan sus propios cortes. Debate1772 fija direcciónA, sin biblioteca ni implementación elegida al entregar61. Sólo suboperaciones de API externa/pago demostradas quedan excluidas; ONLINE no es una exclusión.

## Intercambio causal local

Documentos Source con activación explícita, réplicas independientes scalar/map/listas estables y formatos propios de checkpoint/update. Se mantienen CAS, Save y Undo/Redo autoral; data/checkpoint/conflicto se guardan atómicamente en el writer existente. Pending persiste al reabrir; eras heredadas y cambios de contrato bifurcan historias con retención completa en History. Restore misma identidad conserva causalidad; remap de nueva identidad crea génesis independiente. No hay otro writer, DB, transporte automático ni prosa por carácter.

Prepare conserva datos/pending; sólo resume mide89tablas0.

Manual nativo actualizado con escritura CAS y lectura completa posterior. La ruta permanente offline UI pasa16 grupos,8a1280 y8a390, con89 tablas vacías por viewport; el arranque anterior detenido conserva su resultado separado.

Quickr3/buildr2 incluyen seis hunks finales del control de exportación; crítica399/buildr1 son anteriores. Buildr2 precede la corrección exclusiva del author-kit; contracts-r3 y tipos finales0 cubren ésta. Trece EOL se normalizaron con emisión esbuild idéntica; sólo se retiraron dos LF terminales redundantes del aviso MIT después. No se atribuyen los gates previos a todos los RAW posteriores como una única ejecución. Las tres ventanas runtime solapadas de receipts siguen sin acreditarse, sin defecto Source confirmado.

## Campos guardados de Source abiertos

Puerto opcional SDK, hook y MCP readonly seleccionan aliases/campos tipados de Source montados en el mismo proyecto/era. Cerrados siguen en el índice durable. Membresía efímera deduplicada y revalidada tras el último await; lectura sin montar, guardar ni hacer flush de otro draft. Kit con mounts explícitos y mismo proyector, sin segundo writer.

Trial propio eliminado mediante Descartar; paquete instalado. Setup inicial parcial y timeout de input sin replay se conservan. La textarea Browser es React local; controles Rich reales pertenecen a Native/shipping, sin DB global vacía en el perfil Browser.

F1 H2-ready y F2 opcionales pasan; RED React de primera render obsoleta tiene el mismo renderer GREEN y regresión permanente literal.

## Nombre inicial de landmarks colocados

El lector conserva el nombre autorado al añadir un landmark; rename explícito posterior mantiene prioridad y generados/sin nombre conservan defaults. Quick y controles públicos/Native pasan; sin build/crítica nuevos.

## Reapertura de sobres causales grandes

El validador Base64 deja de agotar la pila con checkpoints grandes y conserva formato canónico/presupuesto de estado. Regresión16MiB+1, Node del área y quick positivos.

## Texto plano por identidad

El SDK y los documentos Source admiten opt-in `plain-utf16/1`, rangos capturados y `text-splice` sobre la misma historia causal, writer, CAS y receipts normales. Las unidades conservan identidad aunque se borre su ancla o se retire una inserción padre con un hijo remoto. Borrados concurrentes no se revierten al deshacer sólo uno de sus autores; pendientes y fallback válido conservan sus vínculos. Prosa atómica, rich guardado y campos opacos siguen separados. El codec portable conserva own undefined frente a ausencia/null, Blob real y etiquetas Blob/envelope literales; la regresión pura de 21 casos conserva sus comparaciones originales.

Las pruebas públicas/Source y las de persistencia mantienen alcances distintos. Borrar sólo ese proyecto devuelve los cinco anteriores.

El ensayo CPU del gesto 101 mide 310,5 ms con 10k y 997,3 ms con 50k unidades UTF16, con historia conservada; no son máximos, tiempo de tecla, SourceRW ni latencia Browser. Los ensayos antiguos adversos y sus límites se conservan.

## Extensiones del editor rico del SDK

El componente público admite `extensions?:AnyExtension[]` estable durante el montaje y lo transmite al editor nativo. Sin prop o con `[]` conserva defaults y el orden full; un `doc` propio compatible se registra una sola vez. Se mantienen el HTML admitido, el saneador, el writer y los controles de Guardar/CAS/Deshacer, sin dependencias nuevas ni configuración dinámica.

Comprobó también doc propio paragraph+/Save2, array vacío y conflicto entre dos pestañas: B guarda5 y A conserva su borrador al rechazar el Save obsoleto. El revisor independiente pasó Source/Owned, defaults/doc/orden full, retarget/capacidad/pin y el dispatcher registrado Source/Owned/era; esto no es una nueva prueba Native/stdio.

Engine3/routing rico continúa sólo como propuesta Stage.

## Recuperación Source y navegación del cuaderno

El Host de una prosa rica pendiente conserva su instancia y borrador al archivar Source desde otro consumidor; pierde autoridad de escritura y deja el contenido copiable readonly. Restore renueva la generación y un Save con el baseline anterior se rechaza sin perder el borrador. Descartar adopta lo guardado o libera la presentación archivada con un solo aviso. No hay restauración implícita, autosave ni nuevo escritor.

El cuaderno vinculado confirma síncronamente la retirada del string que acaba de guardar antes del check afterWrites; la comparación funcional conserva otro valor posterior, y un error o un apunte pendiente siguen bloqueando la salida. Se mantienen el ledger y el hook comunes. El revisor independiente acreditó cinco grupos con storage/Archive normales, incluidos flush, conflicto, apunte pendiente, navegación emitida y aviso default/único; no es teclado físico o transporte Native.

El test permanente pasa siete grupos con archive/list/restore por dispatcher MCP registrado; no hay una nueva prueba stdio ni segunda clave. La navegación intacta ya supera la frontera inicial. El seguimiento de readiness es operativo, sin decisión pendiente ni causa de producto inventada.

Sus oráculos permanentes del SDK en memoria pasan F1/F2 (215 comprobaciones) y seis grupos límite (65)

Las herramientas Source locales pueden declarar un perfil propio de texto enriquecido compartido: párrafos, cinco marcas e identidades estables de texto. El editor del SDK conserva un borrador local, Guardar explícito y Deshacer/Rehacer por autor; los cambios independientes se combinan mediante el writer Source habitual. Siguen pendientes los encabezados, listas anidadas, esquemas arbitrarios y presencia compartida, y los historiales grandes aún son lentos. Es independiente del editor HTML enriquecido existente. [API de autor](local-tool-sdk.md#collaborative-rich-paragraphs); El manual de Google refleja el perfil y sus límites mediante dos sustituciones acotadas (+509UTF16), con209párrafos leídos y comparados.

El resumen del proyecto y la paleta permiten crear una línea temporal o un tablero de corcho a partir del título, además de escritos, notas y esquemas. Las opciones respetan los motores habilitados; la creación y la apertura conservan la era del panel, donde los esquemas no están disponibles. MCP ofrece las mismas opciones y Deshacer normal.

Reutiliza lecturas sin cambios e invalida por transacción/contexto, manteniendo copias públicas y las reglas históricas. Supera las notas anteriores de cache sólo Stage. Bloques1883 y borradores publicados1890 siguen aislados, pendientes de sus revisiones y aceptación completas.

## Guardado automático opcional del editor compartido

El editor normal y el SDK ofrecen Manual/Automático por instancia documental. Sin preferencia previa empieza Manual; elegir modo recuerda un predeterminado personal para futuras aperturas de esta biblioteca, sin imponerlo a otros paneles ya abiertos ni a otras personas. Automático reúne contribuciones admitidas no cubiertas durante500ms desde la primera, sin reiniciar el plazo por cada tecla o lectura, y usa el mismo Guardar/writer Source para todos los campos. Manual fuera de sala conserva Guardar independiente por campo.

Composición/recuperación/readonly o contexto retirado impiden publicar un corte incompleto. El ACK de H no confirma J admitido después; pasar a Manual cancela futuros intentos y conserva el vuelo iniciado. Un error mantiene el borrador y exige Reintentar explícito. Salir sin guardar aquí inicia cero Save/retry y concilia sólo los ya iniciados; tras recargar, la nueva sesión local vuelve a guardar con la elección retenida. SDK setSaveMode y MCP live_control normal actúan sobre el host abierto; frío no lo fabrica.

## Enlaces causales en documentos compartidos nuevos

Las herramientas locales pueden ofrecer enlaces en campos de párrafos o bloques compartidos. El editor normal muestra la dirección actual y permite crear, cambiar y quitar el enlace conservando texto e identidades. Deshacer/Rehacer, Manual/Automático e intercambio local usan el mismo writer Source. SDK y MCP ofrecen las mismas operaciones; un campo legado del contrato mixto conserva sus cinco marcas y no recibe enlaces por estar en engine4.

El manual de Google se actualizó una vez mediante CAS y lectura íntegra: sustitución64→516UTF16, delta452,215párrafos y estilos conservados; no se repite Auto1952.

Sólo documentos NUEVOS nativos4/perfiles2. La adopción explícita de historia existente3→4, decidida en2138, sigue pendiente dentro de1958. Esta nota supera su descripción histórica de diseño sin código únicamente para el primer hito.

## Descansos configurables del ritmo forzado

El panel Viaje del mundo generado permite elegir los días de marcha entre descansos completos del ritmo forzado. Campo optativo `TravelProfile.hardRestEvery`, entero positivo seguro: ausencia o6 conserva el comportamiento anterior, y3 u otro valor cambia sólo ese ritmo. El intervalo cuenta el viaje completo tras unir etapas; no añade descanso después de una llegada exacta. Duración, relojes de tramos/llegada y reproducción conservan el mismo intervalo del resultado. Los itinerarios guardados mantienen su perfil propio al abrirse sin reescribir el ajuste actual del mundo.

Las herramientas MCP existentes get/set travel settings y plan journey usan el perfil compartido. La UI fusiona el escalar con los demás factores/medios; MCP `profile` reemplaza el perfil completo, por lo que debe leerse y reenviarse con `expectedRevision` para conservarlos. Undo mantiene su alcance de perfil/ritmo completos y preserva cambios posteriores conforme a ese contrato. Propiedad Base/era y portables JSON/ZIP/duplicado cubiertos por pruebas del autor. Restablecer física de serie mantiene los medios propios. Datos antiguos conservan6; no hay nueva API externa ni se altera el enrutador.

## Edición visual de glifos del diccionario

Configurar idioma conserva el textarea y añade edición de cada sonido. Restablecer una asociación usa el alfabeto que el autor elige explícitamente como referencia; seleccionarlo no sustituye todo el mapa. Se cambia la última entrada efectiva de esa clave conservando las demás líneas raw, duplicadas, ignoradas y saltos originales. La forma nativa ofrece Insertar glifo: inserta en el cursor o sustituye sólo la selección y usa Guardar/Cancelar/recuperación existentes. Explorar catálogos no modifica el idioma. Con la paleta abierta, cambiar la selección actualiza los glifos disponibles dentro del límite existente del campo; la inserción comprueba de nuevo el rango actual antes de escribir.

Catálogos locales declarados: Tifinagh U+2D30–U+2D67 y Runic U+16A0–U+16EA; Ogham/Glagolitic mantienen los glifos de sus presets actuales y se incluyen destinos personalizados. Son caracteres Unicode, sin fuente o gráficos copiados de la referencia; se conserva el flujo de fuente local del autor. Modelo, IDs, operaciones, CAS, drafts y MCP settings/save_word/search no cambian. La prueba genuina independiente de19MCP/19IPC y dos claves distintas verifica valores literales y mapping raw por las APIs existentes.

## Archivo Base de diccionarios por MCP

`wh_dictionary_archive` retira un idioma de Shared base al Archivo normal, conservando palabras, identidades y mapping completos. Requiere la versión actual mediante `expectedVersion`; la restauración usa `wh_archive_restore`, la UI de Archivo o Undo HTTP existente. Para eras se mantienen hide/version/restore de era. La aceptación independiente de glifos2326r2 queda separada. Continuidad2330: un párrafo del manual actualizado con revisión requerida y lectura inversa exacta de797párrafos, memoria append-only y dos conceptos Writer mediante Store sin embeddings ni alterar filas o aristas previas.

## Anotaciones declaradas en prosa colaborativa

Una herramienta Source puede declarar una clase de anotación por campo `paragraphs-inline/3`, con atributos escalares completos y valores enumerados opcionales. Cuaderno de pistas usa clave y estado. El editor normal permite aplicar, editar o quitar la anotación sin perder texto, negrita, cursiva, subrayado o enlaces; Cancelar y aplicar sin cambios conservan el borrador. El perfil se declara expresamente y no migra historias anteriores al abrirlas.

SDK y MCP existentes capturan el rango por identidades y usan el mismo writer Source. Deshacer mantiene atributos y formato ajenos. ZIP/Native conservaron datos, descriptor, IDs y checkpoint; La conexión compartida usa el relay local normal y Join relativo conserva el origen de la otra biblioteca.

## Enlaces de tareas al copiar proyectos

Notas → To-do conserva los enlaces a capítulos y fichas del Códex al duplicar un proyecto o importar su JSON: apuntan a los documentos de la copia. Se mantienen texto, estado, urgencia, fecha, orden, revisión y timestamps de las tareas; tampoco se sustituye un ID que aparezca como prosa literal. Una referencia ausente obtiene identidad estable por tipo, sin crear el documento ni reconectar después con la fuente. Proyectos antiguos sin todos conservan esa ausencia. El ZIP normal transporta estos enlaces entre bibliotecas.

UI, modelo y herramientas MCP existentes no cambian. Native Root2353r4 acredita57MCP/58respuestas bridge contando UndoHTTP aparte,17canales internos, dos procesos y cuatro claves distintas EOF0/401; JSON usa la API normal del renderer con IDs fuente ocupados.

La revisión e integración de los cuatro MD tiene su voto independiente.

## Portada local de mapas generados

World Generator permite elegir una imagen local de archivo o Galería para la tarjeta del mapa, cambiarla, quitarla y Deshacer. La portada es independiente de thumbnail: cuando no hay una elegida, la colección utiliza la vista generada disponible. La copia conserva sus bytes aunque cambie o se borre el original de Galería. No genera ni abre terreno ni modifica el lienzo, las exportaciones cartográficas o Reader.

El propietario efectivo sigue el ámbito normal de ajustes: una era heredada escribe la portada compartida de Base; un root propio o sólo existente en la era conserva su portada allí. El panel avisa de que cambiar o quitar una portada compartida afecta a las eras que la heredan. `wh_get_world_cover` devuelve ámbito efectivo, revisión y ownerToken opaco; `wh_set_world_cover` exige `expectedRevision` y `expectedOwnerToken` obtenidos del getter, incluso en la primera escritura. Deshacer de campo conserva terreno/metadatos ajenos y rechaza una portada posterior o un owner reemplazado. No-op conserva el dominio sin recibo mutable de campo; la auditoría MCP normal tras el relay permanece. Los checkpoints Base y assets deduplicados siguen el middleware normal; la era conserva el history de su variante.

Native final sobre ese HEAD verifica dos procesos, cuatro claves revocadas401, DTO/snapshot fríos exactos y89tablas vacías. El manual ya recibió un único añadido de255UTF16, con816párrafos/815ajenos y estilos/listas/recurso inverso exactos. La paridad completa y el panel SDK/map-lens siguen pendientes.

## Herramientas Source contextuales de mapas

Mapas y World Generator ofrecen «Herramientas para este mapa». El panel mantiene el objetivo real, el tipo, la época y el modo de lectura; permite varios documentos Source por mapa y abrirlos en Source. El ejemplo «Revisión de mapa» guarda notas ricas y un sello de la versión real consultada. Guardar, Deshacer, copia JSON, duplicado y ZIP utilizan los servicios existentes. Una vista histórica muestra las notas actuales guardadas en modo de lectura; Base/época, borradores, cambio de objetivo y fullscreen conservan las guardas y recuperación deliberada normales. El encabezado muestra Base o «Época actual», sin exponer el ID interno, y conserva el aviso heredado.

El autor declara `mapPanel` optativo, version1, campo reference y tipos maps/worldgen admitidos. Se usa la definición compilada/pin seleccionados, sin sustituirlos por otra versión. `initialActions` sólo admite acciones set normales; el documento y su referencia se crean en una revisión inicial atómica. Omitirlas o pasar [] conserva defaults; null, validación fallida o segunda acción inválida no dejan documento parcial. No se introduce otra tabla, writer, ledger ni formato portable.

MCP añade `wh_local_tool_map_list` y `wh_local_tool_map_open`; create admite initialActions y describe devuelve el descriptor seleccionado. List no abre ni crea. Open exige host vivo, objetivo/ámbito y release exactos, y pasa por pending-save normal; applied confirma admisión de selección, no paint del mapa. No arranca aplicaciones ni deja una cola para un host ausente.

Se conservan los seis gates previos y la repetición proporcional del módulo real Base/E tras corregir el encabezado. Se preservan fallo previo de observador y corrección de sus cuatro defaults normales, sin cambiar producto.

La aceptación final incluye JSON Base/E/F heredada y reapertura normal en F tras reload:33observaciones, no33casos, y16estados cargados cotejados. Dos lecturas tempranas A2 aún eran A; Cada ZIP tiene25archivos+18directorios=43entradas físicas, con CRC completo. La revisión visual2443r1 sobre tres PNG no halló problema material; su detalle menor del input común Local image queda acotado. Los dos errores de consola observados son de Zotero, no del origen app. El autor documental no ejecutó esas pruebas; Source2382 está cerrado: su autor retiró normalmente WT/rama, con6ancestros/41887hijos sin reparse/0procesos y17Source-main exactos; Research preservado, perfiles históricos rechazados sin tocar. Se conservan portada y herramientas builtin; overlays, geometría por frame y paridad completa siguen fuera de este corte.

## Inserción y orden directo de ejes Radar

El radar permite insertar un eje antes de otro desde el hueco del gráfico y ordenar los ejes mediante su asa de arrastre o Alt+Arriba/Abajo. Se conservan Añadir eje y los botones anteriores de subir/bajar. Identidad, escalas, pasos, unidades, iconos, colores, series, valores crudos y enlaces vivos al Códex permanecen asociados al mismo eje. El nuevo eje recibe valor0 en cada serie, sin heredar un binding ajeno.

Se usa el borrador normal con Guardar y Descartar confirmado; Escape cancela un arrastre no admitido. Un cambio de estructura durante el gesto invalida ese destino capturado. El gráfico editable denso desplaza su contenido dentro de la tarjeta en pantallas estrechas para separar los huecos; el lector muestra el contenido sin gestos de autor. La categoría de preset admite el límite existente de200caracteres.

`wh_radar_axis_insert` y `wh_radar_axis_move` guardan por identidad estable con expectedRevision y ámbito Base/era normales; beforeAxisId omitido o null añade al final. Leer primero con wh_radar_get. Negativas y CAS conservan el gráfico anterior y los controles; JSON de gráfico/proyecto, duplicado y ZIP usan los serializadores existentes. La recuperación de este gesto sigue Guardar/Descartar y cancelación antes de drop, sin otro contrato de Undo persistido Radar.

Nueve blobs de índice/HEAD exactos; ocho RAW exactos y el test normalizado íntegro de CRLF a LF por los atributos Git existentes. Research y perfiles rechazados conservados.

## Comprobaciones y campos map nuevos en Source

Una herramienta Source puede añadir un único map vacío mediante `sourceAdditive`, manteniendo el mismo documento, nombre y otros campos guardados. Se elige V2 en **Gestionar motores → Versiones de herramientas locales**. Leer muestra el vacío sin guardarlo; la primera edición efectiva inicia y guarda el cambio atómicamente, también si V1 se guardó sin activar intercambio. No se exige pulsar Activar antes de usar la herramienta. Un no-op o una edición inválida no inicializan el documento.

El ejemplo `examples.source-map-notebook` añade **Comprobaciones**: escribe una etiqueta y pulsa Añadir comprobación, marca su checkbox o quítala; Deshacer/Rehacer usa los recibos normales de sesión. Nombre tiene Guardar y Descartar. Un borrador permanece recuperable al pasar a readonly, con Descartar local y sin Guardar habilitado. Las claves son independientes: DeshacerA conserva la clave distinta de B aunque B escribiera después de recibirA.

SDK/MCP reutilizan creator, pin, read, state.apply/Undo y convergence start/export/import. El contrato admite predecessor engine1 completo y un map simple/default exactamente `{}`, sin flags de referencias/assets ni cambios en campos previos. CAS sigue estricto; no amplía Save completo, promociones múltiples o Undo remoto/global. Base ya promovida puede tener COW normal en época; ZIP mismoID conserva checkpoint y JSON/Duplicate nuevoID hacen fork semántico.

El cuaderno conserva nombre Unicode y otros valores; Base y F heredada comparten las comprobaciones y E mantiene su aportación propia. Memoria y grafo siguen pendientes de sus leases y recibos; esta entrega no los modifica.

## Transporte de sonidos locales

En un bloque Propio Sonidos locales, selecciona un medio local y pulsa Reproducir efecto o música. Pausar conserva el handle y su posición sin sonido; Reanudar continúa y Posición en segundos permite buscar, también en pausa. Volumen, panorama estéreo, buses, foco, loop y Detener sonidos conservan su función. Al reabrir o recargar, el bloque queda detenido: los handles no se guardan con el documento.

SDK y hooks añaden pause/resume/seek/getPosition y estado paused. Las herramientas MCP existentes permiten controlar el handle preparado del ámbito y pedir posición con includePosition, sin iniciar ni poner audio en cola por una llamada de agente. La posición es digital del contexto, no medición de altavoz.

## Preparar y liberar audio local

Sonidos locales y AssetPad permiten **Preparar** el audio seleccionado, consultar estado/duración y **Descartar preparación**, también mientras la petición está pendiente. Play sigue disponible sin preparar. Descartar sólo libera esa retención: una voz adquirida, pausada o reproduciéndose, conserva su búfer y transporte. Detener sigue actuando sobre la voz y no descarta por sí solo la preparación. Cambiar de recurso o desmontar libera las retenciones propias; al reabrir o recargar no hay caché ni autoplay.

`LocalToolAudio` añade supportsPreload, preload(lista,{signal}), getPreloads y releasePreload. Cada entrada conserva un ID runtime propio. Dentro del mismo coordinador/ámbito, un binding efectivo y versión iguales comparten decode; SDK libera sólo su owner, mientras el release MCP normal puede retirar IDs de owners del mismo proyecto/era. El backend Browser usa decode real sin contexto de salida, resume, fuentes, grafo ni cola. Los backends antiguos conservan Play y comunican unavailable si no soportan preparación. Un buffer retenido sobrevive al cierre idle de la salida; el siguiente Play admite su contexto y voz normales, revalidando recurso/versión.

`wh_local_audio_control` añade preload con refs y release-preload con preparationIds opcional; devuelve preparaciones sin iniciar ni poner audio en cola. El owner default duradero permite la primera petición MCP antes de que exista un cliente SDK o Play. `wh_local_audio_status` sólo añade preparations con includePreloads:true; leer no crea owners ni decode. Para una cascada de slot se obtiene primero la ref efectiva con wh_local_asset_resolve; una ref Source explícita por MCP resuelve el compilado seleccionado o su releaseHash exacto registrado. Un audioEngine custom es otro coordinador, sin caché compartida con el default.

Memoria y grafo siguen pendientes de su lease compartida; esta entrega no los modifica.

## Oyente y emisor de audio por cliente

Sonidos locales añade Modo de audio Estéreo/Equalpower/HRTF, emisor X/Y/Z y oyente X/Y/Z en metros, giro en grados y Restablecer oyente. El giro 0 mira a -Z y +90 a +X. Intro o salir del campo confirma un número finito; Escape recupera el valor mostrado de ese campo, manteniendo la edición. Elegir/configurar un modo no reproduce. Estéreo sigue siendo el inicio y Play continúa disponible sin preparación o modo espacial.

SDK expone supportsSpatial/spatialModels y getListener/setListener/resetListener/getSpatial/setSpatial. El oyente es de ese cliente/owner, no global del proyecto o contexto; dos hooks del mismo cliente comparten su oyente. Getters son pasivos y detached. SetSpatial sustituye la configuración completa o admite null para volver a estéreo; al mover se conservan explícitamente modelo/distancias deseados. Cambios pendientes o pausados no arrancan/reanudan. Las voces mantienen ID, buffer, volumen, panorama posterior y transporte; resume/seek reconstruyen Panner nativo, incluido HRTF, sin conservar historia del segmento anterior.

Wh_local_audio_status añade owners/ownerId/spatial sólo con includeSpatial:true. wh_local_audio_control amplía listener/listener-reset por ownerId exacto y spatial por handleId/objeto o null, dentro del proyecto/era normal; no selecciona el primero ni difunde a todos. Una consulta no crea owner/contexto ni cola y el owner frío no entrega su pose a clientes futuros. Backends legacy sin capacidad conservan Play estéreo y devuelven false/null honestos.

Las poses y handles son runtime: reload reinicia estéreo/detenido y conserva el medio.

## Lista vacía añadida a Source

Una definición Source puede añadir una lista vacía con `sourceAdditive`, predecessor completo e `idKey` estable. Leer y seleccionar versión son pasivos; el primer `state.apply` efectivo es atómico y conserva los campos anteriores. Los clientes SDK y las herramientas MCP normales comparten acciones list y Undo scoped; las claves MCP no identifican autores de réplica. El cuaderno shipping V1/V2 permite guardar nombre y editar, marcar, ordenar o quitar pasos con Deshacer/Rehacer. No habilita migración general, cambio de tipos, semillas no vacías ni promoción de una V1 heredada.

Una versión Source puede ampliar otra versión aditiva o saltar un ancestro declarado. Conserva los valores y el origen, y guarda el primer cambio efectivo en una revisión. para ver sus campos con los valores actuales. desde la lectura activa. Un documento Source nuevo puede usar sus etapas declaradas al guardar el checkpoint activo. Una versión Source puede declarar la migración explícita de un escalar. También puede cambiar la forma del estado con un callback. Un documento iniciado también puede migrar valores con el mismo codec. Una versión puede migrar desde varios codecs anteriores.

## Abrir un bloque Source al lado

`client.openDocument('local-tool', documentId, {blockId: 'notes'})` pide abrir un bloque del documento en un compañero. El componente recibe `context.focus?.blockId` y decide qué sección mostrar, también en pantalla completa. La vista principal conserva el documento completo. Guardar y Deshacer desde la vista lateral usan el mismo documento y el ámbito efectivo del panel.

`wh_local_tool_document_open` recibe `projectId`, `documentId`, `blockId` y, para una época, `eraId`. `available` informa de si hay un espacio de trabajo que pueda atenderlo y `applied` de si la navegación admitió la solicitud. `wh_workspace_tabs` permite consultar la ruta. La apertura respeta el tratamiento habitual de borradores.

## Comandos propios con Deshacer en Source

En Cuaderno vinculado, **Añadir pauta de revisión** incorpora los dos apuntes que falten en un paso. La acción usa el mismo historial de la edición normal. Deshacer y Rehacer se aplican desde el editor o compañero que la ejecutó, y una edición efectiva posterior al Deshacer inicia una nueva rama.

`useLocalToolUndoCommand` declara el lote con el mismo controlador `useLocalToolState`; un recibo efectivo añade un paso a su pila. MCP permite listar y ejecutar el comando en una instancia visible exacta mediante `wh_local_tool_command_list/run`. El token de la instancia se renueva al cambiar su binding o visibilidad. El comando se ofrece en el editor Source ordinario y en su compañero.

## Deshacer el orden de ensayo en Source

En Cuaderno vinculado, **Orden de ensayo** permite mover Apuntes y deshacer o rehacer sus movimientos durante la sesión. Cada vista mantiene su ensayo. **Aplicar orden** guarda una edición que se revierte con el Deshacer normal. Si los apuntes guardados cambiaron durante el ensayo, Aplicar conserva el ensayo para que puedas revisarlo o descartarlo.

`useLocalToolUndoProvider` registra el modelo vivo del autor y su historial en el editor Source ordinario o su compañero. El teclado usa la pila de esa vista. MCP lista y ejecuta Deshacer o Rehacer mediante `wh_local_tool_undo_provider_list` y `wh_local_tool_undo_provider_run` para la instancia y el token vigentes.

## Deshacer marcas agrupadas en Source

En Cuaderno vinculado, **Lista para revisar** marca apuntes temporalmente en cada vista. Las marcas consecutivas se deshacen y rehacen juntas. Al cerrar la vista se pierde su selección. Los apuntes guardados y el orden de ensayo conservan sus estados.

`useLocalToolUndoableCommand` registra las inversas de un modelo del autor. `LocalToolUndoAnchor` dirige el teclado al historial de la región activa. La lista publica voluntariamente `review-shortlist` para usar el mismo historial mediante las herramientas MCP de proveedor.
