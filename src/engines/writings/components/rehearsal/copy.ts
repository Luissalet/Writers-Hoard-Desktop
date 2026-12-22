import { faultGroup } from '@/engines/writings/rehearsal/reader';
import type { Lang, Manner } from '@/engines/writings/rehearsal/types';

const es = {
  title: 'Ensayo', back: 'Volver al capítulo', open: 'Ensayar la escena', from: 'Ensayar desde aquí', others: 'Ensayos de este capítulo', again: 'Otro ensayo', none: 'Todavía no hay ninguno', turns: (n: number) => n === 1 ? '1 turno' : `${n} turnos`,
  remove: 'Descartar el ensayo', removed: 'Ensayo descartado', undo: 'Deshacer', close: 'Cerrar', cancel: 'Cancelar', done: 'Hecho', edit: 'Editar', rename: 'Cambiar el nombre', gone: 'Este ensayo ya no existe', loading: 'Abriendo',
  // Setting it up.
  opening: 'Arranque', openingEmpty: 'El capítulo está vacío. Escribe cómo empieza la escena.', earlier: 'Un párrafo antes', later: 'Un párrafo después', cast: 'Quién está', add: 'Añadir a alguien', noCards: 'Los personajes salen de sus fichas, y no hay ninguna.',
  wants: 'Quiere', hides: 'Calla', wantsHint: 'Que le devuelva las llaves', hidesHint: 'Que ya ha firmado', place: 'Dónde', placeHint: 'La cocina, de noche', things: 'A mano', thingsHint: 'llaves, frutero, una carta', teller: 'Lo cuenta', nobody: 'Nadie en concreto', length: 'Turnos',
  person: { first: 'en primera persona', third: 'en tercera persona' }, tense: { past: 'en pasado', present: 'en presente' }, start: 'Empezar', suggest: 'Proponer', suggesting: 'Buscando qué quiere cada uno', later2: 'No ha llegado',
  // Playing.
  go: 'Seguir', pause: 'Pausa', one: 'Un turno', reading: 'Leyendo el arranque', thinking: (names: string) => `${names} ${/ y |,/.test(names) ? 'piensan' : 'piensa'}`, sentBack: (name: string, why: string) => `Devuelta a ${name}: ${why}`, directing: 'El director mira', waiting: (n: number) => n === 1 ? 'Entra al acabar este turno' : `${n} cosas entran al acabar este turno`,
  modes: { event: 'Pasa algo', turn: 'Dice', note: 'Al oído', goal: 'Quiere otra cosa', enter: 'Entra', exit: 'Sale' }, hints: { event: 'Suena el telefonillo', turn: '¿Has cenado? (abre la nevera)', note: 'Se te nota que mientes', goal: 'Que se quede a dormir', enter: 'Entra sin llamar, con una bolsa', exit: 'Sale al rellano a fumar' }, everybody: 'Lo notan todos', only: (name: string) => `Solo ${name}`, send: 'Meterlo',
  floor: 'Que hable ahora', out: 'Fuera', whisper: (name: string) => `en voz baja, a ${name}`, toEar: (name: string) => `Al oído de ${name}`, nowWants: (name: string) => `${name} quiere ahora`, nowHides: 'y calla', enters: (name: string) => `${name} entra.`, leaves: (name: string) => `${name} sale.`, silent: 'No dice nada.',
  cut: 'Corte', goOn: 'Seguir la escena', tell: 'Contarla', cutHere: 'Cortar aquí', keepAfter: 'Lo que sigue queda fuera de la escena',
  // One turn.
  redo: 'Otra vez', notLike: 'No lo diría así', lies: 'Está mintiendo', truth: 'La verdad', truthHint: 'Ya ha vendido el coche', honest: 'No miente', ways: 'Otras maneras', backHere: 'Volver aquí', leaveOut: 'Dejar fuera', putBack: 'Volver a meter', listen: 'Oír', how: '¿Cómo, entonces?', howHint: 'Más seco. No le explicaría nada', say: 'Que lo repita', of: (n: number, total: number) => `${n} de ${total}`, previous: 'La manera anterior', next: 'La manera siguiente', mended: 'Corregida', yours: 'Tuya', original: 'Como estaba',
  noticed: 'Se fija en', kept: 'Se guarda', aim: 'Busca', unsaid: 'Iba a decir', card: 'Esta vez', returned: 'Devueltas', asked: 'Le pediste', lieMark: 'Miente', inside: 'Por dentro', speechField: 'Lo que dice', deedField: 'Lo que hace', save: 'Guardar',
  // Takes.
  scene: 'Escena', takes: 'Tomas', since: (n: number, name: string) => `Se separa de ${name} en el turno ${n}`, same: (pct: number, name: string) => `${pct} % distinta de ${name}`, drop: 'Descartar la toma', dropped: (name: string) => `${name}, descartada`, figures: 'Medidas', tension: 'Tensión', banned: 'Palabras que no quieres', bannedHint: 'separadas por comas', cutAt: 'cortada',
  measures: { blind: 'Se sabe quién habla', leaks: 'Saben de más', repeated: 'Se repite', silent: 'Turnos callados', cuts: 'Se interrumpen', answered: 'Contestan a lo que les preguntan', returned: 'Réplicas devueltas', few: 'Hacen falta más réplicas' },
  // Somebody's file.
  file: 'Ficha', self: 'Quién es', speech: 'Cómo habla', samples: 'Lo ha dicho en el libro', exchange: 'Una conversación suya', noSamples: 'Todavía no ha hablado en el libro.', findVoice: 'Buscarle una voz', voicesFound: 'Voces', useVoice: 'Esta', memory: 'Lo que ha vivido', memoryAdd: 'Algo que sabe', regards: 'Los demás, para esta persona', heldBack: 'Lo que no sabe de su ficha', saw: 'Lo que ha visto del arranque', remove2: 'Quitar', told: (name: string) => `se lo dijo ${name}`, saidIt: 'lo dijo', at: 'Dónde está',
  // The pages.
  telling: 'Contando la escena', manners: { spoken: 'Dialogada', told: 'Narrada', close: 'De cerca' } as Record<Manner, string>, near: (pct: number) => `${pct} % como tú`, toChapter: 'Llevar al capítulo', tellAgain: 'Contarla otra vez', backToScene: 'Volver al ensayo', words: (n: number) => `${n} palabras`, mendThis: 'Rehacer', sent: 'La escena está en el capítulo, por decidir', faultsTitle: 'Para mirar', reread: 'Repasar la escena', rereading: 'Leyendo la escena',
  // Voices.
  aloud: 'En voz alta', silence: 'Sin voz', voicesClosed: 'Boltagon no está abierto', openBoltagon: 'Abrir Boltagon', openingBoltagon: 'Abriendo',
  // Trouble.
  trouble: { 'no-route': 'No hay modelo de texto. Se elige en Ajustes, IA.', remote: (name: string) => `${name} está fuera de casa: lo que lea saldrá de este ordenador`, unavailable: 'El modelo no contesta', failed: 'No ha salido', leak: 'Se ha parado una llamada: llevaba algo que ese personaje no sabe', nobody: 'No queda nadie en la sala' },
  allow: 'Usarlo esta vez', retry: 'Reintentar', chapterGone: 'Ese capítulo ya no existe', chapterMoved: 'El capítulo ha cambiado mientras tanto. Inténtalo otra vez.', and: 'y',
};
type Copy = typeof es;

const en: Copy = {
  title: 'Rehearsal', back: 'Back to the chapter', open: 'Rehearse the scene', from: 'Rehearse from here', others: 'Rehearsals of this chapter', again: 'Another rehearsal', none: 'There are none yet', turns: (n) => n === 1 ? '1 turn' : `${n} turns`,
  remove: 'Discard the rehearsal', removed: 'Rehearsal discarded', undo: 'Undo', close: 'Close', cancel: 'Cancel', done: 'Done', edit: 'Edit', rename: 'Rename', gone: 'This rehearsal is no longer here', loading: 'Opening',
  opening: 'Opening', openingEmpty: 'The chapter is empty. Write how the scene starts.', earlier: 'One paragraph earlier', later: 'One paragraph later', cast: 'Who is there', add: 'Add somebody', noCards: 'Characters come from their cards, and there are none.',
  wants: 'Wants', hides: 'Hides', wantsHint: 'The keys back', hidesHint: 'That it is already signed', place: 'Where', placeHint: 'The kitchen, at night', things: 'Within reach', thingsHint: 'keys, fruit bowl, a letter', teller: 'Told by', nobody: 'Nobody in particular', length: 'Turns',
  person: { first: 'in the first person', third: 'in the third person' }, tense: { past: 'in the past', present: 'in the present' }, start: 'Start', suggest: 'Suggest', suggesting: 'Working out what each one wants', later2: 'Not here yet',
  go: 'Go on', pause: 'Pause', one: 'One turn', reading: 'Reading the opening', thinking: (names) => `${names} ${/ and |,/.test(names) ? 'are' : 'is'} thinking`, sentBack: (name, why) => `Sent back to ${name}: ${why}`, directing: 'The director is looking', waiting: (n) => n === 1 ? 'It comes in when this turn ends' : `${n} things come in when this turn ends`,
  modes: { event: 'Something happens', turn: 'Says', note: 'In their ear', goal: 'Wants something else', enter: 'Comes in', exit: 'Leaves' }, hints: { event: 'The buzzer goes', turn: 'Have you eaten? (opens the fridge)', note: 'It shows that you are lying', goal: 'That they stay the night', enter: 'Comes in without knocking, with a bag', exit: 'Goes out to the landing to smoke' }, everybody: 'Everybody notices', only: (name) => `Only ${name}`, send: 'Throw it in',
  floor: 'Speak now', out: 'Out', whisper: (name) => `under their breath, to ${name}`, toEar: (name) => `In ${name}'s ear`, nowWants: (name) => `${name} now wants`, nowHides: 'and hides', enters: (name) => `${name} comes in.`, leaves: (name) => `${name} leaves.`, silent: 'Says nothing.',
  cut: 'Cut', goOn: 'Go on with the scene', tell: 'Tell it', cutHere: 'Cut here', keepAfter: 'What follows stays out of the scene',
  redo: 'Again', notLike: 'Would not say it like that', lies: 'Is lying', truth: 'The truth', truthHint: 'The car is already sold', honest: 'Is not lying', ways: 'Other ways', backHere: 'Back to here', leaveOut: 'Leave out', putBack: 'Put back', listen: 'Listen', how: 'How, then?', howHint: 'Drier. No explaining', say: 'Say it again', of: (n, total) => `${n} of ${total}`, previous: 'The previous way', next: 'The next way', mended: 'Mended', yours: 'Yours', original: 'As it was',
  noticed: 'Notices', kept: 'Keeps back', aim: 'Aims to', unsaid: 'Was going to say', card: 'This time', returned: 'Sent back', asked: 'You asked', lieMark: 'Lying', inside: 'Inside', speechField: 'What they say', deedField: 'What they do', save: 'Save',
  scene: 'Scene', takes: 'Takes', since: (n, name) => `Parts from ${name} at turn ${n}`, same: (pct, name) => `${pct}% different from ${name}`, drop: 'Discard the take', dropped: (name) => `${name} discarded`, figures: 'Figures', tension: 'Tension', banned: 'Words you do not want', bannedHint: 'separated by commas', cutAt: 'cut',
  measures: { blind: 'You can tell who speaks', leaks: 'Know too much', repeated: 'Repeats', silent: 'Silent turns', cuts: 'Cut each other off', answered: 'Answer what they are asked', returned: 'Lines sent back', few: 'More lines are needed' },
  file: 'File', self: 'Who they are', speech: 'How they speak', samples: 'Said in the book', exchange: 'A conversation of theirs', noSamples: 'Has not spoken in the book yet.', findVoice: 'Find a voice', voicesFound: 'Voices', useVoice: 'This one', memory: 'What they have lived', memoryAdd: 'Something they know', regards: 'The others, to them', heldBack: 'What they do not know of their card', saw: 'What they saw of the opening', remove2: 'Take out', told: (name) => `${name} told them`, saidIt: 'they said it', at: 'Where they are',
  telling: 'Telling the scene', manners: { spoken: 'Dialogue', told: 'Narrated', close: 'Close up' }, near: (pct) => `${pct}% like you`, toChapter: 'Take to the chapter', tellAgain: 'Tell it again', backToScene: 'Back to the rehearsal', words: (n) => `${n} words`, mendThis: 'Redo', sent: 'The scene is in the chapter, for you to decide', faultsTitle: 'To look at', reread: 'Go over the scene', rereading: 'Reading the scene',
  aloud: 'Out loud', silence: 'No voice', voicesClosed: 'Boltagon is not open', openBoltagon: 'Open Boltagon', openingBoltagon: 'Opening',
  trouble: { 'no-route': 'There is no text model. Choose one in Settings, AI.', remote: (name) => `${name} is outside your home: what it reads will leave this computer`, unavailable: 'The model does not answer', failed: 'It did not work', leak: 'A call was stopped: it carried something that character does not know', nobody: 'There is nobody left in the room' },
  allow: 'Use it this time', retry: 'Try again', chapterGone: 'That chapter is no longer there', chapterMoved: 'The chapter changed meanwhile. Try again.', and: 'and',
};

export const REHEARSAL_COPY: Record<Lang, Copy> = { es, en };
export type RehearsalCopy = Copy;

export const listed = (names: readonly string[], and: string): string => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${and} ${names.at(-1)}`;
/** Why a line came back, in few words. */
export const whyBack = (faults: readonly string[], lang: Lang): string => { const name = faults.length ? faultGroup(faults[0]).name[lang] : ''; return name.charAt(0).toLowerCase() + name.slice(1); };
