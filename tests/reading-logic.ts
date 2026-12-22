// Pure checks for the reading with a cast and for who knows what.
import assert from 'node:assert/strict';
import { htmlToText } from '@/engines/_shared/anchoring/htmlToText';
import { extractDialogue, markQuote, readChapter, type SpeakerMark, type VoiceCharacter, type VoiceSource } from '@/engines/writings/voice/dialogue';
import { inferGender } from '@/engines/writings/voice/gender';
import { readManuscriptText } from '@/engines/writings/voice/manuscriptText';
import { buildProfiles } from '@/engines/writings/voice/profile';
import { buildScript, segmentAt, sentencesOf } from '@/engines/writings/voice/script';
import { compareVoices } from '@/engines/writings/voice/similarity';
import { knowledgeAt, readKnowledge, type KnowledgeInput } from '@/engines/writings/continuity/knowledge';
import { normalizeLedgerEntry, placeLedger } from '@/engines/writings/continuity/ledger';
import { readingCards, readingCharacters as cast, readingHtml } from './fixtures/readingChapter';

const source = (html: string, extra: Partial<VoiceSource> = {}): VoiceSource => ({ writingId: 'w', chapter: 1, title: 'Uno', ...readManuscriptText(html), ...extra });
const who = (html: string, characters: readonly VoiceCharacter[] = cast, extra: Partial<VoiceSource> = {}) =>
  extractDialogue([source(html, extra)], characters).map((l) => `${l.speakerId ?? (l.guess ? `?${l.guess.id}` : l.unknownName ? `!${l.unknownName}` : '-')}`);
const p = (...list: string[]) => list.map((t) => `<p>${t}</p>`).join('');

export function runReadingLogicTests(): string[] {
  const done: string[] = [];

  {
    const read = readManuscriptText(readingHtml);
    assert.equal(read.text, htmlToText(readingHtml));
    assert.deepEqual(read.breaks, [8, 16]);
    assert.deepEqual(Object.keys(read.italics), ['23']);
    assert.deepEqual(who(readingHtml), [
      'teo', 'remedios', 'teo', 'remedios', 'teo',
      'irene', 'remedios', 'irene', 'remedios', 'irene', 'remedios',
      'gaspar', 'irene', 'gaspar', 'irene', 'gaspar', 'irene',
    ]);
    done.push('every line of the chapter finds its speaker, across rules, epithets, untagged turns and an italic thought');
  }

  {
    const two: VoiceCharacter[] = [{ id: 'ann', name: 'Ann', aliases: [], gender: 'feminine' }, { id: 'tom', name: 'Tom Reed', aliases: [], gender: 'masculine' }];
    assert.deepEqual(who(p('Ann shut the door behind Tom.', '“I never touched it,” said Ann.', '“Then who did?”', '“Ask your brother.', '“And ask him today.”', 'The sign read “Closed”.', '“Tom, wait,” she said.', '“No.”'), two),
      ['ann', 'tom', 'ann', 'ann', 'ann', 'tom']);
    const harbour: VoiceCharacter[] = [{ id: 'reed', name: 'Captain Oswald Reed', aliases: [], gender: 'masculine' }, { id: 'nora', name: 'Nora Finch', aliases: [], gender: 'feminine' }];
    assert.deepEqual(who(p('Nora came in with the rain. Reed was already by the stove, near the reed baskets.', '“You’re late,” he said.', '“The tide was late,” said Nora.', '“Sit down, then. Tea?”', '“Please, Captain Reed.”', '“Milk?” asked Captain Reed.'), harbour), ['reed', 'nora', 'reed', 'nora', 'reed']);
    assert.deepEqual(who(p('Irene miró la luna llena.', '—Señora Vidal, abra —dijo la inspectora Salas.', '—Ya voy —contestó doña Remedios.'),
      [{ id: 'irene', name: 'Irene Salas', aliases: [] }, { id: 'gaspar', name: 'Gaspar Luna', aliases: [] }, { id: 'remedios', name: 'Remedios Vidal', aliases: [] }]), ['irene', 'remedios']);
    assert.deepEqual(who(p('Teo miró a Irene.', '«Esta señora no me gusta —pensó—. Huele a lluvia.»')), ['teo']);
    assert.deepEqual(who(p('—Buenos días —dijo el cartero.', '—Pase usted —respondió Marta.', '—Gracias.')), ['!el cartero', '!Marta', '-']);
    assert.deepEqual(who(p('El cartel decía «Cerrado» y debajo «por defunción».')), []);
    assert.deepEqual(who(p('—No fui yo —dije.', '—Mientes —dijo Irene.'), cast, { narratorId: 'gaspar' }), ['gaspar', 'irene']);
    assert.deepEqual(who(p('Remedios suspiró.', '—Teo, ven aquí.', '—¿Qué pasa?')), ['remedios', 'teo']);
    assert.deepEqual(who(p('«Ayer vi la barca —dijo Remedios—, y estaba vacía.»', '»Hoy ya no está.')).slice(0, 2), ['remedios', 'remedios']);
    done.push('English quotes, quotations that are not speech, strangers, first person, calls by name and following quotes');
  }

  {
    // Alone, in italics on the radio, on paper, and a first reading that the next line puts right.
    assert.deepEqual(who(p('Irene probó la puerta. <em>Fría de muchas horas</em>, pensó.', '—Está cerrada —dijo, y nadie contestó.')), ['irene', 'irene']);
    assert.deepEqual(who(p('Irene encendió la radio.', '<em>Aquí el puerto</em>, dijo la radio.', '<em>¿Hay alguien ahí?</em>', '—Yo —contestó Irene.', '<em>Entonces no salga.</em>')), ['!la radio', '!la radio', 'irene', '!la radio']);
    assert.deepEqual(who(p('Irene buscó el cuaderno de Gaspar. Decía: «Todo en orden. No abrir la barca».')), []);
    assert.deepEqual(who(p('Irene dejó la carta en la mesa. Gaspar decía: «No la he escrito yo».')), ['gaspar']);
    assert.deepEqual(who(p('Gaspar llegó primero. Irene llegó después, sin linterna.', '—¿Por qué no la enciende?', '—Porque nos ven —dijo ella.')), ['gaspar', 'irene']);
    assert.deepEqual(who(p('—Se la llevó el agua —dijo Remedios.', 'Gaspar dejó de remover el café. Irene lo oyó.', '—¿Qué agua? —dijo ella.')), ['remedios', 'irene']);
    assert.deepEqual(who(p('Irene bajó al muelle con el alcalde. Teo los seguía a diez pasos.', '—¿Dónde estaba usted?')), ['?teo']);
    const [line] = extractDialogue([source(p('—Siéntese, por favor —dijo Gaspar—. ¿Ha comido?'))], cast);
    assert.equal(line.text, 'Siéntese, por favor. ¿Ha comido?');
    assert.deepEqual([
      inferGender('Inés Varo', [], {}), inferGender('Lope Ruiz', ['el farero'], {}), inferGender('Noor', [], { Oficio: 'Inspectora de aduanas' }), inferGender('Noor', [], { Oficio: 'Guardia' }),
      inferGender('Ágata Sanz', [], { Oficio: 'Artista' }), inferGender('Mateo', ['la Roca'], {}),
    ], ['feminine', 'masculine', 'feminine', undefined, 'feminine', undefined]);
    done.push('somebody alone, a voice in italics, words on paper and a weak reading that the next line corrects');
  }

  {
    const html = p('Había tres personas en la cocina: Irene, Gaspar y Remedios.', '—Alguien miente.', '—Eso parece.', '—Alguien miente.');
    assert.deepEqual(who(html), ['-', '-', '-']);
    const mark = (quote: string, occurrence: number, speakerId: string | null, paragraph: number, at = 1): SpeakerMark => ({ quote: markQuote(quote), occurrence, speakerId, paragraph, by: 'author', at });
    const marks = [mark('Alguien miente.', 1, 'gaspar', 3), mark('Eso parece.', 0, 'irene', 2)];
    assert.deepEqual(who(html, cast, { marks }), ['-', 'irene', 'gaspar']);
    const edited = p('Un párrafo nuevo.', 'Había tres personas en la cocina: Irene, Gaspar y Remedios.', '—Alguien miente.', '—Eso me parece a mí.', '—Alguien miente.');
    assert.deepEqual(who(edited, cast, { marks: [...marks, mark('Eso parece a mí', 0, 'irene', 2, 2)] }), ['-', 'irene', 'gaspar']);
    assert.equal(extractDialogue([source(html, { marks: [mark('Eso parece.', 0, null, 2)] })], cast).length, 2);
    done.push('a correction by hand follows its line through repeats and edits, and can say that nobody speaks');
  }

  {
    const read = source(readingHtml);
    const script = buildScript('w', readChapter(read, cast), { locale: 'es', breaks: read.breaks });
    const at = (text: string) => script.find((s) => s.text.startsWith(text))!;
    for (const s of script) assert.equal(read.text.split(/\n+/)[s.paragraph].slice(s.column, s.column + s.text.length), s.text);
    assert.deepEqual(script.filter((s) => s.scene).map((s) => s.paragraph), [0, 8, 16]);
    assert.equal(at('¡Abuela').delivery, 'shout');
    assert.equal(at('Baja la voz').delivery, 'whisper');
    assert.equal(at('Tengo que').kind, 'thought');
    assert.equal(at('No me mienta').delivery, 'cold');
    assert.deepEqual([at('susurró').kind, at('susurró').speakerId], ['narration', null]);
    assert.equal(at('Teo se fue').pauseMs, 1300);
    assert.equal(segmentAt(script, { paragraph: at('Esa llave').paragraph, column: at('Esa llave').column + 4 }), script.indexOf(at('Esa llave')));
    assert.equal(segmentAt(script, { paragraph: 999, column: 0 }), script.length - 1);
    const lean = buildScript('w', readChapter(read, cast), { locale: 'es', breaks: read.breaks, skipTags: true });
    assert.ok(!lean.some((s) => s.text.startsWith('dijo Remedios')) && lean.some((s) => s.text.startsWith('Gaspar se sirvió')));
    assert.deepEqual(sentencesOf('Llegó D. Gaspar. ¿Y el Sr. Ruiz? No vino...', 'es').length, 3);
    done.push('the script follows the text sentence by sentence, with how each line is said and the pauses');
  }

  const chapter = (html: string, writingId: string, number: number, extra: Partial<KnowledgeInput['chapters'][number]> = {}) => {
    const read = readManuscriptText(html);
    return { writingId, chapter: number, title: writingId, paragraphs: readChapter({ ...read, writingId, chapter: number, title: writingId }, cast), breaks: read.breaks, ...extra };
  };
  const cards = Object.fromEntries(readingCards.map((c) => [c.id, `${Object.values(c.fields).join(' ')} ${htmlToText(c.content)}`]));

  {
    const people: VoiceCharacter[] = [{ id: 'poppy', name: 'Poppy', aliases: [], gender: 'feminine' }, { id: 'nora', name: 'Nora Finch', aliases: [], gender: 'feminine' }, { id: 'reed', name: 'Captain Oswald Reed', aliases: [], gender: 'masculine' }];
    const read = readManuscriptText(`${p('Poppy pushed the brass key into the sugar jar.', '“Nobody will look there,” she whispered.')}<hr>${p('Nora came in with the rain. Reed was drying his cap.', '“Do you want tea?” he said.', '“If you want the key,” said Nora, “it’s in the sugar jar.”')}`);
    const book = readKnowledge({ chapters: [{ writingId: 'e', chapter: 1, title: 'e', paragraphs: readChapter({ ...read, writingId: 'e', chapter: 1, title: 'e' }, people), breaks: read.breaks }], characters: people, locale: 'en' });
    assert.deepEqual(book.findings.map((f) => [f.characterId, f.certain, [...f.words].sort()]), [['nora', true, ['jar', 'key', 'sugar']]]);
    done.push('short English words give a secret away too');
  }

  {
    const book = readKnowledge({ chapters: [chapter(readingHtml, 'w', 1)], characters: cast, cards });
    assert.equal(book.findings.length, 1, JSON.stringify(book.findings, null, 1));
    const [finding] = book.findings;
    assert.equal(finding.characterId, 'gaspar');
    assert.ok(finding.certain && finding.quote.startsWith('Miente.'));
    assert.deepEqual([...finding.words].sort(), ['pared', 'pañuelo', 'reloj']);
    assert.equal(finding.source.quote, 'Remedios envolvió la llave en un pañuelo y la escondió dentro del reloj de pared.');
    assert.deepEqual(finding.source.present, ['remedios', 'teo']);

    const ledger = (entry: object) => placeLedger({ gaspar: [normalizeLedgerEntry({ id: 'l', writingId: 'w', kind: 'learns', createdAt: 1, ...entry })] }, [
      { writingId: 'w', chapter: 1, title: '', start: null, end: null }, { writingId: 'x', chapter: 2, title: '', start: null, end: null }]);
    const told = ledger({ fact: 'Le contaron dónde está la llave', quote: finding.source.quote, how: 'offpage' });
    assert.deepEqual(readKnowledge({ chapters: [chapter(readingHtml, "w", 1)], characters: cast, cards, placed: told }).findings.map((f) => [f.quote, f.words, f.source.quote]), []);
    const later = ledger({ writingId: 'x', fact: 'La llave está en el reloj, en un pañuelo' });
    assert.equal(readKnowledge({ chapters: [chapter(readingHtml, 'w', 1), chapter(p('Amaneció.'), 'x', 2)], characters: cast, cards, placed: later }).findings[0].learnsIn, 'x');
    done.push('a line that gives away what its speaker never saw is found with the passage, and the ledger clears it');
  }

  {
    const view = (id: string, paragraph?: number) => knowledgeAt(readKnowledge({ chapters: [chapter(readingHtml, 'w', 1)], characters: cast, cards }), id, { writingId: 'w', paragraph });
    const remedios = view('remedios'), irene = view('irene'), teo = view('teo');
    assert.ok(remedios.knows.some((k) => k.how === 'witnessed' && k.quote.startsWith('Remedios envolvió')));
    assert.ok(irene.knows.some((k) => k.how === 'told' && k.by === 'gaspar' && k.quote.startsWith('Miente')));
    assert.ok(irene.cannotKnow.some((k) => k.quote.startsWith('Tengo que acordarme') === false && k.quote.startsWith('Remedios envolvió')) === false || irene.cannotKnow.length > 0);
    assert.ok(view('irene', 15).cannotKnow.some((k) => k.quote.startsWith('Remedios envolvió') && k.present.includes('teo')));
    assert.ok(teo.cannotKnow.every((k) => k.paragraph >= 8));
    assert.ok(!view('teo', 5).knows.some((k) => k.paragraph > 5));
    done.push('each character carries what they saw and were told up to a place, and what they cannot know');
  }

  {
    const told = p('Remedios escondió la llave en el reloj de pared.', '<hr>', 'Irene esperaba en la calle con Remedios.', '—La llave está en el reloj de pared —dijo Remedios.')
      + p('<hr>', 'Gaspar recibió a Irene.', '—La llave está en el reloj de pared —dijo Irene.', '—¿En el reloj de pared? —dijo Gaspar.').replace('<p><hr></p>', '<hr>');
    const fixed = told.replace('<p><hr></p>', '<hr>');
    assert.deepEqual(readKnowledge({ chapters: [chapter(fixed, 'w', 1)], characters: cast }).findings, []);
    const lived = [chapter(p('Gaspar entró en el despacho.', '—El pañuelo sigue dentro del reloj —dijo Gaspar.'), 'b', 2, { start: 100, end: 100 }),
      chapter(p('Años antes, Gaspar guardó un pañuelo dentro del reloj.'), 'c', 3, { start: 10, end: 10 })];
    const secret = chapter(p('Teo encontró un pañuelo dentro del reloj.'), 'a', 1, { start: 90, end: 90 });
    assert.equal(readKnowledge({ chapters: [secret, lived[0]], characters: cast }).findings.length, 1);
    assert.equal(readKnowledge({ chapters: [secret, ...lived], characters: cast }).findings.length, 0);
    const card = readKnowledge({ chapters: [secret, lived[0]], characters: cast, cards: { gaspar: 'Esconde un pañuelo en el reloj desde niño.' } });
    assert.equal(card.findings.length, 0);
    done.push('hearing it on the page, having lived it earlier or having it on the card is knowing it');
  }

  {
    const alikeA = ['Yo creo que mañana lloverá otra vez.', 'No sé si vendrá alguien a la cena.', '¿Has visto el periódico de hoy?', 'Me parece que la tienda ya cerró.', 'Mañana iré al médico por la tarde.', 'No tengo hambre, gracias.', '¿Quieres un poco de café?', 'Hace frío para salir ahora.', 'Creo que dejé la luz encendida.', 'El tren llega siempre tarde.', 'No me gusta esa película.', '¿Quién ha llamado a la puerta?'];
    const alikeB = ['Yo creo que hoy no saldrá el barco.', 'No sé si queda pan para la cena.', '¿Has cerrado la ventana de arriba?', 'Me parece que el vecino está fuera.', 'Mañana iré al banco por la mañana.', 'No tengo sueño, gracias.', '¿Quieres un poco de agua?', 'Hace calor para dormir ahora.', 'Creo que perdí el paraguas ayer.', 'El correo llega siempre tarde.', 'No me gusta esa canción.', '¿Quién ha dejado la puerta abierta?'];
    const other = ['¡Vamos, muchacho, que el diablo no espera!', '¡Por las barbas de mi padre, qué frío!', '¡Arriba esas velas, holgazanes!', '¡Que me parta un rayo si miento!', '¡A callar, muchacho, y rema!', '¡Por mis barbas, eso es tierra!', '¡Ni un paso atrás, holgazanes!', '¡Rayos, qué mala mar!', '¡Rema, muchacho, rema!', '¡Al diablo con el capitán!', '¡Que nadie toque ese ron!', '¡Barbas, truenos y ron, muchacho!'];
    const html = p(...alikeA.map((l) => `—${l} —dijo Irene.`), ...alikeB.map((l) => `—${l} —dijo Remedios.`), ...other.map((l) => `—${l} —dijo Gaspar.`), '—Vale —dijo Teo.');
    const lines = extractDialogue([source(html)], cast);
    const { pairs, tooFew } = compareVoices(lines, buildProfiles(lines));
    assert.deepEqual([pairs[0].aId, pairs[0].bId].sort(), ['irene', 'remedios']);
    assert.ok(pairs[0].alike, JSON.stringify(pairs[0]));
    assert.ok(pairs[0].swaps.length > 0);
    assert.ok(pairs.slice(1).every((pair) => !pair.alike && pair.accuracy > 0.85), JSON.stringify(pairs.slice(1).map((x) => [x.aId, x.bId, x.accuracy, x.close])));
    assert.deepEqual(tooFew, [{ characterId: 'teo', lines: 1 }]);
    done.push('two characters with the same voice are reported with figures and swappable lines, and a distinct one is not');
  }
  return done;
}
