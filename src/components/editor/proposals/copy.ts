const WHY = {
  es: { changed: 'Has cambiado esta frase desde la propuesta', gone: 'Esa parte ya no existe', ambiguous: 'La frase aparece en varios sitios', already: 'El texto ya dice eso', dependency: 'Depende de otro cambio que ya no encaja' },
  en: { changed: 'You have changed this sentence since', gone: 'That part no longer exists', ambiguous: 'The sentence is in several places', already: 'The text already says so', dependency: 'It depends on a change that no longer fits' },
};
const names: Record<string, string> = { faustus: 'Faustus', claude: 'Claude', codex: 'Codex' };
const agentName = (agent: string, model: string, other: string) => agent === 'model' ? model : names[agent.toLowerCase()] ?? other;

export const PROPOSAL_COPY = {
  es: {
    region: 'Cambios propuestos', tab: 'Propuestas', from: (agent: string) => agentName(agent, 'El modelo', agent === 'rehearsal' ? 'El ensayo' : agent === 'play' ? 'La partida' : agent === 'cuts' ? 'El cajón' : 'Un agente'), proposes: (who: string, n: number) => `${who} propone ${n === 1 ? 'un cambio' : `${n} cambios`}`, several: (n: number) => `Hay ${n} cambios por decidir`,
    left: (n: number, total: number) => n === 1 ? `Queda 1 de ${total}` : `Quedan ${n} de ${total}`, writing: 'Sigue escribiendo', decided: (n: number) => n === 1 ? 'Cambio decidido' : `${n} cambios decididos`,
    keep: 'Conservar', discard: 'Descartar', keepAll: 'Conservar todo', discardAll: 'Descartar todo', undo: 'Deshacer', next: 'Cambio siguiente', previous: 'Cambio anterior', close: 'Cerrar',
    title: 'Título', synopsis: 'Sinopsis', call: 'Se hará al conservarlo', noReason: 'Sin motivo escrito', stale: WHY.es, back: 'Volver al texto', elsewhere: (n: number) => n === 1 ? '1 cambio sin sitio' : `${n} cambios sin sitio`,
  },
  en: {
    region: 'Proposed changes', tab: 'Proposals', from: (agent: string) => agentName(agent, 'The model', agent === 'rehearsal' ? 'The rehearsal' : agent === 'play' ? 'The game' : agent === 'cuts' ? 'The drawer' : 'An agent'), proposes: (who: string, n: number) => `${who} proposes ${n === 1 ? 'one change' : `${n} changes`}`, several: (n: number) => `${n} changes to decide`,
    left: (n: number, total: number) => `${n} of ${total} left`, writing: 'Still writing', decided: (n: number) => n === 1 ? 'Change decided' : `${n} changes decided`,
    keep: 'Keep', discard: 'Discard', keepAll: 'Keep all', discardAll: 'Discard all', undo: 'Undo', next: 'Next change', previous: 'Previous change', close: 'Close',
    title: 'Title', synopsis: 'Synopsis', call: 'Runs when you keep it', noReason: 'No reason given', stale: WHY.en, back: 'Back to the text', elsewhere: (n: number) => n === 1 ? '1 change with no place' : `${n} changes with no place`,
  },
} as const;
