// ============================================================================
// AI adapter — the family's own model, through the Hoard Hub (main process)
// ============================================================================
//
// `POST <hub>/api/link/chat` with the bridge's own token. The Hub decides which
// server answers (the household's cluster, a resident local model…), queues,
// and streams; this side never learns an address or a key. So the connection
// has one model, `HUB_MODEL_ID`, whose label is whatever the Hub is serving
// now: a route saved today still works after the model behind it changes.

import type {
  AiChatMessage,
  AiChatRequest,
  AiErrorCode,
  AiModelDescriptor,
  AiProbeResult,
  AiStreamEvent,
  AiToolCall,
} from '@/services/aiRuntime/types';
import { HUB_MODEL_ID } from '@/services/aiRuntime/constants';
import { getBridgeToken } from '../../aibridge/state';
import { defaultHubUrl } from '../../familySearch';
import { errorFromException, parseJsonSafe, request, requestJson, streamLines } from './http';
import type { AdapterContext, ProviderAdapter } from './types';

/** The Hub's own word for a failure → the gateway's. */
const ERROR_CODES: Record<string, AiErrorCode> = {
  no_model: 'no-model',
  model_away: 'no-model',
  invalid_model: 'model-missing',
  bad_request: 'bad-request',
  too_large: 'bad-request',
  timeout: 'timeout',
  gpu_busy: 'server-error',
  backend_error: 'server-error',
};
const DEFAULT_TIMEOUT_S = 600;
/** The Hub sends a heartbeat every few seconds, so silence this long means it is gone. */
const IDLE_MS = 180_000;

interface LinkStatus {
  llm?: { available?: boolean; model?: string | null; provider?: string | null; reason?: string };
  vision?: { available?: boolean };
}
interface HubEvent {
  type?: string;
  delta?: unknown;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  finish_reason?: string | null;
  completed?: boolean;
  error?: string;
  detail?: string;
  ms?: number;
}

function messagesPayload(messages: AiChatMessage[]): unknown[] {
  return messages.map((message) => {
    if (message.role === 'assistant' && message.toolCalls?.length) {
      return {
        role: 'assistant',
        content: message.content || null,
        tool_calls: message.toolCalls.map((call) => ({ id: call.id, type: 'function', function: { name: call.name, arguments: JSON.stringify(call.args ?? {}) } })),
      };
    }
    return message.role === 'tool'
      ? { role: 'tool', tool_call_id: message.toolCallId, content: message.content }
      : { role: message.role, content: message.content };
  });
}

async function status(ctx: AdapterContext, signal?: AbortSignal): Promise<LinkStatus> {
  return requestJson<LinkStatus>(`${defaultHubUrl()}/api/link/status`, { secret: ctx.secret ?? (await getBridgeToken()), signal, connectTimeoutMs: 10_000 });
}

async function listModels(ctx: AdapterContext, signal?: AbortSignal): Promise<AiModelDescriptor[]> {
  const { llm, vision } = await status(ctx, signal);
  if (!llm?.available) return [];
  return [{
    connectionId: ctx.connection.id,
    id: HUB_MODEL_ID,
    type: 'chat',
    label: llm.model ?? undefined,
    capabilities: vision?.available ? ['chat', 'streaming', 'tools', 'thinking', 'vision'] : ['chat', 'streaming', 'tools', 'thinking'],
  }];
}

async function probe(ctx: AdapterContext, signal?: AbortSignal): Promise<AiProbeResult> {
  const started = Date.now();
  try {
    const models = await listModels(ctx, signal);
    const latencyMs = Date.now() - started;
    return models.length ? { ok: true, latencyMs, models } : { ok: false, code: 'no-model', error: 'The Hub is running, but no text model is serving right now.', latencyMs };
  } catch (err) {
    const e = errorFromException(err, signal);
    return { ok: false, code: e.code, error: e.code === 'unreachable' ? 'The Hoard Hub is not running.' : e.message, latencyMs: Date.now() - started };
  }
}

async function chat(
  ctx: AdapterContext,
  req: AiChatRequest,
  emit: (event: AiStreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const body: Record<string, unknown> = {
    capability: 'llm',
    messages: messagesPayload(req.messages),
    stream: true,
    max_tokens: req.maxTokens ?? 4096,
    timeout_s: DEFAULT_TIMEOUT_S,
    effort: req.effort ?? (req.disableThinking === false ? 'medium' : 'off'),
  };
  if (req.temperature !== undefined) body.temperature = req.temperature;
  if (req.json !== undefined) body.json = req.json;
  if (req.task) body.task = req.task;
  if (req.fresh) body.fresh = true;
  if (req.turn) body.turn = req.turn;
  if (req.need) body.need = req.need;
  if (req.tools?.length) {
    body.tools = req.tools.map((tool) => ({ type: 'function', function: { name: tool.name, description: tool.description, parameters: tool.parameters } }));
  }

  let ended = false;
  const partial = new Map<number, { id: string; name: string; args: string }>();
  const clock = { first: 0, last: 0, chars: 0 };
  let usage: HubEvent['usage'];
  const tick = (length: number): void => {
    const now = Date.now();
    clock.first ||= now;
    clock.last = now;
    clock.chars += length;
  };
  const onEvent = (event: HubEvent): void => {
    if (ended) return;
    if (event.type === 'text' && typeof event.delta === 'string') {
      tick(event.delta.length);
      emit({ type: 'delta', text: event.delta });
    } else if (event.type === 'reasoning' && typeof event.delta === 'string') {
      tick(event.delta.length);
      emit({ type: 'reasoning', text: event.delta });
    } else if (event.type === 'tool_call' && event.delta && typeof event.delta === 'object') {
      const fragment = event.delta as { index?: number; id?: string; name?: string; arguments?: string; function?: { name?: string; arguments?: string } };
      const call = partial.get(fragment.index ?? 0) ?? { id: '', name: '', args: '' };
      call.id ||= fragment.id ?? '';
      call.name ||= fragment.function?.name ?? fragment.name ?? '';
      call.args += fragment.function?.arguments ?? fragment.arguments ?? '';
      partial.set(fragment.index ?? 0, call);
    } else if (event.type === 'usage' && event.usage) {
      usage = event.usage;
    } else if (event.type === 'finish') {
      ended = true;
      const calls: AiToolCall[] = [...partial.entries()].sort((a, b) => a[0] - b[0]).filter(([, call]) => call.name)
        .map(([index, call]) => ({ id: call.id || `call_${Date.now().toString(36)}_${index}`, name: call.name, args: parseJsonSafe<Record<string, unknown>>(call.args) ?? (call.args.trim() ? { _raw: call.args } : {}) }));
      for (const call of calls) emit({ type: 'tool-call', call });
      const counted = event.usage ?? usage;
      const tokens = counted?.completion_tokens ?? Math.round(clock.chars / 3.6);
      const span = clock.last - clock.first;
      if (tokens > 0) emit({ type: 'usage', usage: { promptTokens: counted?.prompt_tokens, completionTokens: tokens, ...(span > 200 ? { evalDurationMs: span, tokensPerSecond: tokens / (span / 1000) } : {}), approximate: true } });
      emit({ type: 'done', finishReason: calls.length ? 'tool-calls' : event.finish_reason === 'length' || event.completed === false ? 'length' : 'stop' });
    } else if (event.type === 'error') {
      ended = true;
      emit({ type: 'error', code: ERROR_CODES[event.error ?? ''] ?? 'server-error', message: event.detail || event.error || 'The Hub could not finish the answer.' });
    }
  };

  try {
    const res = await request(`${defaultHubUrl()}/api/link/chat`, {
      body, secret: ctx.secret ?? (await getBridgeToken()), signal, connectTimeoutMs: 60_000, headers: { Accept: 'text/event-stream' },
    });
    if (!res.ok) {
      const answer = parseJsonSafe<HubEvent>(await res.text()) ?? {};
      emit({ type: 'error', code: res.status === 401 ? 'unauthorized' : ERROR_CODES[answer.error ?? ''] ?? 'server-error', message: answer.detail || answer.error || `The Hub answered HTTP ${res.status}.` });
      return;
    }
    emit({ type: 'started', connectionId: ctx.connection.id, modelId: req.modelId });
    await streamLines(res, (line) => {
      if (!line.startsWith('data:')) return;
      const event = parseJsonSafe<HubEvent>(line.slice(5).trim());
      if (event) onEvent(event);
    }, { signal, idleTimeoutMs: IDLE_MS });
    if (signal.aborted) { emit({ type: 'cancelled' }); return; }
    if (!ended) emit({ type: 'error', code: 'bad-response', message: 'The Hub closed the answer before it was finished.' });
  } catch (err) {
    if (ended) return;
    const e = errorFromException(err, signal);
    emit(signal.aborted && e.code !== 'timeout' ? { type: 'cancelled' } : { type: 'error', code: e.code, message: e.code === 'unreachable' ? 'The Hoard Hub is not running.' : e.message });
  }
}

export const hubAdapter: ProviderAdapter = { probe, listModels, chat };
