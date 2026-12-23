import { lazy } from 'react';

// ============================================
// Translation — the book in another language
// ============================================
//
// The letter every page is translated under, the passes, the two texts side
// by side and the words with a decision. The work is in services/translation;
// this engine is the screen over it.

import { Languages } from 'lucide-react';
import type { EngineDefinition } from '@/engines/_types';
import { registerEngine } from '@/engines/_registry';
import { registerBackupStrategy, makeSimpleBackupStrategy } from '@/engines/_shared';

const TranslationEngine = lazy(() => import('./components/TranslationEngine'));

const translationEngine: EngineDefinition = {
  id: 'translation',
  name: 'Translation',
  description: 'The book in another language, sentence by sentence beside the original',
  icon: Languages,
  category: 'core',
  tables: {
    translations: 'id, projectId, updatedAt',
    translatedChapters: 'id, projectId, writingId, translationId, [translationId+updatedAt]',
  },
  component: TranslationEngine,
};

registerEngine(translationEngine);

// Backup: plain JSON per table under {projectDir}/translation/. Text, ids and numbers only.
registerBackupStrategy(makeSimpleBackupStrategy({
  engineId: 'translation',
  tables: ['translations', 'translatedChapters'],
}));

export { translationEngine };
