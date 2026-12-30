import fs from 'fs';
import http from 'http';
import path from 'path';
import type Database from 'better-sqlite3';
import { FORMAT } from '../config/format';
import { loadChampions } from '../data/load';
import { openDb } from '../db/schema';
import { analyse, Conditions, hitsBetween, movesFor } from '../prep/analyse';
import { getRoster, rosterToText, saveRoster, Side } from '../prep/roster';

const PAGE = path.join(__dirname, 'index.html');
const ITEMS = ['Life Orb', 'Choice Band', 'Choice Specs', 'Expert Belt'];

export function readConditions(q: URLSearchParams): Conditions {
  const pick = <T extends string>(key: string, allowed: readonly T[]) => allowed.find(a => a === q.get(key));
  return {
    weather: pick('weather', ['Sun', 'Rain', 'Sand', 'Snow'] as const),
    terrain: pick('terrain', ['Electric', 'Grassy', 'Misty', 'Psychic'] as const),
    item: pick('item', ITEMS),
    myTailwind: q.get('myTailwind') === '1',
    theirTailwind: q.get('theirTailwind') === '1',
    trickRoom: q.get('trickRoom') === '1',
  };
}

function body(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', d => { s += d; if (s.length > 100_000) { reject(new Error('Too much data')); req.destroy(); } });
    req.on('end', () => resolve(s));
    req.on('error', reject);
  });
}

export function createServer(db: Database.Database): http.Server {
  const cache = new Map<string, unknown>();

  const server = http.createServer(async (req, res) => {
    const json = (code: number, data: unknown) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    };
    try {
      // Only answer this Mac: other websites can't reach the page through a borrowed hostname.
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '')) return json(403, { error: 'Local use only' });
      const url = new URL(req.url ?? '/', 'http://localhost');

      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(fs.readFileSync(PAGE));
      }
      if (req.method === 'GET' && url.pathname === '/api/rosters') {
        const get = (s: Side) => { const r = getRoster(db, s); return r && { name: r.name, text: rosterToText(r) }; };
        const names = (db.prepare('SELECT name FROM pokemon ORDER BY name').all() as { name: string }[]).map(r => r.name);
        return json(200, { format: FORMAT, me: get('me'), opponent: get('opponent'), names,
          source: db.prepare('SELECT url, fetched_at FROM data_sources LIMIT 1').get() });
      }
      if (req.method === 'POST' && url.pathname === '/api/roster') {
        if (!req.headers['content-type']?.startsWith('application/json')) return json(415, { error: 'Expected JSON' });
        const b = JSON.parse(await body(req));
        if ((b.side !== 'me' && b.side !== 'opponent') || typeof b.name !== 'string' || typeof b.text !== 'string') {
          return json(400, { errors: ['Bad request'] });
        }
        const errors = saveRoster(db, b.side, b.name, b.text);
        if (!errors.length) cache.clear();
        return json(errors.length ? 400 : 200, { errors });
      }
      if (req.method === 'GET' && (url.pathname === '/api/prep' || url.pathname === '/api/pair')) {
        const me = getRoster(db, 'me');
        const opp = getRoster(db, 'opponent');
        if (!me || !opp) return json(409, { error: 'Save both rosters first.' });
        const c = readConditions(url.searchParams);
        if (url.pathname === '/api/pair') {
          const all = [...me.mons, ...opp.mons];
          const a = all.find(m => m.id === url.searchParams.get('attacker'));
          const d = all.find(m => m.id === url.searchParams.get('defender'));
          if (!a || !d) return json(404, { error: 'That Pokémon is not on either roster.' });
          return json(200, { attacker: a, defender: d, hits: hitsBetween(movesFor(db, a, c), a, d, c) });
        }
        const key = JSON.stringify(c);
        if (!cache.has(key)) cache.set(key, analyse(db, me, opp, c));
        return json(200, cache.get(key));
      }
      json(404, { error: 'Not found' });
    } catch (e) {
      console.error(e);
      if (!res.headersSent) json(500, { error: (e as Error).message });
    }
  });
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 4321);
  const db = openDb();
  loadChampions(db);
  createServer(db).listen(port, '127.0.0.1', () => {
    console.log(`Prep page: http://localhost:${port}\nLeave this window open while you use it. Press Ctrl+C to stop.`);
  });
}
