// The model the passes run on: the project's own choice when it has one, the
// app's text model otherwise.
import { db } from '@/db';
import type { AiRouteSelection } from '@/services/aiRuntime/types';
import { aiApi } from '@/services/aiRuntime/client';
import { callAi, completeOnRoute } from '@/services/aiService';
import { useAiRuntimeStore } from '@/stores/aiRuntimeStore';
import { useAiStore } from '@/stores/aiStore';
import type { Ask } from './pipeline';

async function routeFor(projectId: string): Promise<AiRouteSelection | null> {
  const own = (await db.aiProjectSettings.get(projectId))?.chatRoute;
  if (own?.connectionId && own.modelId) return own;
  const store = useAiRuntimeStore.getState();
  if (!store.defaults.chat) await store.loadDefaults().catch(() => {});
  return useAiRuntimeStore.getState().defaults.chat ?? null;
}

export const modelFor = (projectId: string): Ask => async ({ system, user }, { maxTokens, temperature }) => {
  const route = await routeFor(projectId);
  return aiApi() && route ? completeOnRoute(route, system, user, maxTokens, { temperature }) : callAi(system, user, useAiStore.getState().config);
};
