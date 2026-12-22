// What a model would answer when that world is prepared to be played. Used by
// the tests and by the stand-in model, so that both walk the same story.
export const PREMISES = {
  premises: [
    { title: 'Falta una en la lista', hero: 'Nieves Cobo', moment: 'La cota', situation: 'Son las diez de la noche del viernes y Tina no ha vuelto. Su abuelo duerme ya en el camión y cree que está con la maestra. Nieves está sola en la escuela, con el inventario cerrado y un lazo azul encima del pupitre de la ventana.', stake: 'Que el valle se cierre con una niña dentro.', start: '22:00', end: '06:00', deadline: 'se cierran las compuertas', tone: 'contenido, nocturno' },
    { title: 'Con otra tinta', hero: 'Don Anselmo', moment: 'Los muertos con apellido', situation: 'El cabo ha pedido ver el libro de defunciones antes de la misa de las siete. Don Anselmo lo tiene en el campanario, envuelto en un mantel, y ha perdido el valor para quemarlo y también para no quemarlo.', stake: 'Una firma de hace cinco años y la mujer a la que se la debe.', start: '21:00', end: '07:00', deadline: 'el cabo abre la iglesia', tone: 'cobarde, irónico' },
    { title: 'El minio no se quita', hero: 'Eladio Rincón', moment: 'inicio', situation: 'Eladio ha recibido por el teléfono de la presa una hora distinta de la que ha dicho a todo el pueblo. Le quedan tres casas por pintar, y en una de ellas hay una vieja que no piensa salir.', stake: 'Haber mentido por orden de otro.', start: '20:00', end: '06:00', deadline: 'se cierran las compuertas', tone: 'seco' },
  ],
};

export const CAST = {
  hero: { who: 'La maestra de Valdehoz. Siete años en el pueblo, treinta y cuatro de edad, y una incapacidad casi física para dejar una cuenta sin cerrar.', wants: 'Encontrar a Tina y sacarla del valle antes de que se vaya el camión.', traits: [
    { text: 'se fija en lo que falta', mod: 2 }, { text: 'la gente del pueblo le tiene respeto', mod: 1 }, { text: 'conoce los caminos de día, no de noche', mod: -1 }, { text: 'miente mal', mod: -1 },
  ] },
  facts: [
    { id: 'f1', text: 'Damián Olmo no murió en 1953: lleva cinco años escondido en el molino.', secret: true, question: 'Quién enciende la luz del molino', keys: ['Damián vivo', 'escondido en el molino'], from: 'Damián Olmo' },
    { id: 'f2', text: 'En la sepultura de Damián hay una caja con piedras, y don Anselmo la enterró sabiéndolo.', secret: true, question: 'Por qué Práxedes no deja abrir la tumba de su hijo', keys: ['piedras', 'caja vacía'], from: 'Don Anselmo' },
    { id: 'f3', text: 'Las compuertas se cierran a las seis y no a las ocho: Eladio lleva la orden en el bolsillo.', secret: true, question: 'A qué hora cierran de verdad', keys: ['a las seis', 'adelantado'], from: 'Eladio Rincón' },
    { id: 'f4', text: 'Damián quemó la caseta de la bomba y en el incendio murió Julián, el hermano del cabo Ruiz.', secret: true, question: 'Qué busca el cabo en el pueblo', keys: ['Julián', 'incendio'], from: 'Cabo Ruiz' },
    { id: 'f5', text: 'Tina baja al molino cada noche con la cena que le da Práxedes.', secret: true, question: 'Dónde está Tina', keys: ['cena', 'cada noche'], from: null },
    { id: 'f6', text: 'El puente de abajo está cortado desde el jueves: del valle solo se sale por la pista de la presa.', secret: false, question: 'Por dónde se sale', keys: [], from: null },
    { id: 'f7', text: 'El último camión sale de la plaza a las cinco y media.', secret: false, question: 'Cuándo sale el camión', keys: [], from: null },
  ],
  people: [
    { id: 'Práxedes Olmo', name: 'Práxedes Olmo', look: 'Una vieja de luto con las manos metidas en las mangas y unas botas de hombre recién engrasadas.', who: 'La única que no ha hecho el equipaje. Esta noche ha puesto dos platos y ha tenido que esconder uno.', voice: 'Contesta con refranes que se inventa. Trata de usted hasta al perro.', wants: 'Que nadie baje al molino antes de que se vaya la Guardia Civil', fears: 'Que el cabo siga a la niña', never: 'Decir en voz alta que su hijo vive', opens: 'que se le demuestre que ya se sabe, o que Tina corre peligro', trust: 0, met: true, knows: ['f1', 'f2', 'f4', 'f5'], hides: ['f1', 'f2', 'f5'] },
    { id: 'Don Anselmo', name: 'Don Anselmo', look: 'Un cura enorme que anda como si el suelo fuera de cristal, con cal en una rodilla de la sotana.', who: 'Firmó un entierro que no era. Ha pasado la tarde subiendo y bajando del campanario sin decidirse a quemar un libro.', voice: 'Empieza por «bueno» y deja las frases a medias.', wants: 'Que el libro de defunciones desaparezca sin tener que hacerlo él', fears: 'Al cabo', never: 'Quemar un libro de la iglesia con sus manos', opens: 'que alguien le quite el peso de encima: que se lleven el libro, o que le digan que ya lo saben', trust: 1, met: true, knows: ['f2'], hides: ['f2'] },
    { id: 'Cabo Ruiz', name: 'Cabo Ruiz', look: 'Un guardia flaco, afeitado de hace una hora, que apaga el cigarro girando la bota hasta que no queda nada.', who: 'Manda el desalojo y lleva cinco años preguntando por un incendio. Hoy es la última noche en que habrá pueblo donde preguntar.', voice: 'Pregunta lo que ya sabe. No levanta la voz.', wants: 'Saber quién mató a su hermano antes de que el agua lo tape', fears: 'Irse sin haberlo sabido', never: 'Disparar por la espalda', opens: 'que le den un nombre, o que le hablen de Julián como si hubiera existido', trust: -1, met: true, knows: [], hides: [] },
    { id: 'Eladio Rincón', name: 'Eladio Rincón', look: 'Un hombre con chaqueta y los puños manchados de minio, sin reloj.', who: 'Sabe que ha dicho a todo el pueblo una hora que no es. Lleva la orden doblada en el bolsillo de dentro.', voice: 'Contesta a otra cosa cuando no puede contestar. Habla en cifras.', wants: 'Que el pueblo esté vacío a las cinco sin tener que explicar por qué', fears: 'Que alguien se quede dentro por fiarse de él', never: 'Mentir a una pregunta directa: calla', opens: 'que le pregunten la hora mirándole a la cara, o que haya alguien que no va a llegar a tiempo', trust: 1, met: true, knows: ['f3'], hides: ['f3'] },
    { id: 'Damián Olmo', name: 'Damián Olmo', look: 'Un hombre muy blanco, con la barba cortada a tijera, que se tapa los ojos aunque haya poca luz.', who: 'Enterrado hace cinco años. Vive en el piso de arriba del molino. No piensa salir: no sabe adónde.', voice: 'Baja la voz al final. Pide permiso.', wants: 'Que la niña vuelva a su casa y que su madre se vaya sin él', fears: 'La luz de los faros', never: 'Hacer daño a quien venga con la niña', opens: 'que no le tengan miedo', trust: 0, met: false, knows: ['f1', 'f2', 'f4', 'f5'], hides: ['f4'] },
    { id: 'Tina', name: 'Tina', look: 'Una niña con botas de chico y una fiambrera vacía debajo del brazo.', who: 'Ha bajado la cena, como todas las noches, y se ha quedado porque Damián le está enseñando a afilar un lápiz con navaja.', voice: 'Replica con lógica. No dice «no sé», dice «eso no me lo han dicho».', wants: 'Que Damián suba al camión', fears: 'Que se enteren por su culpa', never: 'Contar un secreto que le han confiado', opens: 'que se lo pregunte Nieves y prometa no decirlo', trust: 2, met: true, knows: ['f1', 'f5'], hides: ['f1'] },
  ],
};

export const PLACES = {
  places: [
    { id: 'p1', name: 'La escuela', look: 'Once pupitres mirando a una pizarra sin tiza. Huele a estufa apagada y a madera mojada.', details: ['el lazo azul de Tina sobre el pupitre de la ventana', 'el inventario, con una línea en blanco', 'el mapa enrollado'], exits: [{ to: 'p2', name: 'la calle de la plaza', minutes: 3, locked: null, hidden: false }] },
    { id: 'p2', name: 'La plaza', look: 'La raya roja del minio corre por las fachadas a la altura de las ventanas. Un camión con la caja cubierta y el motor frío; alguien ronca debajo de la lona.', details: ['la raya de minio, fresca en el último portal', 'el camión y su lista clavada en la portezuela'], exits: [{ to: 'p1', name: 'la escuela', minutes: 3, locked: null, hidden: false }, { to: 'p3', name: 'la iglesia', minutes: 2, locked: null, hidden: false }, { to: 'p5', name: 'la calle de abajo, hacia la casa de Práxedes', minutes: 5, locked: null, hidden: false }, { to: 'p8', name: 'la pista de la presa', minutes: 35, locked: null, hidden: false }] },
    { id: 'p3', name: 'La iglesia', look: 'Una nave sin bancos ni retablo, con el suelo más claro donde estuvieron. Los pasos suenan dos veces.', details: ['pisadas de cal que van y vienen de la puerta de la torre', 'una mesa con el cuaderno de las misas'], exits: [{ to: 'p2', name: 'la plaza', minutes: 2, locked: null, hidden: false }, { to: 'p4', name: 'la escalera del campanario', minutes: 2, locked: 'la cerradura está en la madera podrida del marco: cede con una palanca y mucho ruido', hidden: false }, { to: 'p6', name: 'la tapia del cementerio', minutes: 4, locked: null, hidden: false }] },
    { id: 'p4', name: 'El campanario', look: 'Un cuarto de tablas con la campana en medio y cuatro huecos sin cristal. Aquí arriba el viento trae el ruido del río.', details: ['un bulto envuelto en un mantel', 'el hueco que da al codo del río'], exits: [{ to: 'p3', name: 'la escalera', minutes: 2, locked: null, hidden: false }] },
    { id: 'p5', name: 'La casa de Práxedes', look: 'Una cocina con lumbre, la única del pueblo. Huele a sopa de ajo. No hay una sola caja hecha.', details: ['dos sillas separadas de la mesa', 'la puerta de atrás, con barro reciente'], exits: [{ to: 'p2', name: 'la plaza', minutes: 5, locked: null, hidden: false }, { to: 'p7', name: 'la trocha del río, por la puerta de atrás', minutes: 15, locked: null, hidden: true }] },
    { id: 'p6', name: 'El cementerio', look: 'Veintitrés hoyos abiertos y una piedra en pie. La tierra removida se traga las botas.', details: ['la piedra de Damián Olmo, 1929-1953', 'una pala olvidada'], exits: [{ to: 'p3', name: 'la iglesia', minutes: 4, locked: null, hidden: false }, { to: 'p7', name: 'el camino viejo del molino', minutes: 20, locked: null, hidden: false }] },
    { id: 'p7', name: 'El molino', look: 'La rueda atrancada, la maleza hasta la puerta de abajo. El río se oye por debajo del suelo.', details: ['una raya de luz entre dos tablas del piso de arriba', 'la barca de fondo plano, boca abajo'], exits: [{ to: 'p5', name: 'la trocha, hacia las casas', minutes: 15, locked: null, hidden: false }, { to: 'p6', name: 'el camino viejo', minutes: 20, locked: null, hidden: false }] },
    { id: 'p8', name: 'La caseta de la presa', look: 'Una bombilla, dos volantes de hierro, un teléfono sin dial. El muro zumba.', details: ['la pizarra con los turnos', 'el reloj de pared'], exits: [{ to: 'p2', name: 'la pista del pueblo', minutes: 35, locked: null, hidden: false }] },
  ],
  things: [
    { id: 'o1', name: 'el farol de carburo', look: 'Abollado, con agua para unas horas.', use: 'Da luz; de noche se ve desde lejos.', at: 'hero', hidden: false, fixed: false, opens: null },
    { id: 'o2', name: 'la llave de la torre', look: 'Larga, atada a un trozo de estola.', use: 'Abre la escalera del campanario.', at: 'Don Anselmo', hidden: false, fixed: false, opens: 'p3>p4' },
    { id: 'o3', name: 'el libro de defunciones', look: 'Un registro de tapas negras envuelto en un mantel de altar.', use: 'Demuestra qué se apuntó en agosto de 1953.', at: 'p4', hidden: true, fixed: false, opens: null },
    { id: 'o4', name: 'la orden de la Confederación', look: 'Un oficio doblado en cuatro.', use: 'Dice la hora verdadera del cierre.', at: 'Eladio Rincón', hidden: true, fixed: false, opens: null },
    { id: 'o5', name: 'la escopeta de Práxedes', look: 'De dos cañones, colgada sobre la lumbre.', use: 'Asusta. Está descargada.', at: 'p5', hidden: false, fixed: false, opens: null },
    { id: 'o6', name: 'la barca', look: 'De fondo plano, con un remo.', use: 'Cruza el río si hay luz.', at: 'p7', hidden: false, fixed: true, opens: null },
    { id: 'o7', name: 'el lazo azul de Tina', look: 'Planchado a mano.', use: 'Quien lo vea sabrá de quién es.', at: 'hero', hidden: false, fixed: false, opens: null },
    { id: 'o8', name: 'la campana', look: 'Pesa demasiado para llevársela.', use: 'Se oye en todo el valle.', at: 'p4', hidden: false, fixed: true, opens: null },
  ],
  start: 'p1',
};

export const PLANS = {
  people: [
    { id: 'c1', at: 'p5', steps: [
      { at: '23:30', where: 'p2', does: 'Práxedes cruza la plaza con una cazuela tapada y se vuelve al ver al cabo.', secret: false, sign: null, needs: [], then: ['tick m2 1'] },
      { at: '01:30', where: 'p6', does: 'Práxedes arranca a mano las flores de la sepultura de su hijo.', secret: true, sign: null, needs: [], then: [] },
      { at: '03:30', where: 'p7', does: 'Práxedes baja al molino con un abrigo de hombre.', secret: true, sign: null, needs: [], then: [] },
    ] },
    { id: 'c2', at: 'p3', steps: [
      { at: '00:15', where: 'p4', does: 'Don Anselmo sube al campanario, enciende tres cerillas y las apaga.', secret: true, sign: 'En la torre se enciende una luz pequeña, tres veces.', needs: ['has c2 o2'], then: [] },
      { at: '02:00', where: 'p5', does: 'Don Anselmo llama a la puerta de Práxedes y no le abren.', secret: false, sign: null, needs: [], then: [] },
      { at: '04:30', where: 'p4', does: 'Don Anselmo toca la campana para avisar del camión.', secret: false, sign: 'Suena la campana de la iglesia, sin orden, como si la tocara alguien que nunca lo ha hecho.', needs: [], then: [] },
    ] },
    { id: 'c3', at: 'p2', steps: [
      { at: '22:45', where: 'p1', does: 'El cabo entra en la escuela y pregunta por la niña que falta en la lista.', secret: false, sign: null, needs: [], then: ['tick m2 1'] },
      { at: '00:45', where: 'p5', does: 'El cabo registra la cocina de Práxedes y se queda mirando las dos sillas.', secret: false, sign: null, needs: [], then: ['tick m2 1'] },
      { at: '02:30', where: 'p6', does: 'El cabo se pone a cavar en la única sepultura que queda.', secret: false, sign: 'Desde el cementerio llega un ruido de pala.', needs: [], then: ['learn c3 f2', 'tick m2 1'] },
      { at: '04:15', where: 'p7', does: 'El cabo baja al molino con el fusil al hombro y la linterna apagada.', secret: true, sign: null, needs: ['knows c3 f2'], then: ['flag cabo-en-el-molino'] },
    ] },
    { id: 'c4', at: 'p2', steps: [
      { at: '23:15', where: 'p8', does: 'Eladio llama por teléfono desde la presa y cuelga sin haber dicho casi nada.', secret: false, sign: null, needs: [], then: [] },
      { at: '02:15', where: 'p1', does: 'Eladio busca a la maestra en la escuela para decirle una hora.', secret: false, sign: 'Un hombre llama a la maestra por su nombre, dos veces, en la calle vacía.', needs: [], then: [] },
      { at: '05:15', where: 'p2', does: 'Eladio pone en marcha el camión.', secret: false, sign: 'Arranca un motor en la plaza.', needs: [], then: [] },
    ] },
    { id: 'c5', at: 'p7', steps: [
      { at: '01:00', where: 'p7', does: 'Damián apaga la luz del molino y vuelve a encenderla.', secret: false, sign: 'Abajo, en el codo del río, se apaga una luz y vuelve a encenderse.', needs: [], then: [] },
      { at: '05:00', where: 'p7', does: 'Damián da la vuelta a la barca.', secret: false, sign: null, needs: [], then: [] },
    ] },
    { id: 'c6', at: 'p7', steps: [
      { at: '03:00', where: 'p5', does: 'Tina sube por la trocha y entra en casa de Práxedes sin llamar.', secret: false, sign: null, needs: ['not full m1'], then: [] },
    ] },
  ],
};

export const WEB = {
  clues: [
    { fact: 'f1', at: 'p4', how: 'mirar hacia el río desde el hueco de la torre', shows: 'En el molino se ve una raya de luz amarilla; alguien pasa por delante, y es más alto que una niña.', weight: 2 },
    { fact: 'f1', at: 'p5', how: 'fijarse en lo que hay en la mesa o contar los platos', shows: 'Hay dos platos en el barreño, todavía calientes, y Práxedes vive sola.', weight: 1 },
    { fact: 'f1', at: 'c6', how: 'preguntarle a Tina quién le ha afilado el lápiz', shows: 'Un lápiz afilado a navaja, con cortes largos de zurdo. Tina escribe con la derecha.', weight: 2 },
    { fact: 'f2', at: 'o3', how: 'abrir el libro por agosto de 1953', shows: 'La partida de Damián Olmo está escrita con otra tinta y le falta la firma del médico.', weight: 2 },
    { fact: 'f2', at: 'p6', how: 'mirar de cerca la tierra de la sepultura de Damián o cavar', shows: 'La tierra no se ha hundido en cinco años. La pala da en una caja, y dentro algo rueda.', weight: 3 },
    { fact: 'f2', at: 'c2', how: 'preguntarle por el libro que se ha traspapelado', shows: 'Don Anselmo se limpia la cal de la rodilla antes de que nadie la haya mencionado.', weight: 1 },
    { fact: 'f3', at: 'p8', how: 'leer la pizarra de los turnos', shows: 'En la pizarra, junto a «cierre», el ocho está borrado con la manga. Debajo se lee un seis.', weight: 3 },
    { fact: 'f3', at: 'o4', how: 'leer el papel que lleva Eladio', shows: 'El oficio lleva fecha de ayer y una hora escrita a máquina: las 6.00.', weight: 3 },
    { fact: 'f3', at: 'p2', how: 'mirar la lista clavada en el camión', shows: 'La hora de salida del último camión está corregida a mano: ponía siete y media y ahora pone cinco y media.', weight: 1 },
    { fact: 'f4', at: 'c3', how: 'preguntarle por su hermano o por el incendio', shows: 'El cabo dice «Julián» y tarda en guardarse el mechero.', weight: 2 },
    { fact: 'f4', at: 'p7', how: 'mirar las manos o los brazos del hombre del molino', shows: 'Tiene el antebrazo izquierdo quemado, una quemadura vieja y lisa.', weight: 2 },
    { fact: 'f5', at: 'p5', how: 'mirar la puerta de atrás o el barro', shows: 'En el barro de la puerta trasera hay huellas de botas pequeñas que van hacia el río y no vuelven.', weight: 3 },
    { fact: 'f5', at: 'p1', how: 'mirar por la ventana desde el pupitre de Tina', shows: 'Desde el sitio de Tina, y solo desde ahí, se ve el tejado del molino entre dos chopos.', weight: 1 },
  ],
  threats: [
    { name: 'El río sube y corta los caminos del molino', size: 4, every: 100, signs: ['Empieza a llover, menudo.', 'El río suena más grave que antes.', 'El agua pasa por encima de las primeras piedras de la trocha.'], full: 'El río se come la trocha y el camino viejo: al molino ya no se llega a pie.', then: ['close p5 p7', 'close p6 p7'] },
    { name: 'El cabo ata cabos', size: 5, every: 0, signs: ['El cabo apunta algo en su libreta.', 'El cabo ha dejado de hacer preguntas.', 'El cabo mira hacia el río.', 'El cabo ha mandado al otro guardia a dormir.'], full: 'El cabo sabe que en el molino hay alguien y va para allá.', then: ['move c3 p7', 'flag cabo-en-el-molino'] },
  ],
  endings: [
    { title: 'Doce en la lista', kind: 'good', when: ['at hero p2', 'at c6 p2', 'knows hero f5'], sense: 'Tina está en el camión y Nieves ha cerrado la cuenta. Lo que ha visto en el molino se lo calla.' },
    { title: 'Con luz y en barca', kind: 'good', when: ['knows hero f1', 'at hero p7', 'trust c5 1', 'time 4:30', 'alive c5'], sense: 'Nieves alumbra mientras Damián cruza el río. Nadie en el camión sabrá por qué ha llegado tarde y mojada.' },
    { title: 'El último camión', kind: 'mixed', when: ['at hero p2', 'time 5:30'], sense: 'El camión se va con Nieves dentro y sin saber del todo qué deja abajo.' },
    { title: 'Agosto', kind: 'mixed', when: ['flag cabo-en-el-molino', 'knows hero f4', 'at hero p7'], sense: 'El cabo tiene delante al hombre que mató a su hermano, y a una niña y a una maestra mirando.' },
    { title: 'La primera fila', kind: 'bad', when: ['time 6:00'], sense: 'Se cierran las compuertas y Nieves sigue en el valle.' },
  ],
  laws: ['El teléfono del pueblo está cortado desde octubre: desde aquí no se puede llamar a nadie.', 'Los muertos no vuelven ni avisan: en este valle no hay nada sobrenatural.'],
};
