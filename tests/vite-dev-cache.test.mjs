import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer as createTcpServer } from 'node:net';
import { createServer } from 'vite';

const findFreePort = () => new Promise((resolve, reject) => {
  const probe = createTcpServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close((error) => error ? reject(error) : resolve(port));
  });
});

const port = await findFreePort();
const vite = await createServer({
  configFile: 'vite.config.ts',
  logLevel: 'silent',
  server: { host: '127.0.0.1', port, strictPort: true },
});
await vite.listen();
after(() => vite.close());

test('dev assets bypass broken browser cache entries instead of returning 304', async () => {
  for (const path of ['/enemy/avatar-boss.webp', '/src/components/FallenCanvas/drawMapRaids.ts']) {
    const url = `http://127.0.0.1:${port}${path}`;
    const initial = await fetch(url);
    const etag = initial.headers.get('etag');
    assert.equal(initial.status, 200, `${path} initial response`);
    assert.equal(initial.headers.get('cache-control'), 'no-store', `${path} cache policy`);
    assert.ok(etag, `${path} has an ETag to simulate browser revalidation`);
    assert.ok((await initial.arrayBuffer()).byteLength > 0, `${path} initial body`);

    const revalidated = await fetch(url, {
      headers: {
        'if-none-match': etag,
        'if-modified-since': 'Thu, 01 Jan 1970 00:00:00 GMT',
      },
    });
    assert.equal(revalidated.status, 200, `${path} conditional request must include a fresh body`);
    assert.ok((await revalidated.arrayBuffer()).byteLength > 0, `${path} revalidated body`);
  }
});
