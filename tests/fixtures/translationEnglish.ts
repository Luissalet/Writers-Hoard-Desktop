// The first chapter of the test story in English, sentence by sentence, and a
// stand-in for the model that uses it. The draft carries mistakes on purpose:
// each pass has something of its own to find.
import type { Ask } from '@/services/translation/pipeline';

/** Start of the Spanish sentence → its translation. */
export const ENGLISH: Array<[string, string]> = [
  ['Ciento doce escalones', 'A Hundred and Twelve Steps'],
  ['La Torre Partida tenía', 'The Parted Tower had a hundred and twelve steps, and Don Eladio Quiroga had climbed them every day of his life but two: the day of his wedding and the day of his wife’s funeral.'],
  ['Se lo contó a Nuria', 'He told Nuria Beltrán this on the forty-first step, which was where he always stopped, he said, not out of tiredness but out of manners.'],
  ['—A mi edad uno no descansa', '“At my age one doesn’t rest,” he explained.'],
  ['Uno espera a los demás', '“One waits for the others.”'],
  ['Nuria, que tenía treinta y seis', 'Nuria, who was thirty-six and had kept a hand on the wall since the twentieth step, was grateful for the lie.'],
  ['Venía de la capital', 'She had come from the capital with a folder, a laser measure and a commission to put a price on the thing.'],
  ['La diputación quería vender', 'The county wanted to sell.'],
  ['Un hotel de Burdeos', 'A hotel in Bordeaux wanted to buy.'],
  ['Y entre la diputación', 'And between the county and the hotel there was her: a valuer, freelance, with two unpaid invoices and a coat that wasn’t made for the coast.'],
  ['—¿Y la grieta?', '“And the crack?” she asked.'],
  ['Se ve desde la carretera', '“You can see it from the road.”'],
  ['Don Eladio la miró como', 'Don Eladio looked at her the way you look at someone who asks why water is wet.'],
  ['—Eso no es una grieta', '“That’s not a crack, señora.'],
  ['Eso es un rayo', 'That’s a bolt of lightning that stayed.”'],
  ['Siguió subiendo', 'He went on climbing.'],
  ['Ella apuntó en la carpeta', 'She wrote in the folder: *vertical crack, north face, atmospheric in origin*.'],
  ['Luego tachó', 'Then she crossed out *atmospheric* and didn’t know what to put in its place.'],
  ['La grieta empezaba', 'The crack began at the door and ended in the sky.'],
  ['En algunos tramos', 'In places it would take a finger; in others, an arm; on the second-floor landing it would take a whole child, because there was a whole child inside it, sitting sideways, eating a mandarin.'],
  ['—Hola —dijo la niña', '“Hello,” said the girl.'],
  ['¿Tú eres la que viene', '“Are you the one who’s come to sell the tower?”'],
  ['—Vengo a tasarla', '“I’ve come to value it.”'],
  ['—¿Y eso qué es?', '“What’s that?”'],
  ['—Decir cuánto vale', '“Saying what it’s worth.”'],
  ['La niña se lo pensó', 'The girl thought about it.'],
  ['Escupió una pipa', 'She spat a pip out through the crack and waited to hear it land.'],
  ['No se oyó nada', 'There was no sound.'],
  ['—¿Y si no vale nada?', '“And if it isn’t worth anything?”'],
  ['—Entonces lo pongo', '“Then I’ll put that down too.”'],
  ['—Mi nieta —dijo don Eladio', '“My granddaughter,” said Don Eladio, two steps further up, without turning round.'],
  ['Se llama Remedios', '“Her name’s Remedios, but don’t tell her.'],
  ['La llamamos la Chispa', 'We call her Spark.”'],
  ['—Porque nací la noche', '“Because I was born the night of the lightning,” said Spark.'],
  ['—Porque no hay quien', '“Because nobody can put her out,” said Don Eladio.'],
  ['Arriba hacía más frío', 'It was colder up there than outside.'],
  ['Era una sala redonda', 'It was a round room with four windows, an iron stove, a table and four chairs, and on the table, face down, sixteen cards in four piles of four.'],
  ['Junto a cada montón', 'Beside each pile stood a glass with a last drop of anisette in it.'],
  ['Alguien acababa de irse', 'Somebody had just left, or somebody was just about to come back.'],
  ['Nuria sacó el medidor', 'Nuria took out the measure.'],
  ['El punto rojo cruzó', 'The red dot crossed the room, trembled on the far wall and gave six metres forty.'],
  ['—No toque las cartas', '“Don’t touch the cards,” said Don Eladio.'],
  ['—No iba a tocarlas', '“I wasn’t going to.”'],
  ['—Todo el mundo dice eso', '“Everybody says that and everybody touches them.”'],
  ['—Se quitó la gorra y la dejó', 'He took off his cap and hung it on the back of the chair that faced north.'],
  ['En la Torre Partida nadie pierde', '“In the Parted Tower nobody loses twice, señora.'],
  ['Pero hay que saber', 'But you have to know which is the first time.”'],
  ['Ella no le pidió', 'She didn’t ask him to explain.'],
  ['A las seis y cuarto', 'By a quarter past six it would be dark, and she still had the stairs to measure.'],
  ['El único sitio donde dormir', 'The only place to sleep was the bar, and the bar’s only room looked onto the sea on one side and the fryer on the other.'],
  ['Nuria cenó unas croquetas', 'Nuria had croquettes for supper and looked at the figures.'],
  ['Suelo, tanto', 'Land, so much.'], ['Piedra, tanto', 'Stone, so much.'], ['Vistas, lo que quisiera', 'Views, whatever the Frenchman liked.'],
  ['Restauración de la grieta', 'Repairs to the crack: here she wrote 48,000 euros, thought about it and wrote 84,000, and saw that they were the same figures in a different order and that neither of them meant anything.'],
  ['—Apúntelo por lo bajo', '“Aim low,” said the man at the next table, who hadn’t spoken for half an hour.'],
  ['—¿Perdone?', '“Sorry?”'],
  ['—El precio', '“The price.'], ['Lo que se apunta por lo alto', 'What you aim high falls on you.”'],
  ['Era un hombre grande', 'He was a big man with the hands of somebody who has hauled a lot of rope.'],
  ['Partía el pan', 'He broke his bread with his right, drank with his right, and with his right he paid.'],
  ['El camarero le dijo', 'The barman said goodnight, Lefty, and he raised his right hand without looking.'],
  ['—¿Por qué le llaman', '“Why do they call him Lefty?” asked Nuria when he’d gone.'],
  ['—Porque es diestro', '“Because he’s right-handed,” said the barman, and went on drying glasses.'],
  ['Aquí a cada uno', '“Round here we call people by what they’re missing.”'],
  // The later chapters, where the first one comes back.
  ['—En la Torre Partida nadie pierde', '“In the Parted Tower nobody loses twice,” he said.'],
  ['—¿Y cuál es la primera?', '“And which is the first?”'],
  ['La torre es de 1893', 'The tower is from 1893.'], ['El rayo es de hace diez', 'The lightning was ten years ago.'],
  ['La primera es no subir', '“The first is not climbing.”'],
];

/** What the draft gets wrong. */
const DRAFT_SLIPS: Array<[string, string | null]> = [
  ['No se oyó nada', null],
  ['Era una sala redonda', 'It was a round room with four windows, an iron stove, a table and four chairs, and on the table, face down, fifteen cards in four piles of four.'],
  ['Don Eladio la miró como', 'Don Eladio looked at her as one looks at who asks why the water wets.'],
  ['—Vengo a tasarla', '— I’ve come to value it.'],
];
const SOURCE = /⟦(\d+)⟧ (?:TRANSLATE: )?([\s\S]*?)(?=\s*⟦\d+⟧|\n\d+\. |\n {4}|\n\n#|$)/g;
export interface FakeCall { step: string; system: string; user: string }
const rough = (text: string) => `The text goes on here (${text.replace(/<[^>]+>|[*—¿¡]/g, '').split(/\s+/).length} words)${/[.!?…]\W*$/.exec(text)?.[0].replace(/[»]/g, '') ?? ''}`;
export const english = (spanish: string): string | undefined => ENGLISH.find(([start]) => spanish.replace(/\*/g, '').startsWith(start))?.[1];

const LETTER = {
  title: 'The Parted Tower',
  narrator: 'Tercera persona pegada a Nuria, seca y con humor. Frases cortas; se conservan las enumeraciones sin verbo («Suelo, tanto»).',
  tense: 'El pasado se cuenta en pasado simple. «Había subido» pasa a had climbed.', units: 'Metros y euros se quedan: Nuria mide.', keep: 'Don y señora; mus.',
  address: [
    { id: 'eladio>nuria', plan: 'Distancia con «señora» y frases enteras. En el capítulo 3 empieza a llamarla Nuria y usa contracciones.' },
    { id: 'nuria>eladio', plan: 'Siempre Don Eladio. Contesta corto, sin apellido y sin excusas.' },
    { id: 'chispa>nuria', plan: 'La trata como a una igual: preguntas directas, sin please.' },
  ],
  voices: [
    { id: 'eladio', plan: 'Refranes torcidos con sintaxis de refrán inglés. Pocas contracciones hasta el capítulo 3.' },
    { id: 'nuria', plan: 'Contracciones, frases de menos de ocho palabras, ironía seca.' },
    { id: 'chispa', plan: 'Preguntas en cadena y ni un diminutivo.' },
  ],
  terms: [
    { source: 'Torre Partida', rule: 'translate', target: 'the Parted Tower', why: 'Guarda la grieta y la despedida.', alternatives: ['the Split Tower', 'the Broken Tower'] },
    { source: 'Zurdo', rule: 'translate', target: 'Lefty', why: 'Es mote y se entiende.', alternatives: ['Southpaw'] },
    { source: 'Chispa', rule: 'translate', target: 'Spark', why: 'Nació la noche del rayo.', alternatives: ['Flash'] },
    { source: 'mus', rule: 'keep', target: 'mus', why: 'Juego sin equivalente; se explica jugando.', alternatives: [] },
  ],
};

export function fakeModel(options: { slips?: boolean } = {}): { ask: Ask; calls: FakeCall[] } {
  const calls: FakeCall[] = [];
  const passage = (user: string) => [...user.slice(user.indexOf('# The passage')).matchAll(SOURCE)].map((m) => ({ n: Number(m[1]), text: m[2].replace(/^\((?:chapter title|footnote|line above the title)\)\s*/, '').trim(), at: m.index }));
  const ask: Ask = async ({ system, user }, { step }) => {
    calls.push({ step, system, user });
    if (system.startsWith('You prepare the translation of a book')) return JSON.stringify(LETTER);
    if (system.startsWith('You help an author choose')) {
      const n = /"n": (\d+)/.exec(system)![1];
      return `<doubts>[{"n": ${n}, "kind": "other", "about": "", "why": "De más seca a más habladora.", "options": [{"text": "He climbed on.", "note": "Más seca."}, {"text": "He was already climbing again.", "note": "No la espera."}, {"text": "Up he went.", "note": "Más viva, casi un chiste."}]}]</doubts>`;
    }
    if (step === 'draft') {
      const filling = system.includes('only some sentences are wanted'), rows = passage(user);
      const lines = rows.map(({ n, text }) => {
        const slip = options.slips !== false && !filling ? DRAFT_SLIPS.find(([start]) => text.startsWith(start)) : undefined;
        if (slip && slip[1] === null) return '';
        // Two short sentences of the original in one of the other language.
        if (text.startsWith('La diputación quería vender')) return `⟦${n}⟧`;
        if (text.startsWith('Un hotel de Burdeos')) return `⟦${n}⟧ The county wanted to sell and a hotel in Bordeaux wanted to buy.`;
        return `⟦${n}⟧ ${slip?.[1] ?? english(text) ?? rough(text)}`;
      });
      const pun = rows.find(({ text }) => text.startsWith('La Torre Partida tenía'));
      return `<translation>\n${lines.join('\n')}\n</translation>\n<doubts>${JSON.stringify(pun ? [{ n: pun.n, kind: 'pun', about: 'Partida', why: 'Partida es rota, pero también la partida de cartas y la marcha. En el capítulo 2 se descubre.', options: [{ text: english('La Torre Partida tenía')!.replace('Parted Tower', 'Split Tower'), note: '«Split» sirve para la grieta y para repartir, no para el juego.' }, { text: english('La Torre Partida tenía')!.replace('Parted Tower', 'Tower of the Hand'), note: '«Hand» es una mano de cartas; se pierde la grieta.' }] }] : [])}</doubts>\n<terms>${JSON.stringify(pun ? [{ source: 'anís', target: 'anisette', why: 'La bebida, no la planta.' }] : [])}</terms>`;
    }
    const pairs = [...user.matchAll(/⟦(\d+)⟧[^\n]*\n(?:O|Original): ([^\n]*)/g)].map((m) => ({ n: Number(m[1]), text: m[2] }));
    const at = (start: string) => pairs.find(({ text }) => text.startsWith(start))?.n;
    if (step === 'contrast') {
      const cards = at('Era una sala redonda'), dash = at('—Vengo a tasarla');
      return `<fixes>${JSON.stringify([...(cards ? [{ n: cards, problem: 'number', why: 'Son dieciséis cartas, no quince.', text: english('Era una sala redonda') }] : []), ...(dash ? [{ n: dash, problem: 'punctuation', why: 'El diálogo va entre comillas.', text: english('—Vengo a tasarla') }] : [])])}</fixes><doubts>[]</doubts>`;
    }
    if (step === 'reading') {
      const wet = /⟦(\d+)⟧ Don Eladio looked at her as one looks/.exec(user)?.[1], climb = /⟦(\d+)⟧ He went on climbing/.exec(user)?.[1];
      return `<marks>${JSON.stringify([...(wet ? [{ n: Number(wet), words: 'as one looks at who asks', why: 'Nadie lo diría así: «the way you look at someone who…».', text: english('Don Eladio la miró como') }] : []), ...(climb ? [{ n: Number(climb), words: 'went on climbing', why: 'Repite «climb».', text: 'He kept going up.' }] : [])])}</marks>`;
    }
    return `<verdicts>${JSON.stringify([...user.matchAll(/⟦(\d+)⟧\nOriginal: ([^\n]*)/g)].map((m) => ({ n: Number(m[1]), take: m[2].startsWith('Siguió subiendo') ? 'current' : 'reader', why: '' })))}</verdicts>`;
  };
  return { ask, calls };
}
