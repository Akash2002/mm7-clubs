export type Row = {
  n: string; pos: string; r: number; mom: number; secs: number;
  g: number; a: number; sh: number; pm: number; pa: number; tm: number; ta: number;
  gc: number; red: number; cs: number; arch: number;
  e: Record<string, number>;
  gk?: Record<string, number>;
};
export type Match = {
  id: string; ts: number; type: string; gf: number; ga: number; dnf: boolean;
  opp: { id: string; name: string; crest: string };
  us: Row[]; them: Row[];
};
export type Member = {
  name: string; pro: string; ovr: number; height: number; pos: string;
  gp: number; winRate: number; goals: number; assists: number; rating: number; motm: number;
  shotPct: number; passes: number; passPct: number; tackles: number; tacklePct: number;
  cleanSheets: number; red: number; careerGp: number; careerGoals: number; careerAssists: number;
};
type Record6 = { played: number; wins: number; ties: number; losses: number; goals: number; goalsAgainst: number };
export type DB = {
  updated: number;
  club: {
    id: string; name: string; stadium: string; division: number; skillRating: number; reputation: number;
    season: Record6 & { points: number; cleanSheets: number; promotions: number; relegations: number; bestDivision: number };
    allTime: Record6 & { promotions: number; relegations: number; bestDivision: number; playoffGames: number; winStreak: number; unbeatenStreak: number; cleanSheets: number };
    playoffs: { season: number; bestDivision: number; bestFinishGroup: number }[];
  };
  members: Member[];
  matches: Match[];      // newest first
};

/** How many recent matches to use: for the club, its last N; for each player, their own last N. 0 = every saved match. */
export type Last = number;
export const lastLabel = (last: Last) => (last ? `last ${last}` : 'all saved');
export type Mode = 'game' | 'p90' | 'total';
export const MODES: [Mode, string][] = [['game', 'Per game'], ['p90', 'Per 90'], ['total', 'Total']];

export const result = (m: Match) => (m.gf > m.ga ? 'W' : m.gf < m.ga ? 'L' : 'D');
export const POS: Record<string, string> = { goalkeeper: 'GK', defender: 'DEF', midfielder: 'MID', forward: 'FWD' };
const date = (ts: number) => new Date(ts * 1000);
export const day = (ts: number) => date(ts).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
export const clock = (ts: number) => date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
export const stamp = (ts: number) => `${day(ts)}, ${clock(ts)}`;
export const TYPE: Record<string, string> = { leagueMatch: 'League', playoffMatch: 'Playoff', friendlyMatch: 'Friendly' };

/** Matches more than three hours apart belong to different sessions. Newest session first. */
export function sessions(matches: Match[]): Match[][] {
  const out: Match[][] = [];
  for (const m of matches) {
    const last = out[out.length - 1];
    if (last && last[last.length - 1].ts - m.ts < 3 * 3600) last.push(m);
    else out.push([m]);
  }
  return out;
}

/** The club's last N matches (newest first). */
export const lastMatches = (matches: Match[], last: Last) => (last ? matches.slice(0, last) : matches);

export type PlayerRow = Row & { match: Match };
/** `rows`: the player's own last N appearances, newest first. `played`: every saved appearance. */
export type Player = { name: string; rows: PlayerRow[]; played: number; pos: string; member?: Member };

/** Everyone who has played for the club, each over their own last N matches, best average rating first. */
export function squad(matches: Match[], members: Member[], last: Last): Player[] {
  const by = new Map<string, PlayerRow[]>();
  for (const m of matches) for (const r of m.us) { const list = by.get(r.n) ?? []; list.push({ ...r, match: m }); by.set(r.n, list); }
  const avg = (rows: Row[]) => rows.reduce((s, r) => s + r.r, 0) / rows.length;
  return [...by.entries()]
    .map(([name, all]) => { const rows = last ? all.slice(0, last) : all; return { name, rows, played: all.length, pos: commonest(rows.map(r => r.pos)), member: members.find(m => m.name === name) }; })
    .sort((a, b) => avg(b.rows) - avg(a.rows));
}

function commonest(list: string[]): string {
  const count = new Map<string, number>();
  for (const v of list) count.set(v, (count.get(v) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

export const crestUrl = (id: string) =>
  `https://eafc24.content.easports.com/fifa/fltOnlineAssets/24B23FDE-7835-41C2-87A2-F453DFDB2E82/2024/fcweb/crests/256x256/l${id}.png`;

/**
 * Spread (51 quantiles) and mean of every stat across a random sample of other clubs' players, by
 * position, and across the sampled clubs (counts per player per 90). Built by collector/sample.ts.
 */
export type Spread = { game: number[]; mg: number; p90?: number[]; mp?: number };
export type Reference = {
  source: string; collected: string; minMatches: number; clubsVisited: number; matches: number;
  players: Record<string, number>;
  q: Record<string, Record<string, Spread>>;
  clubs: { n: number; q: Record<string, { v: number[]; m: number }> };
};

export async function loadReference(): Promise<Reference | null> {
  // `no-cache` revalidates, so a new weekly sample shows up; an older file without club figures is ignored.
  try { const res = await fetch('data/reference.json', { cache: 'no-cache' }); const ref = res.ok ? await res.json() : null; return ref?.clubs?.q ? ref : null; } catch { return null; }
}

/** `fresh` skips every cache; otherwise the address changes once a minute. */
export async function load(fresh = false): Promise<DB> {
  const res = await fetch(`data/db.json?t=${fresh ? Date.now() : Math.floor(Date.now() / 60000)}`, fresh ? { cache: 'no-store' } : undefined);
  if (!res.ok) throw new Error(`Could not load the data (${res.status})`);
  return res.json();
}

/** True when the published site has newer code than the page that is open. */
export async function newBuild(): Promise<boolean> {
  const mine = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src.split('/').pop();
  if (!mine || !mine.startsWith('index-')) return false;      // local development
  try {
    const res = await fetch(`./?t=${Date.now()}`, { cache: 'no-store' });
    const theirs = res.ok ? (await res.text()).match(/assets\/(index-[^"]+\.js)/)?.[1] : undefined;
    return !!theirs && theirs !== mine;
  } catch { return false; }
}
