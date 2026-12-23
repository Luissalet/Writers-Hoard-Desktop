import { b, n, PROJECT_ID, s, type BridgeTool } from '@/services/aiBridge/schema';

const worldId = s('Generated world ID.');
const modelId = s('Saved relief model ID.');
const pick = (values: string[], description?: string) => ({ type: 'string', enum: values, ...(description ? { description } : {}) });

export const RELIEF_TOOLS: BridgeTool[] = [
  {
    name: 'wh_list_relief_models', writes: false,
    description: 'List the printed relief models planned for a generated world.\nWith state: the last solid made of each one, and whether the map has changed since.',
    schema: { type: 'object', additionalProperties: false, required: ['worldId'], properties: { worldId, projectId: PROJECT_ID, state: b('Ask the family Hub what has been made of each one.') } },
  },
  {
    name: 'wh_save_relief_model', writes: true,
    description: 'Plan or change a printed relief model of a piece of a generated world. Undoable.\nIt makes nothing yet: wh_make_relief_model does.',
    schema: {
      type: 'object', additionalProperties: false, required: ['worldId'],
      properties: {
        worldId, modelId, projectId: PROJECT_ID,
        title: { type: 'string', minLength: 1, maxLength: 120 },
        crop: { type: 'object', required: ['shape'], description: 'Piece of the map. Default: the land of the largest town.',
          properties: {
            shape: pick(['rect', 'circle', 'hexes', 'island'], 'island follows the coast; hexes fit together.'), place: s('Name of a town to centre on, instead of x and y.'),
            x: n('Centre, in world cells.'), y: n('Centre, in world cells.'), widthKm: n('Width in km; of one hexagon for hexes.'), heightKm: n('Height in km, for rect.'), marginKm: n('Sea kept round an island, in km.'),
            hexes: { type: 'array', maxItems: 19, items: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'integer' } }, description: 'Honeycomb places [q, r]; [0, 0] is the centre.' },
          } },
        options: { type: 'object', additionalProperties: false, description: 'Replaces the given ones; null returns to the default.', properties: {
          size_mm: n('Longest side, 40 to 1200. Default 180.'), relief_mm: n('Height of the highest mountain. Default: from the size and the land.'),
          forests: b('Show woods.'), rivers: b('Show rivers.'), river_detail: n('0 to 1: how many small rivers.'), roads: b('Show roads.'), borders: b('Show borders between realms.'), places: pick(['auto', 'all', 'towns', 'cities', 'none']), names: pick(['raised', 'engraved', 'none']),
          compass: b('Compass rose.'), sea_lines: b('Contour lines in the sea.'), scale_bar: b('Scale bar on the base.'), base: pick(['plinth', 'frame', 'none']), title: s('Written on the base. Default: the world’s name.'), subtitle: s('Second line on the base.'),
          trail: pick(['cord', 'pins', 'both', 'none']), color: pick(['color', 'mono']), theme: pick(['natural', 'antique', 'winter', 'desert', 'stone']), max_colors: n('Filaments, 2 to 16.'),
          tiles: pick(['auto', 'one']), joint: pick(['keys', 'pins', 'none']), expand: b('Hexagons: joints on the free sides too, to add more later.'), nozzle_mm: n('Nozzle width, 0.15 to 1.'),
        } },
        story: { anyOf: [{ type: 'object', required: ['chapter', 'fog'], additionalProperties: false, properties: { chapter: { anyOf: [{ type: 'integer', minimum: 0 }, { type: 'null' }], description: 'Journeys up to this chapter; null for all.' }, fog: b('Clouds over what the reader does not know yet.') } }, { type: 'null' }] },
      },
    },
  },
  {
    name: 'wh_make_relief_model', writes: false,
    description: 'Make the solid of a saved relief model, or make it again after the map changed.\nIt goes through the family Hub and returns at once; ask wh_list_relief_models with state for progress.',
    schema: { type: 'object', additionalProperties: false, required: ['worldId', 'modelId'], properties: { worldId, modelId, projectId: PROJECT_ID } },
  },
  {
    name: 'wh_remove_relief_model', writes: true,
    description: 'Remove a planned relief model from its world. What was already made of it stays. Undoable.',
    schema: { type: 'object', additionalProperties: false, required: ['worldId', 'modelId'], properties: { worldId, modelId, projectId: PROJECT_ID } },
  },
];
