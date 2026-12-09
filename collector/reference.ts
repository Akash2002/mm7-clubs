// Builds public/data/reference.json: for every stat and position, the spread of values across
// players in the community's FC 27 dataset, so the site can show real percentiles.
//
//   node collector/reference.ts path/to/eafc_27_raw_player_data.csv
//
// Dataset: github.com/Interactive-63/eafc-pro-clubs-api-research (data/, about 51,000 player-match
// rows from 17–19 Sep 2026). Only players with at least MIN_MATCHES rows are used, so one-off
// games don't distort the spread.
import { createReadStream } from 'node:fs';
import { writeFile, mkdir } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATS, value } from '../src/stats.ts';
import type { Row } from '../src/data.ts';

const MIN_MATCHES = 5;
const POINTS = 51;      // quantiles at 0%, 2%, … 100%
const file = process.argv[2];
if (!file) { console.error('usage: node collector/reference.ts <csv>'); process.exit(1); }

function parseLine(line: string): string[] {
  const out: string[] = [];
  let cur = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') quoted = false; else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
}

const num = (v: string | undefined) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const byPlayer = new Map<string, Row[]>();
let header: string[] = [], eventCols: [number, string][] = [], col: Record<string, number> = {};

for await (const line of createInterface({ input: createReadStream(file), crlfDelay: Infinity })) {
  if (!line) continue;
  const cells = parseLine(line);
  if (!header.length) {
    header = cells;
    col = Object.fromEntries(header.map((h, i) => [h, i]));
    eventCols = header.map((h, i) => [i, h] as [number, string]).filter(([, h]) => h.startsWith('event_')).map(([i, h]) => [i, h.slice(6)]);
    continue;
  }
  const c = (name: string) => num(cells[col[name]]);
  const e: Record<string, number> = {};
  for (const [i, id] of eventCols) { const v = num(cells[i]); if (v) e[id] = v; }
  const row: Row = {
    n: cells[col.playername], pos: cells[col.pos], r: c('rating'), mom: c('mom'), secs: c('secondsPlayed'),
    g: c('goals'), a: c('assists'), sh: c('shots'), pm: c('passesmade'), pa: c('passattempts'), tm: c('tacklesmade'), ta: c('tackleattempts'),
    gc: c('goalsconceded'), red: c('redcards'), cs: Math.max(c('cleansheetsany'), c('cleansheetsdef'), c('cleansheetsgk')), arch: c('archetypeid'), e,
    gk: { sv: c('saves'), svDive: c('ballDiveSaves'), svParry: c('parrySaves'), svPunch: c('punchSaves'), svReflex: c('reflexSaves'), svCross: c('crossSaves'), svDir: c('goodDirectionSaves') },
  };
  const id = cells[col.playerId];
  if (!byPlayer.has(id)) byPlayer.set(id, []);
  byPlayer.get(id)!.push(row);
}

const groups: Record<string, Row[][]> = {};
for (const rows of byPlayer.values()) {
  if (rows.length < MIN_MATCHES) continue;
  const count = new Map<string, number>();
  for (const r of rows) count.set(r.pos, (count.get(r.pos) ?? 0) + 1);
  const pos = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
  (groups[pos] ??= []).push(rows);
}

const quantiles = (vals: number[]) => {
  const s = [...vals].sort((a, b) => a - b);
  return Array.from({ length: POINTS }, (_, i) => +s[Math.round((i / (POINTS - 1)) * (s.length - 1))].toFixed(3));
};
const q: Record<string, Record<string, { game: number[]; p90?: number[] }>> = {};
for (const [pos, players] of Object.entries(groups)) {
  q[pos] = {};
  for (const s of STATS) {
    const of = (mode: 'game' | 'p90') => players.map(rows => value(s, rows, mode)).filter((v): v is number => v !== null);
    const game = of('game');
    if (game.length < 20) continue;
    q[pos][s.key] = s.kind === 'count' ? { game: quantiles(game), p90: quantiles(of('p90')) } : { game: quantiles(game) };
  }
}

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data', 'reference.json');
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, JSON.stringify({
  source: 'github.com/Interactive-63/eafc-pro-clubs-api-research', collected: '17–19 Sep 2026', minMatches: MIN_MATCHES,
  players: Object.fromEntries(Object.entries(groups).map(([pos, p]) => [pos, p.length])), q,
}));
console.log('players per position', Object.fromEntries(Object.entries(groups).map(([pos, p]) => [pos, p.length])));
