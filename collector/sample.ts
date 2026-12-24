// Builds public/data/reference.json from a fresh random sample of other Pro Clubs teams, so the
// site can say how our players and our club compare with players and clubs in general.
//
//   node collector/sample.ts                 sample 500 clubs and write the reference
//   node collector/sample.ts --clubs 200     a smaller sample
//
// EA has no list of every club (its leaderboards stop at 100), so this is a random walk: start from
// the all-time top 100, the clubs we have played and clubs found by name search, then keep picking a
// club at random from everything seen so far, take its last league and playoff matches, and add its
// opponents to the pool. Every match carries both teams' full player stats. Each match is counted
// once, our club is left out, and players are keyed per club and position.
//
// Output: for each position, the spread (51 quantiles) and mean of every stat across players with at
// least MIN_MATCHES matches in that position; for clubs, the same per club with at least MIN_MATCHES
// matches, counts as per player per 90 so clubs with more or fewer humans compare fairly.
// No gamertags or club names are kept.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATS, value, type Stat } from '../src/stats.ts';
import { toRow } from '../src/ea.ts';
import type { Row } from '../src/data.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'data', 'reference.json');
const CLUB_ID = process.env.CLUB_ID || '744194';
const PLATFORM = process.env.PLATFORM || 'common-gen5';
const args = process.argv.slice(2);
const opt = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const TARGET = Number(opt('--clubs') ?? 500);
const CONCURRENCY = 4;
const MIN_MATCHES = 5;
const POINTS = 51;
const TYPES = ['leagueMatch', 'playoffMatch'];
// Name searches reach clubs nowhere near the top 100 or our division.
const WORDS = ['fc', 'united', 'city', 'real', 'athletic', 'sporting', 'rovers', 'boys', 'club', 'gaming', 'pro', 'elite', 'squad', 'team', 'academy', 'inter', 'dynamo', 'royal', 'kings', 'legends', 'the', 'red', 'black', 'blue', 'ultras', 'lads', 'og', 'fifa', 'clubs', 'sc', 'cf', 'afc', 'rangers', 'wanderers', 'olympic', 'union'];

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9',
  Referer: 'https://www.ea.com/', Origin: 'https://www.ea.com',
  'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Site': 'same-site',
};
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let requests = 0, failures = 0;
async function ea(endpoint: string, params: Record<string, string>): Promise<any> {
  const url = `https://proclubs.ea.com/api/fc/${endpoint}?${new URLSearchParams({ platform: PLATFORM, ...params })}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    requests++;
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(20000) });
      if (res.status === 404) return null;
      if (res.ok) return await res.json();
    } catch { /* retry */ }
    await sleep(1500 * attempt);
  }
  failures++;
  return null;
}

/* ── the walk ───────────────────────────────────────────────────────── */

type Agg = { n: number; rows: number; row: Row };
const players = new Map<string, Agg>();           // club:player:position
const clubs = new Map<string, Agg & { gf: number; ga: number; w: number }>();
const seenMatches = new Set<string>();
const visited = new Set<string>([CLUB_ID]);
const pool: string[] = [];
const inPool = new Set<string>([CLUB_ID]);
const offer = (id: string) => { if (id && !inPool.has(id)) { inPool.add(id); pool.push(id); } };

const blank = (): Row => ({ n: '', pos: '', r: 0, mom: 0, secs: 0, g: 0, a: 0, sh: 0, pm: 0, pa: 0, tm: 0, ta: 0, gc: 0, red: 0, cs: 0, arch: 0, e: {}, gk: {} });
function add(into: Row, r: Row) {
  for (const k of ['r', 'mom', 'secs', 'g', 'a', 'sh', 'pm', 'pa', 'tm', 'ta', 'gc', 'red', 'cs'] as const) into[k] += r[k];
  for (const [id, v] of Object.entries(r.e)) into.e[id] = (into.e[id] ?? 0) + v;
  for (const [id, v] of Object.entries(r.gk ?? {})) into.gk![id] = (into.gk![id] ?? 0) + v;
}

function take(m: any) {
  const id = String(m.matchId);
  if (seenMatches.has(id)) return;
  seenMatches.add(id);
  const ids = Object.keys(m.clubs ?? {});
  if (ids.length !== 2 || ids.includes(CLUB_ID)) { for (const c of ids) offer(c); return; }
  for (const c of ids) {
    offer(c);
    const side = m.clubs[c], other = m.clubs[ids.find(x => x !== c)!];
    const rows = Object.values(m.players?.[c] ?? {}).map(p => toRow(p)).filter(r => r.secs > 0);
    if (!rows.length) continue;
    const club = clubs.get(c) ?? { n: 0, rows: 0, row: blank(), gf: 0, ga: 0, w: 0 };
    club.n++; club.rows += rows.length;
    club.gf += Number(side.goals) || 0; club.ga += Number(other.goals) || 0;
    if ((Number(side.goals) || 0) > (Number(other.goals) || 0)) club.w++;
    for (const r of rows) {
      add(club.row, r);
      const key = `${c}:${r.n}:${r.pos}`;
      const p = players.get(key) ?? { n: 0, rows: 0, row: blank() };
      p.n++; p.rows++; add(p.row, r);
      players.set(key, p);
    }
    clubs.set(c, club);
  }
}

async function visit(club: string) {
  for (const matchType of TYPES) {
    const list = await ea('clubs/matches', { clubIds: club, matchType, maxResultCount: '10' });
    if (Array.isArray(list)) list.forEach(take);
  }
}

async function seed() {
  const top = await ea('allTimeLeaderboard', {});
  if (Array.isArray(top)) top.forEach(c => offer(String(c.clubId)));
  const db = existsSync(path.join(ROOT, 'public/data/db.json')) ? JSON.parse(await readFile(path.join(ROOT, 'public/data/db.json'), 'utf8')) : { matches: [] };
  for (const m of db.matches) offer(String(m.opp.id));
  for (const word of WORDS) {
    const found = await ea('allTimeLeaderboard/search', { clubName: word });
    if (Array.isArray(found)) for (const c of found) if (Number(c.gamesPlayed) >= 20) offer(String(c.clubId));
  }
  console.log(`seeded ${pool.length} clubs`);
}

async function walk() {
  let done = 0;
  const pick = () => {
    for (let tries = 0; tries < 50 && pool.length; tries++) {
      const i = Math.floor(Math.random() * pool.length);
      const id = pool[i];
      pool[i] = pool[pool.length - 1]; pool.pop();
      if (!visited.has(id)) { visited.add(id); return id; }
    }
    return undefined;
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    for (let id = pick(); id && done < TARGET; id = pick()) {
      await visit(id);
      done++;
      if (done % 50 === 0) console.log(`${done} clubs visited, ${seenMatches.size} matches, ${players.size} player lines, pool ${pool.length}`);
      await sleep(150);
    }
  }));
}

/* ── compile ────────────────────────────────────────────────────────── */

const quantiles = (vals: number[]) => {
  const s = [...vals].sort((a, b) => a - b);
  return Array.from({ length: POINTS }, (_, i) => +s[Math.round((i / (POINTS - 1)) * (s.length - 1))].toFixed(3));
};
const mean = (vals: number[]) => +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(3);
/** A stat over an aggregate of `n` matches. Ratings are summed, so they are divided back. */
const of = (s: Stat, a: Agg, mode: 'game' | 'p90') => {
  const v = value(s, [a.row], mode, a.n);
  return v === null ? null : s.kind === 'avg' ? v / a.rows : v;
};
const spread = (vals: (number | null)[]) => {
  const v = vals.filter((x): x is number => x !== null);
  return v.length >= 20 ? { v: quantiles(v), m: mean(v) } : null;
};

function compile() {
  const byPos: Record<string, Agg[]> = {};
  for (const [key, a] of players) if (a.n >= MIN_MATCHES) (byPos[key.split(':').pop()!] ??= []).push(a);
  const q: Record<string, Record<string, { game: number[]; mg: number; p90?: number[]; mp?: number }>> = {};
  for (const [pos, list] of Object.entries(byPos)) {
    q[pos] = {};
    for (const s of STATS) {
      const game = spread(list.map(a => of(s, a, 'game')));
      if (!game) continue;
      const entry: { game: number[]; mg: number; p90?: number[]; mp?: number } = { game: game.v, mg: game.m };
      if (s.kind === 'count') { const p = spread(list.map(a => of(s, a, 'p90'))); if (p) { entry.p90 = p.v; entry.mp = p.m; } }
      q[pos][s.key] = entry;
    }
  }
  // Clubs: counts per player per 90 (human players only), so a club of 4 and a club of 9 compare fairly.
  const teams = [...clubs.values()].filter(c => c.n >= MIN_MATCHES);
  const club: Record<string, { v: number[]; m: number }> = {};
  for (const s of STATS) {
    const x = spread(teams.map(c => of(s, c, s.kind === 'count' ? 'p90' : 'game')));
    if (x) club[s.key] = x;
  }
  const extra = { gf: (c: typeof teams[number]) => c.gf / c.n, ga: (c: typeof teams[number]) => c.ga / c.n, win: (c: typeof teams[number]) => c.w / c.n, humans: (c: typeof teams[number]) => c.rows / c.n };
  for (const [k, f] of Object.entries(extra)) { const x = spread(teams.map(f)); if (x) club[k] = x; }
  return {
    source: 'sample', collected: new Date().toISOString().slice(0, 10), minMatches: MIN_MATCHES,
    clubsVisited: visited.size - 1, matches: seenMatches.size,
    players: Object.fromEntries(Object.entries(byPos).map(([pos, l]) => [pos, l.length])),
    q,
    clubs: { n: teams.length, q: club },
  };
}

const began = Date.now();
await seed();
await walk();
const ref = compile();
const total = Object.values(ref.players).reduce((a, b) => a + b, 0);
console.log(`${requests} requests (${failures} failed) in ${Math.round((Date.now() - began) / 1000)}s`);
console.log(`sample: ${ref.clubsVisited} clubs visited, ${ref.matches} matches, ${total} player-positions`, ref.players, `${ref.clubs.n} clubs with ${MIN_MATCHES}+ matches`);
if (total < 200 || ref.clubs.n < 30) { console.error('sample too small; reference left as it was'); process.exit(1); }
await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(ref));
console.log(`wrote ${path.relative(ROOT, OUT)}`);
