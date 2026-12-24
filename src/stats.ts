// Every stat the site shows, in one place. EA's named fields are used where they exist;
// the rest are event counts decoded by the community
// (github.com/Interactive-63/eafc-pro-clubs-api-research). `partial` marks codes whose
// counts are known to be incomplete.
import type { Mode, Reference, Row } from './data';

type Get = (r: Row) => number;
export type Stat = {
  key: string; label: string; group: string;
  kind: 'count' | 'ratio' | 'avg';
  get: Get; den?: Get;
  /** true: more is better. false: more is worse. undefined: neither. */
  hi?: boolean;
  dp?: number;
  partial?: boolean;
};

const ev = (...ids: number[]): Get => r => ids.reduce((s, id) => s + (r.e[id] ?? 0), 0);
const gk = (k: string): Get => r => r.gk?.[k] ?? 0;
const list: Stat[] = [];
const count = (group: string, key: string, label: string, get: Get, o: Partial<Stat> = {}) => list.push({ group, key, label, get, kind: 'count', hi: true, ...o });
const ratio = (group: string, key: string, label: string, get: Get, den: Get, o: Partial<Stat> = {}) => list.push({ group, key, label, get, den, kind: 'ratio', hi: true, ...o });
const bad = { hi: false }, neutral = { hi: undefined }, partial = { partial: true };

export const GROUPS = ['Output', 'Shooting', 'Passing', 'Carrying', 'Defending', 'Ball won and lost', 'Discipline and set pieces', 'Positioning', 'Decisions', 'Goalkeeping'] as const;
/** Chips: one chip shows several groups. */
export const CHIPS: [string, string[]][] = [
  ['Attack', ['Output', 'Shooting', 'Carrying']],
  ['Passing', ['Passing']],
  ['Defense', ['Defending', 'Ball won and lost', 'Goalkeeping']],
  ['Discipline', ['Discipline and set pieces']],
  ['Decisions', ['Positioning', 'Decisions']],
];

list.push({ group: 'Output', key: 'rating', label: 'Match rating', kind: 'avg', get: r => r.r, hi: true, dp: 2 });
count('Output', 'goals', 'Goals', r => r.g, { dp: 2 });
count('Output', 'assists', 'Assists', r => r.a, { dp: 2 });
count('Output', 'secondAssists', 'Second assists', ev(115), { dp: 2 });
count('Output', 'motm', 'Player of the match', r => r.mom, { dp: 2 });
count('Output', 'minutes', 'Minutes played', r => r.secs / 60, neutral);

count('Shooting', 'shots', 'Shots', r => r.sh);
count('Shooting', 'onTarget', 'On target', ev(217));
count('Shooting', 'sotIn', 'On target in the box', ev(13));
count('Shooting', 'sotOut', 'On target outside the box', ev(18));
count('Shooting', 'offTarget', 'Off target', ev(218), bad);
count('Shooting', 'offIn', 'Off target in the box', ev(14), bad);
count('Shooting', 'offOut', 'Off target outside the box', ev(19), bad);
count('Shooting', 'saved', 'Shots saved', ev(202), neutral);
ratio('Shooting', 'shotAcc', 'Shot accuracy', ev(217), r => Math.max(r.sh, ev(217)(r)));
ratio('Shooting', 'conversion', 'Goals per shot', r => r.g, r => Math.max(r.sh, r.g));
count('Shooting', 'firstTimeGoals', 'First-time goals', ev(128), { dp: 2 });
count('Shooting', 'weakFootGoals', 'Weak-foot goals', ev(131), { dp: 2 });
count('Shooting', 'chipGoals', 'Chip goals', ev(123), { dp: 2, ...partial });
count('Shooting', 'shouldShoot', '"Should have shot"', ev(179), { ...bad, ...partial });

count('Passing', 'passes', 'Passes completed', r => r.pm);
count('Passing', 'passAtt', 'Passes attempted', r => r.pa, neutral);
ratio('Passing', 'passAcc', 'Pass accuracy', r => r.pm, r => r.pa);
count('Passing', 'fwd', 'Forward passes', ev(30));
ratio('Passing', 'fwdAcc', 'Forward pass accuracy', ev(30), ev(30, 31));
count('Passing', 'side', 'Sideways passes', ev(34), neutral);
count('Passing', 'back', 'Backward passes', ev(32), neutral);
count('Passing', 'short', 'Short passes', ev(24));
ratio('Passing', 'shortAcc', 'Short pass accuracy', ev(24), ev(24, 25));
count('Passing', 'medium', 'Medium passes', ev(26));
ratio('Passing', 'mediumAcc', 'Medium pass accuracy', ev(26), ev(26, 27));
count('Passing', 'long', 'Long passes', ev(28));
ratio('Passing', 'longAcc', 'Long pass accuracy', ev(28), ev(28, 29));
count('Passing', 'crosses', 'Crosses completed', ev(36));
ratio('Passing', 'crossAcc', 'Cross accuracy', ev(36), ev(36, 37));
count('Passing', 'through', 'Through balls', ev(152));
count('Passing', 'throughAssists', 'Assists from through balls', ev(118), { dp: 2 });
count('Passing', 'firstTime', 'First-time passes', ev(143));
count('Passing', 'switches', 'Switches of play', ev(144));
count('Passing', 'flair', 'Flair passes', ev(147));
count('Passing', 'offsidePasses', 'Offside passes', ev(153), bad);
count('Passing', 'badPasses', 'Bad passes', ev(151), { ...bad, ...partial });

count('Carrying', 'dribbles', 'Dribbles completed', ev(174));
count('Carrying', 'carries', 'Carries', ev(97));
count('Carrying', 'beaten', 'Players beaten', ev(112));
count('Carrying', 'skillBeats', 'Beaten with a skill move', ev(38));
count('Carrying', 'fouled', 'Fouls won', ev(4));

count('Defending', 'tackles', 'Tackles won', r => r.tm);
count('Defending', 'tackleAtt', 'Tackles attempted', r => r.ta, neutral);
ratio('Defending', 'tackleAcc', 'Tackle success', r => r.tm, r => r.ta);
count('Defending', 'standing', 'Standing tackles won', ev(229));
count('Defending', 'sliding', 'Sliding tackles won', ev(230));
count('Defending', 'clean', 'Clean tackles', ev(164));
count('Defending', 'dangerous', 'Dangerous tackles', ev(163), bad);
count('Defending', 'interceptions', 'Interceptions', ev(6));
count('Defending', 'dispossessed', 'Opponents dispossessed', ev(158));
count('Defending', 'aerialsAtt', 'Aerials won, attacking', ev(265));
count('Defending', 'aerialsDef', 'Aerials won, defending', ev(266));
count('Defending', 'crossesBlocked', 'Crosses blocked', ev(156));
count('Defending', 'conceded', 'Goals conceded', r => r.gc, bad);
count('Defending', 'cleanSheets', 'Clean sheets', r => r.cs, { dp: 2 });

count('Ball won and lost', 'wonD', 'Won in own third', ev(108));
count('Ball won and lost', 'wonM', 'Won in middle third', ev(109));
count('Ball won and lost', 'wonA', 'Won in final third', ev(110));
count('Ball won and lost', 'lostD', 'Lost in own third', ev(105), bad);
count('Ball won and lost', 'lostM', 'Lost in middle third', ev(106), bad);
count('Ball won and lost', 'lostA', 'Lost in final third', ev(107), bad);

count('Discipline and set pieces', 'fouls', 'Fouls conceded', ev(2, 3), bad);
count('Discipline and set pieces', 'yellow', 'Yellow cards', ev(95, 213), { ...bad, dp: 2 });
count('Discipline and set pieces', 'red', 'Red cards', r => r.red, { ...bad, dp: 2 });
count('Discipline and set pieces', 'pens', 'Penalties conceded', ev(94), { ...bad, dp: 2 });
count('Discipline and set pieces', 'freeKicks', 'Free kicks given away', ev(171), { ...bad, dp: 2 });
count('Discipline and set pieces', 'cornersConceded', 'Corners conceded', ev(10), bad);
count('Discipline and set pieces', 'corners', 'Corners taken', ev(145), neutral);
count('Discipline and set pieces', 'crossAtt', 'Crosses attempted', ev(157), { ...neutral, ...partial });
count('Discipline and set pieces', 'offsides', 'Caught offside', ev(104), { ...bad, ...partial });

count('Positioning', 'inPos', 'In position', ev(111));
count('Positioning', 'outPos', 'Out of position', ev(219), bad);
count('Positioning', 'out1', 'Out of position, level 1 (slight)', ev(99), bad);
count('Positioning', 'out2', 'Out of position, level 2', ev(100), bad);
count('Positioning', 'out3', 'Out of position, level 3', ev(101), bad);
count('Positioning', 'out4', 'Out of position, level 4', ev(102), bad);
count('Positioning', 'out5', 'Out of position, level 5 (severe)', ev(103), bad);

count('Decisions', 'best', 'Best option taken', ev(177));
count('Decisions', 'good', 'Good option taken', ev(176));
count('Decisions', 'elsewhere', '"Should have passed elsewhere"', ev(182), bad);
count('Decisions', 'noOption', '"No good option"', ev(175), neutral);
count('Decisions', 'chosePass', '"Chose to pass"', ev(183), neutral);
count('Decisions', 'useBall', '"Use the ball"', ev(212), neutral);
count('Decisions', 'pickPass', '"Pick your pass"', ev(207), neutral);

count('Goalkeeping', 'saves', 'Saves', gk('sv'));
count('Goalkeeping', 'svDive', 'Diving saves', gk('svDive'));
count('Goalkeeping', 'svReflex', 'Reflex saves', gk('svReflex'));
count('Goalkeeping', 'svParry', 'Parried', gk('svParry'));
count('Goalkeeping', 'svPunch', 'Punched', gk('svPunch'));
count('Goalkeeping', 'svCross', 'Crosses claimed', gk('svCross'));
count('Goalkeeping', 'svDir', 'Dived the right way', gk('svDir'));

export const STATS = list;
export const S: Record<string, Stat> = Object.fromEntries(list.map(s => [s.key, s]));
export const byGroup = (group: string) => list.filter(s => s.group === group);

const sum = (rows: Row[], get: Get) => rows.reduce((t, r) => t + get(r), 0);

/**
 * A stat over a set of player rows. `games` is what "per game" divides by: the number of
 * rows for one player, the number of matches for a whole team.
 */
export function value(s: Stat, rows: Row[], mode: Mode, games = rows.length): number | null {
  if (!rows.length || !games) return null;
  if (s.kind === 'avg') return sum(rows, s.get) / rows.length;
  if (s.kind === 'ratio') { const d = sum(rows, s.den!); return d ? Math.min(1, sum(rows, s.get) / d) : null; }
  const total = sum(rows, s.get);
  if (mode === 'total') return total;
  if (mode === 'game') return total / games;
  const secs = sum(rows, r => r.secs);
  return secs ? (total / secs) * 5400 : null;
}

export function format(s: Stat, v: number | null, mode: Mode, fine = false): string {
  if (v === null) return '–';
  if (s.kind === 'ratio') return `${Math.round(v * 100)}%`;
  if (s.kind === 'avg') return v.toFixed(s.dp ?? 1);
  if (mode === 'total') return String(Math.round(v));
  // `fine`: small figures (club counts per player per 90) get a second decimal, so 0.04 doesn't read 0.0.
  return v.toFixed(fine && Math.abs(v) < 1 ? Math.max(2, s.dp ?? 1) : s.dp ?? 1);
}

/** The step the site shows a stat in: figures that look equal on screen compare as level. */
export function step(s: Stat, mode: Mode): number {
  if (s.kind === 'ratio') return 0.01;
  if (s.kind !== 'avg' && mode === 'total') return 1;
  return 10 ** -(s.dp ?? 1);
}
export const toStep = (v: number | null, unit: number) => (v === null ? null : Math.round(v / unit) * unit);

/**
 * Where `v` sits in a spread of 51 quantiles, 1 to 99, interpolating between them. Always "higher is
 * better": for stats where more is worse the scale is flipped. Values level with quantiles count half.
 */
export function rankIn(q: number[], v: number, hi: boolean | undefined): number {
  const n = q.length - 1, eps = 5e-4;
  let below = 0, level = 0;
  for (const x of q) { if (x < v - eps) below++; else if (x <= v + eps) level++; }
  let p: number;
  if (level) p = (below + level / 2) / q.length;
  else if (below === 0) p = 0;
  else if (below === q.length) p = 1;
  else { const lo = q[below - 1], up = q[below]; p = (below - 1 + (v - lo) / (up - lo)) / n; }
  p *= 100;
  return Math.max(1, Math.min(99, Math.round(hi === false ? 100 - p : p)));
}

/** Where these rows sit among sampled players of one position, 1 to 99 (see rankIn). */
export function percentile(ref: Reference | null, pos: string, s: Stat, mode: Mode, rows: Row[]): number | null {
  const m = mode === 'p90' ? 'p90' : 'game';
  const table = ref?.q[pos]?.[s.key];
  const v = value(s, rows, m);
  if (!table || v === null) return null;
  return rankIn((m === 'p90' && table.p90) || table.game, v, s.hi);
}

/** True when nobody in these rows has anything for the stat's whole group (e.g. no keeper). */
export const groupEmpty = (group: string, rows: Row[]) => byGroup(group).every(s => sum(rows, s.get) === 0);
