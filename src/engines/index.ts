// ============================================
// Engine System — Initialization
// ============================================

// Import all engine definitions to register them
import '@/engines/codex';
import '@/engines/writings';
import '@/engines/timeline';
import '@/engines/board';
import '@/engines/maps';
import '@/engines/gallery';
import '@/engines/storyboard';
import '@/engines/dialog-scene';
import '@/engines/video-planner';
import '@/engines/scrapper';
import '@/engines/biography';
import '@/engines/diary';
import '@/engines/notes';
import '@/engines/outline';
import '@/engines/writing-stats';
import '@/engines/character-arc';
import '@/engines/relationships';
import '@/engines/genealogy';
import '@/engines/seeds';
import '@/engines/pov-audit';
import '@/engines/annotations';
import '@/engines/worldgen';
import '@/engines/image-studio';
import '@/engines/real-atlas';
import '@/engines/inquiry';
import '@/engines/beta-reading';
import '@/engines/translation';
import '@/engines/fiction';
import '@/engines/play';
import '@/engines/dictionary';
import '@/engines/model-viewer';
import '@/engines/tables';
import '@/engines/media';
import '@/engines/archive';
import '@/engines/character-sheets';
import '@/engines/radar';
import '@/services/projectToolsBackup';
import '@/services/copilot/backup';
import {registerInstalledLocalTools} from './local/bootstrap';
registerInstalledLocalTools();
import { registerFallbackAnchorAdapters } from '@/engines/_shared/anchoring/registerFallbackAdapters';
registerFallbackAnchorAdapters();

// Dev-mode guardrail: warn if any engine's tables slipped through the backup net.
import { assertBackupCoverage } from '@/engines/_shared/assertBackupCoverage';
assertBackupCoverage();

// Re-export registry functions and types for consumer code
export {
  registerEngine,
  getEngine,
  getAllEngines,
  getEnginesForMode,
  getSuggestedEnginesForMode,
  getEnginesByIds,
  PROJECT_MODES,
  type EngineDefinition,
  type ProjectMode,
  type ProjectModeConfig,
  type EngineComponentProps,
  type EngineCategory,
  type EntityPreview,
} from './_registry';
