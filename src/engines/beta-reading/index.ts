import { lazy } from 'react';

// ============================================
// Beta reading — engine registration
// ============================================
//
// Two ways of being read before publishing. A group of invented readers goes
// through the book in order, each with their own memory and without knowing what
// comes (src/services/readers). And chosen chapters go to people as one page,
// whose comments come back anchored to a quote (src/services/betaReading).

import { BookOpenCheck } from 'lucide-react';
import type { EngineDefinition } from '@/engines/_types';
import { registerEngine } from '@/engines/_registry';
import { registerBackupStrategy, makeSimpleBackupStrategy } from '@/engines/_shared';

const BetaReadingEngine = lazy(() => import('./components/BetaReadingEngine'));

const betaReadingEngine: EngineDefinition = {
  id: 'beta-reading',
  name: 'Beta reading',
  description: 'Readers who go through the book in order without knowing the end, and chapters sent to people whose comments come back anchored to the text',
  icon: BookOpenCheck,
  category: 'core',
  tables: {
    betaPackages: 'id, projectId, version, createdAt',
    betaResponses: 'id, projectId, packageId, reader',
    betaComments: 'id, projectId, writingId, packageId, responseId, createdAt',
    betaReaders: 'id, projectId, [projectId+manuscriptId]',
    betaReadings: 'id, projectId, readerId, writingId, [projectId+manuscriptId]',
    betaTalks: 'id, projectId, readerId, [projectId+manuscriptId]',
    betaReadingStates: 'id, projectId, [projectId+manuscriptId]',
  },
  component: BetaReadingEngine,
};

registerEngine(betaReadingEngine);

// Backup: plain JSON per table under {projectDir}/beta-reading/. Every row is
// scoped by projectId and holds only text, ids and numbers.
registerBackupStrategy(makeSimpleBackupStrategy({
  engineId: 'beta-reading',
  tables: ['betaPackages', 'betaResponses', 'betaComments', 'betaReaders', 'betaReadings', 'betaTalks', 'betaReadingStates'],
}));

export { betaReadingEngine };
