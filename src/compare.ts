// How our players and our club compare with a random sample of other clubs (public/data/reference.json,
// built by collector/sample.ts). Drives the number colours and the strengths and weaknesses lists.
import type { Match, Mode, Reference, Row } from './data';
import { S, rankIn, value, type Stat } from './stats';

export type Tier = 1 | 2 | 3 | 4 | 5;
/** Five bands on the percentile, the same five colours as ratings: 80+ green, 60+ light green, 40–60 none, orange, red. */
export const tierOf = (pct: number): Tier => (pct >= 80 ? 5 : pct >= 60 ? 4 : pct > 40 ? 3 : pct > 20 ? 2 : 1);

export type Verdict = {
  s: Stat;
  v: number;
  /** The sample's average, for the same mix of positions (players) or per club (club). */
  avg: number;
  /** 1–99, higher is always better (flipped where more is worse). */
  pct: number;
  /** Null for stats where more is neither better nor worse. */
  tier: Tier | null;
};

/** Share of a player's matches in each position, most played first. */
export function mixOf(rows: Row[]): [string, number][] {
  const count = new Map<string, number>();
  for (const r of rows) count.set(r.pos, (count.get(r.pos) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([pos, n]) => [pos, n / rows.length]);
}

const scale = (s: Stat, mode: Mode) => (s.kind === 'count' && mode === 'p90' ? 'p90' : 'game');

/**
 * A player's stat against sampled players. Someone who plays 60% midfield and 40% up front is
 * measured 60% against midfielders and 40% against forwards, and the average is mixed the same way.
 */
export function judgePlayer(ref: Reference | null, rows: Row[], s: Stat, mode: Mode): Verdict | null {
  if (!ref || !rows.length) return null;
  const m = scale(s, mode);
  const v = value(s, rows, m);
  if (v === null) return null;
  let pct = 0, avg = 0, w = 0;
  for (const [pos, share] of mixOf(rows)) {
    const t = ref.q[pos]?.[s.key];
    if (!t) continue;
    const q = (m === 'p90' && t.p90) || t.game;
    pct += share * rankIn(q, v, s.hi);
    avg += share * (m === 'p90' && t.mp !== undefined ? t.mp : t.mg);
    w += share;
  }
  if (!w) return null;
  pct = Math.round(pct / w);
  return { s, v, avg: avg / w, pct, tier: s.hi === undefined ? null : tierOf(pct) };
}

/** Club figures: counts per player per 90 (human players), so clubs with more humans don't look busier. */
export const clubValue = (s: Stat, us: Row[]) => value(s, us, s.kind === 'count' ? 'p90' : 'game');

export function judgeClub(ref: Reference | null, us: Row[], s: Stat): Verdict | null {
  const t = ref?.clubs?.q[s.key];
  const v = clubValue(s, us);
  if (!t || v === null) return null;
  const pct = rankIn(t.v, v, s.hi);
  return { s, v, avg: t.m, pct, tier: s.hi === undefined ? null : tierOf(pct) };
}

/** Whole-team figures from the scoreboard, which include goals by AI teammates. */
export const TEAM: { key: string; label: string; hi: boolean; get: (ms: Match[]) => number; text: (v: number) => string }[] = [
  { key: 'gf', label: 'Goals scored a match', hi: true, get: ms => ms.reduce((t, m) => t + m.gf, 0) / ms.length, text: v => v.toFixed(2) },
  { key: 'ga', label: 'Goals conceded a match', hi: false, get: ms => ms.reduce((t, m) => t + m.ga, 0) / ms.length, text: v => v.toFixed(2) },
  { key: 'win', label: 'Win rate', hi: true, get: ms => ms.filter(m => m.gf > m.ga).length / ms.length, text: v => `${Math.round(v * 100)}%` },
];
export function judgeTeam(ref: Reference | null, ms: Match[], t: typeof TEAM[number]) {
  const q = ref?.clubs?.q[t.key];
  if (!q || !ms.length) return null;
  const v = t.get(ms), pct = rankIn(q.v, v, t.hi);
  return { ...t, v, avg: q.m, pct, tier: tierOf(pct) };
}

/* ── strengths and weaknesses ─────────────────────────────────────── */

/** What to say about a stat when it is a weakness, and when it is a strength. */
export const ADVICE: Record<string, [string, string]> = {
  rating: ['Lower match ratings than most', 'Higher match ratings than most'],
  goals: ['Score more', 'Scores plenty'],
  assists: ['Set up more goals', 'Sets up plenty of goals'],
  shots: ['Shoot more', 'Gets lots of shots away'],
  onTarget: ['Get more shots on target', 'Lots of shots on target'],
  shotAcc: ['Too many shots off target', 'Accurate shooting'],
  conversion: ['Finish more chances, or take better shots', 'Clinical finishing'],
  passes: ['Pass more: keep the ball', 'Keeps the ball moving'],
  passAcc: ['Too many passes go astray', 'Secure passing'],
  fwdAcc: ['Forward passes break down too often', 'Forward passes find their man'],
  shortAcc: ['Short passes go astray', 'Tidy short passing'],
  longAcc: ['Long balls rarely land', 'Accurate long passing'],
  crosses: ['Cross more', 'Plenty of crosses completed'],
  crossAcc: ['Crosses rarely find a teammate', 'Crosses find teammates'],
  through: ['Play more through balls', 'Plenty of through balls'],
  firstTime: ['Play quicker: more first-time passes', 'Quick, first-time passing'],
  switches: ['Switch play more', 'Switches play often'],
  dribbles: ['Take players on more', 'Dribbles a lot'],
  beaten: ['Beat more players', 'Beats players often'],
  fouled: ['Win more fouls', 'Draws plenty of fouls'],
  tackles: ['Win more tackles', 'Wins lots of tackles'],
  tackleAcc: ['Too many tackles missed', 'Tackles land'],
  interceptions: ['Intercept more: read the passes', 'Reads the game: lots of interceptions'],
  dispossessed: ['Dispossess opponents more', 'Strips opponents of the ball'],
  aerialsDef: ['Win more headers at the back', 'Strong in the air at the back'],
  aerialsAtt: ['Win more headers in attack', 'Strong in the air in attack'],
  wonA: ['Press higher: win the ball in their third', 'Wins the ball high up'],
  wonM: ['Win the ball back in midfield more', 'Wins the ball in midfield'],
  lostD: ['Gives the ball away in our own third', 'Safe on the ball in our own third'],
  lostM: ['Loses the ball in midfield', 'Keeps the ball in midfield'],
  lostA: ['Loses the ball in the final third', 'Keeps the ball in the final third'],
  fouls: ['Commit fewer fouls', 'Few fouls'],
  dangerous: ['Fewer reckless tackles', 'Clean tackling'],
  outPos: ['Out of position too often', 'Holds position well'],
  best: ['Pick the best option more often', 'Picks the best option'],
  elsewhere: ['Too many passes to the wrong player', 'Good choice of pass'],
  offsidePasses: ['Too many passes to offside players', 'Few passes to offside players'],
  conceded: ['Concedes too many with them on the pitch', 'Few goals conceded with them on the pitch'],
  saves: ['Make more saves', 'Makes lots of saves'],
  cleanSheets: ['Keep more clean sheets', 'Plenty of clean sheets'],
  gf: ['Score more goals', 'Scores more than most clubs'],
  ga: ['Concede fewer goals', 'Concedes less than most clubs'],
  win: ['Win more matches', 'Wins more than most clubs'],
};
const PLAYER_KEYS = ['rating', 'goals', 'assists', 'shots', 'onTarget', 'shotAcc', 'conversion', 'passes', 'passAcc', 'fwdAcc', 'longAcc', 'crosses', 'crossAcc', 'through', 'firstTime', 'dribbles', 'beaten', 'fouled', 'tackles', 'tackleAcc', 'interceptions', 'dispossessed', 'aerialsDef', 'aerialsAtt', 'wonA', 'wonM', 'lostD', 'lostM', 'lostA', 'fouls', 'dangerous', 'outPos', 'best', 'elsewhere', 'offsidePasses', 'conceded', 'saves'];
const CLUB_KEYS = ['shots', 'onTarget', 'shotAcc', 'conversion', 'passes', 'passAcc', 'fwdAcc', 'longAcc', 'crosses', 'crossAcc', 'through', 'firstTime', 'switches', 'dribbles', 'beaten', 'tackles', 'tackleAcc', 'interceptions', 'dispossessed', 'aerialsDef', 'wonA', 'wonM', 'lostD', 'lostM', 'lostA', 'fouls', 'dangerous', 'outPos', 'best', 'elsewhere', 'offsidePasses', 'rating'];

/** Enough to judge: a count that players in these positions actually do (0.25+ a game), a rate with 12+ attempts. */
function relevant(ref: Reference, rows: Row[], s: Stat): boolean {
  if (s.kind === 'ratio') return rows.reduce((t, r) => t + s.den!(r), 0) >= 12;
  if (s.kind !== 'count') return true;
  let mean = 0;
  for (const [pos, share] of mixOf(rows)) mean += share * (ref.q[pos]?.[s.key]?.mg ?? 0);
  return mean >= 0.25;
}

/** Strongest (pct 70+) or weakest (30 or under) first, at most two from any one group. */
function pickSpots<T extends Verdict>(list: T[], kind: 'weak' | 'strong', n: number): T[] {
  const weak = kind === 'weak';
  const sorted = list.filter(x => (weak ? x.pct <= 30 : x.pct >= 70)).sort((a, b) => (weak ? a.pct - b.pct : b.pct - a.pct));
  const per = new Map<string, number>(), out: T[] = [];
  for (const x of sorted) {
    const g = x.s.group, k = per.get(g) ?? 0;
    if (k >= 2) continue;
    per.set(g, k + 1); out.push(x);
    if (out.length === n) break;
  }
  return out;
}

export function playerSpots(ref: Reference | null, rows: Row[], mode: Mode, kind: 'weak' | 'strong', n = 5): Verdict[] {
  if (!ref || !rows.length) return [];
  const list = PLAYER_KEYS.map(k => S[k]).filter(s => relevant(ref, rows, s)).map(s => judgePlayer(ref, rows, s, mode)).filter((x): x is Verdict => !!x && x.tier !== null);
  return pickSpots(list, kind, n);
}

export function clubSpots(ref: Reference | null, us: Row[], kind: 'weak' | 'strong', n = 6): Verdict[] {
  if (!ref || !us.length) return [];
  const list = CLUB_KEYS.map(k => judgeClub(ref, us, S[k])).filter((x): x is Verdict => !!x);
  return pickSpots(list, kind, n);
}

/** "Midfielder 57% · forward 43%" */
export const mixText = (rows: Row[], names: Record<string, string>) =>
  mixOf(rows).map(([pos, share]) => `${names[pos] ?? pos} ${Math.round(share * 100)}%`).join(' · ');
