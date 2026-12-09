import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { constants, createGzip } from 'node:zlib';

const events = new Map();
for (const size of [512, 4096, 16384, 65536]) {
  const text = '<h3>Search result</h3>';
  events.set(`${size}/repetitive`, `data: ${text.repeat(Math.ceil(size / text.length)).slice(0, size)}\n\n`);
  events.set(`${size}/random`, `data: ${randomBytes(size).toString('base64').slice(0, size)}\n\n`);
}
const modes = ['gzip', 'flush', 'identity'];
const server = createServer((request, response) => {
  const [, size, kind, mode] = request.url.split('/');
  const event = events.get(`${size}/${kind}`);
  if (!event || !modes.includes(mode)) {
    response.writeHead(404).end();
    return;
  }
  const output = mode === 'identity' ? response : createGzip();
  response.setHeader('Content-Type', 'text/event-stream');
  if (output !== response) {
    response.setHeader('Content-Encoding', 'gzip');
    output.pipe(response);
  }
  response.flushHeaders();
  output.write(event);
  if (mode === 'flush') output.flush(constants.Z_SYNC_FLUSH);
  setTimeout(() => output.end('data: end\n\n'), 100);
});

async function measure(url, expectedEvent) {
  const start = performance.now();
  const reply = await fetch(url);
  const reader = reply.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let elapsed;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (elapsed !== undefined) continue;
    text += decoder.decode(value, { stream: true });
    if (!text.includes('\n\n')) continue;
    elapsed = Math.round(performance.now() - start);
    if (!text.startsWith(expectedEvent)) throw new Error('Unexpected first SSE event');
  }
  if (elapsed === undefined) throw new Error('Incomplete first SSE event');
  return elapsed;
}

server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const results = [];
  for (const [payload, event] of events) {
    const row = { payload };
    for (const mode of modes) {
      row[mode] = await measure(`http://127.0.0.1:${server.address().port}/${payload}/${mode}`, event);
    }
    results.push(row);
  }
  console.table(results);
} finally {
  server.closeAllConnections();
  server.close();
}
