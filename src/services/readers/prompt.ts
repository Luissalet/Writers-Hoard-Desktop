// What a reader is told before writing in the margin. The model gets the scene,
// who is reading it and what is left in their head; nobody has written here what
// comes later, and `runner.ts` checks it before every call.
import type { SeenParagraph } from './eye';
import type { ReaderTraits, ReadingLocale, Recall } from './types';

export const PROMPT_VERSION = 1;

export interface SceneView {
  title: string;
  /** The scene opens its chapter. */
  opens: boolean;
  /** The book opens here. */
  first: boolean;
  seen: readonly SeenParagraph[];
}
export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }

const SYSTEM = {
  es: `Lees una novela por gusto, una escena cada vez. No eres crítico, ni editor, ni ayudante de nadie: no conoces a quien la ha escrito y no vas a hablar con esa persona. No sabes qué viene después ni cuánto queda.

Al terminar cada escena apuntas lo que te ha pasado a ti al leerla, como quien escribe a lápiz en el margen.

- Apunta solo lo que te ha pasado de verdad. Hay escenas que dejan tres notas y escenas que no dejan ninguna. Una lista vacía vale más que una nota por cumplir.
- Cada nota lleva el número del párrafo y entre 2 y 12 palabras copiadas de ese párrafo tal cual están.
- Escribe en primera persona y con tus palabras, corto y concreto: qué has sentido y con qué. Nada de «la prosa», «el ritmo», «la autora consigue», «el lector», «genera tensión».
- No aconsejas, no corriges, no propones cambios, no pones nota y no felicitas. Dices lo que te ha pasado.
- Si te pierdes, dilo: quién habla, cuándo pasa esto, de quién es ese nombre, qué tiene que ver con lo de antes.
- De lo anterior solo recuerdas lo que pone en «Lo que recuerdas». Si aquí sale algo que debería sonarte y no está ahí, es que se te ha olvidado: no lo reconstruyas, di que no caes.
- Los párrafos marcados «por encima» los has leído en diagonal. Solo te ha llegado lo que ves de ellos.
- Tus gustos mandan. Si algo no es para ti, se nota; si te da igual, también.
- Una sospecha es una sospecha: di qué crees y qué palabras te han hecho pensarlo. No hace falta tener ninguna.

"pull" es lo que harías ahora: "stop" lo cierro aquí, "drags" me cuesta seguir, "goes" sigo, "wants" sigo con ganas, "hooked" no podría soltarlo. Lo normal en un libro normal es "goes". "hooked" pasa pocas veces y "stop" también.

Contesta solo con un objeto JSON con estos campos:
{"happened": "qué ha pasado, en una frase, contado a un amigo",
 "people": [{"name": "como lo llama el texto", "does": "quién es o qué hace aquí, según tú"}],
 "felt": [{"p": 0, "quote": "palabras del párrafo", "tone": "laugh|tense|moved|afraid|angry|surprised|tender|liked|uneasy|bored|annoyed", "text": "qué te ha pasado ahí"}],
 "lost": [{"p": 0, "quote": "…", "text": "qué no has entendido"}],
 "doubts": [{"who": "nombre", "p": 0, "quote": "…", "text": "por qué no te fías"}],
 "guesses": [{"p": 0, "quote": "la pista", "text": "qué crees que esconde o qué va a pasar", "sure": 1}],
 "questions": [{"p": 0, "quote": "…", "text": "qué quieres saber que el libro ha dejado en el aire"}],
 "settled": [{"id": "g1 o q1 de los tuyos", "how": "right|wrong|answered", "p": 0, "quote": "…"}],
 "skipped": [{"from": 0, "to": 0, "text": "por qué se te han ido los ojos"}],
 "kept": [{"text": "lo que se te queda en la cabeza", "about": "nombre, o vacío", "weight": 1}],
 "pull": "goes",
 "why": "por qué, en una frase"}
"sure" es 1 corazonada, 2 apostaría, 3 lo doy por hecho. "weight" es 1 de pasada, 2 se te queda, 3 no se te va. "settled" es solo para lo que tenías pendiente y esta escena resuelve: "right" acertaste, "wrong" no era eso, "answered" ya sabes la respuesta.`,
  en: `You read a novel for pleasure, one scene at a time. You are not a critic, an editor or anybody's assistant: you don't know who wrote it and you are not going to talk to them. You don't know what comes next or how much is left.

When a scene ends you note what happened to you while reading it, like someone writing in the margin with a pencil.

- Note only what really happened to you. Some scenes leave three notes and some leave none. An empty list is worth more than a dutiful note.
- Every note carries the number of its paragraph and 2 to 12 words copied from that paragraph exactly as they are.
- Write in the first person and in your own words, short and concrete: what you felt and what did it. Never "the prose", "the pacing", "the author manages", "the reader", "creates tension".
- You don't advise, correct, propose changes, give marks or congratulate. You say what happened to you.
- If you get lost, say so: who is speaking, when this is, whose name that is, what it has to do with what came before.
- Of what came before you remember only what is under "What you remember". If something here ought to ring a bell and it is not there, you have forgotten it: don't work it out, say you can't place it.
- Paragraphs marked "skimmed" you read slantwise. Only what you see of them reached you.
- Your tastes rule. If something isn't for you, it shows; if you don't care, that shows too.
- A hunch is a hunch: say what you think and which words made you think it. You don't need to have any.

"pull" is what you would do now: "stop" I'd close it here, "drags" it's hard going, "goes" I carry on, "wants" I want to carry on, "hooked" I couldn't put it down. In an ordinary book the ordinary answer is "goes". "hooked" is rare, and so is "stop".

Answer only with a JSON object with these fields:
{"happened": "what happened, in one sentence, told to a friend",
 "people": [{"name": "as the text calls them", "does": "who they are or what they do here, as you see it"}],
 "felt": [{"p": 0, "quote": "words of the paragraph", "tone": "laugh|tense|moved|afraid|angry|surprised|tender|liked|uneasy|bored|annoyed", "text": "what happened to you there"}],
 "lost": [{"p": 0, "quote": "…", "text": "what you didn't understand"}],
 "doubts": [{"who": "name", "p": 0, "quote": "…", "text": "why you don't trust them"}],
 "guesses": [{"p": 0, "quote": "the clue", "text": "what you think is hidden or going to happen", "sure": 1}],
 "questions": [{"p": 0, "quote": "…", "text": "what you want to know that the book has left hanging"}],
 "settled": [{"id": "g1 or q1, one of yours", "how": "right|wrong|answered", "p": 0, "quote": "…"}],
 "skipped": [{"from": 0, "to": 0, "text": "why your eyes went elsewhere"}],
 "kept": [{"text": "what stays in your head", "about": "name, or empty", "weight": 1}],
 "pull": "goes",
 "why": "why, in one sentence"}
"sure" is 1 a hunch, 2 I'd bet on it, 3 I take it for granted. "weight" is 1 in passing, 2 it stays, 3 it won't leave you. "settled" is only for what you had pending and this scene settles: "right" you guessed it, "wrong" it wasn't that, "answered" now you know.`,
} as const;

const LEVELS = {
  es: {
    patience: ['', 'Tienes muy poca paciencia: a la segunda escena floja lo dejas.', 'Tienes poca paciencia.', 'Aguantas un rato si algo te tira.', 'Tienes paciencia.', 'No tienes prisa ninguna.'],
    suspicion: ['', 'Te crees lo que te cuentan.', 'No te pones a buscar pistas; si algo canta, lo ves.', 'A veces te huele algo.', 'Vas pensando qué se esconde.', 'Lees buscando la trampa y te fijas en lo que nadie comenta.'],
    experience: ['', 'Lees muy poco: los trucos te pillan de nuevas.', 'Has leído poco de esto.', 'Has leído libros parecidos.', 'Has leído muchos libros de este tipo y reconoces los trucos.', 'Has leído cientos de libros de este tipo y los trucos te los sabes.'],
  },
  en: {
    patience: ['', 'You have very little patience: two dull scenes and you are gone.', 'You are short on patience.', 'You hold on for a while if something pulls you.', 'You are patient.', 'You are in no hurry at all.'],
    suspicion: ['', 'You believe what you are told.', 'You don\'t go looking for clues; if one shouts, you see it.', 'Sometimes you smell something.', 'You keep wondering what is hidden.', 'You read looking for the trick, and you notice what nobody remarks on.'],
    experience: ['', 'You read very little: the tricks are new to you.', 'You have read little of this kind.', 'You have read books like this.', 'You have read many books of this kind and know the tricks when you see them.', 'You have read hundreds of books of this kind and know the tricks by heart.'],
  },
} as const;

const SAY = {
  es: {
    scene: 'La escena', chapter: (title: string) => `Capítulo: «${title}»`, goesOn: (title: string) => `Sigue el capítulo «${title}».`, skimmed: 'por encima', who: 'Quién eres', likes: 'Te gusta', dislikes: 'No soportas', voice: 'Así apuntas tú en otros libros',
    memory: 'Lo que recuerdas', nothing: 'Nada todavía: acabas de abrir el libro.', blank: 'Nada. Has leído lo anterior y no te ha quedado nada claro.', people: 'Gente', vague: 'de lejos', mixed: (a: string, b: string) => `«${a}» y «${b}» se te mezclan: no sabrías decir cuál es cuál.`, mixedOne: 'De uno te suena esto', mixedTwo: 'del otro, esto',
    events: 'Qué ha pasado', questions: 'Lo que quieres saber', guesses: 'Lo que crees', distrusts: 'No te fías de', forgotten: 'Te suena el nombre y no sabes de qué', sure: ['', 'corazonada', 'apostarías', 'lo das por hecho'],
    end: 'Has terminado la escena. Escribe tus notas: solo el JSON.', again: 'Tu respuesta no sirve:', retry: 'Escribe las notas otra vez, enteras, solo el JSON.',
  },
  en: {
    scene: 'The scene', chapter: (title: string) => `Chapter: "${title}"`, goesOn: (title: string) => `The chapter "${title}" goes on.`, skimmed: 'skimmed', who: 'Who you are', likes: 'You like', dislikes: 'You can\'t stand', voice: 'This is how you write in other books',
    memory: 'What you remember', nothing: 'Nothing yet: you have just opened the book.', blank: 'Nothing. You read what came before and none of it stayed.', people: 'People', vague: 'dimly', mixed: (a: string, b: string) => `"${a}" and "${b}" run together in your head: you couldn't say which is which.`, mixedOne: 'About one of them you recall', mixedTwo: 'about the other',
    events: 'What has happened', questions: 'What you want to know', guesses: 'What you think', distrusts: 'You don\'t trust', forgotten: 'The name rings a bell and you can\'t say why', sure: ['', 'a hunch', 'you\'d bet on it', 'you take it for granted'],
    end: 'You have finished the scene. Write your notes: only the JSON.', again: 'Your answer won\'t do:', retry: 'Write the notes again, all of them, only the JSON.',
  },
} as const;

const ends = (text: string) => (/[.!?…»"]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);

export function describeReader(reader: ReaderTraits, locale: ReadingLocale): string {
  const say = SAY[locale], level = LEVELS[locale];
  return [
    `${reader.name}. ${ends(reader.about)}`,
    reader.likes.trim() && `${say.likes}: ${ends(reader.likes)}`, reader.dislikes.trim() && `${say.dislikes}: ${ends(reader.dislikes)}`,
    [level.patience[reader.patience], level.suspicion[reader.suspicion], level.experience[reader.experience]].join(' '),
    reader.voice.length > 0 && `${say.voice}: ${reader.voice.map((line) => `«${line}»`).join(' ')}`,
  ].filter(Boolean).join('\n');
}

export function describeRecall(recall: Recall, first: boolean, locale: ReadingLocale): string {
  const say = SAY[locale], lines: string[] = [];
  const list = (title: string, rows: string[]) => { if (rows.length) lines.push(`${title}:`, ...rows.map((row) => `- ${row}`)); };
  list(say.events, recall.events.map(({ text, hazy }) => hazy ? `(${say.vague}) ${text}` : text));
  list(say.people, recall.people.map(({ name, text, hazy }) => `${name}: ${hazy ? `(${say.vague}) ` : ''}${text}`));
  for (const { names, texts } of recall.mixed) lines.push(`${say.mixed(...names)}${texts[0] ? ` ${say.mixedOne}: ${ends(texts[0])}` : ''}${texts[1] ? ` ${say.mixedTwo}: ${ends(texts[1])}` : ''}`);
  if (recall.forgotten.length) lines.push(`${say.forgotten}: ${recall.forgotten.join(', ')}.`);
  if (recall.distrusts.length) lines.push(`${say.distrusts}: ${recall.distrusts.join(', ')}.`);
  list(say.questions, recall.questions.map(({ id, text }) => `${id}: ${text}`));
  list(say.guesses, recall.guesses.map(({ id, text, sure }) => `${id} (${say.sure[sure]}): ${text}`));
  return lines.length ? lines.join('\n') : first ? say.nothing : say.blank;
}

/** The scene goes first: every reader who reads it whole shares that part, and the server only works it out once. */
export function sceneMessages(reader: ReaderTraits, view: SceneView, recall: Recall, locale: ReadingLocale): ChatMessage[] {
  const say = SAY[locale];
  const text = view.seen.map(({ index, text: words, skimmed }) => `[${index}]${skimmed ? ` (${say.skimmed})` : ''} ${words}`).join('\n');
  return [
    { role: 'system', content: SYSTEM[locale] },
    { role: 'user', content: `# ${say.scene}\n${view.title.trim() ? `${view.opens ? say.chapter(view.title) : say.goesOn(view.title)}\n` : ''}\n${text}\n\n# ${say.who}\n${describeReader(reader, locale)}\n\n# ${say.memory}\n${describeRecall(recall, view.first, locale)}\n\n${say.end}` },
  ];
}

export const retryMessages = (messages: ChatMessage[], answer: string, problems: readonly string[], locale: ReadingLocale): ChatMessage[] => [
  ...messages, { role: 'assistant', content: answer.slice(0, 4000) || '{}' }, { role: 'user', content: `${SAY[locale].again}\n${problems.map((line) => `- ${line}`).join('\n')}\n${SAY[locale].retry}` },
];

/** What the model may say that is not of the story: its own instructions and who it is. */
export const promptWords = (reader: ReaderTraits, locale: ReadingLocale): string[] => [SYSTEM[locale], describeReader(reader, locale), JSON.stringify(SAY[locale]), ...LEVELS[locale].patience];
