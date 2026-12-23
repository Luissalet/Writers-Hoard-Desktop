# Setting books / Componer libros

## English

Writer sets a manuscript as a printed book: facing pages, a proofreader's marks, the file for the printer, the cover and an EPUB.

### At the window

- **Layout**, in the row of buttons over the list of chapters, opens the book. Five tabs: Proofs, Interior, Front matter, Cover, Export.
- **Printed page**, a panel beside an open chapter, shows the page the cursor is on and is set again as you type.
- A click on a page goes to its paragraph in the manuscript.
- Settings are kept with the project, one set for each manuscript. Exported files go to Downloads; those asked for through MCP, to `books/` in the profile.

### The five interiors

| | Trim (mm) | Type | For |
|---|---|---|---|
| Aldine | 135 × 210 | EB Garamond 11.5/14.2 | A literary novel: drop caps, no running heads |
| Plateau | 140 × 215 | Alegreya 10.8/14.2 | Contemporary fiction, everything from the left |
| Pocket | 120 × 185 | Vollkorn 9.1/12 | Many words to the page |
| Essay | 150 × 230 | Source Serif 4 9.8/13.6, Radio Canada | Sections, notes, tables, figures |
| Plate | 190 × 250 | Literata 9.6/14.4, Radio Canada | Pictures and words, with an outer column |

Every line stands on one grid, so the lines of facing pages meet. Trim, size, leading, chapter openings, scene breaks, notes and language can be changed. Dashes stay with their words, straight quotes become the language's own, ellipses are one sign, figures keep their unit, and centuries go in small capitals. The words of the manuscript never change on their way to the page.

Each picture of the text stays in its place, heads the page to the edge, takes a whole page or crosses two. A map of the project can go before the first chapter, whole, on one page or across two. It is the map's picture: pins are not drawn.

### Proofs

- On the page: loose and tight lines, two or more hyphens in a row, bad breaks, a paragraph ending in a syllable, rivers, widows, orphans, chapter endings of two lines, facing pages that do not match, pictures with fewer than 200 dots to the inch at their printed size.
- In the text: hyphens for dashes, misplaced dashes, straight or mixed quotes, double spaces, spaces before a stop, signs without their pair, repeated words. A mark that has only one possible correction offers it; the chapter before the correction stays in its history.
- **Adjust** tries each marked paragraph a few thousandths of an em tighter or wider, and with other word breaks, and keeps what removes marks. What it keeps is tied to the words of the paragraph: change them and the paragraph is set afresh.

### Files

- **PDF for the printer:** 3 mm of bleed, crop marks, TrimBox and BleedBox, text in black ink only, fonts embedded. It is not PDF/X: ask the printer before sending one that must be.
- **Cover:** back, spine and front in one piece. The spine is the leaves by the thickness of the paper chosen; flaps, colours, picture, quote and barcode from the ISBN.
- **EPUB 3:** chapters, notes, letters, verse, tables, pictures and contents. It follows the reader's own light, dark and size settings.

### The engine, and why this one

The pages are set by Typst (Apache-2.0) with templates of our own in `electron/vendor/hoard-book`, the same files other apps of the family use through `hoard_link/fam_book.py`. The fonts travel with them (OFL). Nothing is fetched.

The same 17,000 words in EB Garamond 11.5/14.2 on the same page, on one machine:

| | Typst | A browser's print | XeLaTeX |
|---|---|---|---|
| Lines whose spaces are over 1.5 times the normal one | 2.4 % | 40.6 % | 2.5 % |
| Over 1.8 times | 0.8 % | 19.1 % | not measured |
| Text in the PDF | Black ink only | RGB black | not looked at |
| What it adds | 23 MB on Windows | Already there | 14 MB, and 43 MB fetched on first use |

The browser leaves four lines in ten too open. Paged.js was not tried: it lays out pages over the browser's own lines, so it would inherit them. XeLaTeX sets as evenly as Typst, but it fetches its packages and took 5 to 7 seconds for those pages, too long to follow the writing. Typst sets the pages from the same templates on Windows and on ARM64.

The press runs in a process of its own (`electron/press`): a book that cannot be set never closes the app. It starts with the first book and stops after three minutes without work.

### Code and tests

`electron/press` (engine, proofs, page boxes), `src/engines/writings/press` (manuscript to book, signs, EPUB), `src/services/press` (settings, corrections, MCP), `src/engines/writings/components/press` (window). `npm run test:press`.

## Español

Writer compone un manuscrito como libro impreso: pliegos enfrentados, marcas de corrector, archivo de imprenta, cubierta y EPUB.

### En la ventana

- **Maqueta**, en la fila de botones sobre la lista de capítulos, abre el libro. Cinco pestañas: Pruebas, Interior, Preliminares, Cubierta y Exportar.
- **Página impresa**, un panel junto al capítulo abierto, enseña la página donde está el cursor y se vuelve a componer mientras escribes.
- Pulsar en una página lleva a su párrafo en el manuscrito.
- Los ajustes se guardan con el proyecto, unos por manuscrito. Lo que exportas va a Descargas; lo que se pide por MCP, a `books/` en el perfil.

### Los cinco interiores

Aldina (novela literaria), Meseta (narrativa actual), Bolsillo (muchas palabras por página), Ensayo (apartados, notas y tablas) y Lámina (ilustrado, con columna exterior). Medidas y tipografías, en la tabla de arriba.

Todos los renglones caen en una misma rejilla, así que los de dos páginas enfrentadas coinciden. Se pueden cambiar formato, cuerpo, interlínea, comienzo de capítulo, salto de escena, notas e idioma. Las rayas van pegadas a su palabra, las comillas rectas pasan a las del idioma, los puntos suspensivos son un solo signo, las cifras no se separan de su unidad y los siglos van en versalitas. Las palabras del manuscrito no cambian al pasar a la página.

Cada ilustración del texto se queda en su sitio, abre la página a sangre, la ocupa entera o cruza dos. Un mapa del proyecto puede ir delante del primer capítulo, entero, en una página o en dos. Es la imagen del mapa: las chinchetas no se dibujan.

### Pruebas

- En la página: renglones abiertos y apretados, dos o más guiones seguidos, particiones feas, párrafos que acaban en una sílaba, calles, viudas, huérfanas, finales de capítulo de dos líneas, páginas enfrentadas desiguales e imágenes con menos de 200 puntos por pulgada al tamaño en que se imprimen.
- En el texto: guiones en lugar de rayas, rayas mal pegadas, comillas rectas o mezcladas, espacios dobles, espacios antes del signo, signos sin pareja y palabras repetidas. La marca con un solo arreglo posible lo ofrece; el capítulo de antes queda en su historial.
- **Ajustar** prueba cada párrafo marcado unas milésimas más apretado o más abierto, o con otras particiones, y se queda con lo que quita marcas. El ajuste va unido a las palabras del párrafo: si cambian, se compone de nuevo.

### Archivos

- **PDF para imprenta:** 3 mm de sangre, marcas de corte, TrimBox y BleedBox, texto solo con tinta negra y fuentes incluidas. No es PDF/X: si la imprenta lo exige, pregunta antes.
- **Cubierta:** contra, lomo y portada en una pieza. El lomo sale de las hojas y del grosor del papel elegido; solapas, colores, imagen, frase y código de barras del ISBN.
- **EPUB 3:** capítulos, notas, cartas, versos, tablas, imágenes e índice. Respeta el claro, el oscuro y el tamaño de letra del lector.

### El motor y por qué este

Compone Typst (Apache-2.0) con plantillas propias en `electron/vendor/hoard-book`, las mismas que usan otras apps de la familia con `hoard_link/fam_book.py`. Las fuentes van dentro (OFL) y no se descarga nada. En la comparación de arriba, la impresión del navegador deja cuatro de cada diez renglones con espacios de más de vez y media lo normal; Typst y XeLaTeX, uno de cada cuarenta. Paged.js no se ha probado: maqueta sobre los renglones del propio navegador. XeLaTeX descarga sus paquetes y tardó de 5 a 7 segundos en esas páginas, demasiado para seguir la escritura. Typst funciona en Windows y en ARM64 con las mismas plantillas.

El motor trabaja en un proceso aparte (`electron/press`): un libro que no se puede componer nunca cierra la app. Arranca con el primer libro y se apaga tras tres minutos sin trabajo.
