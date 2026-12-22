# Repasar la prosa y la voz de quien escribe

## Repasar un capítulo

El botón «Repasar la prosa» de la barra del capítulo subraya lo que hace que una página parezca escrita por una máquina: arranques que
valen para cualquier texto, «no es X, sino Y», enumeraciones de tres, adverbios en -mente seguidos, palabras huecas, moralejas, imágenes
gastadas, calcos del inglés. Al margen, a la altura de cada párrafo, dice por qué.

| Tecla | |
|---|---|
| J, K | Marca siguiente y anterior |
| A | Conservar el arreglo, cuando no pide criterio |
| R | Reescribir: el modelo lo escribe de otra manera y vuelve como propuesta |
| X | Descartar: esa marca no vuelve a salir |
| Z | Deshacer |
| Esc | Dejar de repasar |

Con Alt valen también mientras se escribe. «No marcar esto en el libro» apaga esa clase de marca. Las decisiones van con el proyecto y con
su copia. No usa ningún modelo salvo al reescribir, y no cambia nada por su cuenta. Si hay propuestas pendientes, van primero.

## Tu voz

En Revisión, «Calcular mi voz» mide cómo escribes en los capítulos que elijas: largo de las frases, puntuación, diálogos, persona y tiempo,
palabras tuyas y palabras que no usas. Se calcula en este equipo y solo con ese botón.

- Cada capítulo dice en qué se aparta. Con 20.000 palabras o más dice también si suena a ti; con menos, solo las diferencias.
- Lo que se pide al margen se escribe con esa voz, y con pasajes tuyos parecidos a lo que toca.
- El Hub guarda una copia para las demás apps (`hub_voice`). «Olvidar» quita las dos; la del Hub queda apartada en su carpeta de borradas.

## Para agentes

- `wh_prose_check`: pasa un texto o un capítulo por las mismas reglas antes de entregarlo. Dos vueltas como mucho.
- `wh_author_voice`: cómo escribe quien firma el libro o, con `characterId`, cómo habla un personaje.
- `wh_margin_order_answer` no entrega un texto que suena a máquina: contesta con `correct` y espera la corrección, dos veces como mucho.
  `asIs` lo entrega tal cual, cuando esas son las palabras que pidió la persona.

Las reglas son las de la familia (`docs/commons/prose.md` del Hub); aquí se usa su copia de `electron/vendor/hoard-commons/`.
Pruebas: `npm run test:prose`.
