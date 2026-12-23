// What a feature needs to stand beside a chapter without touching WritingsView:
// it says here where it appears, and the view gives it the chapter as it is.
import type { ComponentType, RefObject } from 'react';
import type { Editor } from '@tiptap/react';
import type { Project, Writing } from '@/types';
import type { DialogueAnchor } from '../../voice/dialogue';

/** The open chapter, for whatever stands beside it. */
export interface ChapterContext {
  projectId: string;
  /** Named era, or undefined in the shared base. */
  eraId?: string;
  project?: Project;
  /** The chapter's row; its text on screen is `content` and `title`. */
  writing: Writing;
  writings: Writing[];
  title: string;
  content: string;
  editor: Editor | null;
  /** The box that holds the page, to place something at a line of it. */
  surface: RefObject<HTMLDivElement | null>;
  focusMode: boolean;
  locale: 'es' | 'en';
  /** Write what is on screen to the library now; false when it could not. */
  save: () => Promise<boolean>;
  update: (id: string, changes: Partial<Writing>) => Promise<void>;
  /** The paragraph the cursor is in, from 0; undefined when nobody has placed it. */
  cursorParagraph: () => number | undefined;
  /** Go to some words of this chapter or of another one. */
  openPassage: (writingId: string, quote: string, start?: number, dialogue?: DialogueAnchor) => void;
  /** Leave the chapter for one of the pages below; closing it comes back here. */
  openPage: (param: string, value?: string, more?: Record<string, string>) => void;
  /** Anywhere in the app. The chapter is saved on the way out. */
  navigate: (to: string) => void;
}
export type ChapterSlot = ComponentType<{ chapter: ChapterContext }>;

/** A page that takes the whole view, named by a parameter of the address: `/writings?<param>=<value>`. */
export interface WritingsPageProps {
  projectId: string;
  eraId?: string;
  manuscriptId: string;
  writings: Writing[];
  value: string;
  params: URLSearchParams;
  /** The chapter it was opened from, if any. */
  writingId?: string;
  /** Back to that chapter (or to the one given), or to the list. */
  onClose: (writingId?: string) => void;
  onOpenPassage: (writingId: string, quote?: string) => void;
  /** Change the parameters of the address without leaving the page. */
  onGo: (params: Record<string, string>) => void;
}

/** What one feature adds to the chapter view. Every part is optional, and one that draws nothing leaves no trace. */
export interface WritingsExtra {
  id: string;
  /** Buttons at the end of the row «Generar resumen · Extraer personajes». */
  Actions?: ChapterSlot;
  /** Over the page, under the chapter's fields: a line that is there only while it has something to say. */
  Above?: ChapterSlot;
  /** Right under the page, in focus mode too. */
  Below?: ChapterSlot;
  /** Another folded panel at the end of the column beside the chapter. */
  Panel?: ChapterSlot;
  /** Buttons at the end of the row over the list of chapters. */
  ListActions?: ComponentType<{ projectId: string; eraId?: string; manuscriptId: string; writings: Writing[]; openPage: (param: string, value?: string) => void }>;
  pages?: Record<string, ComponentType<WritingsPageProps>>;
}
