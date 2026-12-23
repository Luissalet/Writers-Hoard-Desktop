// ============================================================================
// AI bridge — the one door every tool call goes through (main process)
// ============================================================================
//
// Before this module, the HTTP route did the lookup, the write switch, the
// relay and the audit line inline, and the copilot would have had to copy all
// of it — the exact divergence tasks/lessons.md #23 forbids. Now the route,
// the MCP adapter (through the route) and the copilot's agent loop all call
// `executeTool` and get the same verdicts, the same audit trail and the same
// undo handle. The logic itself lives in src/services/aiRuntime/executorCore
// (pure, tested in the critical suite); this file only wires the real relay,
// the real switch and the real audit log.

import { createToolExecutor } from '@/services/aiRuntime/executorCore';
import { callRenderer } from './rpc';
import { appendAudit, getBridgeConfig } from './state';
import { executeDocumentTool, isNativeDocumentTool } from '../documents/nativeDocumentService';
import { fictionService, isFictionTool } from '../fiction/service';
import { publishingService, isPublishingTool } from '../publishing/service';
import { withFileBytes } from './files';

export type { ExecuteOptions, ExecuteResult, ToolCall } from '@/services/aiRuntime/executorCore';

async function callWindow(tool: string, args: Record<string, unknown>, timeoutMs?: number) {
  const ready = await withFileBytes(tool, args);
  return 'error' in ready ? { ok: false, code: 'bad-args', error: ready.error } : callRenderer(tool, ready.args, timeoutMs);
}

export const executeTool = createToolExecutor({
  writesEnabled: async () => (await getBridgeConfig()).writesEnabled,
  relay: (tool, args, timeoutMs) => isPublishingTool(tool)
    ? publishingService().tool(tool, args)
    : isFictionTool(tool)
    ? fictionService().tool(tool, args)
    : isNativeDocumentTool(tool)
    ? executeDocumentTool(tool, args, timeoutMs)
    : callWindow(tool, args, timeoutMs),
  audit: (line) => appendAudit(line),
});
