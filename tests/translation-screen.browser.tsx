// The screen of a translation from the first question to the exported book,
// over the story of the fixtures and a stand-in for the model.
import '@/index.css';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { db } from '@/db';
import { ToastHost } from '@/components/common/toast';
import TranslationEngine from '@/engines/translation/components/TranslationEngine';
import { runner } from '@/services/translation/runner';
import * as store from '@/services/translation/store';
import { useLocaleStore } from '@/stores/localeStore';
import { fakeModel } from './fixtures/translationEnglish';
import { assert, equal, P, seedStory } from './translation.browser';

const hooks = globalThis as unknown as { shot?: (name: string) => Promise<void>; resize?: (w: number, h: number) => Promise<void> };
const rest = (ms = 60) => act(() => new Promise<void>((done) => setTimeout(done, ms)));
const shot = async (name: string) => { await rest(260); await hooks.shot?.(`pantalla-${name}`); };
async function until<T>(what: () => T | null | undefined | false, message: string): Promise<T> { for (let i = 0; i < 160; i++) { const found = what(); if (found) return found; await rest(50); } throw new Error(message); }
const all = <T extends HTMLElement = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];
const button = (text: string, within = 'body') => all<HTMLButtonElement>(`${within} button`).find((b) => b.offsetParent && b.textContent!.replace(/\s+/g, ' ').trim().startsWith(text));
const click = async (node: HTMLElement | undefined, message: string) => { assert(node, message); await act(async () => { node.click(); }); await rest(); };
const press = async (key: string) => { await act(async () => { document.querySelector('[data-testid=tr-text]')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); }); await rest(120); };
const type = async (field: HTMLInputElement | HTMLTextAreaElement, text: string) => { await act(async () => { const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(field, text); field.dispatchEvent(new Event('input', { bubbles: true })); }); };
const sentence = (side: 'source' | 'target', start: string) => all('[data-k][data-side]').find((s) => s.dataset.side === side && s.textContent!.startsWith(start));
/** A real click in the middle of a word of a sentence. */
async function touch(node: HTMLElement | undefined, word: string, times = 1) {
  assert(node, `No sentence with «${word}»`);
  node.scrollIntoView({ block: 'center' });
  const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let text = walk.nextNode(); text; text = walk.nextNode()) {
    const at = text.nodeValue!.indexOf(word);
    if (at < 0) continue;
    const range = document.createRange(); range.setStart(text, at + 1); range.setEnd(text, at + 2);
    const box = range.getBoundingClientRect(), init = { bubbles: true, cancelable: true, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
    await act(async () => { for (let i = 1; i <= times; i++) (text.parentElement as HTMLElement).dispatchEvent(new MouseEvent('click', { ...init, detail: i })); });
    return rest(120);
  }
  throw new Error(`«${word}» is not in «${node.textContent}»`);
}
const overflow = () => document.documentElement.scrollWidth - innerWidth;

export async function testTranslationScreen(): Promise<string[]> {
  const passed: string[] = [];
  useLocaleStore.setState({ locale: 'es' });
  await seedStory();
  const { ask } = fakeModel();
  let gate: Promise<void> = Promise.resolve(), open = () => {};
  runner.ask = async (prompt, options) => { await gate; return ask(prompt, options); };
  const host = document.getElementById('root')!;
  host.style.cssText = 'height:100vh;overflow:auto;padding:24px;background:var(--color-deep)';
  const root = createRoot(host);
  await act(async () => { root.render(<MemoryRouter initialEntries={[`/project/${P}/translation`]}><TranslationEngine projectId={P} /><ToastHost /></MemoryRouter>); });

  // ---- The first question, and the letter
  await until(() => button('Preparar la carta') && !button('Preparar la carta')!.disabled, 'The first screen is not there');
  equal(all<HTMLSelectElement>('[data-testid=tr-start] select').map((s) => s.value), ['es', 'en-US'], 'Languages proposed');
  await shot('1-empezar');
  await click(button('Preparar la carta'), 'No button');
  await until(() => document.querySelector('[data-testid=tr-letter]'), 'The letter does not open');
  await until(() => all<HTMLTextAreaElement>('[data-testid=tr-letter] textarea').some((f) => f.value === 'The Parted Tower'), 'The proposal of the model does not reach the letter');
  const [made] = await store.listTranslations(P);
  await shot('2-carta');
  const tense = all<HTMLTextAreaElement>('[data-testid=tr-letter] textarea').find((f) => f.getAttribute('aria-label') === 'Tiempo verbal')!;
  tense.focus(); await type(tense, 'Todo en pasado simple.'); await act(async () => { tense.blur(); if (!document.hasFocus()) tense.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); }); for (let i = 0; i < 60 && !(await db.translations.get(made.id))!.charter.own; i++) await rest(50);
  equal([(await db.translations.get(made.id))!.charter.tense, (await db.translations.get(made.id))!.charter.own], ['Todo en pasado simple.', ['tense']], 'Writing on the letter');
  passed.push('two languages and one button give a letter, the model fills it in and what the author writes is theirs');

  // ---- The chapter
  await click(button('Texto', '[data-testid=tr-tabs]'), 'No tab');
  await until(() => document.querySelector('[data-testid=tr-empty]'), 'The chapter without a translation');
  gate = new Promise((done) => { open = done; });
  await click(button('Traducir el capítulo'), 'No button to translate');
  await until(() => document.querySelector('[data-testid=tr-status][data-running]') && button('Parar'), 'Nothing says it is translating');
  await shot('3-traduciendo');
  open();
  await act(() => runner.settled());
  equal(runner.snapshot().error, undefined, 'The run');
  await until(() => sentence('target', 'The Parted Tower had'), 'The translation does not show');
  await rest(300);
  for (const row of all('[data-testid=tr-row]')) { const [a, b] = [...row.children].map((c) => c.getBoundingClientRect()); assert(a.top === b.top && a.width === b.width && b.left >= a.right, 'A paragraph and its translation are not side by side'); }
  await shot('4-texto');
  // The pun waits at the margin, level with its sentence.
  const pun = () => sentence('target', 'The Parted Tower had') ?? sentence('target', 'The Split Tower had') ?? sentence('target', 'The Tower of the Hand had');
  await press('j');
  const card = await until(() => document.querySelector<HTMLElement>('[data-testid=tr-note][data-open]'), 'J does not open what waits');
  await rest(450);
  assert(card.textContent!.includes('Juego de palabras') && Math.abs(card.getBoundingClientRect().top - pun()!.getClientRects()[0].top) < 24, `The note is not level with its sentence: ${card.getBoundingClientRect().top} ${pun()!.getClientRects()[0].top}`);
  const cards = all('[data-testid=tr-note]').map((c) => c.getBoundingClientRect()).sort((a, b) => a.top - b.top);
  for (let i = 1; i < cards.length; i++) assert(cards[i].top >= cards[i - 1].bottom, 'Two notes overlap');
  await shot('5-duda');
  await press('2');
  await until(() => sentence('target', 'The Tower of the Hand had') && document.querySelector('[data-testid=tr-told]')?.textContent!.startsWith('Frase guardada'), 'The second way out was not taken');
  await press('z');
  await until(() => sentence('target', 'The Parted Tower had'), 'Z does not take it back');
  passed.push('the chapter is translated with its progress in view, both texts keep level, and a pun is settled from the margin with a key and undone');

  // ---- A sentence
  await touch(sentence('source', 'Siguió subiendo'), 'subiendo');
  assert(document.querySelectorAll('[data-k][data-on]').length === 2, 'Touching one sentence does not light its pair');
  await press('e');
  const field = await until(() => document.querySelector<HTMLTextAreaElement>('[data-testid=tr-writer] textarea'), 'E does not open the sentence');
  equal(field.value, 'He went on climbing.', 'What is being written');
  await type(field, 'He kept climbing.'); await act(async () => { field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); });
  await until(() => sentence('target', 'He kept climbing.'), 'The sentence was not saved');
  await click(button('Otra versión'), 'No other version');
  await click(button('Pedir'), 'Nothing asks for it');
  await until(() => all('[data-testid=tr-options] button').length === 4 && button('Dejarla como está'), 'The other versions do not come');
  await shot('6-otra-version');
  await press('3');
  await until(() => sentence('target', 'Up he went.'), 'The other version was not taken');
  passed.push('touching a sentence lights its pair; it can be rewritten, or three other versions asked for');

  // ---- A word
  await touch(sentence('target', 'The Parted Tower had'), 'Parted');
  const word = await until(() => document.querySelector<HTMLElement>('[role=dialog]'), 'Touching a decided word shows nothing');
  assert(word.textContent!.includes('Torre Partida') && word.querySelectorAll('li').length === 3, `The word does not say where it is: ${word.textContent}`);
  await shot('7-palabra');
  await click(button('the Split Tower', '[role=dialog]'), 'The alternatives are not offered');
  await click(button('Cambiar en todo el libro', '[role=dialog]'), 'It cannot be changed');
  await until(() => all('[data-k][data-side] ins').some((i) => i.textContent === 'Split'), 'The change does not show in the text');
  await touch(all('[data-k][data-side][data-side=target]').find((s) => s.querySelector('ins'))!, 'Tower');
  await shot('8-cambios');
  await press('a');
  await until(() => sentence('target', 'The Split Tower had') && !sentence('target', 'The Split Tower had')!.querySelector('ins'), 'A does not keep it');
  await press('z');
  await until(() => all('[data-k][data-side] ins').length === 2, 'Z does not offer it again');
  await click(button('Conservar los'), 'They cannot be kept together');
  await until(() => !document.querySelector('[data-k][data-side] ins'), 'Some change is left');
  passed.push('a decided word opens with its reason and its places; changing it marks every sentence, to keep one by one or together');

  // ---- The original changes while the screen is open
  const c1 = (await db.writings.get('c1'))!;
  await act(async () => { await db.writings.update('c1', { content: c1.content.replace('comiéndose una mandarina', 'comiéndose una naranja'), updatedAt: Date.now() }); });
  await until(() => sentence('source', 'En algunos tramos')?.querySelector('ins')?.textContent === 'naranja', 'The change of the original does not show');
  equal(all('[data-k][data-side][data-side=target][data-state=stale]').length, 1, 'Old sentences');
  await touch(sentence('target', 'In places'), 'mandarin');
  await shot('9-original-cambiado');
  passed.push('when the manuscript changes the sentence shows what was touched and only its translation is marked');

  // ---- The other views
  await click(button('Palabras', '[data-testid=tr-tabs]'), 'No words'); await until(() => document.querySelector('[data-testid=tr-words] tbody tr'), 'No list of words'); await shot('10-palabras');
  await click(button('Avisos', '[data-testid=tr-tabs]'), 'No checks'); await shot('11-avisos');
  await click(button('Texto', '[data-testid=tr-tabs]'), 'No text');
  await click(button('Exportar'), 'No export'); await until(() => document.querySelector('[data-testid=tr-export]'), 'The export does not open'); await shot('12-exportar');
  await click(button('Cancelar', '[data-testid=tr-export]'), 'It cannot be closed');
  if (hooks.resize) {
    await hooks.resize(390, 844); await rest(300);
    equal(overflow(), 0, 'Overflow at 390');
    await shot('13-movil');
    await touch(sentence('target', 'In places'), 'finger'); await shot('14-movil-frase');
    for (const tab of ['Carta', 'Palabras', 'Avisos']) { await click(button(tab, '[data-testid=tr-tabs]'), tab); equal(overflow(), 0, `Overflow at 390 in ${tab}`); await shot(`15-movil-${tab.toLowerCase()}`); }
    await hooks.resize(1440, 900); await rest(200);
  }
  passed.push('words, checks and export open, and everything fits in 390 pixels');
  await act(async () => { root.unmount(); });
  runner.ask = null;
  return passed;
}
