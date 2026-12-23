// The book as a thing: set in pages, with its cover and its EPUB.
import { OpenChapter, PressButton, PressPage, PrintedPanel } from '../press/slots';
import type { WritingsExtra } from './types';

export const bookExtras: readonly WritingsExtra[] = [{ id: 'press', Below: OpenChapter, ListActions: PressButton, Panel: PrintedPanel, pages: { press: PressPage } }];
