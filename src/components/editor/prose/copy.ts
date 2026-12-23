export const PROSE_COPY = {
  es: {
    name: 'Repasar la prosa', panel: 'Repaso de prosa', mine: 'Es mío', close: 'Dejar de repasar', reading: 'Leyendo', nothing: 'Nada que señalar', after: 'Decide antes los cambios propuestos',
    marks: (n: number) => n === 1 ? '1 marca' : `${n} marcas`, more: (n: number) => n === 1 ? 'y otra en este párrafo' : `y otras ${n} en este párrafo`,
    keep: 'Conservar', discard: 'Descartar', rewrite: 'Reescribir', quiet: 'No marcar esto en el libro', quieted: (n: number) => n === 1 ? '1 clase de marca apagada' : `${n} clases de marca apagadas`, back: 'Volver a marcar',
    keepAll: (n: number) => `Conservar los ${n} arreglos`, next: 'Marca siguiente', previous: 'Marca anterior', undo: 'Deshacer',
    voice: { near: 'Suena a ti', off: 'Se aparta de tu voz', far: 'No suena a ti', short: '' },
    order: (hint: string, quote: string) => `${hint} («${quote}»)`,
  },
  en: {
    name: 'Go over the prose', panel: 'Prose reading', mine: 'It is mine', close: 'Stop going over it', reading: 'Reading', nothing: 'Nothing to point at', after: 'Decide the proposed changes first',
    marks: (n: number) => n === 1 ? '1 mark' : `${n} marks`, more: (n: number) => n === 1 ? 'and one more in this paragraph' : `and ${n} more in this paragraph`,
    keep: 'Keep', discard: 'Discard', rewrite: 'Rewrite', quiet: 'Do not mark this in the book', quieted: (n: number) => n === 1 ? '1 kind of mark is off' : `${n} kinds of mark are off`, back: 'Mark them again',
    keepAll: (n: number) => `Keep the ${n} fixes`, next: 'Next mark', previous: 'Previous mark', undo: 'Undo',
    voice: { near: 'Sounds like you', off: 'Leaves your voice', far: 'Does not sound like you', short: '' },
    order: (hint: string, quote: string) => `${hint} (“${quote}”)`,
  },
} as const;
