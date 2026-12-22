export const AUTHOR_VOICE_COPY = {
  es: {
    title: 'Tu voz', learn: 'Calcular mi voz', none: 'Aún no hay capítulos con texto', again: 'Volver a calcular', forget: 'Olvidar', habits: 'Cómo escribes', hide: 'Plegar', cancel: 'Cancelar', untitled: 'Sin título', working: 'Calculando',
    from: (chapters: number, words: number, locale: string) => `${chapters === 1 ? '1 capítulo' : `${chapters} capítulos`}, ${words.toLocaleString(locale)} palabras`,
    work: (words: number, locale: string) => `Calcular con ${words.toLocaleString(locale)} palabras`,
    only: 'Marca solo lo escrito por ti.', better: (words: number, locale: string) => `Con ${words.toLocaleString(locale)} palabras o más, las medidas distinguen tu voz de otra.`,
    few: 'Con tan pocas palabras sirven los ejemplos, no las medidas.', differs: 'En qué se diferencia este capítulo',
  },
  en: {
    title: 'Your voice', learn: 'Work out my voice', none: 'No chapters with text yet', again: 'Work it out again', forget: 'Forget it', habits: 'How you write', hide: 'Fold', cancel: 'Cancel', untitled: 'Untitled', working: 'Working it out',
    from: (chapters: number, words: number, locale: string) => `${chapters === 1 ? '1 chapter' : `${chapters} chapters`}, ${words.toLocaleString(locale)} words`,
    work: (words: number, locale: string) => `Work it out from ${words.toLocaleString(locale)} words`,
    only: 'Tick only what you wrote yourself.', better: (words: number, locale: string) => `With ${words.toLocaleString(locale)} words or more, the measures tell your voice from another.`,
    few: 'With so few words the examples are useful, the measures are not.', differs: 'How this chapter differs',
  },
} as const;
