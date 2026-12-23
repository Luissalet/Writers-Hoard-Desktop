const count = (n: number, one: string, many: string) => n === 1 ? `1 ${one}` : `${n} ${many}`;

export const ORDER_COPY = {
  es: {
    ask: 'Pedir un cambio', one: 'Petición', panel: 'Peticiones al margen', see: 'Ver en el texto', what: 'Qué quieres que cambie', no: 'Qué falla y cómo lo quieres', usual: ['Sigue desde aquí', 'Más corto', 'Más tensión', 'Quita lo que sobra'], before: 'Pedidos',
    now: 'Pedir', tonight: 'Esta noche', later: 'Dejar apuntado', cancel: 'Cancelar', whole: 'Todo el capítulo', scope: 'Dónde',
    paragraphs: (n: number) => count(n, 'párrafo', 'párrafos'), words: (n: number) => count(n, 'palabra', 'palabras'),
    working: 'Escribiendo', stop: 'Parar', atNight: 'Se hará esta noche', unsent: 'Esta noche, si para entonces responde Faustus', waits: 'Lo hará el primer agente que mire el margen', retry: 'Repetir', doNow: 'Pedirlo ya', drop: 'Quitar', notThis: 'Así no', done: 'Vale', lost: 'El pasaje ya no está como estaba',
  },
  en: {
    ask: 'Ask for a change', one: 'Order', panel: 'Orders at the margin', see: 'See in the text', what: 'What should change', no: 'What is wrong and how you want it', usual: ['Go on from here', 'Shorter', 'More tension', 'Cut what is not needed'], before: 'Asked before',
    now: 'Ask', tonight: 'Tonight', later: 'Leave it noted', cancel: 'Cancel', whole: 'The whole chapter', scope: 'Where',
    paragraphs: (n: number) => count(n, 'paragraph', 'paragraphs'), words: (n: number) => count(n, 'word', 'words'),
    working: 'Writing', stop: 'Stop', atNight: 'It will be done tonight', unsent: 'Tonight, if Faustus answers by then', waits: 'The first agent that reads the margin will do it', retry: 'Try again', doNow: 'Ask now', drop: 'Remove', notThis: 'Not like this', done: 'All right', lost: 'The passage is not as it was',
  },
} as const;
