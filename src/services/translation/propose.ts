// The letter with the model's own proposal, for whatever the author has not
// written. Asked once, when it is made, and again when the author wants it.
import type { Ask } from './pipeline';
import { charterPrompt, readCharter } from './prompts';
import { loadBook, proposeFor, updateTranslation, type TranslationReceipt } from './store';
import { modelFor } from './model';

export async function refreshCharter(translationId: string, locale: 'es' | 'en', options: { ask?: Ask | null; model?: boolean } = {}): Promise<TranslationReceipt> {
  const book = await loadBook(translationId), { translation, facts } = await proposeFor(book.translation, locale);
  const fields = ({ title, charter, terms }: Pick<typeof translation, 'title' | 'charter' | 'terms'>) => ({ title, charter, terms });
  if (options.model === false) return updateTranslation(translationId, () => fields(translation), 'ai');
  const answer = await (options.ask ?? modelFor(book.project.id))(charterPrompt({ ...book, translation }, facts, locale), { maxTokens: 9000, temperature: 0.5, step: 'draft' });
  // Written while the model was thinking: the author's word stays.
  return updateTranslation(translationId, (now) => fields(readCharter(answer, { ...translation, title: now.title || translation.title, charter: { ...translation.charter, ...(now.charter.own ? { own: now.charter.own, ...Object.fromEntries(now.charter.own.filter((key) => key in now.charter).map((key) => [key, now.charter[key as keyof typeof now.charter]])) } : {}) } })), 'ai');
}
