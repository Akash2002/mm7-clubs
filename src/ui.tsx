import { useState, type CSSProperties, type ReactNode } from 'react';
import { crestUrl, result, type Match, type Mode, type Row } from './data';
import { S, format, value, type Stat } from './stats';
import type { Verdict } from './compare';

export const href = (path: string) => `#${path}`;
export const go = (path: string) => { location.hash = path; };
export const playerPath = (name: string) => `/player/${encodeURIComponent(name)}`;
export const matchPath = (id: string, player?: string) => `/match/${id}${player ? `?p=${encodeURIComponent(player)}` : ''}`;

export function ResultPill({ m, score = true }: { m: Match; score?: boolean }) {
  const r = result(m);
  return <span className={`pill ${r}`}>{score ? `${m.gf}–${m.ga}` : r}</span>;
}

const band = (r: number) => (r >= 9 ? 5 : r >= 8 ? 4 : r >= 7 ? 3 : r >= 6 ? 2 : 1);
export const RATING_COLOURS = ['', '#d93b41', '#f2954c', '#a39c6f', '#8ed27e', '#1fb56b'];
export const ratingColour = (r: number) => RATING_COLOURS[band(r)];
export function Rating({ v, dp = 1 }: { v: number | null; dp?: number }) {
  if (v === null || Number.isNaN(v)) return <span className="rt r0">–</span>;
  return <span className={`rt r${band(v)}`}>{v.toFixed(dp)}</span>;
}

export function Seg<T extends string>({ value, options, onChange, small, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; small?: boolean; label: string }) {
  return (
    <div className={`seg${small ? ' small' : ''}`} role="group" aria-label={label}>
      {options.map(([k, text]) => (
        <button key={k} className={k === value ? 'on' : ''} aria-pressed={k === value} onClick={() => onChange(k)}>{text}</button>
      ))}
    </div>
  );
}

/** "All" plus one chip per entry. Several can be on; none on means All. */
export function Chips({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  const toggle = (k: string) => onChange(value.includes(k) ? value.filter(v => v !== k) : [...value, k]);
  return (
    <div className="chips" role="group" aria-label="Stat groups">
      <button className={`chip${value.length ? '' : ' on'}`} aria-pressed={!value.length} onClick={() => onChange([])}>All</button>
      {options.map(k => (
        <button key={k} className={`chip${value.includes(k) ? ' on' : ''}`} aria-pressed={value.includes(k)} onClick={() => toggle(k)}>{k}</button>
      ))}
    </div>
  );
}

export function Block({ title, note, children, className = '' }: { title: ReactNode; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`block ${className}`}>
      <h3><span>{title}</span>{note && <small>{note}</small>}</h3>
      {children}
    </section>
  );
}

export const KV = ({ label, children }: { label: ReactNode; children: ReactNode }) => (
  <div className="kv"><span>{label}</span><b>{children}</b></div>
);

export const Approx = ({ s }: { s: Stat }) => (s.partial ? <abbr className="approx" title="Partly decoded: the count can be low">~</abbr> : null);

export function MirrorHead({ left, right }: { left: string; right: string }) {
  return <div className="mirror head"><b>{left}</b><span /><b>{right}</b></div>;
}
export function MirrorRow({ label, a, b, hi, text }: { label: ReactNode; a: number | null; b: number | null; hi?: boolean; text: (v: number | null) => string }) {
  const lead = (x: number | null, y: number | null) => hi !== undefined && x !== null && y !== null && (hi ? x > y : x < y);
  return (
    <div className="mirror">
      <b className={lead(a, b) ? 'lead' : ''}>{text(a)}</b>
      <span>{label}</span>
      <b className={lead(b, a) ? 'lead' : ''}>{text(b)}</b>
    </div>
  );
}
/** Mirrored rows for a list of stats: our human players against theirs, per game or as totals. */
export function TeamMirror({ keys, us, them, games, mode }: { keys: string[]; us: Row[]; them: Row[]; games: number; mode: Mode }) {
  return (
    <>
      {keys.map(k => {
        const s = S[k];
        return <MirrorRow key={k} label={<>{s.label}<Approx s={s} /></>} hi={s.hi} a={value(s, us, mode, games)} b={value(s, them, mode, games)} text={v => format(s, v, mode)} />;
      })}
    </>
  );
}

const sumEv = (rows: Row[], id: number) => rows.reduce((t, r) => t + (r.e[id] ?? 0), 0);
/** A pitch in thirds: where the ball was won and lost. Attack runs left to right. */
export function PitchThirds({ rows, height = 176 }: { rows: Row[]; height?: number }) {
  const w = 330, h = height, zw = w / 3;
  const zones: [string, number, number][] = [['Own third', 108, 105], ['Middle third', 109, 106], ['Final third', 110, 107]];
  const line = 'rgba(255,255,255,.42)';
  return (
    <svg className="pitch" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={zones.map(([n, won, lost]) => `${n}: won ${sumEv(rows, won)}, lost ${sumEv(rows, lost)}`).join('. ')}>
      <rect width={w} height={h} fill="#17502f" />
      {[0, 2, 4].map(i => <rect key={i} x={(i * w) / 6} width={w / 6} height={h} fill="#1b5a36" />)}
      <g fill="none" stroke={line} strokeWidth="1.2">
        <rect x="1" y="1" width={w - 2} height={h - 2} />
        <line x1={w / 2} y1="1" x2={w / 2} y2={h - 1} /><circle cx={w / 2} cy={h / 2} r="22" />
        <rect x="1" y={h / 2 - 46} width="42" height="92" /><rect x={w - 43} y={h / 2 - 46} width="42" height="92" />
        <rect x="1" y={h / 2 - 20} width="15" height="40" /><rect x={w - 16} y={h / 2 - 20} width="15" height="40" />
      </g>
      <g stroke="rgba(255,255,255,.75)" strokeDasharray="4 4"><line x1={zw} y1="1" x2={zw} y2={h - 1} /><line x1={2 * zw} y1="1" x2={2 * zw} y2={h - 1} /></g>
      {zones.map(([name, won, lost], i) => {
        const cx = zw * i + zw / 2, cy = h / 2;
        return (
          <g key={name} textAnchor="middle" fontFamily="Martian Mono, monospace">
            <rect x={cx - 44} y={cy - 39} width="88" height="78" rx="5" fill="rgba(4,20,11,.74)" />
            <text x={cx} y={cy - 23} fontFamily="Archivo, sans-serif" fontSize="10.5" fill="#c9c9c9">{name}</text>
            <text x={cx - 20} y={cy + 6} fontSize="19" fontWeight="700" fill="#7fd6a3">{sumEv(rows, won)}</text>
            <text x={cx + 20} y={cy + 6} fontSize="19" fontWeight="700" fill="#ee8a84">{sumEv(rows, lost)}</text>
            <text x={cx - 20} y={cy + 22} fontFamily="Archivo, sans-serif" fontSize="10" fill="#9b9b9b">won</text>
            <text x={cx + 20} y={cy + 22} fontFamily="Archivo, sans-serif" fontSize="10" fill="#9b9b9b">lost</text>
          </g>
        );
      })}
      <text x={w - 8} y={h - 7} textAnchor="end" fontFamily="Archivo, sans-serif" fontSize="10" fill="rgba(255,255,255,.7)">attacking →</text>
    </svg>
  );
}

const PITCH_LINE = 'rgba(255,255,255,.42)';
const stripes = (w: number, h: number) => (
  <>
    <rect width={w} height={h} fill="#17502f" />
    {[0, 2, 4].map(i => <rect key={i} x={(i * w) / 6} width={w / 6} height={h} fill="#1b5a36" />)}
  </>
);
/** One label card on a pitch: a caption and up to two figures. */
function ZoneCard({ cx, cy, title, items, width = 96 }: { cx: number; cy: number; title: string; items: [string | number, string, string][]; width?: number }) {
  const gap = items.length > 1 ? 23 : 0;
  return (
    <g textAnchor="middle" fontFamily="Martian Mono, monospace">
      <rect x={cx - width / 2} y={cy - 39} width={width} height="78" rx="5" fill="rgba(4,20,11,.74)" />
      <text x={cx} y={cy - 23} fontFamily="Archivo, sans-serif" fontSize="10.5" fill="#c9c9c9">{title}</text>
      {items.map(([figure, label, colour], i) => {
        const x = cx + (i === 0 ? -gap : gap);
        return (
          <g key={label}>
            <text x={x} y={cy + 6} fontSize="18" fontWeight="700" fill={colour}>{figure}</text>
            <text x={x} y={cy + 22} fontFamily="Archivo, sans-serif" fontSize="9.5" fill="#9b9b9b">{label}</text>
          </g>
        );
      })}
    </g>
  );
}

/**
 * Shots by zone. EA gives no shot locations, only whether a shot came from inside or outside
 * the box and whether it was on target, so this is two zones, not a shot map.
 */
export function ShotZones({ rows, height = 160 }: { rows: Row[]; height?: number }) {
  const w = 330, h = height, boxW = 118, boxH = Math.min(h - 16, 132);
  const n = (id: number) => sumEv(rows, id);
  return (
    <svg className="pitch" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Inside the box: ${n(13)} on target, ${n(14)} off target. Outside the box: ${n(18)} on target, ${n(19)} off target.`}>
      {stripes(w, h)}
      <g fill="none" stroke={PITCH_LINE} strokeWidth="1.2">
        <rect x="1" y="1" width={w - 2} height={h - 2} />
        <rect x={w - boxW} y={(h - boxH) / 2} width={boxW - 1} height={boxH} />
        <rect x={w - 34} y={h / 2 - 30} width="33" height="60" />
        <path d={`M ${w - boxW} ${h / 2 - 24} A 30 30 0 0 0 ${w - boxW} ${h / 2 + 24}`} />
        <rect x={w - 1} y={h / 2 - 12} width="5" height="24" stroke="rgba(255,255,255,.8)" />
      </g>
      <ZoneCard cx={(w - boxW) / 2} cy={h / 2} title="Outside the box" items={[[n(18), 'on target', '#7fd6a3'], [n(19), 'off target', '#ee8a84']]} width={104} />
      <ZoneCard cx={w - boxW / 2 - 8} cy={h / 2} title="Inside the box" items={[[n(13), 'on target', '#7fd6a3'], [n(14), 'off target', '#ee8a84']]} width={98} />
      <text x="8" y={h - 7} fontFamily="Archivo, sans-serif" fontSize="10" fill="rgba(255,255,255,.7)">attacking →</text>
    </svg>
  );
}

/**
 * Completed passes by direction, with how often each direction came off. EA gives counts by
 * direction but no start or end points, so this is a direction breakdown, not a pass map.
 */
export function PassDirections({ rows, height = 160 }: { rows: Row[]; height?: number }) {
  const w = 330, h = height, cy = 26;
  const dirs: [string, number, number, number][] = [['Backward', 32, 33, 55], ['Sideways', 34, 35, 165], ['Forward', 30, 31, 275]];
  const done = dirs.map(d => sumEv(rows, d[1]));
  const total = Math.max(1, done.reduce((a, b) => a + b, 0));
  const thick = (i: number) => 3 + (done[i] / total) * 16;
  const pct = (i: number) => { const all = done[i] + sumEv(rows, dirs[i][2]); return all ? `${Math.round((done[i] / all) * 100)}%` : '–'; };
  const arrow = 'rgba(255,255,255,.78)';
  return (
    <svg className="pitch" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={dirs.map((d, i) => `${d[0]}: ${done[i]} completed, ${pct(i)} success`).join('. ')}>
      {stripes(w, h)}
      <rect x="1" y="1" width={w - 2} height={h - 2} fill="none" stroke={PITCH_LINE} strokeWidth="1.2" />
      <g stroke={arrow} strokeLinecap="round" fill={arrow}>
        <line x1="150" y1={cy} x2="52" y2={cy} strokeWidth={thick(0)} />
        <path d={`M 30 ${cy} l 22 ${-thick(0) / 2 - 6} v ${thick(0) + 12} z`} stroke="none" />
        <line x1="180" y1={cy} x2="278" y2={cy} strokeWidth={thick(2)} />
        <path d={`M 300 ${cy} l -22 ${-thick(2) / 2 - 6} v ${thick(2) + 12} z`} stroke="none" />
        <line x1="165" y1={cy - 2} x2="165" y2={cy + 2} strokeWidth={thick(1)} />
        <path d={`M 165 ${cy - 20} l ${-thick(1) / 2 - 5} 14 h ${thick(1) + 10} z M 165 ${cy + 20} l ${-thick(1) / 2 - 5} -14 h ${thick(1) + 10} z`} stroke="none" />
      </g>
      {dirs.map((d, i) => <ZoneCard key={d[0]} cx={d[3]} cy={h / 2 + 30} title={d[0]} items={[[done[i], 'completed', '#f2f2f2'], [pct(i), 'success', '#c9c9c9']]} />)}
    </svg>
  );
}

/** Match ratings as dots, oldest to newest; a gap where the player did not appear. */
export function RatingDots({ points, width = 132, height = 26 }: { points: ({ r: number; label: string } | null)[]; width?: number; height?: number }) {
  const n = Math.max(points.length, 2);
  const x = (i: number) => 6 + (i * (width - 12)) / (n - 1);
  const y = (r: number) => height - 4 - ((Math.max(5, Math.min(10, r)) - 5) / 5) * (height - 8);
  let d = '', open = false;
  points.forEach((p, i) => { if (!p) { open = false; return; } d += `${open ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.r).toFixed(1)}`; open = true; });
  return (
    <svg className="dots" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Match ratings, oldest to newest">
      <path d={d} fill="none" stroke="#333" strokeWidth="1.2" />
      {points.map((p, i) => p
        ? <circle key={i} cx={x(i)} cy={y(p.r)} r="2.8" fill={ratingColour(p.r)}><title>{`${p.label}: ${p.r.toFixed(1)}`}</title></circle>
        : <circle key={i} cx={x(i)} cy={height - 4} r="1.2" fill="#333" />)}
    </svg>
  );
}

/** Colours for compared players. Validated for the dark surface (colour-blind safe in this order). */
export const SERIES = ['#3987e5', '#d95926', '#199e70', '#c98500'];

export type Axis = { label: string; of: (rows: Row[]) => number; text: (v: number) => string };
/** Shape chart: each axis runs from 0 at the centre to the best value in `scaleTo` at the edge. */
export function Radar({ axes, series, scaleTo }: { axes: Axis[]; series: { name: string; rows: Row[]; colour: string }[]; scaleTo: Row[][] }) {
  const size = 300, c = size / 2, R = 104;
  const max = axes.map(a => Math.max(1e-9, ...scaleTo.map(rows => a.of(rows))));
  const pt = (i: number, t: number): [number, number] => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
    return [c + Math.cos(ang) * R * t, c + Math.sin(ang) * R * t];
  };
  const ring = (t: number) => axes.map((_, i) => pt(i, t).map(v => v.toFixed(1)).join(',')).join(' ');
  return (
    <svg className="radar" viewBox={`-70 0 ${size + 140} ${size}`} role="img" aria-label="Shape of each selected player, scaled to the squad's best">
      {[0.25, 0.5, 0.75, 1].map(t => <polygon key={t} points={ring(t)} fill="none" stroke={t === 1 ? '#333' : '#1f1f1f'} />)}
      {axes.map((a, i) => {
        const [x, y] = pt(i, 1), [lx, ly] = pt(i, 1.17);
        return (
          <g key={a.label}>
            <line x1={c} y1={c} x2={x} y2={y} stroke="#1f1f1f" />
            <text x={lx} y={ly} textAnchor={Math.abs(lx - c) < 8 ? 'middle' : lx > c ? 'start' : 'end'} dominantBaseline="middle" fontSize="11" fill="#9b9b9b">{a.label}</text>
          </g>
        );
      })}
      {series.map(s => {
        const vals = axes.map(a => a.of(s.rows));
        const pts = vals.map((v, i) => pt(i, Math.min(1, v / max[i])));
        return (
          <g key={s.name}>
            <polygon points={pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')} fill={s.colour} fillOpacity="0.1" stroke={s.colour} strokeWidth="2" strokeLinejoin="round" />
            {pts.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="4" fill={s.colour} stroke="#0a0a0a" strokeWidth="2"><title>{`${s.name} · ${axes[i].label}: ${axes[i].text(vals[i])}`}</title></circle>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

export function Crest({ id, name, size = 40, own }: { id?: string; name: string; size?: number; own?: boolean }) {
  const [failed, setFailed] = useState(false);
  const style: CSSProperties = { width: size, height: size };
  if (own) return <img className="crest" src="crest.png" alt="" style={style} />;
  if (!id || failed) return <i className="crest none" style={{ ...style, fontSize: size * 0.32 }} aria-hidden>{name.slice(0, 2).toUpperCase()}</i>;
  return <img className="crest" src={crestUrl(id)} alt="" style={style} loading="lazy" onError={() => setFailed(true)} />;
}

/** Number colour for a verdict: green near the top of the sample, orange and red near the bottom, none in the middle. */
export const toneClass = (v: Verdict | null) => (v?.tier ? ` t${v.tier}` : '');
const th = (n: number) => { const s = ['th', 'st', 'nd', 'rd'], x = n % 100; return n + (s[(x - 20) % 10] || s[x] || s[0]); };
export const ordinalPct = th;
/** Tooltip: "Passes · 7.4 a game: 62nd percentile (sample average 6.1)". */
export const toneTitle = (v: Verdict | null, base: string, mode: Mode = 'game', of = 'sampled players') =>
  v ? `${base}: ${th(v.pct)} percentile among ${of} (their average ${format(v.s, v.avg, mode === 'total' ? 'game' : mode)})` : base;

/** Key for the number colours. Direction is already folded in: red is always bad. */
export function TierLegend({ label = 'vs the sample' }: { label?: string }) {
  return (
    <div className="legend tiers" aria-label={`Number colour ${label}: green best, red worst`}>
      <span>top</span>
      {[5, 4, 3, 2, 1].map(t => <i key={t} className={`sw t${t}`} />)}
      <span>bottom {label}</span>
    </div>
  );
}

/** A percentile in a coloured box, as on the player page. */
export const Pct = ({ v }: { v: Verdict | { pct: number; tier: number | null } }) => (
  <em className={`pct ${v.tier ? `p${v.tier}` : 'plain'}`}>{v.pct}</em>
);

/* Sortable table headers: the sorted column shows an arrow, a second click flips it. */
export type Sort = { key: string; asc: boolean };
export function useSort(key: string, asc = false) {
  const [sort, setSort] = useState<Sort>({ key, asc });
  /** Numbers start largest first; text starts A to Z. */
  const change = (k: string, text = false) => setSort(s => (s.key === k ? { key: k, asc: !s.asc } : { key: k, asc: text }));
  return [sort, change] as const;
}
export function SortTh({ id, sort, change, text, left, start, title, children }: { id: string; sort: Sort; change: (key: string, text?: boolean) => void; text?: boolean; left?: boolean; /** first column of a group */ start?: boolean; title?: string; children: ReactNode }) {
  const on = sort.key === id;
  return (
    <th className={[left && 'l', start && 'gs'].filter(Boolean).join(' ') || undefined} aria-sort={on ? (sort.asc ? 'ascending' : 'descending') : 'none'}>
      <button className="sort" onClick={() => change(id, text)} title={title ?? 'Sort'}>
        {on && <span aria-hidden="true">{sort.asc ? '↑\u00a0' : '↓\u00a0'}</span>}{children}
      </button>
    </th>
  );
}
/** Sorted copy; rows with no value stay at the bottom either way. */
export function sortBy<T>(list: T[], sort: Sort, get: (item: T) => number | string | null): T[] {
  const dir = sort.asc ? 1 : -1;
  return [...list].sort((a, b) => {
    const x = get(a), y = get(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y)) : x - y) * dir;
  });
}
