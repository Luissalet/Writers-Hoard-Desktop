import type { CutKind, Hand } from '@/services/cuts/engine';
import type { Manner, Tone } from '@/services/cuts/colour';

const DAY = 86_400_000;
type Lang = 'es' | 'en';
const place = (lang: Lang) => (lang === 'es' ? 'es-ES' : 'en-GB');
/** «en marzo», «en marzo de 2025», «hace tres días»: as one would say it. */
export function when(at: number, lang: Lang, now = Date.now()): string {
  const days = Math.floor((now - at) / DAY), date = new Date(at), today = new Date(now);
  if (days < 1 && date.getDate() === today.getDate()) return lang === 'es' ? 'hoy' : 'today';
  if (days < 2) return lang === 'es' ? 'ayer' : 'yesterday';
  if (days < 14) return lang === 'es' ? `hace ${days} días` : `${days} days ago`;
  const month = date.toLocaleDateString(place(lang), { month: 'long' }), same = date.getFullYear() === today.getFullYear() || days < 300;
  return lang === 'es' ? `en ${month}${same ? '' : ` de ${date.getFullYear()}`}` : `in ${month}${same ? '' : ` ${date.getFullYear()}`}`;
}
export const shortDate = (at: number, lang: Lang): string => new Date(at).toLocaleDateString(place(lang), { day: 'numeric', month: 'short', ...(Date.now() - at > 300 * DAY ? { year: 'numeric' } : {}) }).replace('.', '');
export const longDate = (at: number, lang: Lang): string => new Date(at).toLocaleDateString(place(lang), { day: 'numeric', month: 'long', year: 'numeric' });
export const monthOf = (at: number, lang: Lang): string => { const text = new Date(at).toLocaleDateString(place(lang), { month: 'long', year: 'numeric' }); return text[0].toUpperCase() + text.slice(1); };
export const hour = (at: number, lang: Lang): string => new Date(at).toLocaleTimeString(place(lang), { hour: '2-digit', minute: '2-digit' });

const es = {
  drawer: 'Cajón', drawerTitle: 'Lo que has quitado', back: 'Volver', close: 'Cerrar', search: 'Buscar en lo que has quitado', all: 'Todo', starred: 'Marcadas', dropped: 'Fuera del cajón', returned: 'De vuelta en el libro',
  people: 'Personajes', places: 'Lugares', tone: 'Tono', manner: 'Forma', chapters: 'Capítulos', noTone: 'Sin tono claro',
  count: (n: number, words: number) => `${n === 1 ? '1 pasaje' : `${n.toLocaleString('es-ES')} pasajes`}, ${words.toLocaleString('es-ES')} palabras`,
  star: 'Marcar', unstar: 'Quitar la marca', bring: 'Traer al capítulo', bringing: 'Trayendo…', begin: 'Empezar algo con esto', drop: 'Sacar del cajón', undrop: 'Devolver al cajón', open: 'Abrir el capítulo', undo: 'Deshacer',
  brought: 'Está en el capítulo, como propuesta', broughtDraft: (name: string) => `Está en el borrador «${name}»`, already: 'El capítulo ya lo dice', begun: (title: string) => `Empezado: «${title}»`, droppedNow: 'Fuera del cajón', failed: 'No se pudo hacer',
  gone: 'El capítulo ya no está en el libro. Se puede empezar algo nuevo con esto.', before: 'Antes', after: 'Después', instead: 'En su lugar', note: 'Nota', notePlaceholder: 'Para qué te puede servir', times: (n: number) => `Lo has quitado ${n} veces`, backIn: 'Vuelve a estar en el libro',
  by: { author: '', agent: 'Lo quitó un agente', replace: 'Se fue en un reemplazo', restore: 'Se fue al recuperar una versión', import: 'Se fue al importar' } as Record<Hand, string>,
  kind: { clause: 'Un trozo de frase', sentence: 'Una frase', paragraph: 'Un párrafo', scene: 'Una escena' } as Record<CutKind, string>,
  tones: { tension: 'Tensión', tenderness: 'Ternura', humour: 'Humor', sadness: 'Tristeza', fear: 'Miedo', anger: 'Rabia', calm: 'Calma', desire: 'Deseo' } as Record<Tone, string>,
  manners: { dialogue: 'Diálogo', description: 'Descripción', narration: 'Narración' } as Record<Manner, string>,
  empty: 'Aún no has quitado nada', emptyHint: 'Lo que quites de un capítulo queda aquí, con su sitio y su fecha.', none: 'Nada con eso', clear: 'Quitar los filtros',
  collect: 'Buscar en lo de antes', collecting: 'Leyendo lo de antes', collectAsk: (versions: number, chapters: number, since: string) => `Hay ${versions.toLocaleString('es-ES')} versiones guardadas de ${chapters === 1 ? 'un capítulo' : `${chapters} capítulos`}, desde ${since}.`, collectGo: 'Leerlas', collectNothing: 'No hay versiones guardadas de antes.', collectAgain: 'Ya están leídas.',
  collected: (cuts: number, drafts: number) => `${cuts === 1 ? '1 pasaje' : `${cuts.toLocaleString('es-ES')} pasajes`} y ${drafts === 1 ? '1 borrador' : `${drafts} borradores`}`, stop: 'Parar', chosen: (n: number) => (n === 1 ? '1 elegido' : `${n} elegidos`),
  like: (time: string) => `Se parece a algo que quitaste ${time}`, bringHere: 'Traer aquí', notNow: 'Apartar', more: 'Leer entero',
  life: 'Borradores de una escena', passages: 'Pasajes', choose: 'Elegir', unchoose: 'Quitar de lo elegido', changes: 'Qué cambia', sceneLabel: 'Escena', showMore: 'Ver más', save: 'Guardar', scene: (n: number, total: number) => `Escena ${n} de ${total}`, now: 'Ahora', read: 'Leer', compare: 'Comparar', words: (n: number) => (n === 1 ? '1 palabra' : `${n.toLocaleString('es-ES')} palabras`), keepNow: 'Guardar el de ahora', keptNow: 'Guardado', name: 'Cambiar nombre', namePlaceholder: 'Nombre del borrador',
  noDrafts: 'Esta escena aún no ha cambiado', noDraftsHint: 'Cuando cambie de verdad, aquí estará cada borrador.', against: 'Con', compareWith: 'Comparar con', from: 'Desde aquí, el otro', until: 'Hasta aquí, el otro', mixGo: 'Llevar al capítulo', mixHint: 'Elige un cambio para partir ahí', first: 'Primero', second: 'Segundo',
  sentence: 'Esta frase', readings: (n: number) => (n === 1 ? 'Siempre ha sido así' : `${n} lecturas`), pickSentence: 'Pulsa una frase para ver cómo ha cambiado', useReading: 'Volver a esta', until2: (date: string) => `Hasta el ${date}`, wholeChapter: 'Capítulo entero', loading: 'Cargando…', same: 'Dicen lo mismo', noCompare: 'Los cambios se ven aquí; para elegirlos, abre Writer en el PC.',
};
type Copy = typeof es;
const en: Copy = {
  drawer: 'Drawer', drawerTitle: 'What you took out', back: 'Back', close: 'Close', search: 'Search what you took out', all: 'Everything', starred: 'Marked', dropped: 'Out of the drawer', returned: 'Back in the book',
  people: 'Characters', places: 'Places', tone: 'Tone', manner: 'Manner', chapters: 'Chapters', noTone: 'No clear tone',
  count: (n, words) => `${n === 1 ? '1 passage' : `${n.toLocaleString('en-GB')} passages`}, ${words.toLocaleString('en-GB')} words`,
  star: 'Mark', unstar: 'Remove the mark', bring: 'Bring back to the chapter', bringing: 'Bringing it back…', begin: 'Start something with this', drop: 'Take out of the drawer', undrop: 'Put back in the drawer', open: 'Open the chapter', undo: 'Undo',
  brought: 'It is in the chapter, as a proposal', broughtDraft: name => `It is in the draft “${name}”`, already: 'The chapter already says it', begun: title => `Started: “${title}”`, droppedNow: 'Out of the drawer', failed: 'It could not be done',
  gone: 'The chapter is no longer in the book. You can start something new with this.', before: 'Before', after: 'After', instead: 'In its place', note: 'Note', notePlaceholder: 'What it might be good for', times: n => `You have taken it out ${n} times`, backIn: 'It is back in the book',
  by: { author: '', agent: 'An agent took it out', replace: 'It went in a replacement', restore: 'It went when a version was restored', import: 'It went in an import' },
  kind: { clause: 'Part of a sentence', sentence: 'A sentence', paragraph: 'A paragraph', scene: 'A scene' },
  tones: { tension: 'Tension', tenderness: 'Tenderness', humour: 'Humour', sadness: 'Sadness', fear: 'Fear', anger: 'Anger', calm: 'Calm', desire: 'Desire' },
  manners: { dialogue: 'Dialogue', description: 'Description', narration: 'Narration' },
  empty: 'You have not taken anything out yet', emptyHint: 'What you take out of a chapter stays here, with its place and its date.', none: 'Nothing with that', clear: 'Clear the filters',
  collect: 'Look in earlier versions', collecting: 'Reading earlier versions', collectAsk: (versions, chapters, since) => `There are ${versions.toLocaleString('en-GB')} saved versions of ${chapters === 1 ? 'one chapter' : `${chapters} chapters`}, since ${since}.`, collectGo: 'Read them', collectNothing: 'There are no earlier versions saved.', collectAgain: 'They have been read.',
  collected: (cuts, drafts) => `${cuts === 1 ? '1 passage' : `${cuts.toLocaleString('en-GB')} passages`} and ${drafts === 1 ? '1 draft' : `${drafts} drafts`}`, stop: 'Stop', chosen: n => (n === 1 ? '1 chosen' : `${n} chosen`),
  like: time => `This is like something you took out ${time}`, bringHere: 'Bring it here', notNow: 'Put it aside', more: 'Read it whole',
  life: 'Drafts of a scene', passages: 'Passages', choose: 'Choose', unchoose: 'Take out of the chosen', changes: 'What changes', sceneLabel: 'Scene', showMore: 'Show more', save: 'Save', scene: (n, total) => `Scene ${n} of ${total}`, now: 'Now', read: 'Read', compare: 'Compare', words: n => (n === 1 ? '1 word' : `${n.toLocaleString('en-GB')} words`), keepNow: 'Keep the present one', keptNow: 'Saved', name: 'Rename', namePlaceholder: 'Name of the draft',
  noDrafts: 'This scene has not changed yet', noDraftsHint: 'When it really changes, each draft will be here.', against: 'With', compareWith: 'Compare with', from: 'From here on, the other', until: 'Up to here, the other', mixGo: 'Take to the chapter', mixHint: 'Pick a change to split there', first: 'First', second: 'Second',
  sentence: 'This sentence', readings: n => (n === 1 ? 'It has always read like this' : `${n} readings`), pickSentence: 'Press a sentence to see how it has changed', useReading: 'Go back to this one', until2: date => `Until ${date}`, wholeChapter: 'Whole chapter', loading: 'Loading…', same: 'They say the same', noCompare: 'The changes are shown here; to choose among them, open Writer on the PC.',
};
export const CUTS_COPY: Record<Lang, Copy> = { es, en };
export type CutsCopy = Copy;
export const asLang = (locale: string): Lang => (locale === 'es' ? 'es' : 'en');
