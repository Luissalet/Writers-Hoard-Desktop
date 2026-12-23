import { registerBackupStrategy, makeSimpleBackupStrategy } from '@/engines/_shared';

// Games and translations are kept in the library and worked on through the bridge. They travel in every
// backup from here; an engine that brings its screen registers the same strategy again, and that is fine.
registerBackupStrategy(makeSimpleBackupStrategy({ engineId: 'play', tables: ['playGames', 'playPages'] }));
registerBackupStrategy(makeSimpleBackupStrategy({ engineId: 'translation', tables: ['translations', 'translatedChapters'] }));
