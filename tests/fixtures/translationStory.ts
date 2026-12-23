// A story written for these tests: three chapters with what makes a
// translator think. A name that is a pun, a refrain, proverbs, a card game with
// no equivalent, two people who go from «usted» to «tú», nicknames, figures in
// words, a letter, italics and a note.

export const STORY_TITLE = 'La Torre Partida';
export const STORY_BLURB = 'Una tasadora llega a la costa para ponerle precio a una torre que nadie ha querido vender.';

export const STORY_CARDS = [
  { id: 'nuria', title: 'Nuria Beltrán', fields: { Edad: '36', Sexo: 'Mujer', Oficio: 'Tasadora', Voz: 'Práctica, con cifras. Pregunta poco y mal, y luego se da cuenta' } },
  { id: 'eladio', title: 'Eladio Quiroga', fields: { Edad: '79', Sexo: 'Hombre', Oficio: 'Guarda de la torre', aliases: 'don Eladio', Voz: 'Ceremonioso, de usted. Refranes torcidos a propósito. Nunca contesta a la primera' } },
  { id: 'chispa', title: 'Chispa', fields: { Edad: '10', Sexo: 'Mujer', aliases: 'la Chispa, Remedios', Voz: 'De tú a todo el mundo. Frases cortas, preguntas que no dejan escapatoria' } },
  { id: 'zurdo', title: 'el Zurdo', fields: { Edad: '70', Sexo: 'Hombre', Oficio: 'Pescador retirado', Voz: 'Casi no habla. Cuando habla, sentencia' } },
];
export const STORY_PLACES = [{ id: 'torre', title: 'la Torre Partida', content: 'Torre de vigía de 1893 con una grieta de arriba abajo. En ella se juega, cada invierno, la misma partida de mus.' }];

const one = `La Torre Partida tenía ciento doce escalones, y don Eladio Quiroga los había subido todos los días de su vida menos dos: el de su boda y el del entierro de su mujer. Se lo contó a Nuria Beltrán en el escalón cuarenta y uno, que era donde él se paraba siempre, según dijo, no por cansancio sino por educación.

—A mi edad uno no descansa —explicó—. Uno espera a los demás.

Nuria, que tenía treinta y seis años y llevaba la mano en la pared desde el escalón veinte, agradeció la mentira. Venía de la capital con una carpeta, un medidor láser y el encargo de ponerle precio a aquello. La diputación quería vender. Un hotel de Burdeos quería comprar. Y entre la diputación y el hotel estaba ella, tasadora, autónoma, con dos facturas sin cobrar y un abrigo que no era para la costa.

—¿Y la grieta? —preguntó—. Se ve desde la carretera.

Don Eladio la miró como se mira a quien pregunta por qué moja el agua.

—Eso no es una grieta, señora. Eso es un rayo que se quedó.

Siguió subiendo. Ella apuntó en la carpeta: *grieta vertical, fachada norte, origen atmosférico*. Luego tachó *atmosférico* y no supo qué poner en su lugar.

La grieta empezaba en la puerta y acababa en el cielo. En algunos tramos cabía un dedo; en otros, un brazo; en el rellano del segundo piso cabía una niña entera, porque había una niña entera metida dentro, sentada de lado, comiéndose una mandarina.

—Hola —dijo la niña—. ¿Tú eres la que viene a vender la torre?

—Vengo a tasarla.

—¿Y eso qué es?

—Decir cuánto vale.

La niña se lo pensó. Escupió una pipa por la grieta, hacia fuera, y esperó a oírla caer. No se oyó nada.

—¿Y si no vale nada?

—Entonces lo pongo también.

—Mi nieta —dijo don Eladio, dos escalones más arriba, sin volverse—. Se llama Remedios, pero no se lo diga. La llamamos la Chispa.

—Porque nací la noche del rayo —dijo la Chispa.

—Porque no hay quien la apague —dijo don Eladio.

Arriba hacía más frío que fuera. Era una sala redonda con cuatro ventanas, una estufa de hierro, una mesa y cuatro sillas, y sobre la mesa, boca abajo, dieciséis cartas en cuatro montones de cuatro. Junto a cada montón había una copa con un resto de anís. Alguien acababa de irse de allí, o alguien estaba a punto de volver.

Nuria sacó el medidor. El punto rojo cruzó la sala, tembló en la pared del fondo y dio seis metros con cuarenta.

—No toque las cartas —dijo don Eladio.

—No iba a tocarlas.

—Todo el mundo dice eso y todo el mundo las toca. —Se quitó la gorra y la dejó en el respaldo de la silla que miraba al norte—. En la Torre Partida nadie pierde dos veces, señora. Pero hay que saber cuál es la primera.

Ella no le pidió que se lo explicara. A las seis y cuarto se hacía de noche y todavía le quedaba medir la escalera.

---

El único sitio donde dormir era el bar, y el único cuarto del bar daba al mar por un lado y a la freidora por el otro. Nuria cenó unas croquetas mirando los números. Suelo, tanto. Piedra, tanto. Vistas, lo que quisiera el francés. Restauración de la grieta: aquí escribió 48.000 euros, lo pensó y escribió 84.000, y se dio cuenta de que eran las mismas cifras cambiadas de sitio y de que ninguna de las dos quería decir nada.

—Apúntelo por lo bajo —dijo el hombre de la mesa de al lado, que llevaba media hora sin hablar.

—¿Perdone?

—El precio. Lo que se apunta por lo alto se cae.

Era un hombre grande, con las manos de haber tirado de muchas cuerdas. Partía el pan con la derecha, bebía con la derecha y con la derecha pagó. El camarero le dijo adiós, Zurdo, y él levantó la derecha sin mirar.

—¿Por qué le llaman el Zurdo? —preguntó Nuria cuando se hubo ido.

—Porque es diestro —dijo el camarero, y siguió secando vasos—. Aquí a cada uno se le llama por lo que le falta.`;

const two = `Volvió a las ocho de la mañana. A quien madruga, el frío le saluda, dijo don Eladio al abrirle la puerta, y le dio un café en un vaso que quemaba.

—Ayer no me contestó usted —dijo Nuria.

—Ayer no me preguntó usted nada.

—Le pregunté por la grieta.

—Eso fue por hablar.

Subieron. En el escalón cuarenta y uno don Eladio se paró por educación y Nuria se paró por lo mismo, y estuvieron un rato los dos esperando a nadie. Por la grieta entraba una línea de sol que les cruzaba los zapatos.

—Usted cree que se llama Partida porque está partida —dijo él por fin.

—Es lo que pone en el expediente.

—El expediente lo escribió uno que no subió. La torre es de 1893. El rayo es de hace diez años. ¿Cómo cree que la llamaron durante todo ese tiempo?

Nuria abrió la carpeta, por hacer algo con las manos.

—¿Partida?

—Partida. Por la partida. —Señaló hacia arriba con la barbilla—. Lo del rayo vino después, para darnos la razón.

La partida era de mus. La habían empezado cuatro hombres el invierno en que se acabó la torre, y como a ninguno le tocó ganar, la siguieron al invierno siguiente. Después la siguieron sus hijos. Se jugaba de noviembre a marzo, los jueves, con las cuatro ventanas cerradas, y cuando uno de los cuatro se moría, el que heredaba la silla heredaba también las cartas que hubiera en la mesa. Don Eladio había heredado un dos, un cuatro, un cinco y un seis en 1971. Todavía se le notaba en la voz.

—¿Me está diciendo que llevan ciento treinta años con la misma partida?

—Ciento treinta y tres. No me quite tres, que me ha costado mucho llegar.

—¿Y quién va ganando?

—Señora —dijo don Eladio—, si alguien fuera ganando, se habría acabado.[^mus]

Arriba, la Chispa había encendido la estufa. Estaba de rodillas en la silla del norte, con la gorra de su abuelo puesta, mirando las cartas boca abajo como quien mira un pozo.

—Falta uno —dijo.

—¿Un qué?

—Un hombre. Murió en octubre. El abuelo dice que hay que esperar, pero el invierno ya ha empezado, y si un invierno no se juega, se pierde. Y si se pierde, se acaba la torre. —Lo dijo todo seguido, sin respirar, como una tabla de multiplicar—. ¿Tú sabes jugar al mus?

—No.

—¿Y mentir?

Nuria miró a don Eladio. Don Eladio miraba el mar con muchísimo interés.

—Un poco —dijo.

—Es lo mismo —dijo la Chispa, y le acercó la silla.

---

La carta la encontró esa tarde, midiendo. Estaba doblada en ocho dentro de la grieta, a la altura del escalón cuarenta y uno, y no estaba escondida: estaba guardada. El papel era de cuadros. La letra se inclinaba hacia la izquierda, como si le diera el viento.

*Eladio:*

*Me dicen los médicos que me vaya despidiendo, y como ya sabes que nunca he sabido, te lo pongo por escrito. Me tocaban dos reyes. Te lo digo ahora porque de todas formas ibas a mirarlo.*

*No dejes que cierren la partida por mí. Busca a alguien que no sepa jugar. Los que saben se pasan la noche pensando en ganar, y así no hay quien aguante un invierno.*

*Y tutea a la gente, hombre, que te vas a morir de usted.*

*Tu mujer.*

Nuria la leyó dos veces. Después la dobló en ocho, por los mismos dobleces, y la dejó donde estaba. Tardó en seguir bajando. Había contado mal: el hombre que faltaba en octubre no era un hombre.

En la carpeta, en la casilla de *Observaciones*, escribió: *escalón 41, no es cansancio*.`;

const three = `El jueves subieron los cuatro. El Zurdo traía una botella de anís y no dijo nada hasta el escalón cien, donde dijo «viento», y tenía razón.

Don Eladio repartió los sitios como quien reparte una herencia. El norte, para él. El sur, para el Zurdo. El este era de la Chispa, que llevaba dos inviernos jugando con las cartas de su padre porque su padre se mareaba en las alturas y en casi todo lo demás. Al oeste había una silla con un cojín bordado, y nadie dijo de quién era.

—Siéntese —dijo don Eladio—. Si quiere.

Nuria se sentó. Las cartas estaban frías. Les dio la vuelta una por una, despacio, tapándolas con la mano como había visto hacer en las películas, y vio dos reyes, un caballo y un as.

*Me tocaban dos reyes*, pensó. Y no miró a don Eladio, y don Eladio no la miró a ella, y los dos hicieron mucho ruido al no mirarse.

—Se puede hablar —le explicó la Chispa—. Se puede mentir. Se puede decir que no llevas nada llevándolo todo y se puede hacer una seña si eres mi pareja, pero no lo eres, así que no me hagas nada. Lo que no se puede es enseñar las cartas.

—¿Y cómo se gana?

—Eso da igual —dijeron los tres a la vez.

Jugaron tres horas. Nuria perdió la grande, perdió la chica, perdió una cosa que se llamaba los pares y a la que creía haber ganado, y a las once de la noche se dio cuenta de que llevaba un buen rato sin pensar en Burdeos. El viento se metía por la grieta y hacía una nota larga, un si bemol, dijo la Chispa, que iba a clase de flauta por obligación. La estufa crujía. El Zurdo barajaba con la derecha.

A las once y diez sonó el teléfono. Era el hotel.

—Le llamo por la cifra —dijo una voz muy amable, con las erres hechas en otra parte—. Mañana tenemos el consejo. Una cifra, nada más. Una idea.

Nuria miró la mesa. Miró la silla en la que estaba sentada y el cojín bordado, que tenía una inicial, y la inicial no era la suya. Don Eladio se había puesto la gorra, como los hombres que esperan a que les digan que ya pueden irse.

—¿Oiga? ¿Sigue usted ahí?

En el mus hay una palabra para cuando uno ya no tiene nada que hacer salvo jugárselo todo. No es una apuesta: es quitarle al otro las ganas de apostar. La había oído dos veces aquella noche, y las dos había bajado la vista.

—Órdago —dijo Nuria.

Hubo un silencio en Burdeos.

—¿Cómo dice?

—Que no se vende. Está ocupada. —Tapó el teléfono con la mano—. ¿Hasta cuándo está ocupada?

—Hasta marzo —dijo el Zurdo.

—Hasta que se acabe —dijo la Chispa.

—Hasta marzo —repitió Nuria al teléfono—. Luego ya veremos. Buenas noches.

Colgó. Nadie dijo nada. La nota de la grieta subió medio tono y se quedó arriba, y don Eladio, muy despacio, se quitó la gorra y la colgó en el respaldo.

—La van a despedir —dijo.

—Soy autónoma. No pueden despedirme. Pueden no pagarme, que es peor.

—En la Torre Partida nadie pierde dos veces —dijo él.

—¿Y cuál es la primera?

Don Eladio recogió las dieciséis cartas, las juntó, las igualó contra la mesa. Tardó en contestar. Cuando lo hizo, no miraba el mar.

—La primera es no subir.

Luego le pasó la baraja.

—Te toca dar —dijo—. Nuria.

Ella tuvo que mirar por la ventana un momento. Fuera no se veía nada: ni la carretera, ni el pueblo, ni el mar, que sin embargo estaba allí, dando golpes, como siempre, a la misma puerta.

—Pues corta, Eladio —dijo.

---

El informe de tasación llegó a la diputación el 14 de abril, con un mes de retraso y cuatro páginas. En la primera se describía el inmueble. En la segunda se hablaba de la piedra. En la tercera había una fotografía de la grieta, tomada desde dentro, con el mar al otro lado y una mandarina a medio pelar en el borde.

En la cuarta, en la casilla del valor, ponía: *En curso*.`;

const note = 'En el mus gana quien llega a cuarenta tantos. En la torre, el que se acerca se distrae.';
export interface StoryChapter { id: string; title: string; markdown: string; notes?: Record<string, string> }
export const STORY: StoryChapter[] = [
  { id: 'c1', title: 'Ciento doce escalones', markdown: one },
  { id: 'c2', title: 'La partida', markdown: two, notes: { mus: note } },
  { id: 'c3', title: 'Lo que vale', markdown: three },
];

/** The chapters as the editor stores them. */
export function storyHtml({ markdown, notes = {} }: StoryChapter): string {
  const inline = (text: string) => text.replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/\[\^(\w+)\]/g, (_, id: string) => `<sup data-footnote-id="${id}" data-footnote="${notes[id]}" class="wh-footnote-ref"></sup>`);
  return markdown.split(/\n\n+/).map((p) => p.trim() === '---' ? '<hr>' : `<p>${inline(p)}</p>`).join('');
}
