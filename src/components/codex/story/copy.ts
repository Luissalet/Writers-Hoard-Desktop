import type { TraitPart } from '@/engines/codex/traits/types';

type Lang = 'es' | 'en';
const COPY = {
  traits: { es: 'En la historia', en: 'In the story' }, world: { es: 'En las demás apps', en: 'In the other apps' }, moment: { es: 'Momento', en: 'Moment' }, latest: { es: 'Lo último', en: 'The latest' }, start: { es: 'Al principio', en: 'At the start' },
  since: { es: 'desde el', en: 'since' }, change: { es: 'Cambiar', en: 'Change' }, remove: { es: 'Quitar el cambio', en: 'Take the change off' }, add: { es: 'Añadir rasgo', en: 'Add a trait' }, save: { es: 'Guardar', en: 'Save' }, cancel: { es: 'Cancelar', en: 'Cancel' },
  trait: { es: 'Rasgo', en: 'Trait' }, value: { es: 'Cómo es', en: 'What it is' }, valueGone: { es: 'Vacío: ya no lo tiene', en: 'Empty: it is gone' }, from: { es: 'Desde', en: 'From' }, part: { es: 'Es de', en: 'Part' },
  noTraits: { es: 'La ficha no dice cómo es. Escribe su aspecto o añade un rasgo', en: 'The card does not say what they are like. Write their look or add a trait' },
  findings: { es: 'El texto lo dice y la ficha no', en: 'The text says it and the card does not' }, noFindings: { es: 'La ficha recoge lo que cuenta el texto', en: 'The card has what the text tells' }, reading: { es: 'Leyendo el manuscrito', en: 'Reading the manuscript' }, askModel: { es: 'Leerlo con el modelo', en: 'Read it with the model' }, asking: { es: 'El modelo está leyendo el capítulo', en: 'The model is reading the chapter' },
  askBook: { es: 'Leer todo el libro', en: 'Read the whole book' }, askingBook: { es: 'El modelo va por el capítulo {a} de {b}', en: 'The model is on chapter {a} of {b}' }, bookRead: { es: 'El modelo ya ha leído el libro', en: 'The model has read the book' }, stop: { es: 'Parar', en: 'Stop' }, elsewhere: { es: 'En otros capítulos', en: 'In other chapters' },
  modelNothing: { es: 'El modelo no ha visto nada más', en: 'The model saw nothing more' }, byModel: { es: 'Lo propone el modelo', en: 'Proposed by the model' },
  keep: { es: 'Conservar', en: 'Keep' }, discard: { es: 'Descartar', en: 'Discard' }, undo: { es: 'Deshacer', en: 'Undo' }, known: { es: 'La ficha dice', en: 'The card says' }, before: { es: 'Ya era así al empezar', en: 'It was so before it starts' }, gone: { es: 'ya no', en: 'gone' },
  redo: { es: 'Rehacer', en: 'Make again' }, fine: { es: 'Vale así', en: 'It is fine' }, redoAll: { es: 'Rehacer todo lo que se ha quedado atrás', en: 'Make again all that was left behind' }, working: { es: 'Haciéndolo', en: 'Making it' },
  until: { es: 'Vale hasta el {x}', en: 'Right until {x}' }, offer: { es: 'Hay una versión nueva', en: 'There is a new version' }, keepNew: { es: 'Conservar la nueva', en: 'Keep the new one' }, keepOld: { es: 'Quedarse la de antes', en: 'Keep the old one' }, kept: { es: 'Conservada la nueva', en: 'The new one was kept' }, keptOld: { es: 'Se queda la de antes', en: 'The old one stays' }, beforeShort: { es: 'Antes', en: 'Before' }, now: { es: 'Ahora', en: 'Now' },
  make: { es: 'Hacer', en: 'Make' }, open: { es: 'Abrir', en: 'Open' }, portrait: { es: 'Retrato de la ficha', en: 'Portrait of the card' }, readingVoice: { es: 'Voz con que se lee', en: 'Voice that reads them' }, asPortrait: { es: 'Usar de retrato', en: 'Use as portrait' }, propose: { es: 'Buscar otra voz', en: 'Find another voice' },
  none: { es: 'Ninguna app ha hecho nada con esta ficha todavía', en: 'No app has made anything of this card yet' }, hubDown: { es: 'El Hub no responde. Ábrelo para ver lo que han hecho las demás apps', en: 'The Hub does not answer. Open it to see what the other apps have made' }, retry: { es: 'Reintentar', en: 'Try again' },
  sameVoice: { es: 'Le sigue yendo la misma voz', en: 'The same voice still suits them' }, needs: { es: 'Falta un dato', en: 'One detail is missing' }, via: { es: 'a partir de', en: 'made from' }, words: { es: 'palabras del texto', en: 'words of the text' },
} as const;
export type StoryKey = keyof typeof COPY;
export const say = (locale: string, key: StoryKey, more: Record<string, string> = {}): string => Object.entries(more).reduce((text, [name, value]) => text.replace(`{${name}}`, value), COPY[key][(locale === 'en' ? 'en' : 'es') as Lang] as string);
export const PART_NAMES: Record<TraitPart, Record<Lang, string>> = {
  look: { es: 'Aspecto', en: 'Look' }, clothes: { es: 'Ropa', en: 'Clothes' }, age: { es: 'Edad', en: 'Age' }, voice: { es: 'Voz', en: 'Voice' }, temper: { es: 'Carácter', en: 'Temper' }, role: { es: 'Papel', en: 'Role' }, mood: { es: 'Ambiente', en: 'Mood' }, layout: { es: 'Distribución', en: 'Layout' }, other: { es: 'Lo demás', en: 'The rest' },
};
export const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
export const button = 'inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-xs text-text-primary transition hover:bg-elevated hover:border-accent-gold/40 disabled:opacity-50';
export const plain = 'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-text-muted transition hover:bg-elevated hover:text-text-primary disabled:opacity-50';
export const primary = 'inline-flex items-center gap-1.5 rounded-lg bg-accent-gold px-2.5 py-1 text-xs font-semibold text-deep transition hover:bg-accent-amber disabled:opacity-50';
export const field = 'min-w-0 rounded-lg border border-border bg-elevated px-2.5 py-1.5 text-sm text-text-primary outline-none focus:border-accent-gold/60';
