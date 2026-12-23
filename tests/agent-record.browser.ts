// What an agent writes straight away is written down with the address of what it changed: which chapter or card an id is, and
// how it reads before and after a change is taken back.
//   electron scripts/run-focused-browser-tests.cjs tests/agent-record.browser.ts testAgentRecord 120000

function assert(value: unknown, message: string): asserts value { if (!value) throw Error(message); }

export async function testAgentRecord(): Promise<string[]> {
  const { TOOL_HANDLERS } = await import('@/services/aiBridge/tools') as unknown as { TOOL_HANDLERS: Record<string, (args: Record<string, unknown>) => Promise<Record<string, unknown>>> };
  const { applyProposalChange, loadProposalDocument, proposalThings } = await import('@/services/proposals/documents');
  const out: string[] = [], started = Date.now();
  const project = await TOOL_HANDLERS.wh_create_project({ title: 'La sal y el faro' }), projectId = String(project.id);
  const chapter = String((await TOOL_HANDLERS.wh_create_writing({ projectId, title: 'Uno', content: 'El viento venía del norte.' })).id);
  const card = String((await TOOL_HANDLERS.wh_create_codex_entry({ projectId, type: 'character', title: 'Remedios' })).id);
  const place = String((await TOOL_HANDLERS.wh_create_codex_entry({ projectId, type: 'location', title: 'El faro' })).id);
  const things = await proposalThings([projectId, chapter, card, 'nada', place]);
  assert(things.map(thing => thing.uri).join() === [`hoard://writer/writing/${chapter}`, `hoard://writer/character/${card}`, `hoard://writer/place/${place}`].join(), JSON.stringify(things));
  assert(things.every(thing => thing.at >= started - 1000), 'cada una dice cuándo se hizo');
  out.push('cada id dice qué capítulo o qué ficha es, y lo que no lo es se deja');

  const before = await loadProposalDocument('writing', chapter);
  await TOOL_HANDLERS.wh_update_writing({ id: chapter, content: 'El viento venía del sur.' });
  assert((await loadProposalDocument('writing', chapter))?.text === 'El viento venía del sur.', 'el cambio se lee');
  await applyProposalChange('writing', chapter, ['text'], before?.text, false);
  assert((await loadProposalDocument('writing', chapter))?.text === before?.text, 'y vuelve a como estaba');
  out.push('un capítulo cambiado por un agente vuelve a su texto de antes');
  return out;
}
