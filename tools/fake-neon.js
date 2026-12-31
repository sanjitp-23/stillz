// A real Postgres inside the tests, spoken to through Neon's own driver over a tiny local copy of its web address.
import http from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { neonConfig } from '@neondatabase/serverless';

export async function fakeNeon() {
  const pg = await PGlite.create(), text = v => v, parsers = new Proxy({}, { get: () => text, has: () => true });
  const server = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const { query, params } = JSON.parse(raw);
    try {
      const r = await pg.query(query, params, { rowMode: 'array', parsers });
      res.end(JSON.stringify({ fields: r.fields, rows: r.rows, rowCount: r.affectedRows ?? r.rows.length, command: '' }));
    } catch (e) { res.writeHead(400).end(JSON.stringify({ message: e.message, code: e.code })); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  neonConfig.fetchEndpoint = `http://127.0.0.1:${server.address().port}/sql`;
  return { url: 'postgresql://test:test@db.localhost/test', pg, async close() { server.closeAllConnections(); server.close(); await pg.close(); } };
}
