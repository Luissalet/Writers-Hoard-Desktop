# Juega tu novela

El motor `play` convierte el mundo de un proyecto en una partida: eres uno de sus personajes, escribes lo que intentas y el mundo responde. Una partida dura diez, veinte o cuarenta minutos y siempre termina. Se añade a un proyecto desde «Gestionar motores»; los proyectos nuevos de novela lo traen puesto.

## Empezar

Elige quién eres, tras qué capítulo empieza, cuánto dura y, si quieres, qué te apetece. La app lee el Códex entero (también los campos que hayas inventado tú), los capítulos hasta ese momento, la línea temporal, las relaciones, las creencias y las reglas del mundo, y propone tres comienzos. Tus ideas sueltas, notas y semillas no se toman por hechos, pero pueden acabar siendo lo que se averigua. Al elegir uno prepara la partida: reparto con lo que cada uno sabe, calla y piensa hacer esa noche; lugares, salidas y cosas; pistas de cada secreto; peligros con su reloj; y finales. Después comprueba que se pueda llegar a ellos y remienda lo que no encaja.

Lo que la novela cuenta después de ese momento no se da por hecho: al acabar se ve dónde se separó la partida.

La partida lee la base compartida del proyecto, no una de sus eras; dentro de una era la pantalla lo dice.

## Jugar

Las páginas van una debajo de otra, con el narrador y el tiempo verbal de la novela. Sobre cada una quedan lo que pediste, los dados y cómo salió. Con el motor puesto, el capítulo tiene «Jugar desde aquí» (dentro de «Más» si el proyecto lleva también la traducción) y la ficha de un personaje, «Jugar con este personaje».

- Escribe lo que hace tu personaje, o elige una de las tres propuestas (teclas 1 a 3). `Intro` lo hace, `Esc` para, `↑` recupera lo último escrito, `RePág` y `AvPág` mueven el texto sin dejar de escribir.
- Cuando la historia puede acabar ya, pasado el primer tramo, sale una línea más con lo que la cerraría. Si no la eliges, sigue; si lo haces antes con tus palabras, también vale. Un mal final sí puede caerte encima, y a la hora señalada acaba siempre.
- Lo que escribes es un intento. Nadie lleva una pistola porque lo digas, las reglas del mundo no se saltan y una puerta sin llave está cerrada.
- Si algo es incierto se tiran dos dados con lo que ayuda y lo que estorba. Con 10 o más sale; de 7 a 9 sale y cuesta algo; con 6 o menos no sale y pasa otra cosa. Lo que pasaría en cada caso se decide antes de tirar.
- El tiempo corre. Los demás siguen sus planes donde estén, se cruzan contigo o no, y cambian de idea si algo se los estropea. Al entrar en un sitio se nota lo que pasaba allí hace un momento. Los peligros avanzan.
- Un secreto sale si encuentras sus pistas o si quien lo sabe tiene motivos para contarlo. Lo que te cuentan puede ser mentira: el cuaderno separa lo averiguado de lo que te han dicho.
- **Camino** guarda todas las páginas. Volver a una abre otra rama y no borra nada.
- **Oculto** enseña los planes, los secretos y lo que pasa fuera de escena.
- El altavoz lee cada página en voz alta con la voz de lectura de cada ficha y la del narrador, y sigue con las que vengan.

## Llevar a la novela

Elige páginas (las marcadas, por defecto) y qué sacar de ellas: una escena contada con la voz de la novela o tal como se jugó, en un capítulo nuevo o al final de otro; hechos nuevos para las fichas, relaciones y la línea temporal; y una idea para las notas. Llega como propuesta de la familia: nada entra en el libro hasta que se conserva, pieza a pieza, y se puede deshacer.

## Herramientas

| Herramienta | Hace |
|---|---|
| `wh_play_openings` | propone tres comienzos (`hero`, `after`, `wish`, `minutes`) |
| `wh_play_start` | prepara uno (`opening`) y escribe la primera página |
| `wh_play_list` | partidas del proyecto y por dónde van |
| `wh_play_read` | lo que ve quien juega; `last` páginas; `author: true` añade lo oculto |
| `wh_play_act` | hace algo (`does`) y devuelve la página nueva; `couldEnd`, si llega, es lo que la cerraría |
| `wh_play_return` | vuelve a una página (`page` o `pageId`) |
| `wh_play_take` | propone páginas a la novela; devuelve el id de la propuesta |

`wh_delete` borra una partida con el tipo `play-game`. Una partida es una cosa de la familia, `hoard://writer/play/<id>`: se abre desde cualquier app, se ve en un vistazo y se entrega en Markdown.

## Cómo está hecho

`src/engines/play/core` no toca la pantalla, la base de datos ni el modelo: recibe un `Llm` y devuelve páginas. El estado del mundo (hora, lugares, cosas, qué sabe y piensa cada uno, puertas, pistas, peligros) es JSON y viaja entero en cada página; por eso volver atrás es leer otra página.

El modelo habla con tres voces que no ven lo mismo. Quien arbitra ve lo escondido y dice qué puede pasar, sin decidirlo. Quien hace de un personaje ve lo que ese personaje sabe y ha visto. Quien escribe recibe la lista de lo ocurrido y no conoce ningún secreto, así que no puede contarlo. Los dados, las llaves, las distancias, los planes y los finales los lleva el código.

`npm run test:play` juega partidas enteras con un modelo simulado.
