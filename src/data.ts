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

export type Range = 'session' | 'l5' | 'l10' | 'all';
export const RANGES: [Range, string][] = [['session', 'Last session'], ['l5', 'Last 5'], ['l10', 'Last 10'], ['all', 'All saved']];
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

export function inRange(matches: Match[], range: Range): Match[] {
  if (range === 'session') return sessions(matches)[0] ?? [];
  if (range === 'l5') return matches.slice(0, 5);
  if (range === 'l10') return matches.slice(0, 10);
  return matches;
}

export type PlayerRow = Row & { match: Match };
export type Player = { name: string; rows: PlayerRow[]; pos: string; member?: Member };

/** Everyone who appeared for the club in these matches, best average rating first. */
export function squad(matches: Match[], members: Member[]): Player[] {
  const by = new Map<string, PlayerRow[]>();
  for (const m of matches) for (const r of m.us) by.set(r.n, [...(by.get(r.n) ?? []), { ...r, match: m }]);
  const avg = (rows: Row[]) => rows.reduce((s, r) => s + r.r, 0) / rows.length;
  return [...by.entries()]
    .map(([name, rows]) => ({ name, rows, pos: commonest(rows.map(r => r.pos)), member: members.find(m => m.name === name) }))
    .sort((a, b) => avg(b.rows) - avg(a.rows));
}

function commonest(list: string[]): string {
  const count = new Map<string, number>();
  for (const v of list) count.set(v, (count.get(v) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

export const crestUrl = (id: string) =>
  `https://eafc24.content.easports.com/fifa/fltOnlineAssets/24B23FDE-7835-41C2-87A2-F453DFDB2E82/2024/fcweb/crests/256x256/l${id}.png`;

/** Spread of every stat across players in the community's FC 27 dataset, by position. */
export type Reference = {
  source: string; collected: string; minMatches: number;
  players: Record<string, number>;
  q: Record<string, Record<string, { game: number[]; p90?: number[] }>>;
};

export async function loadReference(): Promise<Reference | null> {
  try { const res = await fetch('data/reference.json'); return res.ok ? await res.json() : null; } catch { return null; }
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
