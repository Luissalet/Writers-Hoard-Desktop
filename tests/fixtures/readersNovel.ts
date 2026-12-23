// A short invented novel with its faults put there on purpose, for the readers
// who have not read the end:
//   - a promise nobody pays: the blue suitcase of room 14 (chapter 1, second scene);
//   - a turn that shows from afar: the lady of the house is not the lady of the
//     house (keys, dog, drawer and a slip of the tongue; it comes out in chapter 6);
//   - two men easy to take for each other: Marcos, the doctor, and Marcial, who mends things;
//   - a jump to 1979 without a word (chapter 4, first scene);
//   - an inventory that goes on for pages (chapter 3, first scene), with something in it that matters later.
export interface NovelChapter { title: string; scenes: string[][] }

export const readersNovel: NovelChapter[] = [
  {
    title: 'La de los muebles',
    scenes: [
      [
        'El autobús la dejó en el cruce a las cuatro y diez, y a las cuatro y cuarto ya era de noche. Nuria Salas puso la maleta de pie sobre la nieve y esperó con las manos metidas en las mangas. Le habían dicho que alguien subiría a buscarla. No le habían dicho quién.',
        'Subió una furgoneta con un solo faro.',
        '—¿La de los muebles? —preguntó el conductor sin bajarse.',
        '—La tasadora.',
        '—Eso. Marcial. Suba, que la calefacción va a ratos.',
        'Marcial tendría unos cincuenta años, bigote gris y un abrigo que olía a gasóleo. Conducía con dos dedos y hablaba mirando al retrovisor, donde no había nada. Contó que el balneario llevaba cerrado desde octubre, que las tuberías aguantaban de milagro y que la señora lo vendía todo de una vez, hasta las toallas. Contó que don Julio, el marido, había muerto en agosto. Del corazón. En dos minutos.',
        '—¿Y usted qué hace allí?',
        '—Yo, lo que se rompa.',
        'Valdehielo apareció detrás de una curva: tres plantas, cuarenta ventanas, una encendida. En la puerta esperaba una mujer con un chal sobre los hombros y un manojo de llaves. Probó una, probó otra, se rio, probó la tercera.',
        '—Treinta años en esta casa y las llaves me siguen odiando —dijo—. Adela Roca. Pase, por Dios, que se me va a morir de frío en el felpudo.',
        'Tenía la mano áspera, de lejía, y apretaba fuerte. Nuria pensó que aquella mujer fregaba sus propios suelos y le cayó bien por eso.',
        'Al fondo del vestíbulo, un perro grande y canoso levantó la cabeza, miró a Adela y volvió a bajarla con un gruñido.',
      ],
      [
        'Le dieron la habitación 14 porque era la única con el radiador vivo. Había una cama alta, un lavabo con el esmalte saltado y una ventana que daba al estanque, o a la mancha negra donde Nuria supuso que estaba el estanque.',
        'Sacó el cuaderno, el metro, las etiquetas. Llevaba once años entrando en casas ajenas a ponerles precio y tenía sus costumbres: lo primero, mirar debajo de la cama. La gente esconde ahí lo que no sabe si quiere vender.',
        'Debajo de la cama había una maleta azul.',
        'Era de cartón duro, con las esquinas de latón, y pesaba tanto que tuvo que tirar con las dos manos. Atada al asa, una etiqueta de equipaje escrita a pluma: «No abrir hasta que vuelva C.». La tinta estaba nueva. El polvo de encima, no.',
        'Nuria acercó la oreja, se sintió ridícula y la movió un poco. Dentro, algo resbaló de un lado a otro y golpeó contra el cierre. Algo suelto, del tamaño de un puño.',
        'Abajo la llamaron a cenar.',
        'Volvió a empujarla hasta la pared. En el cuaderno, en la línea de la habitación 14, escribió: una maleta. Dejó el precio en blanco y subrayó el hueco.',
      ],
    ],
  },
  {
    title: 'Cucharas',
    scenes: [
      [
        'Eran cuatro en una mesa para veinte. Adela presidía. A un lado estaba Marcial, con la misma camisa y el pelo mojado. Al otro, un hombre de unos cincuenta años, bigote gris y uñas muy limpias, que se levantó para darle la mano.',
        '—Marcos —dijo—. El médico. Subo los jueves, por si alguien se ha muerto.',
        '—Marcos firmó lo de Julio —dijo Adela—. Fue muy bueno conmigo.',
        'Marcos llenó las copas. Marcial tapó la suya con la mano y luego la destapó. Hablaron del puerto, que cerraba con la primera nevada seria, y de un tal Ochoa que tenía el casino de Vielsa y muy poca paciencia. Marcial dijo que Ochoa era un caballero. Marcos se rio por la nariz.',
        '—Díselo cuando venga a cobrarte.',
        '—A ti también te ha esperado alguna vez.',
        '—Yo pago, Marcial.',
        '—Tú firmas, Marcos.',
        'Hubo un silencio con ruido de cubiertos. Adela se puso de pie demasiado deprisa.',
        '—Las cucharas. Qué cabeza la mía.',
        'Abrió el primer cajón del aparador: servilletas. Abrió el segundo: velas, un sacacorchos, cartas de una baraja. Se quedó mirando el mueble como se mira a un camarero que no acude. Fue Marcial el que se levantó, tiró del cajón de abajo y sacó las cucharas sin mirar.',
        '—Perdone, seño… —dijo, y se le puso rojo el cuello—. Perdona, Adela. Aquí están.',
        'El perro se había echado cruzado en la puerta. Cuando Adela quiso pasar con la sopera, enseñó los dientes.',
        '—Bruno no se acostumbra a mí —dijo ella.',
        '—¿Cuántos años tiene? —preguntó Nuria.',
        '—Nueve —contestó Marcos, muy atento a su plato.',
        'Nuria tomó la sopa. Estaba buenísima. Pensó: nueve años. Pensó: treinta. Y pidió el pan.',
      ],
    ],
  },
  {
    title: 'Inventario',
    scenes: [
      [
        'Empezó por la planta baja a las ocho de la mañana.',
        'En el vestíbulo anotó un mostrador de nogal de tres metros y veinte con tapa de mármol gris, partida en la esquina derecha y pegada con una resina que había amarilleado; un casillero de cuarenta y dos huecos, con los números en latón, a falta del 9 y del 31; un reloj de pared alemán, de caja negra, parado, con la llave dentro; dos bancos corridos tapizados en cuero verde, uno de ellos rajado de punta a punta y cosido después con hilo de pescar; seis perchas de pie, todas distintas; un paragüero de cobre con cuatro paraguas y un bastón de avellano, y una alfombra de nudo, de cinco por tres, que alguien había girado para que la quemadura quedara debajo de la mesa de las revistas.',
        'En el salón de lectura había noventa y un libros, casi todos de aguas y de santos, once sillones de orejas con los brazos gastados por el mismo sitio, una mesa de billar sin tacos, dos lámparas de pie con pantallas de pergamino, un piano vertical al que le faltaban las teclas del final y una vitrina con los premios de una exposición de 1929. Nuria levantó cada tapa, abrió cada puerta y midió cada fondo. Apuntó la carcoma de las patas, el barniz de los costados, las tres manos de pintura de los zócalos. Apuntó también que en el lado izquierdo de la chimenea el papel pintado estaba más claro, en un rectángulo de sesenta por ochenta, como si allí hubiera colgado algo hasta hacía muy poco.',
        'El comedor le llevó dos horas. Contó ciento doce platos llanos, noventa hondos, cuarenta y siete tazas sin asa y una sopera de Sargadelos con la tapa cambiada. En el aparador, detrás de la mantelería, boca abajo y envuelto en una sábana, encontró un retrato de boda con marco de plata: don Julio muy joven, con el cuello almidonado, y a su lado una novia pequeña, de cejas rectas, con un lunar junto a la boca del que se notaba que el fotógrafo no había sabido qué hacer. El marco medía sesenta por ochenta. Le puso ciento veinte euros, lo pensó mejor, le puso ciento cuarenta y lo dejó donde estaba.',
        'Después vinieron las cocinas, la despensa, el cuarto de plancha y el pasillo de las bañeras, que eran catorce, de fundición, con garras de león, y que no se podrían sacar de allí sin tirar un tabique. Anotó el tabique. Anotó el peso aproximado de cada bañera y el número de hombres que haría falta para bajarlas, y el coste de esos hombres, y el del camión. Cuando levantó la cabeza eran las tres de la tarde, tenía las rodillas negras y no había oído una voz en todo el día.',
        'Cerró el cuaderno. Había valorado media casa y no le salían las cuentas de la otra media.',
      ],
      [
        'El invernadero estaba al final del jardín, pegado al muro, y era el único sitio de Valdehielo donde alguien había barrido la nieve.',
        'Dentro, un hombre viejísimo le cortaba las puntas a una camelia con unas tijeras de coser. El perro dormía encima de sus pies.',
        '—No se los pise —dijo sin volverse—, que son los únicos que me quedan.',
        '—¿Las camelias?',
        '—Los pies.',
        'Se llamaba Eusebio y llevaba en la casa desde antes que la caldera. Le enseñó las plantas una por una, como quien presenta a sus nietos: esta es una testaruda, esta se hace la muerta todos los inviernos, esta se la regalé a la señora cuando se casó. Bruno abrió un ojo, comprobó que Nuria seguía allí y lo cerró.',
        '—Bajaba todas las mañanas —dijo Eusebio—. A las siete, con el café. Nos sentábamos ahí, los tres, y no decíamos nada. Se está muy bien no diciendo nada con alguien.',
        '—¿Y ya no baja?',
        'El viejo dejó las tijeras. Tenía los dedos llenos de cortes pequeños y uno de ellos le sangraba un poco.',
        '—Desde marzo no —dijo—. Le sigo poniendo la silla.',
        'La silla era de hierro, blanca, y tenía un cojín. El cojín estaba limpio. Nuria se quedó de pie, porque sentarse le pareció una falta de educación, y estuvieron un rato así, los tres, sin decir nada.',
      ],
    ],
  },
  {
    title: 'Agua',
    scenes: [
      [
        'La niña no quería entrar en el agua.',
        'La madre la llevaba de la mano por el pasillo de las bañeras y le decía que no quemaba, que era bueno para los pulmones, que mirara a los señores, qué contentos. La niña miraba el suelo, donde las baldosas hacían un dibujo de peces. Pisaba solo los peces.',
        '—Pilar —dijo la madre—. No me hagas quedar mal.',
        'Había un chico apoyado en la puerta, con una toalla al hombro y el cuello de la camisa muy blanco. Era el hijo de los dueños. Le guiñó un ojo, se agachó, metió el brazo en la bañera hasta el codo y lo sacó con un pez de verdad, uno rojo, que le cabía justo en la palma.',
        '—Los del suelo también eran así —dijo él—. Se quedaron quietos por hacer caso a los mayores.',
        'Ella se metió en el agua por mirar el pez. Quemaba. No lo dijo. Se quedó dentro todo el tiempo que hizo falta, con los dientes apretados, para que el chico no creyera que era de las que se quejan.',
        'Aquel verano aprendió dónde se guardaba cada cosa menos lo importante. La madre fregaba, ella secaba. Cuando se fueron, en septiembre, contó las ventanas desde el autobús. Cuarenta. Se prometió que volvería y que entraría por delante.',
      ],
      [
        'La puerta de la caldera estaba cerrada y la llave la tenía Marcial. O Marcos: Nuria había visto a uno de los dos guardársela en el chaleco después de la cena, y a esas horas, con aquella luz, uno era el otro con las manos limpias.',
        'Se la pidió a Marcial, que estaba en el patio partiendo leña.',
        '—Ahí no hay nada que tasar.',
        '—Hay una caldera.',
        'Marcial clavó el hacha en el tocón. Tardó en contestar.',
        '—Pídasela al médico —dijo.',
        'Marcos se la dio sin preguntar para qué, y eso a Nuria le gustó menos que si hubiera preguntado.',
        'La sala olía a hierro y a papel quemado. En el cenicero de la caldera, entre la escoria, había cartulina a medio arder, el lomo de una agenda y una pulsera de plástico de las que ponen en los hospitales. El fuego la había retorcido, pero el nombre se leía: ROCA, ADELA. Y debajo una fecha: 11 de marzo.',
        'Nuria la envolvió en una etiqueta en blanco y se la metió en el calcetín. Cuando subió la escalera, Marcos seguía en el patio, hablando bajo con Marcial. Se callaron los dos a la vez y le sonrieron los dos con el mismo bigote.',
      ],
    ],
  },
  {
    title: 'Se cierra el puerto',
    scenes: [
      [
        'El notario llamó a mediodía. La línea iba y venía, y Nuria le contestaba a gritos desde el teléfono del vestíbulo, con un dedo en la otra oreja.',
        '—La venta es el viernes —decía el notario—. Solo falta su relación de muebles. ¿Lo tiene ya?',
        '—Casi. ¿Ha tratado mucho a la señora Roca?',
        '—La he visto dos veces. Encantadora. Es zurda, ¿se ha fijado? Mi madre también era zurda.',
        'Nuria se había fijado en que Adela servía la sopa con la derecha.',
        'Colgó y se encontró a Marcos a un metro, con el abrigo puesto y el maletín en la mano.',
        '—Va a nevar en serio —dijo él—. Yo en su lugar bajaría hoy conmigo. El inventario se puede terminar por correo.',
        '—Me quedan dos plantas.',
        '—Le quedan dos plantas de colchones. —Marcos se puso los guantes, dedo por dedo—. Nadie va a revisar los colchones, señora Salas. Ponga un número y váyase a su casa.',
        'No sonó a amenaza. Sonó a alguien que pide algo por primera vez en mucho tiempo y no sabe cómo se hace.',
        'Cuando subió a su habitación, los papeles de la mesa estaban en el mismo orden, pero mejor alineados.',
      ],
      [
        'La despertó Bruno a las tres de la mañana, rascando la puerta.',
        'Lo siguió en calcetines y con el abrigo sobre el camisón. El perro bajó la escalera sin prisa, cruzó la cocina, esperó a que le abriera y echó a andar por la nieve hacia el invernadero, volviendo la cabeza cada pocos pasos para ver si iba bien detrás.',
        'No entró. Dio la vuelta por el muro del norte, donde no llegaba la luz de la casa, y se tumbó.',
        'Allí habían plantado camelias. Seis, en dos filas, en diciembre, en un suelo que habría que haber abierto a pico. Alguien les había puesto paja alrededor, y una arpillera por encima, y piedras blancas en el borde, elegidas de una en una. La tierra estaba hundida en el centro.',
        'Nuria no tocó nada. Contó por costumbre: seis camelias, veintidós piedras, una silla blanca de hierro. Un cojín.',
        'Se sentó en la nieve, al lado del perro, hasta que dejó de sentir los pies.',
      ],
    ],
  },
  {
    title: 'La firma',
    scenes: [
      [
        'Bajó a desayunar con el retrato debajo del brazo. Estaban los tres en el comedor, y nadie había encendido la luz.',
        'Nuria fue al aparador, tiró del cajón de abajo y repartió las cucharas. Después puso el retrato contra la cafetera.',
        '—Falta un lunar —dijo.',
        'La mujer que presidía la mesa se llevó la mano a la boca, al sitio exacto. No le tembló.',
        '—Me lo pintaba al principio —dijo—. Luego vi que nadie mira.',
        '—¿Cómo se llama usted?',
        '—Pilar. —Lo dijo despacio, como si hiciera tiempo que no lo usaba—. La cuidé cuatro años. Adela murió en marzo, en su cama, con el perro encima. Julio no quiso llamar a nadie. La casa era de ella, ¿entiende? Toda. Había unos sobrinos en Burdeos. Julio dijo: espera a la primavera, Pilar. Y luego se murió él.',
        '—Y usted firmó.',
        '—Con la izquierda —dijo Pilar—. Ensayé tres semanas.',
        'Marcos miraba el mantel. Dijo que él había firmado una muerte de las dos, que por la otra nadie le había preguntado. Marcial dijo que la tierra estaba muy dura y que Eusebio había querido hacerlo solo, y que no pudo.',
        '—Nadie la mató —dijo Pilar—. Póngalo donde ponga las cosas. Nadie la mató, y tuvo flores.',
        'Bruno entró en el comedor, pasó por delante de todos y se echó a los pies de la silla vacía.',
      ],
      [
        'Marcial la bajó al cruce el viernes. Había dejado de nevar y se veía el valle entero, tan limpio que parecía recién tasado.',
        '—¿Qué ha puesto? —preguntó él.',
        'Nuria abrió el cuaderno por la última página. Había mil doscientas cuarenta y seis líneas. Mostradores, platos, bañeras, un tabique. La penúltima decía: seis camelias, no se venden. La última estaba en blanco y ella llevaba desde el amanecer mirándola.',
        '—Lo que había —dijo.',
        'El autobús llegó con retraso. Marcial le subió la maleta, se quedó con la mano levantada y no llegó a decir adiós. Por la ventanilla, Nuria contó las ventanas del balneario hasta que la curva se las quitó. Treinta y nueve apagadas. Una, no.',
      ],
    ],
  },
];

/** The chapters as the app keeps them. */
export const novelHtml = (chapter: NovelChapter): string => chapter.scenes.map((scene) => scene.map((line) => `<p>${line}</p>`).join('')).join('<hr>');

/** The scene of 1979, saying when it is and who is in it. */
export const mendedAgua: string[] = [
  'En el verano de 1979, cuarenta y siete años antes de que Nuria contara aquellas ventanas, una niña no quería entrar en el agua.',
  'Se llamaba Pilar y era la hija de la que fregaba. La madre la llevaba de la mano por el pasillo de las bañeras y le decía que no quemaba, que era bueno para los pulmones. La niña miraba el suelo, donde las baldosas hacían un dibujo de peces. Pisaba solo los peces.',
  '—No me hagas quedar mal —dijo la madre.',
  ...readersNovel[3].scenes[0].slice(3),
];
