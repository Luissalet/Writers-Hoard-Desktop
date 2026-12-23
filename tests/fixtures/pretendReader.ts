// Stands in for the model. It only looks at what it is sent, like the real one:
// the scene, who is reading and what they remember. So whatever it says about a
// page can only come from that page having reached it.
import type { AskModel } from '@/services/readers/reading';
import type { ChatMessage } from '@/services/readers/prompt';

export interface PretendLog { messages: ChatMessage[]; scene: string; memory: string; reader: string; answer: string }

const PEOPLE = ['Nuria', 'Marcial', 'Adela', 'Marcos', 'Eusebio', 'Pilar', 'Julio', 'Bruno'];
interface Line { p: number; text: string; skimmed: boolean }

const part = (content: string, title: string): string => new RegExp(`# ${title}\\n([\\s\\S]*?)(?=\\n\\n# |\\n\\nHas terminado|$)`).exec(content)?.[1] ?? '';

/** What this reader writes after this scene, from the prompt alone. */
export function pretendNote(messages: readonly ChatMessage[]): Record<string, unknown> {
  const user = messages.find(({ role }) => role === 'user')!.content;
  const who = part(user, 'Quién eres'), memory = part(user, 'Lo que recuerdas');
  const lines: Line[] = Array.from(part(user, 'La escena').matchAll(/^\[(\d+)\]( \(por encima\))? (.*)$/gm), (m) => ({ p: Number(m[1]), text: m[3], skimmed: Boolean(m[2]) }));
  const at = (words: string) => lines.find(({ text }) => text.includes(words)), text = lines.map((line) => line.text).join('\n');
  const sly = /buscando la trampa/.test(who) ? 3 : /pensando qué se esconde/.test(who) ? 2 : /te huele algo/.test(who) ? 1 : 0;
  const hurried = /muy poca paciencia|poca paciencia/.test(who), slow = /Tienes paciencia|prisa ninguna/.test(who);
  const note: Record<string, unknown[]> = { felt: [], lost: [], doubts: [], guesses: [], questions: [], settled: [], skipped: [], kept: [] };
  const put = (list: string, words: string, more: Record<string, unknown>) => { const line = at(words); if (line) note[list].push({ p: line.p, quote: words, ...more }); };
  let pull = 'goes';

  put('questions', 'No abrir hasta que vuelva C', { text: '¿Quién es C. y qué hay dentro de esa maleta azul?' });
  if (sly >= 2) put('felt', 'Probó una, probó otra', { tone: 'uneasy', text: 'Treinta años y no sabe cuál es la llave de su puerta.' });
  const suspects = /no es la señora de la casa/.test(memory);
  if (sly >= 1 && !suspects) put('guesses', 'Abrió el primer cajón del aparador', { text: 'Esta Adela no es la señora de la casa: no sabe dónde están sus cucharas.', sure: sly });
  if (sly >= 2) put('doubts', 'Bruno no se acostumbra a mí', { who: 'Adela', text: 'El perro tiene nueve años y la gruñe como a una visita.' });
  if (/se te mezclan/.test(memory) && at('Marcial') && at('Marcos')) { const line = at('Marcos')!; note.lost.push({ p: line.p, quote: 'Marcos', text: 'Ya no sé cuál es el médico, si Marcos o Marcial.' }); }
  if (at('La niña no quería entrar en el agua') && !/1979/.test(text)) put('lost', 'La niña no quería entrar en el agua', { text: '¿Qué niña? No sé quién es ni cuándo pasa esto.' });
  if (at('mostrador de nogal')) {
    if (hurried) { pull = 'drags'; put('felt', 'mostrador de nogal', { tone: 'bored', text: 'Muebles, muebles y más muebles.' }); }
    else if (slow) put('felt', 'con hilo de pescar', { tone: 'liked', text: 'Alguien cosió ese banco con hilo de pescar y me lo imagino haciéndolo.' });
  }
  if (at('Le sigo poniendo la silla')) { pull = 'wants'; put('felt', 'Le sigo poniendo la silla', { tone: 'moved', text: 'He tenido que parar en lo de la silla.' }); }
  const guess = /(g\d+) \([^)]*\): [^\n]*no es la señora de la casa/.exec(memory)?.[1];
  if (at('Lo dijo despacio')) {
    pull = 'wants';
    if (guess) put('settled', 'Lo dijo despacio', { id: guess, how: 'right' }); else put('felt', 'Lo dijo despacio', { tone: 'surprised', text: 'No me lo esperaba. He vuelto al principio a mirar lo de las llaves.' });
  }
  const people = PEOPLE.filter((name) => new RegExp(`(?<![\\p{L}])${name}(?![\\p{L}])`, 'u').test(text)).map((name) => {
    const line = lines.find((row) => row.text.includes(name))!.text, from = line.indexOf(name);
    return { name, does: line.slice(from).split(/\s+/).slice(0, 9).join(' ') };
  });
  for (const { name } of people.slice(0, 2)) note.kept.push({ text: `${name} sale en la escena que empieza «${lines[0].text.split(/\s+/).slice(0, 5).join(' ')}»`, about: name, weight: 1 });
  return { happened: `Una escena que empieza «${lines[0].text.split(/\s+/).slice(0, 10).join(' ')}».`, people, ...note, pull, why: pull === 'drags' ? 'Me pesa.' : 'Sigo.' };
}

/** What this reader says when asked, from the pages the prompt lets them turn back to. */
export function pretendAnswer(messages: readonly ChatMessage[]): Record<string, unknown> {
  const user = messages.find(({ role }) => role === 'user')!.content, question = /# La pregunta\n([^\n]*)/.exec(user)?.[1] ?? '';
  const lines = Array.from(user.matchAll(/^\[(\d+)\] (.*)$/gm), (m) => ({ n: Number(m[1]), text: m[2] }));
  const wanted = question.toLowerCase().match(/\p{L}{5,}/gu) ?? [], line = lines.find(({ text }) => wanted.some((word) => text.toLowerCase().includes(word))) ?? lines[0];
  return /no lo has leído todavía/.test(user) ? { answer: 'Hasta ahí no he llegado.', quotes: [] } : { answer: 'Por lo que hace, no por lo que dice.', quotes: line ? [{ n: line.n, quote: line.text.split(/\s+/).slice(0, 7).join(' ') }] : [] };
}

export interface PretendOptions {
  /** Spoil the answer of some calls, by their number from 0. */
  spoil?: (call: number, log: Omit<PretendLog, 'answer'>, note: Record<string, unknown>) => string | undefined;
}
export function pretendReader({ spoil }: PretendOptions = {}): { ask: AskModel; log: PretendLog[] } {
  const log: PretendLog[] = [];
  return {
    log,
    ask: async (messages) => {
      const user = messages.find(({ role }) => role === 'user')!.content;
      const seen = { messages: structuredClone(messages) as ChatMessage[], scene: part(user, 'La escena'), memory: part(user, 'Lo que recuerdas'), reader: part(user, 'Quién eres').split('.')[0] };
      const note = pretendNote(messages), call = log.length;
      const answer = spoil?.(call, seen, note) ?? JSON.stringify(note);
      log.push({ ...seen, answer });
      await Promise.resolve();
      return { text: answer, model: 'pretend' };
    },
  };
}
