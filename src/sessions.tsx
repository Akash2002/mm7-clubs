// A player's sessions: every evening they played, the best one, and any one of them against their usual.
import { Fragment, useState } from 'react';
import { MODES, POS, clock, day, playerSessions, record, type DB, type Match, type Mode, type PlayerRow, type PlayerSession } from './data';
import { S, format, value, type Stat } from './stats';
import { ColSearch, searchStats, useColSearch } from './colsearch';
import { Approx, Block, Rating, ResultPill, Seg, SortTh, go, href, matchPath, ratingColour, sortBy, useSort } from './ui';

/** Fewer matches than this and a session can't be the best one: a single good match isn't a good night. */
export const BEST_MIN = 3;
export const avgRating = (rows: PlayerRow[]) => rows.reduce((t, r) => t + r.r, 0) / rows.length;
/** Highest average rating among sessions of BEST_MIN+ matches. Null until there is one. */
export const bestSession = (list: PlayerSession[]): PlayerSession | null =>
  list.filter(s => s.rows.length >= BEST_MIN).reduce<PlayerSession | null>((b, s) => (!b || avgRating(s.rows) > avgRating(b.rows) ? s : b), null);

export function Record({ matches }: { matches: Match[] }) {
  const { w, d, l } = record(matches);
  return <>{w}W {d}D {l}L</>;
}

/** Better or worse than the player's usual, once the gap is big enough to mean something. */
function versus(s: Stat, v: number | null, usual: number | null): string | undefined {
  if (v === null || usual === null || s.hi === undefined) return undefined;
  const gap = v - usual;
  const enough = s.kind === 'ratio' ? 0.04 : s.kind === 'avg' ? 0.2 : Math.max(0.2, Math.abs(usual) * 0.15);
  if (Math.abs(gap) < enough) return undefined;
  return gap > 0 === s.hi ? 'up' : 'down';
}

const AGAINST = ['rating', 'goals', 'assists', 'onTarget', 'passAcc', 'through', 'beaten', 'tackles', 'interceptions', 'lostD'];

function Chart({ list, picked, best, usual, pick }: { list: PlayerSession[]; picked: PlayerSession; best: PlayerSession | null; usual: number; pick: (id: string) => void }) {
  const points = [...list].reverse();
  const w = 640, h = 330, left = 26, right = 12, top = 20, bottom = 34;
  const vals = points.map(s => avgRating(s.rows));
  const lo = Math.min(5, Math.floor(Math.min(...vals))), hi = 10;
  const x = (i: number) => (points.length === 1 ? (left + w - right) / 2 : left + 14 + (i * (w - left - right - 28)) / (points.length - 1));
  const y = (v: number) => top + ((hi - v) / (hi - lo)) * (h - top - bottom);
  const every = Math.ceil(points.length / 9);
  return (
    <svg className="schart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Average rating per session, oldest first: ${points.map((s, i) => `${day(s.start)} ${vals[i].toFixed(1)}`).join(', ')}`}>
      {Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map(v => (
        <g key={v}><line x1={left} x2={w - right} y1={y(v)} y2={y(v)} stroke="#1f1f1f" /><text x={left - 7} y={y(v) + 3.5} textAnchor="end">{v}</text></g>
      ))}
      <line x1={left} x2={w - right} y1={y(usual)} y2={y(usual)} stroke="#7a7a7a" strokeDasharray="4 4" />
      <path d={vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')} fill="none" stroke="#333" strokeWidth="1.5" />
      {points.map((s, i) => {
        const on = s === picked;
        return (
          <g key={s.id} className="pt" onClick={() => pick(s.id)}>
            <title>{`${day(s.start)}: ${vals[i].toFixed(2)} over ${s.rows.length} ${s.rows.length === 1 ? 'match' : 'matches'}`}</title>
            <rect x={x(i) - 14} y={0} width="28" height={h} fill="transparent" />
            {on && <circle cx={x(i)} cy={y(vals[i])} r="10" fill="none" stroke="#ff6b2b" strokeWidth="2" />}
            <circle cx={x(i)} cy={y(vals[i])} r={s.rows.length < BEST_MIN ? 3.5 : 6} fill={ratingColour(vals[i])} />
            {(on || s === best) && <text className="v" x={x(i)} y={y(vals[i]) - 14} textAnchor="middle">{s === best ? '★ ' : ''}{vals[i].toFixed(1)}</text>}
            {(points.length - 1 - i) % every === 0 && <text x={x(i)} y={h - 12} textAnchor="middle">{new Date(s.start * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export function Sessions({ db, name, sets, short, mode, setMode }: { db: DB; name: string; sets: Record<string, string[]>; short: Record<string, string>; mode: Mode; setMode: (m: Mode) => void }) {
  const list = playerSessions(db.matches, name);
  const [id, setId] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const [set, setSet] = useState('Attack');
  const [query, setQuery] = useColSearch();
  const [stored, change] = useSort('date');
  if (!list.length) return null;

  const all = list.flatMap(s => s.rows);
  const usual = avgRating(all);
  const best = bestSession(list);
  const picked = list.find(s => s.id === id) ?? list[0];
  const ranked = list.filter(s => s.rows.length >= BEST_MIN).sort((a, b) => avgRating(b.rows) - avgRating(a.rows));
  const rank = ranked.indexOf(picked) + 1;
  const columns: { key: string; title: string; s: PlayerSession | null }[] = [
    { key: 'picked', title: picked === list[0] ? (picked === best ? 'Last and best' : 'Last session') : picked === best ? 'Best session' : 'Picked', s: picked },
    ...(best && best !== picked ? [{ key: 'best', title: 'Best session', s: best }] : []),
    { key: 'usual', title: 'Usual', s: null },
  ];
  const hits = searchStats(query, all, short);
  const keys = hits ? hits.map(s => s.key) : sets[set];
  const sort = ['date', 'games', 'record', 'rating', 'minutes', ...keys].includes(stored.key) ? stored : { key: 'date', asc: false };
  const rate = (s: PlayerSession) => { const { w, d } = record(s.matches); return (w + d / 1000) / s.matches.length; };
  const rows = sortBy(list, sort, s => (sort.key === 'date' ? s.start : sort.key === 'games' ? s.rows.length : sort.key === 'record' ? rate(s) : value(S[sort.key], s.rows, mode)));
  const choose = (next: string) => { setOpen(next === picked.id ? !open : true); setId(next); };
  const per = mode === 'total' ? 'game' : mode;

  return (
    <>
      <div className="bar wrap">
        <h2>Sessions</h2>
        <span className="dim">{list.length} {list.length === 1 ? 'session' : 'sessions'}, every saved match. A break of three hours or more starts a new one.</span>
      </div>
      <div className="grid two tops sessions">
        <Block title="Average rating by session" note={`dashed line: usual ${usual.toFixed(2)} · click one to pick it`}>
          <Chart list={list} picked={picked} best={best} usual={usual} pick={s => { setId(s); setOpen(true); }} />
        </Block>
        <Block title={`${day(picked.start)}, ${clock(picked.start)} to ${clock(picked.end)}`} note={rank ? `${rank === 1 ? 'best' : `no. ${rank}`} of ${ranked.length} by rating` : `${picked.rows.length} ${picked.rows.length === 1 ? 'match' : 'matches'}, too few to rank`}>
          <table className="versus">
            <thead><tr><th />{columns.map(c => <th key={c.key} scope="col">{c.title}<small>{c.s ? day(c.s.start) : `all ${all.length} matches`}</small></th>)}</tr></thead>
            <tbody>
              <tr><th scope="row">Record</th>{columns.map(c => <td key={c.key}><Record matches={(c.s?.rows ?? all).map(r => r.match)} /></td>)}</tr>
              {AGAINST.map(k => {
                const s = S[k], base = value(s, all, per);
                return (
                  <tr key={k}>
                    <th scope="row">{s.label}{s.kind === 'count' && <small> {per === 'p90' ? 'per 90' : 'a game'}</small>}</th>
                    {columns.map(c => { const v = value(s, c.s?.rows ?? all, per); return <td key={c.key} className={c.s ? versus(s, v, base) : undefined}>{format(s, v, per)}</td>; })}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="dim fine">Green and red: clearly better or worse than {name}'s own usual. Best session needs {BEST_MIN} or more matches.</p>
        </Block>
      </div>

      <div className="bar wrap">
        <h2>Past sessions</h2>
        <Seg label="Session columns" small value={hits ? '' : set} options={Object.keys(sets).map(k => [k, k] as [string, string])} onChange={v => { setQuery(''); setSet(v); }} />
        <ColSearch value={query} onChange={setQuery} found={keys.length} />
        <div className="spacer" />
        <Seg label="Session scale" small value={mode} options={MODES} onChange={setMode} />
      </div>
      <div className="scroll">
        <table className="rows past">
          <thead>
            <tr>
              <SortTh id="date" sort={sort} change={change} title="Sort by date">Session</SortTh>
              <SortTh id="games" sort={sort} change={change} title="Sort by matches played">Matches</SortTh>
              <SortTh id="record" sort={sort} change={change} left title="Sort by win rate">Record</SortTh>
              {['rating', 'minutes', ...keys].map(k => <SortTh key={k} id={k} sort={sort} change={change} title={`Sort by ${S[k].label.toLowerCase()}`}>{k === 'rating' ? 'Rating' : k === 'minutes' ? 'Min' : hits ? <>{S[k].label}<Approx s={S[k]} /></> : short[k]}</SortTh>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(s => {
              const on = s === picked, shown = on && open;
              return (
                <Fragment key={s.id}>
                  <tr className={`link${on ? ' sel' : ''}`} onClick={() => choose(s.id)}>
                    <td className="who">
                      <button className="fold" aria-expanded={shown} onClick={e => { e.stopPropagation(); choose(s.id); }}><i aria-hidden>{shown ? '▾' : '▸'}</i><b>{day(s.start)}</b><span className="dim t">{clock(s.start)}</span></button>
                      {s === list[0] && <span className="tag">last</span>}{s === best && <span className="tag best">★ best</span>}
                    </td>
                    <td className="n">{s.rows.length}</td>
                    <td className="l"><Record matches={s.matches} /></td>
                    <td><Rating v={avgRating(s.rows)} dp={2} /></td>
                    {['minutes', ...keys].map(k => <td key={k} className="n">{k === 'minutes' ? Math.round(value(S[k], s.rows, 'total') ?? 0) : format(S[k], value(S[k], s.rows, mode), mode)}</td>)}
                  </tr>
                  {shown && s.rows.map(r => (
                    <tr key={r.match.id} className="link sub" onClick={() => go(matchPath(r.match.id, name))}>
                      <td className="who"><span className="dim t">{clock(r.match.ts)}</span><a href={href(matchPath(r.match.id, name))} onClick={e => e.stopPropagation()}>{r.match.opp.name}</a></td>
                      <td><span className="pos">{POS[r.pos]}</span></td>
                      <td className="l"><ResultPill m={r.match} /></td>
                      <td><Rating v={r.r} />{r.mom ? <span className="star" title="Player of the match">★</span> : null}</td>
                      {['minutes', ...keys].map(k => <td key={k} className="n">{k === 'minutes' ? Math.round(r.secs / 60) : format(S[k], value(S[k], [r], 'total'), 'total')}</td>)}
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
