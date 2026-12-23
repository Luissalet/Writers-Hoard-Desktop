import { lazy } from 'react';
import { DoorOpen } from 'lucide-react';
import type { EngineDefinition } from '@/engines/_types';
import { registerEngine } from '@/engines/_registry';
import { makeSimpleBackupStrategy, registerBackupStrategy } from '@/engines/_shared';

const PlayEngine = lazy(() => import('./components/PlayEngine'));

const playEngine: EngineDefinition = {
  id: 'play',
  name: 'Play your novel',
  description: 'Play a game as a character of this project, with dice, clues and several endings',
  icon: DoorOpen,
  category: 'creative',
  tables: {
    playGames: 'id, projectId, updatedAt',
    playPages: 'id, projectId, gameId, parent',
  },
  component: PlayEngine,
};

registerEngine(playEngine);
registerBackupStrategy(makeSimpleBackupStrategy({ engineId: 'play', tables: ['playGames', 'playPages'] }));

export { playEngine };
