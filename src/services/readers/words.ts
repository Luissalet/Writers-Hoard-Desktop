// What the readers' room says, in both languages.
import { useLocaleStore } from '@/stores/localeStore';
import type { Finding, FindingKind } from './findings';
import type { Pull, Tone } from './types';

const list = (items: readonly string[], and: string) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${and} ${items.at(-1)}`);
const y = (items: readonly string[]) => list(items, /^h?i(?![ae])/i.test(items.at(-1) ?? '') ? 'e' : 'y');

const es = {
  tabs: { reading: 'Lectura', readers: 'Lectores', people: 'Personas' },
  tabsLabel: 'Lectura beta',
  start: 'Que lean', goOn: 'Que sigan', reread: 'Que relean lo cambiado', shaken: (n: number) => (n === 1 ? 'Releer también 1 nota que se apoyaba ahí' : `Releer también ${n} notas que se apoyaban ahí`), stop: 'Parar', tonight: 'Esta noche', tonightOn: 'Leerán esta noche', notTonight: 'Esta noche no', noNight: { hub: 'El Hub no contesta: ahora no se puede dejar para la noche.', route: 'El Hub aún no sabe que Writer tiene lectores. Reinícialo e inténtalo otra vez.' },
  reportTitle: (book: string) => `Lectura beta de «${book}»`,
  readings: (n: number, minutes: number) => `${n === 1 ? '1 lectura' : `${n} lecturas`}, unos ${minutes} min`, progress: (done: number, total: number) => `Leyendo, ${done} de ${total}`, upToDate: 'Todo leído',
  everybody: 'Todos', filter: 'Notas de', book: 'Libro', interest: 'Interés', followed: 'Comprensión', curves: 'Líneas', before: 'antes',
  axis: { interest: ['No lo suelta', 'Lo deja'], followed: ['Lo sigue', 'Se pierde'] } as Record<'interest' | 'followed', [string, string]>,
  noModel: 'El modelo de texto está apagado. Lo que han leído se queda.', noRoute: 'No hay ningún modelo de texto elegido.', settings: 'Elegir modelo', retry: 'Seguir', failed: (why: string) => `La lectura se ha parado: ${why}`,
  stuck: (name: string, title: string) => `${name} no ha podido con una escena de «${title}».`,
  empty: { title: 'Nadie ha leído este libro', body: 'Cinco lectores distintos lo leen en orden, sin saber el final, y apuntan al margen lo que les pasa.', propose: 'Proponer cinco lectores', own: 'Crear uno' },
  noChapters: { title: 'El libro no tiene capítulos', body: 'Leen los capítulos numerados, en orden.', open: 'Ir a los capítulos' },
  unread: { title: 'Aún no han empezado', body: (names: string) => `${names} esperan la primera página.` },
  chapter: (n: number | null) => (n === null ? '' : `Capítulo ${n}`), scene: (title: string, n: number) => (n ? `${title}, escena ${n + 1}` : title),
  kinds: { lost: 'Se pierden', twist: 'Lo ven venir', open: 'Sin cerrar', mixed: 'Los confunden', left: 'Lo dejarían', forgot: 'No caen', skipped: 'Pasan por encima', split: 'No están de acuerdo', distrust: 'No se fían' } as Record<FindingKind, string>,
  changed: 'Lo que has cambiado', away: (n: number) => (n === 1 ? '1 guardada' : `${n} guardadas`), onPurpose: 'Está así a propósito', bringBack: 'Volver a sacar', undo: 'Deshacer', putAway: 'Guardada', nothing: 'Nada que señalar todavía.', more: (n: number) => (n === 1 ? 'Y 1 más' : `Y ${n} más`),
  find(f: Finding, name: (id: string) => string): string {
    const who = y(f.readers.map(name)), n = f.readers.length, all = n + f.others.length;
    switch (f.kind) {
      case 'lost': return n === 1 ? `${who} se pierde` : `Se pierden ${n} de ${all}`;
      case 'twist': return `${who} lo ${n === 1 ? 'vio' : 'vieron'} venir`;
      case 'open': return n === 1 ? `${who} sigue esperando` : `${n} siguen esperando`;
      case 'mixed': return `${y(f.names ?? [])}: ${n === 1 ? `${who} los confunde` : `los confunden ${n}`}`;
      case 'left': return `${who} lo ${n === 1 ? 'dejaría' : 'dejarían'} aquí`;
      case 'forgot': return `${n === 1 ? `${who} no cae` : `${n} no caen`} en quién es ${f.names?.[0] ?? ''}`;
      case 'skipped': return n === 1 ? `${who} pasa por encima` : `${n} de ${all} pasan por encima`;
      case 'split': return f.voices.length && f.against?.length ? `${y(f.readers.map(name))} ${n === 1 ? 'se aburre' : 'se aburren'}, ${y([...new Set(f.others.map(name))])} no` : `${who} y ${y(f.others.map(name))}, al revés`;
      case 'distrust': return `${n === 1 ? `${who} no se fía` : `${n} no se fían`} de ${f.names?.[0] ?? ''}`;
    }
  },
  paragraphs: (n: number) => (n === 1 ? '1 párrafo' : `${n} párrafos`), ahead: (scenes: number, quote: string) => `${scenes === 1 ? 'Una escena' : `${scenes} escenas`} antes, por «${quote}»`,
  surprised: (names: readonly string[]) => `A ${y(names)} le${names.length > 1 ? 's' : ''} pilló de sorpresa`, waiting: 'Aún les queda libro', forgotIt: (names: readonly string[]) => `${y(names)} ya ni se acuerda${names.length > 1 ? 'n' : ''}`, gotAnswer: (names: readonly string[]) => `A ${y(names)} sí se lo contestó el libro`,
  better: (gone: number) => (gone === 1 ? 'Una cosa ya no les para' : `${gone} cosas ya no les paran`), same: 'Les pasa lo mismo que antes', worse: (n: number) => (n === 1 ? 'Una nueva les para' : `${n} nuevas les paran`),
  line: (dir: number, what: 'interest' | 'followed'): string => (Math.abs(dir) < 0.04 ? '' : what === 'interest' ? (dir > 0 ? 'Interesa más' : 'Interesa menos') : dir > 0 ? 'Se sigue mejor' : 'Se sigue peor'),
  tones: { laugh: 'se ríe', tense: 'se tensa', moved: 'se emociona', afraid: 'pasa miedo', angry: 'se enfada', surprised: 'no se lo esperaba', tender: 'se enternece', liked: 'disfruta', uneasy: 'se inquieta', bored: 'se aburre', annoyed: 'se molesta' } as Record<Tone, string>,
  lost: 'se pierde', doubts: (who: string) => `no se fía de ${who}`, believes: ['', 'tiene una corazonada', 'apostaría', 'lo da por hecho'], asks: 'quiere saber', right: 'acertó', wrong: 'se equivocó', answered: 'ya lo sabe', slides: 'pasa por encima', jumps: 'se lo salta', leaves: 'lo dejaría aquí', comments: 'comenta', solved: 'Resuelto', solvedNote: (name: string) => `Resuelto: lo que decía ${name}`,
  pulls: { stop: 'lo dejaría aquí', drags: 'le cuesta seguir', goes: 'sigue', wants: 'sigue con ganas', hooked: 'no lo suelta' } as Record<Pull, string>,
  slidBy: (n: number, all: number) => `${n} de ${all} por encima`,
  sceneChanged: (n: number): string => (n === 1 ? 'Has cambiado esta escena. La nota es de la versión de antes.' : 'Has cambiado esta escena. Las notas son de la versión de antes.'), compare: (names: string) => `Releída por ${names}.`, noLonger: 'Ya no les pasa',
  askHere: 'Preguntarle', inChapter: 'Notas de los lectores',
  openChapter: 'Abrir el capítulo', close: 'Cerrar', findings: 'Lo que ha pasado', pages: 'Texto',
  head: { title: (name: string) => `${name}, aquí`, remembers: 'Al empezar la escena recordaba', nothing: 'Nada: era la primera página.', blank: 'Nada de lo anterior.', dim: 'de lejos', forgot: 'Le sonaban y no sabía de qué', mixed: (a: string, b: string) => `Confundía a ${a} con ${b}`, wondered: 'Quería saber', believed: 'Creía', after: 'Al terminarla', ask: (name: string) => `Pregúntale a ${name}`, asking: 'Pensando', send: 'Preguntar', example: '¿Por qué no te fiabas?', failedAsk: 'No ha contestado. Inténtalo otra vez.' },
  group: { add: 'Añadir lector', propose: 'Proponer otros', read: (n: number, all: number) => (n >= all && all ? 'ha leído todo' : n ? `ha leído ${n} de ${all}` : 'sin empezar'), leaves: (title: string) => `lo dejaría en «${title}»`, resting: 'descansa', outdated: 'ha cambiado desde que leyó', again: 'Que lea desde el principio', rest: 'Que descanse', back: 'Que vuelva', remove: 'Quitar', removed: (name: string) => `${name} ya no lee`, pick: 'Elige un lector' },
  form: {
    name: 'Nombre', about: 'Quién es y cómo lee', likes: 'Le gusta', dislikes: 'No soporta', voice: 'Notas suyas en otros libros, una por línea', patience: 'Paciencia', memory: 'Memoria', suspicion: 'Olfato', experience: 'Lecturas', mixes: 'Confunde los nombres parecidos',
    levels: { patience: ['', 'Dos escenas flojas y se va', 'Poca', 'Aguanta un rato', 'Bastante', 'Toda'], memory: ['', 'Se le va en un día', 'Mala', 'Normal', 'Buena', 'No olvida nada'], suspicion: ['', 'Se lo cree todo', 'Solo si canta', 'A veces', 'Bastante', 'Busca la trampa'], experience: ['', 'Lee muy poco', 'Pocas', 'Algunas', 'Muchas', 'Cientos'] } as Record<'patience' | 'memory' | 'suspicion' | 'experience', string[]>,
  },
  untitled: 'Sin título', and: y,
};

const e = (items: readonly string[]) => list(items, 'and');
const en: typeof es = {
  tabs: { reading: 'Reading', readers: 'Readers', people: 'People' },
  tabsLabel: 'Beta reading',
  start: 'Have them read', goOn: 'Carry on', reread: 'Read what changed again', shaken: (n) => (n === 1 ? 'Also reread 1 note that leaned on it' : `Also reread ${n} notes that leaned on it`), stop: 'Stop', tonight: 'Tonight', tonightOn: 'They will read tonight', notTonight: 'Not tonight', noNight: { hub: 'The Hub doesn\'t answer: it can\'t be left for tonight now.', route: 'The Hub doesn\'t know yet that Writer has readers. Restart it and try again.' },
  reportTitle: (book) => `Beta reading of "${book}"`,
  readings: (n, minutes) => `${n === 1 ? '1 reading' : `${n} readings`}, about ${minutes} min`, progress: (done, total) => `Reading, ${done} of ${total}`, upToDate: 'All read',
  everybody: 'Everybody', filter: 'Notes by', book: 'Book', interest: 'Interest', followed: 'Understanding', curves: 'Lines', before: 'before',
  axis: { interest: ['Can\'t put it down', 'Puts it down'], followed: ['Follows it', 'Gets lost'] },
  noModel: 'The text model is off. What they have read is kept.', noRoute: 'No text model has been chosen.', settings: 'Choose a model', retry: 'Carry on', failed: (why) => `The reading stopped: ${why}`,
  stuck: (name, title) => `${name} couldn't get through a scene of "${title}".`,
  empty: { title: 'Nobody has read this book', body: 'Five different readers go through it in order, without knowing the end, and note in the margin what happens to them.', propose: 'Propose five readers', own: 'Create one' },
  noChapters: { title: 'The book has no chapters', body: 'They read the numbered chapters, in order.', open: 'Go to the chapters' },
  unread: { title: 'They haven\'t started yet', body: (names) => `${names} are waiting for the first page.` },
  chapter: (n) => (n === null ? '' : `Chapter ${n}`), scene: (title, n) => (n ? `${title}, scene ${n + 1}` : title),
  kinds: { lost: 'Lost', twist: 'Saw it coming', open: 'Never paid', mixed: 'Mixed up', left: 'Would put it down', forgot: 'Can\'t place', skipped: 'Skimmed', split: 'Don\'t agree', distrust: 'Don\'t trust' },
  changed: 'What you changed', away: (n) => `${n} put away`, onPurpose: 'It\'s meant to be so', bringBack: 'Bring back', undo: 'Undo', putAway: 'Put away', nothing: 'Nothing to point out yet.', more: (n) => `${n} more`,
  find(f, name) {
    const who = e(f.readers.map(name)), n = f.readers.length, all = n + f.others.length;
    switch (f.kind) {
      case 'lost': return n === 1 ? `${who} gets lost` : `${n} of ${all} get lost`;
      case 'twist': return `${who} saw it coming`;
      case 'open': return n === 1 ? `${who} is still waiting` : `${n} are still waiting`;
      case 'mixed': return `${e(f.names ?? [])}: ${n === 1 ? `${who} mixes them up` : `${n} mix them up`}`;
      case 'left': return `${who} would stop here`;
      case 'forgot': return `${n === 1 ? `${who} can't place` : `${n} can't place`} ${f.names?.[0] ?? ''}`;
      case 'skipped': return n === 1 ? `${who} skims` : `${n} of ${all} skim`;
      case 'split': return f.voices.length && f.against?.length ? `${who} ${n === 1 ? 'is' : 'are'} bored, ${e([...new Set(f.others.map(name))])} ${f.others.length === 1 ? 'isn\'t' : 'aren\'t'}` : `${who} and ${e(f.others.map(name))}, the other way round`;
      case 'distrust': return `${n === 1 ? `${who} doesn't trust` : `${n} don't trust`} ${f.names?.[0] ?? ''}`;
    }
  },
  paragraphs: (n) => (n === 1 ? '1 paragraph' : `${n} paragraphs`), ahead: (scenes, quote) => `${scenes === 1 ? 'One scene' : `${scenes} scenes`} earlier, from "${quote}"`,
  surprised: (names) => `It took ${e(names)} by surprise`, waiting: 'There is book left', forgotIt: (names) => `${e(names)} ${names.length > 1 ? 'have' : 'has'} forgotten all about it`, gotAnswer: (names) => `The book did answer ${e(names)}`,
  better: (gone) => (gone === 1 ? 'One thing no longer stops them' : `${gone} things no longer stop them`), same: 'The same happens to them as before', worse: (n) => (n === 1 ? 'A new one stops them' : `${n} new ones stop them`),
  line: (dir, what) => (Math.abs(dir) < 0.04 ? '' : what === 'interest' ? (dir > 0 ? 'More interest' : 'Less interest') : dir > 0 ? 'Easier to follow' : 'Harder to follow'),
  tones: { laugh: 'laughs', tense: 'tenses up', moved: 'is moved', afraid: 'is afraid', angry: 'gets angry', surprised: 'didn\'t expect it', tender: 'warms to it', liked: 'enjoys it', uneasy: 'is uneasy', bored: 'is bored', annoyed: 'is annoyed' },
  lost: 'gets lost', doubts: (who) => `doesn't trust ${who}`, believes: ['', 'has a hunch', 'would bet on it', 'takes it for granted'], asks: 'wants to know', right: 'guessed it', wrong: 'got it wrong', answered: 'knows now', slides: 'skims this', jumps: 'skips this', leaves: 'would stop here', comments: 'comments', solved: 'Resolved', solvedNote: (name) => `Resolved: what ${name} said`,
  pulls: { stop: 'would stop here', drags: 'finds it hard going', goes: 'carries on', wants: 'wants to go on', hooked: 'can\'t put it down' },
  slidBy: (n, all) => `${n} of ${all} skimmed`,
  sceneChanged: () => 'You changed this scene. The notes are about the version before.', compare: (names) => `Read again by ${names}.`, noLonger: 'No longer happens',
  askHere: 'Ask them', inChapter: 'Readers\' notes',
  openChapter: 'Open the chapter', close: 'Close', findings: 'What happened', pages: 'Text',
  head: { title: (name) => `${name}, here`, remembers: 'When the scene began they remembered', nothing: 'Nothing: it was the first page.', blank: 'Nothing of what came before.', dim: 'dimly', forgot: 'Rang a bell, no idea why', mixed: (a, b) => `Mixed up ${a} and ${b}`, wondered: 'Wanted to know', believed: 'Believed', after: 'When it ended', ask: (name) => `Ask ${name}`, asking: 'Thinking', send: 'Ask', example: 'Why didn\'t you trust him?', failedAsk: 'No answer. Try again.' },
  group: { add: 'Add a reader', propose: 'Propose others', read: (n, all) => (n >= all && all ? 'has read it all' : n ? `has read ${n} of ${all}` : 'not started'), leaves: (title) => `would stop at "${title}"`, resting: 'resting', outdated: 'changed since they read', again: 'Read from the beginning', rest: 'Rest', back: 'Bring back', remove: 'Remove', removed: (name) => `${name} no longer reads`, pick: 'Choose a reader' },
  form: {
    name: 'Name', about: 'Who they are and how they read', likes: 'Likes', dislikes: 'Can\'t stand', voice: 'Notes they left in other books, one per line', patience: 'Patience', memory: 'Memory', suspicion: 'Nose', experience: 'Books read', mixes: 'Mixes up names that look alike',
    levels: { patience: ['', 'Two dull scenes and gone', 'Little', 'Holds on a while', 'A good deal', 'All of it'], memory: ['', 'Gone in a day', 'Poor', 'Ordinary', 'Good', 'Forgets nothing'], suspicion: ['', 'Believes it all', 'Only if it shouts', 'Sometimes', 'A good deal', 'Looks for the trick'], experience: ['', 'Reads very little', 'Few', 'Some', 'Many', 'Hundreds'] },
  },
  untitled: 'Untitled', and: e,
};

export type RoomWords = typeof es;
export const ROOM_WORDS: Record<'es' | 'en', RoomWords> = { es, en };
export const useRoomWords = (): RoomWords => ROOM_WORDS[useLocaleStore((state) => state.locale) === 'en' ? 'en' : 'es'];
