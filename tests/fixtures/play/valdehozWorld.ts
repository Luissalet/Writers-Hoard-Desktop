// A small novel written for the tests: a village on its last night before the
// reservoir covers it. Three short chapters, seven cards, two rules. What a
// project of the app would hold, and what the game is prepared from.
export const VALDEHOZ = {
  title: 'La última noche de Valdehoz',
  about: 'Noviembre de 1958. El valle de La Hoz va a quedar bajo un pantano. Queda una noche, una maestra que cuenta pupitres y una vieja que no quiere irse.',
  genres: ['Novela histórica', 'Misterio'],
  chapters: [
    {
      title: 'El recuento',
      text: `Quedaban once pupitres. Nieves los había contado el lunes, el martes y esa misma mañana, y las tres veces le habían salido once, como si contarlos sirviera de algo. El inventario de la Confederación pedía «mobiliario escolar, unidades», y al lado una raya donde cabía un número de dos cifras y poco más.

—¿La estufa también va? —preguntó Tina desde la ventana.

—La estufa es del ayuntamiento.

—Pues el ayuntamiento ya no está.

Era verdad. Se lo habían llevado en septiembre, en un camión, los legajos en cajas de naranjas y el retrato atado encima con una cuerda de tender. Del pueblo se iban marchando las cosas por orden de importancia: primero los papeles, después los muertos con apellido, luego las vacas. La gente iba la última porque la gente andaba sola.

Nieves escribió once. Debajo, en «observaciones», apuntó que a dos les faltaba la tapa del tintero, y se quedó mirando la frase. El sábado a las ocho de la mañana cerrarían las compuertas y en cuatro o cinco días el agua estaría en la primera fila.

—Tina, baja de ahí.

—Hay luz en el molino.

—En el molino no hay nadie desde la riada.

—Ya —dijo la niña—. Pues hay luz.

Nieves fue a la ventana. Abajo, donde el río hacía el codo, no se veía más que la mancha del tejado y los chopos pelados. Esperó un poco, por no quitarle la razón a la niña demasiado deprisa.

—Sería el reflejo.

—¿De qué? —preguntó Tina, y se bajó.`,
    },
    {
      title: 'Los muertos con apellido',
      text: `La Confederación pagaba cuarenta duros por sepultura trasladada, y don Anselmo llevaba la cuenta en el mismo cuaderno donde apuntaba las misas. Habían salido veintitrés. Los de la Guerra no figuraban, y nadie preguntó por ellos.

—Falta el suyo, Práxedes —dijo el cura.

Práxedes Olmo estaba sentada en la piedra de su hijo con las manos metidas en las mangas. Llevaba allí desde antes de que llegaran los hombres con las palas.

—A mi Damián no lo mueve nadie.

—Es que se va a quedar debajo del agua, mujer.

—Mejor. Así no le pisan.

El cabo Ruiz, que había subido a fumar, tiró el cigarro y lo aplastó con mucho cuidado, girando la bota hasta que no quedó nada.

—¿De qué murió su hijo, señora?

—De frío.

—En agosto —dijo el cabo.

Don Anselmo cerró el cuaderno. Era un hombre grande que se movía como si todo lo que había a su alrededor fuera de cristal, y tardó en encontrar el bolsillo.

—El libro de defunciones se ha traspapelado con la mudanza —dijo—. Ya aparecerá.

Nadie lo había preguntado. Nieves, que había ido a buscar a Tina, vio que el cabo lo apuntaba.`,
    },
    {
      title: 'La cota',
      text: `Eladio Rincón pintaba la raya con una brocha de encalar y un bote de minio. La raya iba de casa en casa a la misma altura, que en la plaza era la de las ventanas y en la calle de abajo la del alero. Donde había parra, pintaba la parra.

—¿Hasta ahí? —preguntó Nieves.

—Hasta ahí el primer año.

Trabajaba con chaqueta. Se había quitado el reloj para no mancharlo y lo tenía colgado de un clavo, en la pared de lo que había sido el estanco. A Nieves le gustaba verle trabajar porque no hablaba mientras lo hacía, y le molestaba que le gustara.

—¿El sábado a las ocho, entonces?

Eladio mojó la brocha. La escurrió contra el borde, primero un lado y después el otro.

—A las ocho pasa el último camión por la pista de la presa —dijo—. Usted no espere al último.

—No me ha contestado.

—No —dijo él, y siguió pintando.

El minio olía a hierro. Un perro cruzó la plaza, se paró delante de la raya, la olió y siguió su camino por el mismo sitio por donde habría ido si no estuviera.`,
    },
  ],
  people: [
    { name: 'Nieves Cobo', role: 'Maestra de Valdehoz', summary: 'Treinta y cuatro años. Lleva siete en el pueblo y es la única que ha hecho el inventario como se pedía. Terca, ordenada, incapaz de dejar una cuenta sin cerrar.', look: 'Abrigo marrón con el forro descosido, tinta en el índice derecho, el pelo recogido con un lápiz.', temper: 'Observadora. Pregunta una sola vez y luego espera. Miente mal y lo sabe.', voice: 'Frases cortas, de maestra; corrige las palabras de los demás sin darse cuenta.' },
    { name: 'Práxedes Olmo', role: 'Viuda, la última casa habitada', summary: 'Setenta y un años. Se niega a dejar su casa. Dice que su hijo Damián murió en agosto del 53. No deja que nadie abra la sepultura.', look: 'Pequeña, de luto, con las manos siempre metidas en las mangas y unas botas de hombre.', temper: 'Seca, rápida, con un humor que corta. Prefiere pasar por loca a dar explicaciones.', voice: 'Contesta con refranes que se inventa. Llama de usted hasta al perro.', secret: 'Su hijo está vivo.' },
    { name: 'Don Anselmo', role: 'Párroco', summary: 'Sesenta y tres años. Firmó el entierro de Damián. Ha escondido el libro de defunciones en el campanario.', look: 'Un hombre grande que se mueve como si todo a su alrededor fuera de cristal; sotana verdosa de vieja.', temper: 'Bueno y cobarde. Habla de más cuando tiene miedo.', voice: 'Empieza las frases por «bueno» y las deja a medias.', secret: 'Enterró una caja llena de piedras.' },
    { name: 'Cabo Ruiz', role: 'Cabo de la Guardia Civil', summary: 'Cincuenta años. Dirige el desalojo. Su hermano Julián murió en el incendio de la caseta de la bomba en 1953 y no cree que fuera un accidente.', look: 'Flaco, afeitado dos veces al día, apaga los cigarros girando la bota hasta que no queda nada.', temper: 'Paciente. Educado con todo el mundo y más con quien sospecha.', voice: 'Pregunta cosas que ya sabe. Nunca levanta la voz. «Señora», «maestra», «padre».' },
    { name: 'Eladio Rincón', role: 'Topógrafo de la Confederación', summary: 'Cuarenta y un años. Pinta la línea a la que llegará el agua. Sabe más de lo que dice sobre el cierre.', look: 'Chaqueta incluso para pintar, minio en los puños, sin reloj cuando trabaja.', temper: 'Callado, correcto. Le pesa su trabajo y no se queja.', voice: 'Contesta a otra cosa cuando no puede contestar. Habla en cifras.', secret: 'Lleva en el bolsillo la orden que adelanta el cierre.' },
    { name: 'Tina', role: 'Alumna, diez años', summary: 'La más lista de la escuela. Ve lo que los demás no miran. Vive con su abuelo, que ya duerme en el camión.', look: 'Botas de su hermano, un lazo azul que pierde todos los días.', temper: 'Curiosa, práctica, guarda los secretos por el gusto de tenerlos.', voice: 'Replica con lógica. Nunca dice «no sé», dice «eso no me lo han dicho».' },
    { name: 'Damián Olmo', role: 'Hijo de Práxedes', summary: 'Veintinueve años. Enterrado en agosto de 1953, dice la piedra. Quemó la caseta de la bomba para parar la obra; murió un peón.', look: 'Muy blanco, la barba cortada a tijera, se tapa los ojos con la mano aunque la luz sea poca.', temper: 'Ha perdido la costumbre de hablar. Sin rencor. Cansado de no estar.', voice: 'Baja la voz al final de las frases. Pide permiso para todo.', secret: 'Está vivo y vive en el molino.' },
  ],
  places: [
    { name: 'La escuela', summary: 'Una sola aula con once pupitres, la estufa y el mapa que nadie ha querido.' },
    { name: 'El molino', summary: 'En el codo del río, cerrado desde la riada. La rueda está atrancada y la puerta de abajo la tapa la maleza.' },
    { name: 'La iglesia', summary: 'Vacía desde octubre: se llevaron los bancos y el retablo. Queda la campana porque pesa demasiado.' },
    { name: 'La caseta de la presa', summary: 'Una habitación con teléfono y dos volantes de hierro, a media hora de pista del pueblo.' },
  ],
  things: [
    { name: 'El libro de defunciones', summary: 'El registro de la parroquia de 1931 a 1958. En agosto de 1953 hay una partida escrita con otra tinta.' },
  ],
  rules: [
    { title: 'El cierre no se para', condition: 'Cuando la Confederación da la orden de cerrar las compuertas', effect: 'se cierran a su hora', cost: 'cuesta el puesto a quien se retrase', limit: 'nadie del pueblo tiene autoridad ni llave para impedirlo', exceptions: [] as string[] },
    { title: 'El río en noviembre', condition: 'Quien entra en el río en noviembre', effect: 'pierde las fuerzas en pocos minutos', cost: '', limit: 'no se cruza a nado ni a pie', exceptions: ['En barca y con luz'] },
  ],
  relations: [
    { a: 'Práxedes Olmo', b: 'Damián Olmo', kind: 'family', label: 'madre e hijo', notes: 'Lo esconde desde hace cinco años.', state: 'secret' },
    { a: 'Práxedes Olmo', b: 'Don Anselmo', kind: 'other', label: 'le debe un silencio', notes: 'El cura firmó el entierro.', state: 'secret' },
    { a: 'Nieves Cobo', b: 'Eladio Rincón', kind: 'acquaintance', label: 'se gustan y no lo dicen', notes: '', state: 'current' },
    { a: 'Nieves Cobo', b: 'Tina', kind: 'mentor', label: 'maestra y alumna', notes: '', state: 'current' },
    { a: 'Cabo Ruiz', b: 'Damián Olmo', kind: 'enemy', label: 'busca a quien mató a su hermano', notes: 'No sabe que está vivo.', state: 'secret' },
  ],
  events: [
    { title: 'Arde la caseta de la bomba', date: '9 de agosto de 1953', description: 'Muere Julián Ruiz, peón y hermano del cabo.', after: 0 },
    { title: 'Entierro de Damián Olmo', date: '14 de agosto de 1953', description: 'Práxedes no deja que nadie vele el cuerpo.', after: 0 },
    { title: 'Se llevan el ayuntamiento', date: 'septiembre de 1958', description: 'Los legajos salen en cajas de naranjas.', after: 0 },
    { title: 'El agua llega a la escuela', date: '19 de noviembre de 1958', description: 'Nieves lo ve desde la carretera nueva. Tina va con ella.', after: 4 },
    { title: 'Práxedes no sale en ninguna lista', date: 'diciembre de 1958', description: 'En el recuento de los trasladados falta una persona y nadie pregunta.', after: 4 },
  ],
};
