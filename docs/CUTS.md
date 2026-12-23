# The drawer: what chapters lose

Writer keeps what is taken out of a chapter: a long clause, a sentence, a paragraph, a scene, or what an agent removed. Nobody has to ask for it. Each passage carries its chapter, its date, who took it out, what came before and after and what took its place, and the characters and places it names.

**Writings → What you took out** lists them, newest first. They can be filtered by character, place, tone, manner and chapter, searched, starred and annotated. A passage can go back to its chapter, where it waits as a proposal (in a parallel draft where proposals cannot be shown), or start a new idea, alone or with others. **Look in earlier versions** goes through the history, versions and deleted chapters Writer already had. The second tab, **Drafts of a scene**, shows how each scene read before: a draft can be read and named, and the changes one wants back go to the chapter as a proposal.

## What counts as cut

- Typing, typos and a sentence that is still being written do not. A passage is only considered once the text around it has rested for 45 seconds.
- A sentence that is reworded is not a cut: its earlier readings are kept as the history of that sentence.
- A passage moved elsewhere in the chapter, or to another chapter, is not a cut. One that comes back is marked as returned.
- A draft of a scene is kept only when the next one lost something worth reading.

## Saving is not involved

`src/services/cuts/watch.ts` listens to the notice the document history gives after a write has finished, reads the row and hands it to a worker. No save path calls it, waits for it or shares a transaction with it. The drawer has a database of its own, `WriterCuts`; `WritersHoardDB` keeps its version. After five failures in a row it stops for the session, and writing goes on. On start it catches up from the history with whatever changed while it was not looking. With several windows open, one of them does the work.

The drawer travels in the project's ZIP backup, in `cuts/drawer.json`, and goes along when a project is duplicated.

## Limits

- A passage goes back to the shared base of the project. In a named era the page says so.
- The text of a chapter in an era is followed as it is saved; what changed there while the app was not looking is not caught up on start.
- Search by sense needs the family's encoder (`embed_texts` of the library). Without it, search is by words.
- Tone and manner are worked out from words, on this computer; they are a way in, not a reading of the passage.
- The drafts of a scene, their comparison, mixing two of them and the history of a sentence are available through the [bridge tools](AI-BRIDGE.md) only.
- Collecting the past of a long book takes minutes.

## Tests

- `npm run test:cuts`: an invented novel with a simulated year of work, then the real database, tools, backup and screens in a window.
- `electron scripts/run-focused-browser-tests.cjs tests/cuts.browser.tsx measureCuts 170000`: what the drawer takes on disk, and how long a save takes with it and without it.
