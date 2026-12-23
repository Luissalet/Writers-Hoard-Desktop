// A short chapter with four characters, written for these checks. In the third
// scene Gaspar says where the key is, and he was never in that kitchen.
import type { VoiceCharacter } from '@/engines/writings/voice/dialogue';

export const readingCards = [
  { id: 'remedios', title: 'Remedios Vidal', fields: { Edad: '78', Sexo: 'Mujer', 'Ocupación': 'Tabernera', Personalidad: 'Cariñosa por dentro, gruñona por fuera' }, content: '<p>Abuela de Teo.</p>' },
  { id: 'teo', title: 'Teo', fields: { Edad: 'nueve años', Sexo: 'Hombre', Personalidad: 'Travieso y curioso' }, content: '' },
  { id: 'irene', title: 'Irene Salas', fields: { Edad: '33', Sexo: 'Mujer', 'Ocupación': 'Inspectora', Personalidad: 'Firme, seca, directa' }, content: '' },
  { id: 'gaspar', title: 'Gaspar Luna', fields: { Edad: '61', Sexo: 'Hombre', 'Ocupación': 'Alcalde', Personalidad: 'Frío, solemne y calculador' }, content: '' },
];

export const readingCharacters: VoiceCharacter[] = [
  { id: 'remedios', name: 'Remedios Vidal', aliases: [], gender: 'feminine', epithets: ['tabernera'] },
  { id: 'teo', name: 'Teo', aliases: [], gender: 'masculine' },
  { id: 'irene', name: 'Irene Salas', aliases: [], gender: 'feminine', epithets: ['inspectora'] },
  { id: 'gaspar', name: 'Gaspar Luna', aliases: [], gender: 'masculine', epithets: ['alcalde'] },
];

const paragraphs = [
  'Remedios amasaba de espaldas a la puerta cuando Teo metió la mano en la lata de harina.',
  '—¡Abuela, aquí hay una llave! —gritó Teo.',
  '—Baja la voz, criatura —susurró Remedios—. Esa llave abre la barca de tu abuelo, y nadie más puede saberlo.',
  '—¿Ni mamá?',
  '—Ni tu madre.',
  'Remedios envolvió la llave en un pañuelo y la escondió dentro del reloj de pared.',
  '«Tengo que acordarme del reloj», pensó Teo.',
  'Teo se fue a la cama sin cenar.',
  '<hr>',
  'A la mañana siguiente llegó Irene con el abrigo empapado. Remedios le sirvió un café.',
  '—¿Cuándo vio la barca de su marido por última vez? —preguntó la inspectora.',
  '—El martes. Estaba amarrada, como siempre.',
  '—¿Y la llave?',
  'Remedios miró hacia la pared y tardó en contestar.',
  '—La perdí hace años —dijo Remedios.',
  '—Señora Vidal, alguien ha robado esa barca. No me mienta —dijo Irene con frialdad.',
  '—No le miento, inspectora.',
  '<hr>',
  'Gaspar recibió a Irene en su despacho del ayuntamiento, de pie, con las cortinas echadas.',
  '—Siéntese, por favor —dijo Gaspar—. ¿Ha hablado con Remedios?',
  '—Esta mañana. Dice que perdió la llave hace años.',
  '—Miente. Esa vieja la guarda en el reloj de pared, envuelta en un pañuelo —sentenció Gaspar.',
  'Irene levantó la vista del cuaderno.',
  '—¿Cómo sabe usted eso?',
  '—Este pueblo es pequeño, inspectora. —Gaspar se sirvió un coñac—. Aquí las paredes hablan.',
  '<em>No le he dicho nada de un pañuelo.</em>',
  'Irene cerró el cuaderno y salió sin despedirse.',
];

export const readingHtml = paragraphs.map((p) => (p === '<hr>' ? p : `<p>${p}</p>`)).join('');
