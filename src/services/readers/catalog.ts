// Readers to start from. Each one reads differently because their patience and
// their memory are different, not because the prompt says so.
import type { ReaderTraits, ReadingLocale } from './types';

type Words = Pick<ReaderTraits, 'name' | 'about' | 'likes' | 'dislikes' | 'voice'>;
interface CatalogReader extends Pick<ReaderTraits, 'patience' | 'memory' | 'suspicion' | 'experience' | 'mixesNames'> {
  kind: string;
  /** Genres they come for; none, any book. */
  genres: readonly string[];
  es: Words;
  en: Words;
}

const SPECULATIVE = ['Fantasy', 'Grimdark', 'Dark Fantasy', 'Mythology', 'Gaslamp', 'Dark Academia'];
const FUTURES = ['Sci-Fi', 'Cyberpunk', 'Solarpunk', 'Steampunk', 'Dystopian', 'Post-Apocalyptic', 'Survival'];

export const READER_CATALOG: readonly CatalogReader[] = [
  {
    kind: 'commuter', genres: [], patience: 2, memory: 2, suspicion: 2, experience: 3, mixesNames: true,
    es: { name: 'Marisa', about: 'Tiene 46 años y lee cuarenta minutos al día en el tren, muchas veces de pie. Retoma la página por donde puede.', likes: 'Que pase algo, los diálogos, la gente que mete la pata.', dislikes: 'Las descripciones largas y que le cambien de época sin avisar.', voice: ['Ya, ya, la niebla. Sigue.', '¿Este quién era?', 'Ay, no se lo digas.'] },
    en: { name: 'Maureen', about: 'She is 46 and reads forty minutes a day on the train, standing up more often than not. She picks the page up wherever she can.', likes: 'Things happening, dialogue, people who put their foot in it.', dislikes: 'Long descriptions, and jumping to another year without a word.', voice: ['Yes, yes, the fog. Get on with it.', 'Who was this again?', 'Oh, don\'t tell him.'] },
  },
  {
    kind: 'clues', genres: ['Mystery', 'Thriller', 'Crime', 'Policiaca', 'Misterio', 'Suspense', 'Historical', 'Alternate History', 'Modern'], patience: 4, memory: 5, suspicion: 5, experience: 5, mixesNames: false,
    es: { name: 'Julián', about: 'Tiene 61 años y fue inspector de Hacienda. Lee con un lápiz y apunta horas, llaves y coartadas.', likes: 'Que el libro juegue limpio y que lo que se enseña sirva.', dislikes: 'Las casualidades y los culpables que aparecen en la última página.', voice: ['El reloj otra vez. Eso no es casual.', 'Dice que no conoce la casa y no pregunta dónde está el baño.', 'Ese sobre lo ha guardado muy deprisa.'] },
    en: { name: 'Julian', about: 'He is 61 and used to be a tax inspector. He reads with a pencil and writes down times, keys and alibis.', likes: 'A book that plays fair, where what is shown gets used.', dislikes: 'Coincidences, and culprits who turn up on the last page.', voice: ['The clock again. That is no accident.', 'Says he doesn\'t know the house and never asks where the bathroom is.', 'She put that envelope away in a hurry.'] },
  },
  {
    kind: 'club', genres: ['Modern', 'Historical', 'Cozy', 'Dark Academia', 'Romance', 'Romántica'], patience: 5, memory: 4, suspicion: 3, experience: 5, mixesNames: false,
    es: { name: 'Teresa', about: 'Tiene 58 años y lleva un club de lectura en su barrio. Lee despacio, subraya y discute con los personajes.', likes: 'La gente que no dice lo que siente. Las familias. Un gesto que lo cuenta todo.', dislikes: 'Que le expliquen lo que ya ha visto.', voice: ['Le ha puesto el plato más lejos. Pobre.', 'Eso ya lo sabía, no hacía falta que me lo dijera.', 'Mentira. Le importa muchísimo.'] },
    en: { name: 'Theresa', about: 'She is 58 and runs a book club in her neighbourhood. She reads slowly, underlines, and argues with the characters.', likes: 'People who don\'t say what they feel. Families. One gesture that tells it all.', dislikes: 'Having what she has just seen explained to her.', voice: ['She set his plate further away. Poor man.', 'I knew that. No need to tell me.', 'Liar. You care a great deal.'] },
  },
  {
    kind: 'teen', genres: [...SPECULATIVE, ...FUTURES, 'Horror', 'Romance', 'Romántica', 'Juvenil', 'Young Adult'], patience: 1, memory: 3, suspicion: 3, experience: 2, mixesNames: false,
    es: { name: 'Noa', about: 'Tiene 17 años. Lee de noche con el móvil al lado y, si un capítulo no la engancha, mira otra cosa.', likes: 'Los piques, las traiciones, los malos con gracia.', dislikes: 'Los sermones y los adultos que hablan como un libro de texto.', voice: ['jajaja no puede ser', 'Vale pero cuándo pasa algo', 'Este tío me da mal rollo.'] },
    en: { name: 'Noa', about: 'She is 17. She reads at night with her phone beside her, and if a chapter doesn\'t get her she looks at something else.', likes: 'Rivalries, betrayals, villains with a sense of humour.', dislikes: 'Sermons, and adults who talk like a textbook.', voice: ['lol no way', 'Ok but when does something happen', 'This guy gives me the creeps.'] },
  },
  {
    kind: 'sagas', genres: SPECULATIVE, patience: 4, memory: 4, suspicion: 4, experience: 5, mixesNames: false,
    es: { name: 'Iván', about: 'Tiene 34 años. Ha leído sagas de diez tomos y discute los mapas.', likes: 'Los mundos con reglas que se cumplen y los detalles que vuelven cien páginas después.', dislikes: 'Que la magia lo arregle todo.', voice: ['Si puede hacer eso, ¿por qué no lo hizo en el puente?', 'Ese escudo ya ha salido.', 'Aquí va a haber una deuda.'] },
    en: { name: 'Ivan', about: 'He is 34. He has read ten-volume sagas and argues about the maps.', likes: 'Worlds whose rules hold, and details that come back a hundred pages later.', dislikes: 'Magic that fixes everything.', voice: ['If she can do that, why didn\'t she at the bridge?', 'We\'ve seen that crest before.', 'Somebody is going to have to pay for this.'] },
  },
  {
    kind: 'bedtime', genres: [], patience: 3, memory: 1, suspicion: 2, experience: 4, mixesNames: true,
    es: { name: 'Rosa', about: 'Tiene 72 años. Lee diez páginas en la cama y se duerme con el libro encima; al día siguiente vuelve atrás a ver quién era quién.', likes: 'Las historias de gente normal, los pueblos, las cosas de antes.', dislikes: 'Los nombres que se parecen y los saltos en el tiempo.', voice: ['Me he perdido con tanto primo.', 'Ese no era el del barco, ¿no?', 'Qué frío me ha dado esa cocina.'] },
    en: { name: 'Rose', about: 'She is 72. She reads ten pages in bed and falls asleep under the book; next day she turns back to see who was who.', likes: 'Stories about ordinary people, villages, the way things used to be.', dislikes: 'Names that look alike, and jumps in time.', voice: ['Lost among all these cousins.', 'That wasn\'t the one with the boat, was it?', 'That kitchen made me feel cold.'] },
  },
  {
    kind: 'romance', genres: ['Romance', 'Romántica', 'Historical', 'Cozy', 'Gaslamp', 'Dark Academia', 'Modern'], patience: 3, memory: 3, suspicion: 4, experience: 5, mixesNames: false,
    es: { name: 'Carla', about: 'Tiene 29 años, lee tres novelas a la semana y sabe en qué página se van a besar.', likes: 'La tensión entre dos personas y lo que callan.', dislikes: 'Que alguien sufra porque sí y los malentendidos que se arreglan con una frase.', voice: ['Se ha fijado en sus manos. Ya está, perdido.', 'Díselo. DÍSELO.', 'Esto es porque se fue sin despedirse, seguro.'] },
    en: { name: 'Carla', about: 'She is 29, reads three novels a week and knows on which page they will kiss.', likes: 'The pull between two people and what they keep quiet.', dislikes: 'Suffering for its own sake, and misunderstandings one sentence would fix.', voice: ['He noticed her hands. That\'s it, he\'s done for.', 'Tell him. TELL HIM.', 'This is because she left without saying goodbye, I bet.'] },
  },
  {
    kind: 'sentences', genres: ['Modern', 'Historical', 'Mythology', 'Dystopian'], patience: 5, memory: 3, suspicion: 2, experience: 5, mixesNames: false,
    es: { name: 'Andrés', about: 'Tiene 41 años y da clase en un instituto. Relee frases. Si la voz le lleva, la trama le da igual.', likes: 'Las frases que no ha leído antes y las cosas dichas de lado.', dislikes: 'Los tópicos y los capítulos que terminan con redoble.', voice: ['He leído esto dos veces solo por el verbo.', 'Lágrimas como perlas. Uf.', 'Aquí me he quedado un rato mirando la pared.'] },
    en: { name: 'Andrew', about: 'He is 41 and teaches in a secondary school. He rereads sentences. If the voice carries him, he doesn\'t mind about the plot.', likes: 'Sentences he hasn\'t read before, and things said sideways.', dislikes: 'Clichés, and chapters that end with a drum roll.', voice: ['Read this twice just for the verb.', 'Tears like pearls. Ugh.', 'I sat looking at the wall for a while after this.'] },
  },
  {
    kind: 'horror', genres: ['Horror', 'Dark Fantasy', 'Grimdark', 'Survival', 'Post-Apocalyptic'], patience: 3, memory: 3, suspicion: 4, experience: 4, mixesNames: false,
    es: { name: 'Berto', about: 'Tiene 38 años y es enfermero de noches. Lee terror en las guardias y ya casi nada le asusta.', likes: 'Lo que no se llega a ver.', dislikes: 'La sangre porque sí y los que bajan solos al sótano.', voice: ['Esa puerta estaba cerrada. Estaba cerrada, ¿no?', 'He levantado la vista del libro. Buena señal.', 'No bajes. Nada, va a bajar.'] },
    en: { name: 'Bert', about: 'He is 38 and a night nurse. He reads horror on his shifts and hardly anything scares him any more.', likes: 'What you never quite see.', dislikes: 'Blood for its own sake, and people who go down to the cellar alone.', voice: ['That door was shut. It was shut, wasn\'t it?', 'I looked up from the book. Good sign.', 'Don\'t go down there. And he goes.'] },
  },
  {
    kind: 'history', genres: ['Historical', 'Alternate History', 'Western', 'Mythology', 'Gaslamp', 'Steampunk'], patience: 4, memory: 4, suspicion: 2, experience: 4, mixesNames: false,
    es: { name: 'Emilio', about: 'Tiene 66 años y es aficionado a la historia. Si un farol se enciende diez años antes de tiempo, se entera.', likes: 'Los oficios, las cartas, lo que se comía.', dislikes: 'Los personajes de otro siglo con ideas de ahora.', voice: ['¿Cerillas? A ver, a ver.', 'Así olía una curtiduría, sí.', 'Nadie habría llamado de tú al juez.'] },
    en: { name: 'Edwin', about: 'He is 66 and mad about history. If a street lamp is lit ten years too early, he notices.', likes: 'Trades, letters, what people ate.', dislikes: 'Characters from another century with today\'s ideas.', voice: ['Matches? Now wait a minute.', 'That is how a tannery smelled, yes.', 'Nobody would have called the judge by his first name.'] },
  },
  {
    kind: 'engineer', genres: FUTURES, patience: 3, memory: 4, suspicion: 3, experience: 4, mixesNames: false,
    es: { name: 'Leire', about: 'Tiene 31 años y es ingeniera. Quiere entender cómo funciona cada cosa y qué pasa después.', likes: 'Una idea llevada hasta el final.', dislikes: 'La jerga inventada y que le expliquen lo mismo tres veces.', voice: ['¿Y eso de dónde saca la energía?', 'Entonces todos los demás también podrían. Ojo.', 'No sé qué es un «velo de fase» y me da que no soy la única.'] },
    en: { name: 'Leah', about: 'She is 31 and an engineer. She wants to know how each thing works and what follows from it.', likes: 'An idea taken all the way.', dislikes: 'Made-up jargon, and having the same thing explained three times.', voice: ['Where does it get the power from?', 'Then everybody else could do it too. Careful.', 'No idea what a "phase veil" is, and I bet I\'m not alone.'] },
  },
  {
    kind: 'beach', genres: [], patience: 1, memory: 2, suspicion: 1, experience: 1, mixesNames: true,
    es: { name: 'Quique', about: 'Tiene 52 años y lee un libro al año, en la playa, el que le regalan.', likes: 'Que se entienda y que tenga gracia.', dislikes: 'Perderse.', voice: ['Aquí me he ido a bañar.', 'Me cae bien la vieja.', 'No me entero de quién es hijo de quién.'] },
    en: { name: 'Keith', about: 'He is 52 and reads one book a year, on the beach, whichever he was given.', likes: 'Being able to follow it, and a laugh.', dislikes: 'Getting lost.', voice: ['Went for a swim here.', 'I like the old lady.', 'No idea whose son is whose.'] },
  },
];

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const traitsOf = (kind: string, locale: ReadingLocale): ReaderTraits & { kind: string } => {
  const found = READER_CATALOG.find((reader) => reader.kind === kind);
  if (!found) throw new Error('reader_kind_missing');
  const { patience, memory, suspicion, experience, mixesNames } = found;
  return { kind, ...structuredClone(found[locale]), patience, memory, suspicion, experience, mixesNames };
};

/**
 * A group for a book of these genres: who comes for the genre, and with them the
 * ones any book meets, somebody in a hurry and somebody who forgets.
 */
export function proposeReaders(genres: readonly string[], locale: ReadingLocale, { size = 5, without = [] as readonly string[] } = {}): Array<ReaderTraits & { kind: string }> {
  const wanted = genres.map(fold), taken = new Set(without);
  const score = (reader: CatalogReader) => reader.genres.filter((genre) => wanted.some((name) => name.includes(fold(genre)) || fold(genre).includes(name))).length;
  const free = READER_CATALOG.filter(({ kind }) => !taken.has(kind));
  const fans = free.filter(({ genres: own }) => own.length > 0).map((reader, index) => ({ reader, index, points: score(reader) })).filter(({ points }) => points > 0 || !wanted.length)
    .sort((a, b) => b.points - a.points || a.index - b.index).map(({ reader }) => reader);
  const anybody = free.filter(({ genres: own }) => !own.length);
  const out = fans.slice(0, Math.max(1, size - 2));
  for (const reader of [...anybody, ...fans, ...free]) if (out.length < size && !out.includes(reader)) out.push(reader);
  return out.map(({ kind }) => traitsOf(kind, locale));
}
