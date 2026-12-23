// What the family sees of this app: things, previews, materials, and what it
// can put in here.
//   electron scripts/run-focused-browser-tests.cjs tests/family-materials.browser.ts testFamilyMaterials 120000
function assert(value: unknown, message: string): asserts value { if (!value) throw Error(message); }

export async function testFamilyMaterials(): Promise<string[]> {
  const { db } = await import('@/db');
  const { runBridgeTool } = await import('@/services/aiBridge/dispatch');
  const { familyThings } = await import('@/services/familyMaterials');
  const { familyPreview } = await import('@/services/familyMaterials/preview');
  const { familyMaterial } = await import('@/services/familyMaterials/material');
  const out: string[] = [], projectId = `fam-${crypto.randomUUID()}`, now = Date.now();
  await db.projects.add({ id: projectId, title: 'El dique', mode: 'custom', type: 'standalone', color: '#888', description: '', status: 'draft', enabledEngines: ['writings', 'codex', 'gallery', 'relationships', 'notes'], engineOrder: [], createdAt: now, updatedAt: now });
  let audit: object = {};
  const call = async <T>(name: string, args: Record<string, unknown>): Promise<T> => { const reply = await runBridgeTool(name, args); assert(reply.ok, `${name}: ${reply.error}`); audit = { ...(reply.result as { __audit?: object }).__audit, tool: name }; return reply.result as T; };
  const chapter = await call<{ id: string }>('wh_create_writing', { projectId, title: 'La esclusa', chapter: 1, content: '—Abre la compuerta —dijo Marta Ríos.\n\n—Todavía no hay agua suficiente —respondió Bruno.\n\n—Entonces la abro yo —dijo Marta.' });
  const marta = await call<{ id: string }>('wh_create_codex_entry', { projectId, type: 'character', title: 'Marta Ríos', aliases: ['Marta'], fields: { role: 'Ingeniera', physicalDescription: 'Botas de agua en agosto', Teme: 'El silencio de las bombas' }, content: 'Diseñó el dique.' });
  const dique = await call<{ id: string }>('wh_create_codex_entry', { projectId, type: 'location', title: 'El dique', fields: { Tipo: 'Presa' } });

  const mine = (await familyThings({ limit: 500 })).filter(row => row.id === projectId || row.project?.uri.endsWith(projectId));
  assert(JSON.stringify(mine.map(row => row.kind).sort()) === '["character","place","project","writing"]', JSON.stringify(mine));
  assert((await familyThings({ text: 'marta', kinds: ['character'] })).find(row => row.id === marta.id)?.matched, 'un alias encuentra al personaje');
  const one = async (id: string) => (await familyThings({ id }))[0];
  const first = await one(chapter.id);
  await call('wh_update_writing', { id: chapter.id, status: 'finished', synopsis: 'La noche de la compuerta' });
  const same = await one(chapter.id);
  assert(same.revision === first.revision && same.updated > first.updated && same.summary.includes('terminado'), 'cambiar el estado no cambia la revisión');
  await call('wh_append_writing', { id: chapter.id, content: 'Y la abrió.' });
  assert((await one(chapter.id)).revision !== first.revision && (await one(projectId)).revision !== mine.find(row => row.kind === 'project')!.revision, 'escribir cambia el capítulo y el libro');
  out.push('las cosas salen por fecha, se buscan por alias y su revisión solo cambia con el contenido');

  const view = await familyPreview('writing', chapter.id);
  assert(view?.blocks[0].as === 'text' && String(view.blocks[0].text).includes('Abre la compuerta'), JSON.stringify(view));
  const person = (await familyMaterial('character', marta.id, 'character/json'))!.json as Record<string, unknown>;
  assert(person.name === 'Marta Ríos' && person.role === 'Ingeniera' && person.appearance === 'Botas de agua en agosto' && (person.fields as Record<string, string>).Teme && (person.quotes as unknown[]).length === 2 && (person.appears_in as Array<{ title: string }>)[0].title === 'La esclusa', JSON.stringify(person));
  assert((await familyMaterial('writing', chapter.id, 'text/plain'))!.text!.endsWith('Y la abrió.') && (await familyMaterial('writing', chapter.id, 'document/epub'))!.base64!.startsWith('UEsD') && await familyMaterial('character', marta.id, 'image/png') === null, 'formatos');
  out.push('un personaje sale con su papel, su aspecto, sus frases y los capítulos donde aparece');

  const canvas = document.createElement('canvas'); canvas.width = 80; canvas.height = 120; canvas.getContext('2d')!.fillRect(0, 0, 40, 60);
  const dataUrl = canvas.toDataURL('image/png');
  await call('wh_receive_image', { entryId: marta.id, dataUrl, name: 'Retrato' });
  const undoPortrait = audit;
  assert((await db.codexEntries.get(marta.id))!.avatar?.startsWith('data:image/jpeg') && await db.inspirationImages.where('linkedEntryIds').equals(marta.id).count() === 1, 'retrato');
  assert((await one(marta.id)).formats?.includes('image/png') && (await familyPreview('character', marta.id))!.blocks[0].as === 'image', 'el retrato se ve');
  assert((await runBridgeTool('__undo', { entry: undoPortrait })).ok && !(await db.codexEntries.get(marta.id))!.avatar, 'deshacer el retrato');
  await call('wh_receive_image', { entryId: dique.id, dataUrl, portrait: false });
  assert(!(await db.codexEntries.get(dique.id))!.avatar, 'enlazar sin retrato');
  const copy = await call<{ id: string }>('wh_receive_card', { projectId, card: { ...person, dataUrl: undefined }, dataUrl });
  const row = (await db.codexEntries.get(copy.id))!;
  assert(row.type === 'character' && row.fields.role === 'Ingeniera' && row.fields.Teme && row.avatar && row.content.includes('Diseñó el dique'), JSON.stringify(row.fields));
  const place = await call<{ id: string; kind: string }>('wh_receive_card', { projectId, card: { name: 'Cabo Vilán', lat: 43.1, lon: -9.2 } });
  assert(place.kind === 'place' && (await db.codexEntries.get(place.id))!.fields.Coordenadas === '43.1, -9.2', 'lugar');
  const imported = await call<{ chapters: Array<{ title: string }> }>('wh_receive_document', { projectId, name: 'dos.md', dataBase64: btoa('# Uno\n\nTexto uno.\n\n# Dos\n\nTexto dos.') });
  assert(imported.chapters.map(item => item.title).join() === 'Uno,Dos', JSON.stringify(imported));
  assert((await runBridgeTool('__undo', { entry: audit })).ok && await db.writings.where('projectId').equals(projectId).count() === 1, 'deshacer la importación');
  out.push('retratos, fichas y documentos de otras apps entran y se deshacen');
  return out;
}
