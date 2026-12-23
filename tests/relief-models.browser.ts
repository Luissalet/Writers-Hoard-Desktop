// Printed relief models: planned through the bridge, handed to the family as
// a map (place/relief) and undone.
//   npm run test:relief
function assert(value: unknown, message: string): asserts value { if (!value) throw Error(message); }
const NAMES = ['wh_list_relief_models', 'wh_save_relief_model', 'wh_make_relief_model', 'wh_remove_relief_model'];

export async function testReliefModels(): Promise<string[]> {
  const { db } = await import('@/db');
  const { normalizeParams } = await import('@/engines/worldgen/core/types');
  const { generateWorld } = await import('@/engines/worldgen/core/pipeline');
  const { paramsKey } = await import('@/engines/worldgen/useWorldGeneration');
  const { saveSnapshot } = await import('@/engines/worldgen/snapshots');
  const { getBridgeTool } = await import('@/services/aiBridge/manifest');
  const { runBridgeTool } = await import('@/services/aiBridge/dispatch');
  const { familyThings } = await import('@/services/familyMaterials');
  const { familyMaterial } = await import('@/services/familyMaterials/material');
  const out: string[] = [];
  for (const name of NAMES) { const tool = getBridgeTool(name); assert(tool && tool.description.split('\n')[0].length <= 110, `${name} is in the catalogue with a short first line`); }

  const projectId = `relief-${crypto.randomUUID()}`, worldId = crypto.randomUUID(), now = Date.now();
  await db.projects.add({ id: projectId, title: 'Relief', mode: 'custom', type: 'standalone', color: '#888', description: '', status: 'draft', enabledEngines: ['worldgen', 'maps'], engineOrder: ['worldgen', 'maps'], createdAt: now, updatedAt: now });
  const params = normalizeParams({ seed: 'in-world-maps', width: 512 });
  await db.generatedWorlds.add({ id: worldId, projectId, title: 'Las Islas', params, createdAt: now, updatedAt: now });
  await saveSnapshot(worldId, paramsKey(params), generateWorld(params));

  type Result = Record<string, unknown> & { pending?: boolean; __audit?: Record<string, unknown> };
  const call = async (tool: string, args: Record<string, unknown> = {}): Promise<Result> => {
    for (let i = 0; i < 120; i += 1) {
      const reply = await runBridgeTool(tool, { projectId, worldId, ...args });
      assert(reply.ok, `${tool}: ${JSON.stringify(reply)}`);
      if (!(reply.result as Result).pending) return reply.result as Result;
      await new Promise(ok => setTimeout(ok, 1000));
    }
    throw Error(`${tool} stayed pending`);
  };
  const row = async (id: string) => (await familyThings({ id, kinds: ['relief'] }))[0];
  type Pack = { format: string; title: string; frame: { cols: number; rows: number; widthKm: number }; crop: { shape: string }; places: { name: string }[]; rivers: unknown[]; source: { uri: string; revision: string }; model: Record<string, unknown> };
  const packOf = async (kind: string, id: string): Promise<Pack> => { const got = await familyMaterial(kind, id, 'place/relief'); assert(got?.base64, `${kind} gives a map to model`); return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(got.base64), char => char.charCodeAt(0)))) as Pack; };
  try {
    const saved = await call('wh_save_relief_model', { title: 'Isla mayor', options: { size_mm: 160, names: 'raised', theme: 'antique' } }), modelId = saved.modelId as string;
    const listed = (await call('wh_list_relief_models')).models as { id: string; crop: { shape: string } }[];
    assert(listed.length === 1 && listed[0].id === modelId, 'A saved model is listed');
    const thing = await row(modelId);
    assert(thing?.formats?.[0] === 'place/relief' && thing.project?.title === 'Relief', 'The family sees the model and its project');
    const pack = await packOf('relief', modelId);
    assert(pack.format === 'hoard-relief-map' && pack.places.length > 0 && pack.source.uri === `hoard://writer/relief/${modelId}` && pack.source.revision === thing.revision && pack.model.theme === 'antique', `The map says where it comes from and how to make it: ${JSON.stringify({ ...pack.source, model: pack.model })}`);
    out.push(`a planned model travels as a ${pack.frame.cols}×${pack.frame.rows} map of ${pack.crop.shape} with ${pack.places.length} places and ${pack.rivers.length} rivers`);

    // A stroke far from the piece leaves the model current; one on it does not; the name in the list never does.
    const crop = { shape: 'rect', x: 256, y: 128, widthKm: 1500, heightKm: 1000 };
    await call('wh_save_relief_model', { modelId, crop });
    const before = (await row(modelId))!.revision;
    const stroke = (x: number) => JSON.stringify([{ kind: 'terrain', op: 'raise', stroke: { pts: [{ x, y: 128 }], radius: 3, strength: 0.5 } }]);
    const { editsInCrop } = await import('@/engines/worldgen/relief/store');
    const world = (await db.generatedWorlds.get(worldId))!;
    const parsed = (x: number) => JSON.parse(stroke(x)) as Parameters<typeof editsInCrop>[0];
    assert(editsInCrop(parsed(20), world, crop as never, false).length === 0 && editsInCrop(parsed(256), world, crop as never, false).length === 1, 'Only strokes on the piece count');
    await call('wh_save_relief_model', { modelId, title: 'Otro nombre' });
    assert((await row(modelId))!.revision === before, 'Renaming the model leaves it current');
    await db.generatedWorlds.update(worldId, { title: 'Las Islas Altas', updatedAt: Date.now() });
    assert((await row(modelId))!.revision !== before, 'A change of the map it shows makes it another revision');
    out.push('the revision follows the piece of map and the recipe');

    const whole = await packOf('world', worldId);
    assert(whole.source.uri === `hoard://writer/world/${worldId}` && whole.places.length > 0, 'A world gives its main land without a saved recipe');
    const { firstCrop, openReliefWorld } = await import('@/engines/worldgen/relief/source');
    const { islandBox } = await import('@/engines/worldgen/relief/crop');
    const bare = await openReliefWorld(world, { projectId }), first = firstCrop({ ...bare, world: { ...bare.world, geo: { ...bare.world.geo, settlements: [] } } });
    assert(islandBox(bare.world.data, first.x, first.y), `A world without towns still starts on land: ${JSON.stringify(first)}`);
    const removed = await call('wh_remove_relief_model', { modelId });
    assert(((await call('wh_list_relief_models')).models as unknown[]).length === 0, 'A removed model leaves the list');
    const undo = await runBridgeTool('__undo', { entry: { ...removed.__audit, tool: 'wh_remove_relief_model' } });
    assert(undo.ok && ((await call('wh_list_relief_models')).models as unknown[]).length === 1, `Undo brings it back: ${JSON.stringify(undo)}`);
    out.push('a world gives its main land, and removing a model can be undone');

    // A drawn map: sea, land and a mountain, read from the picture.
    const canvas = document.createElement('canvas'); canvas.width = 600; canvas.height = 400; const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#8fb4c8'; pen.fillRect(0, 0, 600, 400); pen.fillStyle = '#ead9b0'; pen.beginPath(); pen.ellipse(300, 200, 210, 130, 0, 0, Math.PI * 2); pen.fill();
    pen.strokeStyle = '#3a2f22'; pen.lineWidth = 3; pen.beginPath(); pen.moveTo(260, 220); pen.lineTo(290, 160); pen.lineTo(320, 220); pen.stroke();
    const mapId = crypto.randomUUID();
    await db.worldMaps.add({ id: mapId, projectId, title: 'Arlen', backgroundImage: canvas.toDataURL('image/png'), widthKm: 300, createdAt: now, updatedAt: now } as never);
    await db.mapPins.add({ id: crypto.randomUUID(), projectId, mapId, name: 'Vado', description: '', icon: 'city', position: { x: 50, y: 60 }, createdAt: now } as never);
    const drawn = await packOf('map', mapId);
    assert(drawn.places[0]?.name === 'Vado' && drawn.frame.widthKm === 300, 'A drawn map gives a proposed relief with its pins');
    const { decodeGrid } = await import('@/engines/worldgen/relief/view');
    const water = decodeGrid((drawn as unknown as { water: Parameters<typeof decodeGrid>[0] }).water), middle = water[Math.floor(drawn.frame.rows / 2) * drawn.frame.cols + Math.floor(drawn.frame.cols / 2)];
    assert(water[0] === 1 && middle === 0, 'Its sea is sea and its land is land');
    out.push('a drawn map gives a proposed relief with its pins');
  } finally {
    await db.transaction('rw', [db.projects, db.generatedWorlds, db.worldMaps, db.mapPins], async () => {
      await db.mapPins.where('projectId').equals(projectId).delete().catch(() => undefined);
      await db.worldMaps.where('projectId').equals(projectId).delete(); await db.generatedWorlds.where('projectId').equals(projectId).delete(); await db.projects.delete(projectId);
    }).catch(() => undefined);
  }
  return out;
}
