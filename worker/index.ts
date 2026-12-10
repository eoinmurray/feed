type Row = { post_id: string; count: number; upvoted: number };
type Result = { results: Row[] };
export interface Statement {
  bind(...values: (string | number)[]): Statement;
  all(): Promise<Result>;
}
export interface Env {
  DB: { prepare(sql: string): Statement; batch(statements: Statement[]): Promise<Result[]> };
}
const origins = new Set([
  'https://feed.eoinmurray.info', 'http://feed.eoinmurray.info',
  'http://localhost:3009', 'http://127.0.0.1:3009',
]);
const validPost = (id: string) => /^[a-zA-Z0-9_-]{1,80}$/.test(id);
const score = (id: string, row?: Row) => ({ id, count: Number(row?.count || 0), upvoted: Boolean(row?.upvoted) });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin') || '';
    if (!origins.has(origin)) return Response.json({ error: 'Origin not allowed.' }, { status: 403 });
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'X-Voter-ID',
      'Access-Control-Max-Age': '86400',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    };
    const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const voter = request.headers.get('X-Voter-ID') || '';
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(voter)) return json({ error: 'A valid browser voter ID is required.' }, 400);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(voter.toLowerCase()));
    const voterHash = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    const url = new URL(request.url);
    try {
      if (request.method === 'GET' && url.pathname === '/votes') {
        const ids = [...new Set((url.searchParams.get('ids') || '').split(','))];
        if (!ids.length || ids.length > 50 || ids.some(id => !validPost(id))) return json({ error: 'Request 1–50 valid post IDs.' }, 400);
        const placeholders = ids.map(() => '?').join(',');
        const result = await env.DB.prepare(`SELECT post_id, COUNT(*) AS count, MAX(voter_id = ?) AS upvoted FROM votes WHERE post_id IN (${placeholders}) GROUP BY post_id`).bind(voterHash, ...ids).all();
        const rows = new Map(result.results.map(row => [row.post_id, row]));
        return json({ votes: ids.map(id => score(id, rows.get(id))) });
      }
      const match = url.pathname.match(/^\/votes\/([a-zA-Z0-9_-]{1,80})$/);
      if (!match) return json({ error: 'Not found.' }, 404);
      if (!['PUT', 'DELETE'].includes(request.method)) return json({ error: 'Method not allowed.' }, 405);
      const id = match[1];
      const mutation = request.method === 'PUT'
        ? env.DB.prepare('INSERT INTO votes (voter_id, post_id) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(voterHash, id)
        : env.DB.prepare('DELETE FROM votes WHERE voter_id = ? AND post_id = ?').bind(voterHash, id);
      const result = await env.DB.batch([
        mutation,
        env.DB.prepare('SELECT post_id, COUNT(*) AS count, COALESCE(MAX(voter_id = ?), 0) AS upvoted FROM votes WHERE post_id = ?').bind(voterHash, id),
      ]);
      return json(score(id, result[1].results[0]));
    } catch (error) {
      console.error('Vote storage failed', error);
      return json({ error: 'Votes are temporarily unavailable. Please try again.' }, 503);
    }
  },
};
