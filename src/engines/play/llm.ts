// The model of the app, as the game engine asks for it. The Hub's model comes
// first (it is what the whole family uses); without it, the text model chosen
// in AI settings, then the best local one.
import { chatStream } from '@/services/aiRuntime/client';
import { BUILTIN_HUB_ID, HUB_MODEL_ID } from '@/services/aiRuntime/constants';
import type { AiChatRequest, AiRouteSelection } from '@/services/aiRuntime/types';
import { localFallbackRoute } from '@/services/aiService';
import { useAiRuntimeStore } from '@/stores/aiRuntimeStore';
import { PlayError } from './core/turn';
import type { Llm } from './core/types';

let chosen: { route: AiRouteSelection; at: number } | null = null;

async function playRoute(): Promise<AiRouteSelection> {
  if (chosen && Date.now() - chosen.at < 60_000) return chosen.route;
  const store = useAiRuntimeStore.getState();
  const hub = await store.loadModels(BUILTIN_HUB_ID, true).catch(() => []);
  if (!Object.keys(store.defaults).length) await store.loadDefaults();
  const picked = useAiRuntimeStore.getState().defaults.chat;
  const route = hub.length ? { connectionId: BUILTIN_HUB_ID, modelId: HUB_MODEL_ID }
    : picked && picked.connectionId !== BUILTIN_HUB_ID ? picked : await localFallbackRoute({ connectionId: BUILTIN_HUB_ID, modelId: HUB_MODEL_ID });
  if (!route) throw new PlayError('model', 'no-model');
  chosen = { route, at: Date.now() };
  return route;
}

/** Whether there is a model to play with, and which. */
export async function playModel(): Promise<{ route: AiRouteSelection; label: string } | null> {
  try {
    const route = await playRoute();
    const model = useAiRuntimeStore.getState().modelsByConnection[route.connectionId]?.models.find((row) => row.id === route.modelId);
    return { route, label: model?.label ?? route.modelId };
  } catch { return null; }
}

function stream(request: AiChatRequest, onText: (piece: string) => void, signal?: AbortSignal): Promise<{ text: string; cut: boolean }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new PlayError('stopped', 'stopped')); return; }
    let text = '';
    const handle = chatStream(request, (event) => {
      if (event.type === 'delta') { text += event.text; onText(event.text); return; }
      if (event.type === 'done') { signal?.removeEventListener('abort', stop); resolve({ text, cut: event.finishReason === 'length' }); }
      else if (event.type === 'cancelled') { signal?.removeEventListener('abort', stop); reject(new PlayError('stopped', 'stopped')); }
      else if (event.type === 'error') {
        signal?.removeEventListener('abort', stop);
        chosen = null;
        reject(new PlayError('model', event.code === 'no-model' || event.code === 'unreachable' ? 'no-model' : event.message));
      }
    });
    const stop = () => handle.cancel();
    signal?.addEventListener('abort', stop, { once: true });
  });
}

/** The first whole JSON object in an answer, fenced or not. */
export function looseJson(text: string): unknown {
  const clean = text.replace(/<think>[\s\S]*?<\/think>/g, '');
  try { return JSON.parse(clean); } catch { /* look for it inside */ }
  for (let at = clean.indexOf('{'); at >= 0; at = clean.indexOf('{', at + 1)) {
    let depth = 0, quoted = false;
    for (let to = at; to < clean.length; to += 1) {
      const char = clean[to];
      if (quoted) { if (char === '\\') to += 1; else if (char === '"') quoted = false; continue; }
      if (char === '"') quoted = true;
      else if (char === '{') depth += 1;
      else if (char === '}' && (depth -= 1) === 0) { try { return JSON.parse(clean.slice(at, to + 1)); } catch { break; } }
    }
  }
  return undefined;
}

export const appLlm: Llm = {
  async json(call, signal) {
    const route = await playRoute(), hub = route.connectionId === BUILTIN_HUB_ID;
    // Other servers get the shape in words; the Hub passes it on as a schema and says it too.
    const system = hub ? call.system : `${call.system}\n\nAnswer with one JSON object only, with exactly this shape:\n${JSON.stringify(call.schema)}`;
    const { text, cut } = await stream({
      ...route, messages: [{ role: 'system', content: system }, { role: 'user', content: call.user }], maxTokens: call.maxTokens, temperature: call.temperature, effort: call.effort ?? 'off', json: call.schema,
    }, () => undefined, signal);
    const value = looseJson(text);
    if (value === undefined) throw new PlayError('model', cut ? 'The answer was cut short.' : 'The answer was not readable.');
    return value;
  },
  async prose(call, onText, signal) {
    const route = await playRoute();
    const { text } = await stream({ ...route, messages: [{ role: 'system', content: call.system }, { role: 'user', content: call.user }], maxTokens: call.maxTokens, temperature: call.temperature, effort: 'off' }, onText, signal);
    return text;
  },
};
