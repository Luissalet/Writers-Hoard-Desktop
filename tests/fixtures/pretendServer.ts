// The pretend reader behind an address, the way a text model is served and the way
// the family's Hub passes one on: for the whole app, or for the live check
// without a model.
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { pretendAnswer, pretendNote } from './pretendReader';

export interface PretendServer { url: string; calls: Array<{ system: string; user: string }>; close: () => Promise<void> }

export async function pretendServer({ port = 0, delay = 0, other }: { port?: number; delay?: number; /** Anything else that is asked for; undefined is a 404. */ other?: (path: string, body: unknown) => unknown } = {}): Promise<PretendServer> {
  const calls: PretendServer['calls'] = [];
  const server = http.createServer((req, res) => {
    const json = (value: unknown) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); };
    const path = req.url ?? '/', more = (sent?: unknown) => { const answer = other?.(path, sent); if (answer === undefined) { res.writeHead(404); res.end('{}'); } else json(answer); };
    if (req.method === 'GET') { if (path.endsWith('/models')) json({ object: 'list', data: [{ id: 'pretend', object: 'model' }] }); else if (path === '/api/link/status') json({ llm: { available: true, model: 'pretend' } }); else more(); return; }
    let body = '';
    req.on('data', (part: Buffer) => { body += part.toString('utf8'); });
    req.on('end', () => void (async () => {
      const hub = path === '/api/link/chat';
      if (!hub && !path.endsWith('/chat/completions')) { more(JSON.parse(body || '{}')); return; }
      const asked = JSON.parse(body) as { messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>; stream?: boolean };
      const system = asked.messages[0]?.content ?? '', user = asked.messages.filter(({ role }) => role === 'user').at(-1)?.content ?? '';
      calls.push({ system, user });
      if (delay) await new Promise((done) => setTimeout(done, delay));
      // Only the readers are played; anybody else who asks gets a word.
      const text = system.includes('"answer"') ? JSON.stringify(pretendAnswer(asked.messages)) : system.includes('"happened"') ? JSON.stringify(pretendNote(asked.messages)) : 'Vale.';
      if (!asked.stream) { json({ model: 'pretend', choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: Math.round(user.length / 4), completion_tokens: Math.round(text.length / 4) } }); return; }
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      if (hub) {
        for (let i = 0; i < text.length; i += 300) res.write(`data: ${JSON.stringify({ type: 'text', delta: text.slice(i, i + 300) })}\n\n`);
        res.end(`data: ${JSON.stringify({ type: 'finish', finish_reason: 'stop', completed: true })}\n\n`);
        return;
      }
      for (let i = 0; i < text.length; i += 300) res.write(`data: ${JSON.stringify({ model: 'pretend', choices: [{ index: 0, delta: { content: text.slice(i, i + 300) }, finish_reason: null }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ model: 'pretend', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\n`);
      res.end('data: [DONE]\n\n');
    })());
  });
  await new Promise<void>((done) => server.listen(port, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`, calls, close: () => new Promise((done) => { server.close(() => done()); }) };
}
