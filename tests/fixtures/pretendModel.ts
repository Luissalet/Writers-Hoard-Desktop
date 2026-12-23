// The app's text model, played by the pretend reader. Imported first: the
// runtime client listens to the desktop bridge as soon as it loads.
import type { AiChatRequest, AiStreamEvent } from '@/services/aiRuntime/types';
import { pretendAnswer, pretendNote } from './pretendReader';

type Payload = { requestId: string; event: AiStreamEvent };
const listeners = new Set<(payload: Payload) => void>();
const cancelled = new Set<string>();
export const pretendModel = { on: true, calls: 0, delay: 0, requests: [] as AiChatRequest[] };

const emit = (requestId: string, event: AiStreamEvent) => listeners.forEach((listener) => listener({ requestId, event }));
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const connection = { id: 'builtin-hub', name: 'Hub', kind: 'hub', baseUrl: '', enabled: true, hasSecret: false, locality: 'lan', modelTypes: ['chat'], pinnedModels: [], builtin: true, status: 'online' };

const ai = {
  listConnections: async () => [connection], getDefaults: async () => ({ chat: { connectionId: 'builtin-hub', modelId: 'hub' } }), listModels: async () => ({ ok: true, models: [] }),
  onStream: (listener: (payload: Payload) => void) => { listeners.add(listener); return () => listeners.delete(listener); }, onImageDone: () => () => undefined,
  chat: async (requestId: string, request: AiChatRequest) => {
    pretendModel.calls++;
    pretendModel.requests.push(structuredClone(request));
    void (async () => {
      await wait(pretendModel.delay);
      if (cancelled.has(requestId)) { emit(requestId, { type: 'cancelled' }); return; }
      if (!pretendModel.on) { emit(requestId, { type: 'error', code: 'unreachable', message: 'off' }); return; }
      const messages = request.messages as Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      const text = JSON.stringify(messages[0].content.includes('"answer"') ? pretendAnswer(messages) : pretendNote(messages));
      emit(requestId, { type: 'started', connectionId: 'builtin-hub', modelId: 'hub' });
      for (let i = 0; i < text.length; i += 400) emit(requestId, { type: 'delta', text: text.slice(i, i + 400) });
      emit(requestId, { type: 'done', finishReason: 'stop' });
    })();
    return { ok: true, requestId };
  },
  cancel: async (requestId: string) => { cancelled.add(requestId); return true; },
};
const target = window as unknown as { electronAPI?: Record<string, unknown> };
target.electronAPI = { ...(target.electronAPI ?? {}), ai };
