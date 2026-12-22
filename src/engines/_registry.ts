// ============================================
// Engine Registry — Central manifest for all engines
// ============================================

import {
  Globe, Lightbulb, MessageSquare,
  BookUser, Video, PenLine, Sparkles,
  Earth,
} from 'lucide-react';
import type { EngineDefinition, ProjectMode, ProjectModeConfig } from './_types';
import { registerEntityResolver } from './_shared/entityResolverRegistry';

// ---------------------------------------------------------------------------
// Registry store
// ---------------------------------------------------------------------------

const ENGINE_REGISTRY: Map<string, EngineDefinition> = new Map();

export function registerEngine(engine: EngineDefinition): void {
  ENGINE_REGISTRY.set(engine.id, engine);
}

export function getEngine(id: string): EngineDefinition | undefined {
  return ENGINE_REGISTRY.get(id);
}

export function getAllEngines(): EngineDefinition[] {
  return Array.from(ENGINE_REGISTRY.values());
}

export function getEnginesForMode(mode: ProjectMode): EngineDefinition[] {
  const config = PROJECT_MODES.find(m => m.id === mode);
  if (!config) return getAllEngines();
  return config.defaultEngines
    .map(id => ENGINE_REGISTRY.get(id))
    .filter(Boolean) as EngineDefinition[];
}

export function getSuggestedEnginesForMode(mode: ProjectMode): EngineDefinition[] {
  const config = PROJECT_MODES.find(m => m.id === mode);
  if (!config) return [];
  return config.suggestedEngines
    .map(id => ENGINE_REGISTRY.get(id))
    .filter(Boolean) as EngineDefinition[];
}

export function getEnginesByIds(ids: string[]): EngineDefinition[] {
  return ids
    .map(id => ENGINE_REGISTRY.get(id))
    .filter(Boolean) as EngineDefinition[];
}

// ---------------------------------------------------------------------------
// Project Modes — presets for different writer types
// ---------------------------------------------------------------------------

export const PROJECT_MODES: ProjectModeConfig[] = [
  {
    // MVP starter preset — leanest possible first-run experience.
    // Only 3 default engines so users can start writing immediately and
    // discover the rest via EngineManager when they need them.
    id: 'essentials',
    name: 'Essentials',
    description: 'Start writing immediately — add more tools as you need them',
    icon: Sparkles,
    color: '#e8c577',
    defaultEngines: ['writings', 'codex', 'outline'],
    suggestedEngines: ['notes', 'timeline', 'diary', 'writing-stats', 'character-arc', 'worldgen', 'play'],
  },
  {
    id: 'novelist',
    name: 'Novelist',
    description: 'Fiction writers: novels, short stories, sagas',
    icon: PenLine,
    color: '#c4973b',
    defaultEngines: ['writings', 'codex', 'timeline', 'board', 'maps', 'gallery', 'outline', 'play'],
    suggestedEngines: ['worldgen', 'real-atlas', 'storyboard', 'notes', 'diary', 'writing-stats', 'character-arc', 'relationships', 'seeds', 'pov-audit', 'dictionary', 'translation'],
  },
  {
    // Fiction set in the real world — as it is, or with deliberate changes
    // (historical novels, crime in a real city, alternate history). The atlas
    // holds the places and the departures; the rest is the novelist's kit.
    id: 'realist',
    name: 'Realist',
    description: 'Fiction in the real world, or the real world with changes',
    icon: Earth,
    color: '#3f8f7a',
    defaultEngines: ['writings', 'codex', 'real-atlas', 'timeline', 'outline', 'scrapper', 'gallery'],
    suggestedEngines: ['biography', 'inquiry', 'board', 'notes', 'diary', 'writing-stats', 'character-arc', 'relationships', 'seeds', 'pov-audit', 'maps'],
  },
  {
    id: 'biographer',
    name: 'Biographer',
    description: 'Real or fictional biographies',
    icon: BookUser,
    color: '#4a7ec4',
    defaultEngines: ['biography', 'timeline', 'codex', 'gallery', 'scrapper', 'board'],
    suggestedEngines: ['writings', 'real-atlas', 'inquiry', 'notes', 'diary', 'outline', 'writing-stats', 'relationships'],
  },
  {
    id: 'reporter',
    name: 'Reporter',
    description: 'Investigative journalism, research',
    icon: Globe,
    color: '#c4463a',
    defaultEngines: ['scrapper', 'inquiry', 'timeline', 'board', 'codex', 'gallery', 'notes'],
    suggestedEngines: ['writings', 'real-atlas', 'biography', 'writing-stats', 'relationships'],
  },
  {
    id: 'playwright',
    name: 'Playwright',
    description: 'Theater, screenwriting, dialog-heavy work',
    icon: MessageSquare,
    color: '#7c5cbf',
    defaultEngines: ['dialog-scene', 'codex', 'timeline', 'storyboard', 'board', 'outline'],
    suggestedEngines: ['gallery', 'writings', 'notes', 'writing-stats', 'character-arc', 'relationships', 'seeds', 'pov-audit'],
  },
  {
    id: 'content-creator',
    name: 'Content Creator',
    description: 'YouTubers, podcasters, video planners',
    icon: Video,
    color: '#4a9e6d',
    defaultEngines: ['video-planner', 'storyboard', 'gallery', 'scrapper', 'timeline'],
    suggestedEngines: ['board', 'notes', 'dialog-scene', 'outline', 'writing-stats'],
  },
  {
    id: 'custom',
    name: 'Custom',
    description: 'Pick your own engines',
    icon: Lightbulb,
    color: '#d4a843',
    defaultEngines: [],
    suggestedEngines: [],
  },
];

// Re-export entity resolver registration
export { registerEntityResolver };

// Re-export types
export type { EngineDefinition, ProjectMode, ProjectModeConfig, EngineComponentProps, EngineCategory, EntityPreview } from './_types';
