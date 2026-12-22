// What a stored call is called where the author decides about it: here, on the
// Hub's desk and in any other app that shows the proposal. A tool without words
// of its own shows its description.
type Args = Record<string, unknown>;
let english = false;
export const setProposalLanguage = (locale: unknown): void => { english = typeof locale === 'string' && locale.toLowerCase().startsWith('en'); };

const WORDS: Record<string, readonly [string, string]> = {
  wh_create_writing: ['Capítulo nuevo', 'New chapter'],
  wh_append_writing: ['Al final de un capítulo', 'At the end of a chapter'],
  wh_update_writing: ['Cambio en un capítulo', 'Change to a chapter'],
  wh_create_codex_entry: ['Ficha nueva', 'New card'],
  wh_update_codex_entry: ['Cambio en una ficha', 'Change to a card'],
  wh_create_relationship: ['Relación nueva', 'New relationship'],
  wh_create_timeline: ['Línea de tiempo nueva', 'New timeline'],
  wh_create_event: ['En la línea de tiempo', 'On the timeline'],
  wh_update_event: ['Cambio en la línea de tiempo', 'Change to the timeline'],
  wh_create_seed: ['Semilla nueva', 'New seed'],
  wh_add_payoff: ['Pago de una semilla', 'Payoff of a seed'],
  wh_create_arc: ['Arco nuevo', 'New arc'],
  wh_create_outline: ['Esquema nuevo', 'New outline'],
  wh_create_beat: ['Punto nuevo del esquema', 'New beat in the outline'],
  wh_create_diary_entry: ['Página de diario', 'Diary entry'],
  wh_add_biography_fact: ['Hecho de una vida', 'Fact of a life'],
  wh_cuts_update: ['Marca o nota en el cajón', 'Mark or note in the drawer'],
  wh_cuts_bring_back: ['Vuelve algo que se quitó', 'Something cut comes back'],
  wh_cuts_begin: ['Idea nueva con lo que se quitó', 'New idea from what was cut'],
  wh_scene_mix: ['Mezcla de dos borradores de una escena', 'Two drafts of a scene mixed'],
};
const NOTES: Record<string, readonly [string, string]> = { idea: ['Idea', 'Idea'], quote: ['Cita', 'Quote'], word: ['Palabra', 'Word'] };

export function proposalSays(tool: string, args: Args): string {
  const words = tool === 'wh_create_note' ? NOTES[String(args.kind)] ?? ['Nota nueva', 'New note'] : WORDS[tool];
  if (!words) return '';
  const named = [args.title, args.label].find((value): value is string => typeof value === 'string' && value.trim() !== '')?.trim();
  const short = named && named.length > 90 ? `${named.slice(0, 89).trimEnd()}…` : named;
  return short ? `${words[english ? 1 : 0]}: ${short}` : words[english ? 1 : 0];
}
