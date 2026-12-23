// Actors, a director and a narrator that always say the same: a scene to
// rehearse without a model. Each one answers from what is in its own call, so
// a call that carried somebody else's file would show.
import type { Ask } from '@/engines/writings/rehearsal/engine';
import type { CodexEntry, Project, Writing } from '@/types';

export const SCENE_PROJECT = 'rehearsal-check';
const NOW = 1_790_000_000_000;

const p = (rows: string[]) => rows.map((row) => row === '***' ? '<hr>' : `<p>${row}</p>`).join('');
const FIRST = [
  'Marta contó los recibos dos veces antes de apagar la calculadora.', '—Son tres —dijo—. No dos.', 'Su madre firmó el papel sobre la mesa de la cocina sin leerlo.', '—¿Y Julio? —preguntó Marta.',
  '—Pues qué va a pasar con Julio, hija, que andará con los ascensores esos, que no para el hombre —dijo su madre.', 'Marta guardó el papel en el cajón de los cubiertos.', '—Eso no lo toques —dijo Marta—. Es de la finca.', 'Llamó el del banco a las cinco. Marta apuntó la cifra en el sobre de la luz.', '—Cuatro mil. De señal —dijo Marta al teléfono—. Ya.',
];
const SECOND = [
  'El lunes Julio arregló el montacargas del mercado y se quedó a desayunar.', '—Yo es que a mí me lo explicó el de Orense, que de eso sabe un rato, aunque luego no te creas que lo monta bien —dijo Julio.', 'Teo le puso otro café sin preguntar.', '—¿Y Ana? —dijo Teo.',
  '—Ana bien, bien, con lo suyo, que ya sabes tú cómo se pone en cuanto llega el frío —dijo Julio.', '—¿Y el jueves te quedas? —dijo Teo.', '—El jueves está muy lejos, Teo, que hoy es lunes y ya veremos —dijo Julio.', 'Tenía la maleta detrás de la barra.', '***',
  'Marta entró en la cocina sin encender la luz. Julio estaba sentado a oscuras, con el abrigo puesto.', '—¿Has cenado? —preguntó Marta.', 'Había una maleta junto a la silla. Julio empujó la maleta con el pie hasta dejarla debajo de la mesa. Marta pensó en los cuatro mil euros y no dijo nada.',
];

const card = (id: string, title: string, fields: Record<string, string>, content: string, more: Partial<CodexEntry> = {}): CodexEntry => ({
  id, projectId: SCENE_PROJECT, type: 'character', title, fields, content: `<p>${content}</p>`, tags: [], relations: [], createdAt: NOW, updatedAt: NOW, ...more,
} as CodexEntry);

export const sceneCards = (): CodexEntry[] => [
  card('marta', 'Marta', { Edad: '41', Oficio: 'Contable de una conservera', Género: 'mujer', Secreto: 'Ha cobrado cuatro mil euros de señal por la casa', Arco: 'Acaba sola y con la casa vacía' }, 'Lleva las cuentas de la familia desde los diecinueve años. Apaga las luces de los cuartos vacíos. No sabe que su hermano duerme en el coche.',
    { voice: { description: 'Frases cortas, casi todas sin verbo. No pregunta dos veces.', at: NOW }, relations: [{ targetId: 'julio', targetTitle: 'Julio', type: 'family', description: 'Su hermano pequeño, el de Ana. Le ha pagado dos multas y un taller' }] }),
  card('julio', 'Julio', { Edad: '36', Oficio: 'Técnico de ascensores', Género: 'hombre' }, 'Arregla lo de todo el mundo y deja lo suyo a medias. Ana lo ha echado de casa y duerme en el coche desde el domingo.',
    { voice: { description: 'Se va por las ramas y vuelve por donde no era.', at: NOW }, relations: [{ targetId: 'marta', targetTitle: 'Marta', type: 'family', description: 'Su hermana mayor. Le debe dinero y los dos lo saben' }],
      traits: { changes: [{ id: 't1', part: 'look', trait: 'Barba', value: 'de tres días', writingId: 'wr-2', createdAt: NOW }, { id: 't2', part: 'role', trait: 'Oficio', value: 'en el paro', writingId: 'wr-2', paragraph: 90, createdAt: NOW }] } }),
  card('teo', 'Teo', { Edad: '62', Oficio: 'Lleva el bar del mercado' }, 'Vecino de los padres de toda la vida. Tiene llave de la casa.', {}),
];
export const sceneChapters = (): Writing[] => [
  { id: 'wr-1', projectId: SCENE_PROJECT, title: 'Los recibos', chapter: 1, content: p(FIRST), status: 'draft', tags: [], wordCount: 120, createdAt: NOW, updatedAt: NOW } as unknown as Writing,
  { id: 'wr-2', projectId: SCENE_PROJECT, title: 'La maleta', chapter: 2, content: p(SECOND), status: 'draft', tags: [], wordCount: 140, createdAt: NOW, updatedAt: NOW } as unknown as Writing,
];
export const sceneProject = (): Project => ({ id: SCENE_PROJECT, title: 'La casa de Baiona', description: '', type: 'standalone', enabledEngines: ['writings', 'codex'], createdAt: NOW, updatedAt: NOW } as unknown as Project);

type Turn = [noticed: string, kept: string, move: string, urge: number, does: string, says: string];
const PLAYED: Record<string, Turn[]> = {
  Marta: [
    ['el abrigo puesto dentro de casa', 'esa maleta no es de fin de semana', 'tantear', 7, 'Cuelga el bolso en el tirador de la puerta.', 'Son las once.'],
    ['dice «lo mismo» y no mira la maleta', 'no ha llamado antes, y siempre llama', 'apretar', 6, 'Saca un sobre del cajón de los cubiertos.', 'Mañana viene el notario.'],
    ['el pie sigue encima de la maleta', 'como no firme hoy hay que devolver la señal', 'meter prisa', 8, 'Pone el bolígrafo encima del sobre.', 'Aquí. Y en la otra hoja.'],
    ['ha doblado el sobre', 'los cuatro mil están en la cuenta de la conservera', 'despistar', 6, 'nada', 'La abuela no firmaba nada en domingo.'],
    ['no ha preguntado cuánto', 'si pregunta por la señal, le digo que es del banco', 'ganar tiempo', 5, 'Cierra el grifo, que goteaba.', 'Gotea desde agosto.'],
    ['ha dicho «el sofá»', 'una noche son diez', 'echar', 7, 'Abre la puerta del patio.', 'El sofá es de Teo. Se lo lleva el jueves.'],
    ['se ha puesto a pelar una naranja', 'está haciendo tiempo', 'pinchar', 6, 'Le quita el cuchillo de la mano.', '¿Y Ana qué dice?'],
    ['ha tardado en contestar', 'Ana no sabe nada, o lo sabe todo', 'apretar', 8, 'nada', 'Llámala.'],
  ],
  Julio: [
    ['que no ha encendido la luz', 'como me pregunte por Ana me levanto y me voy', 'dar un rodeo', 6, 'Empuja la maleta con el talón.', 'Hay tortilla, creo, de ayer o de antes de ayer, que eso con el frío que hace aquí dura lo que quieras.'],
    ['la palabra «notario»', 'a ver cómo le digo que me quedo', 'despistar', 7, 'Se levanta a mirar la nevera.', 'Pues mañana, mañana lo mismo hay niebla y no sube nadie, que la curva de la gasolinera está para matarse.'],
    ['el bolígrafo es del banco', 'cuatro mil euros le han dado ya, seguro', 'tantear', 6, 'Dobla el sobre por la mitad.', 'Este boli no lo tenías tú antes.'],
    ['ha nombrado a la abuela', 'cuando mete a la abuela es que esconde algo', 'pinchar', 6, 'Busca una naranja en el frutero.', 'La abuela no sabía firmar, Marta, que ponía una cruz y luego la repasaba.'],
    ['el grifo', 'con una junta de sesenta céntimos lo dejo como nuevo', 'ofrecer', 7, 'Abre el armario de debajo del fregadero.', 'Eso es la junta. Yo te lo miro esta noche, si total, me quedo en el sofá y mañana'],
    ['la puerta del patio abierta', 'hace un frío que pela y lo hace adrede', 'ablandar', 5, 'Se abrocha el abrigo.', 'Oye, ¿tú te acuerdas del perro aquel que se comía las persianas?'],
    ['ha dicho su nombre como quien dice una factura', 'desde el domingo no me coge el teléfono', 'cambiar de tema', 4, 'Deja la naranja a medio pelar.', 'nada'],
    ['me está mirando las manos', 'no la llamo ni loco', 'negarse', 7, 'Mete el móvil en el bolsillo de la maleta.', 'Está sin batería.'],
  ],
  Teo: [['la luz apagada', 'algo se cuece', 'curiosear', 5, 'Deja las llaves en el frutero.', '¿Se os ha ido la luz a vosotros también?'], ['la maleta', 'este no se va hoy', 'quitar hierro', 4, 'Se sienta.', 'Con leche no, que luego no duermo.']],
};
const TIRED: Turn = ['su cara', 'que no me entiende', 'explicar', 6, 'Suspira y baja la mirada.', 'Necesito que entiendas que me siento solo.'];

const reply = ([noticed, kept, move, urge, does, says]: Turn) => `NOTO: ${noticed}\nME GUARDO: ${kept}\nBUSCO: ${move}\nGANAS: ${urge}\nSE VE: ${does}\nSE OYE: ${says}`;
const WAYS: Turn[] = [
  ['que sigue de pie', 'si se sienta, se queda', 'cortar', 7, 'Mete la maleta en el pasillo.', 'Aquí no.'], ['el abrigo', 'huele a coche', 'tantear', 6, 'Le toca la manga.', 'Está húmedo.'], ['que no pregunta', 'ya lo sabe', 'provocar', 8, 'Enciende la luz del techo.', '¿Cuánto debes esta vez?'],
  ['el reloj de la pared', 'lleva parado desde marzo', 'despistar', 5, 'nada', 'Ese reloj miente veinte minutos.'], ['la nevera vacía', 'no ha venido a comer', 'pinchar', 6, 'Saca dos platos del armario.', 'En esta casa se avisa.'],
];

export interface PretendActors { ask: Ask; calls: Array<{ kind: string; who?: string; text: string }>; /** How long each answer takes, in milliseconds. */ delay: number; /** Turn after which the director cuts. */ cutAt: number; /** Says something nobody says until it is sent back. */ tired?: string }

export function pretendActors(options: Partial<Pick<PretendActors, 'delay' | 'cutAt' | 'tired'>> = {}): PretendActors {
  const made: PretendActors = { calls: [], delay: options.delay ?? 0, cutAt: options.cutAt ?? 12, tired: options.tired, ask: async () => '' };
  let ways = 0, told = false;
  made.ask = async (messages, { kind, signal }) => {
    const system = messages[0].content, last = messages.at(-1)!.content, who = kind === 'actor' ? /^Eres ([^.]+)\./.exec(system)?.[1] : undefined;
    made.calls.push({ kind, who, text: messages.map(({ content }) => content).join('\n') });
    if (made.delay) await new Promise<void>((done, fail) => { const timer = setTimeout(done, made.delay); signal?.addEventListener('abort', () => { clearTimeout(timer); fail(new DOMException('stopped', 'AbortError')); }, { once: true }); });
    if (signal?.aborted) throw new DOMException('stopped', 'AbortError');
    if (who) {
      if (/Ya has probado así/.test(last)) return reply(WAYS[ways++ % WAYS.length]);
      const own = messages.filter(({ role }) => role === 'assistant').length, list = PLAYED[who] ?? PLAYED.Teo, again = last.startsWith('[Otra vez');
      if (made.tired === who && again) told = true;
      if (made.tired === who && !told) return reply(TIRED);
      return reply(list[(again ? own - 1 : own) % list.length]);
    }
    if (system.startsWith('Lees para una editorial')) return JSON.stringify({ flojos: [{ turno: 3, porque: 'contesta demasiado bien' }, { turno: 5, porque: 'el sobre ya estaba en la mesa' }, { turno: 90, porque: 'no existe' }] });
    if (kind === 'director') {
      const turns = [...last.matchAll(/^\d+\. /gm)].length;
      return JSON.stringify({ tension: Math.min(9, 2 + Math.floor(turns / 2)), sala: { Marta: 'junto al fregadero, con el sobre', Julio: 'sentado, con el pie en la maleta' }, vueltas: false, cartas: {}, corta: turns >= made.cutAt, ultimo: turns, motivo: turns >= made.cutAt ? 'Nadie ha firmado y el móvil está dentro de la maleta' : '' });
    }
    if (system.startsWith('Preparas una escena')) return JSON.stringify({
      lugar: 'La cocina de la casa de sus padres, de noche, con la luz apagada', cosas: ['mesa', 'maleta', 'frutero', 'cajón de los cubiertos', 'grifo', 'nevera', 'sobre de la luz', 'puerta del patio', 'silla', 'naranjas'],
      personajes: { Marta: { esta: true, donde: 'en la puerta, con el bolso', visto: 'Entras sin encender la luz. Julio está sentado a oscuras, con el abrigo puesto. Le preguntas si ha cenado. Hay una maleta junto a la silla y él la mete debajo de la mesa con el pie. Piensas en los cuatro mil euros y no dices nada.' }, Julio: { esta: true, donde: 'sentado, con el abrigo puesto', visto: 'Estás sentado a oscuras. Entra Marta y no enciende la luz. Te pregunta si has cenado. Empujas la maleta con el pie hasta dejarla debajo de la mesa.' }, Teo: { esta: false, donde: '', visto: '' } },
    });
    if (system.startsWith('Ayudas a un novelista')) return JSON.stringify({
      Marta: [{ quiere: 'Que firme la venta esta noche', calla: 'Que ya ha cobrado la señal' }, { quiere: 'Que se vaya antes de que baje la niebla', calla: 'Que ha cambiado la cerradura' }, { quiere: 'Que le devuelva el anillo de la abuela', calla: 'Que lo ha tasado' }],
      Julio: [{ quiere: 'Quedarse a dormir sin decir por qué', calla: 'Que Ana lo ha echado' }, { quiere: 'Que le preste el coche', calla: 'Que el suyo está embargado' }, { quiere: 'Llevarse la escopeta del desván', calla: 'Para qué la quiere' }], Teo: [{ quiere: 'Cobrar el sofá', calla: 'Que lo ha vendido él' }],
    });
    if (system.startsWith('Buscas la voz')) return JSON.stringify({ voces: [{ nombre: 'De barra', como: 'Medias frases. Contesta con otra pregunta y nunca dice que no.', frases: ['¿Con leche o cómo?', 'Tú verás.', 'Eso el jueves.', 'Ahí lo tienes.', '¿Y el otro?', 'Poco, poco.'] }, { nombre: 'De refrán', como: 'Todo le recuerda a algo que pasó en el mercado.', frases: ['Como el año del pulpo.', 'Eso ya lo vi yo.', 'Dos cajas y gracias.', 'Que pague el que manda.', 'El hielo no espera.', 'Lunes flojo.'] }] });
    if (last.startsWith('[Rehaz')) return 'Julio cerró la nevera con la rodilla y volvió a la silla.';
    const close = /Pegado a quien/.test(last), narrated = /Más narración/.test(last);
    return close ? 'El bolso pesaba lo mismo que por la mañana. Marta lo colgó en el tirador y buscó con la mano el borde de la mesa. [1]\n\n—Son las once. [1]\n\nLa maleta tenía una rueda rota. Julio la empujó con el talón. [2]\n\n—Hay tortilla, creo, de ayer o de antes de ayer. [2]\n\nEl sobre estaba donde siempre, debajo de los cucharones. Marta puso el bolígrafo encima. [3, 5]\n\n—Aquí. Y en la otra hoja. [5]'
      : narrated ? 'Marta colgó el bolso en el tirador. Eran las once y Julio seguía con el abrigo puesto, hablando de una tortilla que nadie había visto. [1, 2]\n\n—Mañana viene el notario —dijo Marta. [3]\n\nÉl se levantó a mirar la nevera. Habló de la niebla, de la curva de la gasolinera. Marta puso el bolígrafo encima del sobre y esperó. [4, 5]\n\n—Este boli no lo tenías tú antes —dijo Julio. [6]'
        : '—Son las once. [1]\n\nMarta colgó el bolso en el tirador de la puerta. [1]\n\n—Hay tortilla, creo, de ayer o de antes de ayer —dijo Julio—. Eso con el frío que hace aquí dura lo que quieras. [2]\n\n—Mañana viene el notario. [3]\n\nJulio se levantó a mirar la nevera. [4]\n\n—Lo mismo hay niebla y no sube nadie. [4]\n\nMarta puso el bolígrafo encima del sobre. [5]\n\n—Aquí. Y en la otra hoja. [5]\n\n—Este boli no lo tenías tú antes. [6]';
  };
  return made;
}
