// The app's text model as the readers use it: the project's own choice or the
// default one, streamed so a reading can be stopped halfway.
import { chatStream } from '@/services/aiRuntime/client';
import { BUILTIN_HUB_ID } from '@/services/aiRuntime/constants';
import type { AiChatRequest, AiErrorCode, AiRouteSelection } from '@/services/aiRuntime/types';
import { routeLabel } from '@/services/aiService';
import { sanitizeModelText } from '@/services/aiText';
import { getProjectSettings } from '@/services/copilot/threads';
import { useAiRuntimeStore } from '@/stores/aiRuntimeStore';
import type { AskModel } from './reading';
import { ModelDown } from './run';

export interface ReadersModel { ask: AskModel; label: string; /** Readings at the same time. */ lanes: number; remote: boolean }

/** Nothing will change by asking again now. */
const OFF: ReadonlySet<AiErrorCode> = new Set<AiErrorCode>(['no-connection', 'connection-disabled', 'no-model', 'model-missing', 'unreachable']);
const WAITS = [3_000, 12_000];

const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((done, fail) => {
  const id = setTimeout(done, ms);
  signal?.addEventListener('abort', () => { clearTimeout(id); fail(signal.reason); }, { once: true });
});

interface Failure { code: AiErrorCode; message: string }
function once(request: AiChatRequest, signal?: AbortSignal): Promise<string | Failure> {
  return new Promise((done, fail) => {
    let text = '';
    const handle = chatStream(request, (event) => {
      if (event.type === 'delta') text += event.text;
      else if (event.type === 'done') done(text);
      else if (event.type === 'error') done({ code: event.code, message: event.message });
      else if (event.type === 'cancelled') fail(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    });
    if (signal?.aborted) handle.cancel(); else signal?.addEventListener('abort', () => handle.cancel(), { once: true });
  });
}

/** Reading is work nobody waits for; a question to a reader is. */
export async function readersModel(projectId: string, what: 'read' | 'ask' = 'read'): Promise<ReadersModel> {
  const store = useAiRuntimeStore.getState();
  await Promise.all([store.connectionsLoaded ? undefined : store.loadConnections(), Object.keys(store.defaults).length ? undefined : store.loadDefaults()]);
  const settings = await getProjectSettings(projectId), state = useAiRuntimeStore.getState();
  const route: AiRouteSelection | undefined = settings.chatRoute ?? state.defaults.chat;
  const connection = route && state.connections.find(({ id }) => id === route.connectionId);
  if (!route || !connection?.enabled) throw new ModelDown('no-connection', 'no-connection');
  let json: AiChatRequest['json'] = true;
  const ask: AskModel = async (messages, { maxTokens, signal }) => {
    for (let i = 0; ; i++) {
      const answer = await once({ ...route, messages, maxTokens, temperature: 0.9, effort: 'off', ...(what === 'read' ? { task: 'beta-readers', need: 'back' as const } : { task: 'beta-reader-answer' }), ...(json ? { json } : {}) }, signal);
      if (typeof answer === 'string') return { text: sanitizeModelText(answer), model: routeLabel(route) };
      if (OFF.has(answer.code)) throw new ModelDown(answer.code, answer.message);
      // A server that does not know how to be held to JSON still knows how to write it.
      if (answer.code === 'bad-request' && json) { json = undefined; continue; }
      if (i >= WAITS.length) throw new ModelDown(answer.code, answer.message);
      await pause(WAITS[i], signal);
    }
  };
  return { ask, label: routeLabel(route), lanes: connection.id === BUILTIN_HUB_ID || connection.locality === 'remote' ? 4 : connection.locality === 'lan' ? 3 : 1, remote: connection.locality === 'remote' };
}
