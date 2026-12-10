import { beforeEach, afterEach, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import worker, { type Env, type Statement } from './index';

let sqlite: Database;
let env: Env;
const origin = 'https://feed.eoinmurray.info';
const alice = '00000000-0000-4000-8000-000000000001';
const bob = '00000000-0000-4000-8000-000000000002';

beforeEach(async () => {
  sqlite = new Database(':memory:');
  sqlite.exec(await Bun.file(new URL('./schema.sql', import.meta.url)).text());
  function prepare(sql: string) {
    let values: (string | number)[] = [];
    const statement = {
      bind(...args: (string | number)[]) { values = args; return statement; },
      execute() { return { results: sqlite.query(sql).all(...values) as any[] }; },
      async all() { return statement.execute(); },
    };
    return statement;
  }
  env = { DB: {
    prepare,
    async batch(statements: Statement[]) {
      return sqlite.transaction(() => statements.map(statement => (statement as ReturnType<typeof prepare>).execute()))();
    },
  } };
});
afterEach(() => sqlite.close());

async function call(method: string, path: string, voter = alice, from = origin) {
  return worker.fetch(new Request('https://votes.test' + path, { method, headers: { Origin: from, 'X-Voter-ID': voter } }), env);
}
test('upvotes persist, retries do not duplicate them, and unvotes are idempotent', async () => {
  expect(await (await call('PUT', '/votes/post-1')).json()).toEqual({ id: 'post-1', count: 1, upvoted: true });
  expect(await (await call('PUT', '/votes/post-1')).json()).toEqual({ id: 'post-1', count: 1, upvoted: true });
  expect(await (await call('GET', '/votes?ids=post-1')).json()).toEqual({ votes: [{ id: 'post-1', count: 1, upvoted: true }] });
  expect(await (await call('DELETE', '/votes/post-1')).json()).toEqual({ id: 'post-1', count: 0, upvoted: false });
  expect(await (await call('DELETE', '/votes/post-1')).json()).toEqual({ id: 'post-1', count: 0, upvoted: false });
});
test('totals are shared while selected state belongs to the requesting browser', async () => {
  await call('PUT', '/votes/post-1');
  expect(await (await call('GET', '/votes?ids=post-1,post-2', bob)).json()).toEqual({ votes: [{ id: 'post-1', count: 1, upvoted: false }, { id: 'post-2', count: 0, upvoted: false }] });
  expect(await (await call('PUT', '/votes/post-1', bob)).json()).toEqual({ id: 'post-1', count: 2, upvoted: true });
  expect(await (await call('DELETE', '/votes/post-1')).json()).toEqual({ id: 'post-1', count: 1, upvoted: false });
  expect(await (await call('GET', '/votes?ids=post-1', bob)).json()).toEqual({ votes: [{ id: 'post-1', count: 1, upvoted: true }] });
});
test('stores a hash rather than the browser identifier', async () => {
  await call('PUT', '/votes/post-1');
  const row = sqlite.query('SELECT voter_id FROM votes').get() as { voter_id: string };
  expect(row.voter_id).not.toBe(alice);
  expect(row.voter_id).toMatch(/^[a-f0-9]{64}$/);
});
test('limits origins, methods, IDs, and batch sizes', async () => {
  expect((await call('PUT', '/votes/post-1', alice, 'https://other.example')).status).toBe(403);
  expect((await call('PUT', '/votes/post-1', 'invalid')).status).toBe(400);
  expect((await call('POST', '/votes/post-1')).status).toBe(405);
  expect((await call('PUT', '/votes/invalid/id')).status).toBe(404);
  expect((await call('GET', '/votes?ids=')).status).toBe(400);
  expect((await call('GET', '/votes?ids=' + Array.from({ length: 51 }, (_, i) => `post-${i}`).join(','))).status).toBe(400);
  const preflight = await call('OPTIONS', '/votes/post-1', '');
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(origin);
  expect((await call('GET', '/votes?ids=post-1')).headers.get('Cache-Control')).toBe('no-store');
});
