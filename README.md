# Writers Hoard — Desktop

The read-only `writer_link_health` tool checks the authenticated HTTP agent connection without arguments or opening a project, sending an audit event or updating key usage.

A local-first desktop app for writing books and building worlds: manuscripts, a Codex of cards, maps, timelines, tables and an offline wiki, with an AI bridge so external assistants can work in the same project.

[Español](README.es.md) · [Quick start](#quick-start) · [Connection with Faustus](#connection-with-faustus-and-the-hoard-family) · [AI bridge](docs/AI-BRIDGE.md) · [World authoring](docs/WORLD_AUTHORING.md)

## What it is

Writers Hoard is an Electron app (React, Vite and Dexie, the same codebase as the web build) that keeps everything on your computer. It lifts the browser storage ceiling, bundles real media downloaders (`yt-dlp`, `gallery-dl`) and a Rust document engine, and needs no separate server. Projects are worlds: each holds its own manuscripts, Codex, maps, timelines and tools, with optional named eras layered over a shared base.

It is also the Writer plugin of the Hoard family. It absorbs the former interactive-fiction, library and editorial apps as independent modules, and it exposes a local AI bridge (MCP) with native tools for reading and editing the project, with undo for what an assistant changes.

## What it does

**Writing**
- The chapter page: a sheet with the prose in a reading face, reasons and requests at the margin, and the chapter's card beside it. One row of controls, a light sheet or a night one, continuous or paginated. Focus mode leaves only the sheet; everything but the paragraph or the sentence can be dimmed, and the line being written can hold still. **Home** opens on the last lines written.
- Each project's front page: the last page touched and the book laid out, one piece per chapter, as wide as it is long and lighter or darker for finished, draft or idea. The arrows walk along it and each piece opens its chapter.
- The outline is written like a text: Enter opens another line, Tab puts it inside the one above and Shift+Tab takes it out; lines are dragged and folded, and each one has its state and its chapter. Seeds show as stretches over the story, from where they are planted to where they pay off, and a character's arc as the way from what they believe to what is true.
- Proposals in the text: what an agent wants to change shows in its sentence, struck through what goes and in colour what comes, with the reason at the margin. Decide one by one or all at once, with buttons or keys (J and K to move, A keeps, X discards, Z undoes; from the text, with Alt), without moving the caret or losing formatting. In titles, synopses, Codex cards and the whole book too.
- What an agent wrote straight in a chapter or a card is kept sentence by sentence, with what was there before. **Changes**, in the Hub, shows it and takes back any of it, a sentence or a whole errand, and leaves alone what you wrote afterwards.
- Ask for a change at the margin: mark a passage, `Alt+O`, and write what should change. The model does it at once, Faustus's night shift does it later, or the first agent that reads the margin does, and the answer arrives as a proposal in that very place. What is left for the night waits while Faustus is away, and goes along when it is back. «Not like this» (N) asks again with what went wrong. A question is answered at the margin and leaves the text alone. What reads as written by a machine is corrected before it is shown.
- Production dossiers for a character, scene or place in a chapter, including scene time, visual style, approved references and details to preserve. Send a dossier as a studio draft or read it through MCP.
- Rich document editor: styles, fonts, colours, tables, footnotes, page breaks, a "/" menu with 26 blocks (callouts, read-aloud boxes, messages, letters, game-prep blocks), chapters with kickers and header images, several manuscripts per world.
- Native document engine (Rust) for DOCX, PDF and other formats, a Changes panel with anchored proposals, named editorial styles, headers and footers, local Spanish spelling and optional grammar (LanguageTool, needs Java 17+), and a document check against documentation rules.
- Where you were: opening a chapter untouched for days puts the cursor back in its place, and a notice says the last sentence you wrote, what was left half done and what was open beside it (with the family Hub running).
- Suggested continuation (ghost text): off by default, local models only, Tab to accept.
- Notes with to-do lists and kanban boards, a diary, storyboards, a video planner, beta reading with people and a POV audit.
- Continuity: every character's journeys checked against the chapters' world dates with the route engine (impossible legs marked on the map, earliest valid date offered), and a chapter-by-chapter state ledger of where each character is, what they know and carry, their condition and whether they live, with contradiction checks.
- Going over the prose: underlines in the chapter what reads as if a machine had written it (stock phrases, morals, threes, translated turns), says why at the margin and lets you keep the fix, ask for another wording or discard the mark. With your voice worked out from your own chapters, on your computer and when you ask, it says where each page leaves it and writes like you. See [docs/PROSE.md](docs/PROSE.md).
- Voice by character: each character's dialogue profile from the manuscript (sentence length, own vocabulary, catchphrases, form of address, register), lines that sound like someone else, and a blind test of who says what.
- Reading with a cast: the chapter read with one voice for the narrator and another for each character, following the text sentence by sentence. It tells narration, dialogue and thoughts apart, says who speaks, and is corrected by hand from the bar itself. Boltagon provides the voices; they are suggested from the character card and kept on it. Start at the cursor, skip, repeat, change the speed, and export the chapter to MP3, M4B, WAV or Opus with subtitles and marks.
- Who knows what: what each character has seen, been told or has on their card up to a page, with the passage. A line that uses something its character cannot know is underlined and settled on the spot: told off the page, was there, worked it out, or on purpose.
- Characters who speak alike: every pair compared with figures (sentence length, form of address, marks, catchphrases) and with the lines the other could say.
- Scene rehearsal: you write the opening, choose who is there, what each one wants and what they hide, and the characters improvise it. Each one knows only what they have lived up to that page and speaks as in the book; the others do not see what they think, and you do. Pause, correct an actor (“would not say it like that”, “is lying”), throw something in, change what somebody wants, go back and try another branch. Then read the takes side by side and choose one, or make one out of turns from several: it is told the way you narrate and goes to the chapter as a proposal. Out loud too.
- Readers who have not read the end: a group of different tastes, patience and memory goes through the novel in order, and each one knows only what they have read and still remember. In the margin, beside the words: where they get lost, where they saw the turn coming and from which clue, which promise was never paid, whom they take for somebody else, what they skip, where they would put the book down and what they disagree about. Two lines, interest and understanding, run along the text. When a scene changes the same readers read it again with what they remembered then, and what no longer happens to them is shown. Ask them and they answer from that page. They can read at night. See [docs/BETA-READING.md](docs/BETA-READING.md).
- Pacing x-ray: dialogue, narration and description, length and action density per scene and chapter, as a curve over the outline's beats that marks flat and lopsided stretches; the author can set each scene's tension by hand.
- Plan drift: each written chapter against the outline beat it was meant to fulfil (who, where, promises), beats without a chapter, chapters outside the outline, and the beat updated from the chapter when the author accepts it.
- The drawer: what is cut from a chapter (a sentence, a paragraph, a scene, or what an agent took out) is kept on its own with its place, its date and what was around it; typing and typos are not. Browse it by character, place, tone or chapter, search it, put a passage back or start something new with it. See [docs/CUTS.md](docs/CUTS.md).
- Imports: Markdown folders from Obsidian, Notion, World Anvil and Campfire, mixed documents, pasted text, text PDFs and ePub manuscripts.

**Worldbuilding**
- Codex of typed cards with properties, aliases, private types, frozen cards, relations, a world graph, genealogy and family trees.
- Cards by trait and chapter: looks, clothes, age, voice and temper change from a page on, so a card tells how somebody is at any point of the story. What the book says and the card does not («she had cut her hair», «the lighthouse had burned down») is proposed beside it, found by rules without a model and, for a chapter, also by the model. **In other apps** lists the portraits, voices, figures and sprites made of a card, each with its moment, says which ones a later chapter left behind and why, and makes them again beside the ones there were.
- World generator and cartography: generated worlds with editable labels, stamps, roads, rivers, fog by chapter, journeys planned with the world's own pace, cities, regional sheets, a 3D view and hand-drawn or image-based classic maps with pins, regions, routes and a measuring tool. Seeded weather and sky follow the world's calendar; narrator place references connect terrain, materials, food, languages, nearby markets and the chapter's setting. Dated weather can optionally delay journeys. A seeded history simulation raises and topples realms over the centuries, explains every ruin and offers its realms, wars and rulers as Codex cards and timeline events. In History, Compare years highlights changes in territorial control in amber and links each changed place to the map and its local events. In-world maps draw what a culture or place knew at a given date, with its own names for foreign places, and export to PNG, SVG and PDF or open a chapter. Relief models cut a piece of the world (an island, a rectangle, a circle or hexagons that fit together) and Vulcan makes it a part to print, with coast, rivers, towns and names, and if you like the journey up to a chapter and clouds over what is not known yet; if the world changes, the model says so and is made again.
- Timelines with custom calendars, moons, eras, repeats, banners and saved views; relation trees; radar charts; dictionaries and constructed-language glyphs; typed tables and spreadsheets with formulas and Excel import and export.
- Annotations and comments with read state and board pins; boards with cards, audio and video.
- Local tool SDK: author your own tools as Source documents with fields, indexes, tutorials, icons, translations and audio. See [docs/local-tool-sdk.md](docs/local-tool-sdk.md).

**Tabletop and interactive fiction**
- Character sheets for D&D 5e, Daggerheart and Call of Cthulhu 7e, an offline SRD 5.2 compendium, encounters and a fight tracker, a dice tray, name generators and per-table rules.
- Play your novel: be one of its characters for ten, twenty or forty minutes. What you try in your own words can fail, everybody else goes on with their own plans, secrets come out if you look for them, every page can be returned to, and what you like goes back to the book as a proposal. See [docs/PLAY.md](docs/PLAY.md).
- Interactive fiction: worlds, continuity, sessions, dice, threads, clocks, narration, voice and illustrations, each behind its own switch. See [docs/FICTION.md](docs/FICTION.md).

**Investigation**
- Research projects with graded and retractable sources, claims derived from recorded excerpts, chronology with contradictions, competing hypotheses, entity lookups against Wikidata and Markdown reports with a citation check. Private persons are never enriched.
- In Overview → Produce → Citations, “Import from Mopple” lets you select passages from a reading list or paste a copied pack. Each passage keeps its verbatim quote, source, revision and location. Coase reports and packs of sources and quoted claims can also be filed for citation in the manuscript.

**Publishing and export**
- Offline wiki with named profiles, 20 palettes, terminal layouts, zoomable maps and local editions with a change list.
- The manuscript set as a printed book: five interiors with their fonts, facing pages on one baseline grid that move as you write, a click from the page to its paragraph, the marks of a proofreader with the safe corrections one press away, and a compositor's pass that closes loose lines and stray syllables. Files: PDF to read, PDF for the printer (bleed, crop marks, black ink only), the full cover with its spine worked out from the pages and the paper, and EPUB 3. See [docs/SETTING-BOOKS.md](docs/SETTING-BOOKS.md).
- Book export to HTML, PDF, DOCX and ePub with covers, book styles and device previews; a world bible compiler; whole-world Markdown export as a ZIP; per-card export; project backups in JSON and ZIP.
- Translation of the book into another language, between any pair. One letter per book, drawn from the manuscript and open to correction: narrator, tense, measures, quotation marks, who addresses whom formally or informally and from which scene, and how each character talks. Each scene goes through a draft, a comparison with the original and a reading of the translation alone. The two texts are read side by side, sentence by sentence, and puns and proverbs wait at the margin with two or three ways out. Touching a word shows what was decided and where else it is; changing it offers the change in the whole book. When the original changes, only the sentence that was touched is old. Missing sentences, figures, names, decided words, lines given to somebody else, quotation marks and length are checked without a model. It comes out as EPUB, DOCX and PDF, alone or with the original beside it or under it. An agent can translate with the app's model or by hand, and translate any other text.
- Library and publishing modules with reading links, paperwork and PDF tools (through Links Hoard and Kafka's Hoard), initially off.

**Assistance**
- Shared Faustus copilot panel in the app, AI settings for the family's own model through the Hoard Hub (the default until another is chosen), API providers, local models and your own Claude or Codex subscription, an image studio, local audio (soundscapes, reader sounds) and text-to-speech.
- Workspace themes, any tool open beside the chapter, in tabs and with a divider to drag, guided tours, an assets library with usage tracking and compression, and auto-updates.

## Quick start

Requirements: Node.js and npm; Windows is the primary target. Grammar checking needs Java 17+; building the document engine needs the pinned Rust toolchain.

```bash
npm install            # one-time dependency setup
npm run fiction:setup  # development worker; included in installed builds
npm run fetch:bin      # downloads yt-dlp + gallery-dl into resources/bin/
npm run verify:quick   # renderer/Electron types, shipping lint, conformance
npm run dev:desktop    # Vite dev server + Electron window (HMR)
```

On Windows, `setup.bat` performs the one-time setup and `run.bat` starts the app without reinstalling. `npm run dev` runs the plain web app in a browser. Installers are built with `npm run dist` into `release/`; releases and auto-update are described in [docs/RELEASES.md](docs/RELEASES.md).

## Connection with Faustus and the Hoard family

- **Shared gestures.** In any list (projects, chapters, cards, notes), **Space** shows a preview, `Ctrl+K` opens a palette with what can be done with the selection, where to go, what the library has with those words and what can be created; dragging takes the thing to another app or to the tray. With chapters selected, what is typed in the palette can be asked of them as a change. The window itself serves the module; without the Hub, the gestures that do not need it still work.
- **Plugin.** Writer declares itself in [`faustus-plugin.json`](faustus-plugin.json) (id `writer`). The Hub starts the source checkout and enables the AI bridge for a fresh profile. Change the setting in **Settings > AI bridge**. The bridge listens on `127.0.0.1:8766` by default and stores the token in your profile. Faustus launches the stdio adapter from the source build.
- **Editorial production.** The station catalogue describes the handoff from a brief to a dossier, manuscript, continuity review and PDF or EPUB layout.
- **MCP tools.** The bridge exposes `wh_*` tools covering project creation and context, writings, Codex cards, notes, outlines, maps and world generation, timelines, tables, boards, annotations, assets, imports and exports, publishing, investigation, themes and the local tool SDK; plus the fiction tools. Writes are revision-checked and undoable. Named access keys can be created and revoked per client. Full reference: [docs/AI-BRIDGE.md](docs/AI-BRIDGE.md).
- **Faustus copilot.** The desktop copilot mounts Faustus's shared chat panel; Faustus owns conversations, models and memory, Writer supplies the project, manuscript and live selection. `WH_FAUSTUS_URL` selects the service (default `http://127.0.0.1:7000`). See [docs/FAUSTUS-COPILOT.md](docs/FAUSTUS-COPILOT.md).
- **External assistants.** Claude Desktop, Codex or Gemini CLI can connect to the bridge; **Settings > AI bridge** gives per-client configuration. See [docs/ai-external-connection.md](docs/ai-external-connection.md) and [docs/ai-subscriptions.md](docs/ai-subscriptions.md).
- **Hand-offs.** A Codex character can be sent to Prospero's Hoard as a cast member, a storyboard as a production, and a world can travel to and from Scheherazade as a neutral `hoard.world/1` document. Imports create new records and can be undone.
- **Other Hoards.** Links Hoard, Kafka's Hoard and the Hoard Hub are found through the hub; a bar shows whether each is running and starts it. The Hub starts Writer from this source checkout (`scripts/dev-desktop.mjs --hub`): with the window already built (`dist`) while the sources have not changed since, or from the sources otherwise, building it meanwhile for the next time (`node scripts/build-renderer.mjs` does it by hand). `npm run dev:desktop` always opens from the sources. Its MCP adapter is the repository build.
- **Skills.** The app carries skills from the family library for connected agents: `manuscript-continuity-edit`, `writing-plans`, `notes-from-templates` and others for its absorbed modules.
- **Library search.** Writer Desktop queries Mopple for folder documents and saved pages. It checks passages against the local index and keeps the originals, citations and page or section reads. When the service is offline or the indexes differ, the local library answers. Chat history and ZIM shelves are searched locally. Both `library_search` and `GET /api/search` report the answering `backend`. In the library module, `GET /api/knowledge/settings` shows the setting and `PUT /api/knowledge/settings` accepts `{"backend":"mopple"}`, `local` to use the local index or `shadow` to compare in the background while keeping the local answer. A saved setting overrides `WH_KNOWLEDGE_DEFAULT`.
- **Offline reference shelves (ZIM).** The Library can hold `.zim` files (offline Wikipedia, Wikibooks, technical manuals from the Kiwix catalogue) as read-only shelves: **Library > Sources > Offline reference** takes the file path, shows its title, language, article count and whether it has a full-text index, and adds it. The file is read in place, never copied or re-indexed. **Search** has a «consulta sin conexión» filter; a plain search also adds up to three shelf hits, and a shelf hit opens the article beside the results as numbered paragraphs (§n), opened at the matching one, with a one-click citation `[«Article» · shelf · §n]`. Agents get `library_references`, `library_reference_add`, `library_reference_search` and `library_reference_read`, and `library_search` accepts `source="zim"`, so the family's federated search and Faustus reach the encyclopedia without the web. REST: `POST /api/sources/zim`, `GET /api/sources/zim/describe`, `GET /api/sources/zim/search`, `GET /api/sources/zim/{id}/article`. Requires `libzim` in the library runtime (`publishing/requirements.txt`). Tests: `tests/test_borges_zim.py`.
- **Defaults.** A profile that has never been used starts with the Library switched on (its worker still starts only when the Library is first used); an existing profile keeps what it had. In an existing profile, use the power switch in **Library and publishing > Library**. `WH_PUBLISHING_DEFAULTS=off` keeps a new profile off.
- **Read status for the Hub.** `GET /api/knowledge` on the bridge (token required) answers `{ ok, knowledge }` with the selected backend and comparison counters (`backend`, `effective`, `comparisons`, `mean_overlap`, `errors`, `mopple_reachable`, `dropped`, `last_error` as a short code) when the Library's worker is already running, and `{ ok }` otherwise. It never starts the worker or a module. The manifest declares it as `x-family.status_path: {"library": "/api/knowledge"}`, so the Hub's **Central memory** panel lists Writer's library lane.
- **Open by URI.** The Hub can hand Writer a family URI to show: `POST /api/family/open { uri, locator? }` on the bridge (token required, no `Origin`). Writer brings its own window forward (or creates it) and goes straight there, whatever view is open: `hoard://borges/document/<id>` opens the Library document (a `unit/<n>/chunk/<m>` locator opens that unit), `hoard://borges/collection/<id>` the collections list, `hoard://writer/project/<id>` the project (an `engine/<name>` locator, such as `engine/play`, opens it at that engine and turns the engine on if the project had it off; `drawer` opens the drawer of what was taken out of its chapters; `book` opens it as the printed book), `hoard://writer/<kind>/<id>` one item of any project (`writing`, `codex`, `note`, `map`, `board`, `timeline`, `event`, `relationship`, `scene`, `world`, `outline`, `storyboard`, `biography`, `seed` or `citation`), `hoard://scheherazade/world/<id>` the story engine. A chapter takes a locator: `quote/<words>` goes to that passage and `block/<id>` to a received section. `{}` only brings the window forward. Only a URI is accepted: Writer chooses the destination from its own table, and anything else is `400`. Opening a Library document switches the Library on if it was off. The manifest declares `x-family.open_route` and the `x-family.open` patterns.
- **Cited drafts.** Another app (Coase, Hypatia, Nightingale, Drucker) can hand a project sections with their text, verbatim quotes and figures (`draft_from_evidence`). They become a chapter of ordinary, editable prose: one citation per quote, placed after the words it quotes, each opening its own source at its exact place. When the sender delivers a new revision, the paragraphs nobody touched and the figures are renewed in place; a paragraph the author edited keeps the author's words, and the newer wording waits beside it to be taken or left. **Sources and deliveries**, beside the chapter, lists the sections, moves them up and down with their citations and figures, and opens every source.
- **Send a chapter on.** From the same panel a chapter becomes an editable presentation in Cicero, with its quotes and figures per slide, or is filed as DOCX in a Kafka dossier, linked to the version filed before. The result stays listed on the chapter and opens from it.
- **Family links.** A `hoard://` reference shown by the app (the hits of the Investigation library search, related items, memory results) is a link «App · title»: this app's own items open in place, another app's item opens in that app through the Hub (a stopped app is started first). `FamilyText` turns the URIs inside read-only text into such links; it is never mounted on an editable surface.
- **Related across the family.** The Library document view and the project page list what the other apps hold about the thing on screen. The project page follows the address: a chapter (`?writing=`) or a Codex entry such as a character or a place (`?entry=`) gives its title, otherwise the project title is used. Only that title or name is sent (one line, 200 characters at most), through the Hub, to the family's central memory. Manuscript, Codex and note text is never read for this and never sent. Answers are reused for two minutes; a memory that is not running is said once and not asked again on its own.
- **Family memory search.** `Ctrl+Shift+M` (`⌘⇧M`), or the network button in the top bar, searches the family's central memory from any view. Only what you type is sent. A result opens its exact place: here when it is Writer's, in its own app otherwise.

## Screens

<details>
<summary>Generated maps</summary>

![Generated world map](docs/worldgen/ejemplos/mundo.png)

![A region of a generated world](docs/worldgen/ejemplos/region.png)

![A port city](docs/worldgen/ejemplos/ciudad-portuaria.png)

![Close 3D view of a generated world](docs/worldgen/ejemplos/3d-cercano.png)

</details>

## Project layout

| Path | Contents |
| --- | --- |
| `src/` | React renderer: pages, components, i18n, and `engines/` (one folder per feature area: writings, codex, maps, worldgen, timeline, tables, fiction, inquiry, publishing and more) |
| `electron/` | Main process, preload, embedded media service, AI bridge, auto-update |
| `native/` | Owned Rust document engine and other native modules |
| `publishing/` | Editorial and publishing engine |
| `scripts/` | Build, fetch, test and conformance scripts |
| `tests/` | Test sources |
| `docs/` | AI bridge, world authoring, editor, publishing, fiction, SDK and release guides |
| `skills/` | Procedures for connected agents |
| `resources/` | Bundled binaries (downloaded by `fetch:bin`) and assets |

## Development

| Script | What it does |
| --- | --- |
| `dev` / `dev:desktop` | Web app only / Vite + Electron with hot reload |
| `build` / `build:desktop` | Typecheck and build the renderer / full desktop build |
| `typecheck:renderer`, `typecheck:electron` | Type checks |
| `lint:shipping` | Lint against the checked-in baseline (new problems fail) |
| `conformance` | Checks engine registration, schema, locales, backup and binary declarations |
| `verify:quick` | Both typechecks, lint and conformance |
| `verify:release` | Dependency audit, quick checks, critical tests, production build and bundle budget |
| `test:critical` | Isolated Electron tests for migration, backup, recovery and rendering |
| `test:inquiry`, `test:family`, `test:ghost`, `test:subscriptions`, `test:worldgen` | Focused suites per area |
| `test:press` | The book press: pages, proofs, cover, printer file and EPUB, then its window |
| `test:packaged` | Smoke test of the built desktop app with a temporary profile |
| `fetch:bin` | Download `yt-dlp` and `gallery-dl`, verified against pinned checksums |
| `dist` / `dist:publish` | Build an installer / sign and publish a release |

CI (`.github/workflows/ci.yml`) verifies, tests and builds on every push. Published Windows releases require code-signing credentials; local `npm run dist` builds unsigned installers.

## Data and licence

Project data lives in the app's profile (IndexedDB plus media), with rotating ZIP snapshots under `%APPDATA%/writers-hoard/backups`; native modules can be relocated into `data/native/<module>`. Google Docs sync is optional; everything else works offline. Third-party notices are in [`THIRD_PARTY/`](THIRD_PARTY) and the SRD content is credited under CC BY 4.0.
