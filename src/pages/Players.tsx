import { useState } from 'react';
import { MODES, POS, squad, type DB, type Match, type Mode, type Row } from '../data';
import { CHIPS, GROUPS, S, byGroup, format, groupEmpty, value, type Stat } from '../stats';
import { Approx, Chips, Radar, RatingDots, SERIES, Seg, SortTh, go, heat, href, playerPath, sortBy, useSort, type Axis } from '../ui';

const per = (key: string) => (rows: Row[]) => value(S[key], rows, 'game') ?? 0;
const AXES: Axis[] = [
  { label: 'Rating', of: rows => Math.max(0, per('rating')(rows) - 5), text: v => (v + 5).toFixed(2) },
  { label: 'Goals + assists', of: rows => per('goals')(rows) + per('assists')(rows), text: v => `${v.toFixed(2)} a game` },
  { label: 'On target', of: per('onTarget'), text: v => `${v.toFixed(1)} a game` },
  { label: 'Passes', of: per('passes'), text: v => `${v.toFixed(1)} a game` },
  { label: 'Players beaten', of: per('beaten'), text: v => `${v.toFixed(1)} a game` },
  { label: 'Tackles + interceptions', of: rows => per('tackles')(rows) + per('interceptions')(rows), text: v => `${v.toFixed(1)} a game` },
];
const MODE_WORDS: Record<Mode, string> = { game: 'per game', p90: 'per 90', total: 'totals' };

export function Players({ db, ms, mode, setMode, rangeLabel }: { db: DB; ms: Match[]; mode: Mode; setMode: (m: Mode) => void; rangeLabel: string }) {
  const [chips, setChips] = useState<string[]>([]);
  // Four colour slots; a player keeps their slot (and colour) for as long as they stay ticked.
  const [slots, setSlots] = useState<(string | null)[]>([null, null, null, null]);
  const all = squad(ms, db.members);
  const picked = slots.filter((s): s is string => !!s && all.some(p => p.name === s));
  const comparing = picked.length >= 2;
  const cols = comparing ? all.filter(p => picked.includes(p.name)) : all;
  const opp = ms.flatMap(m => m.them);
  const groups = (chips.length ? GROUPS.filter(g => CHIPS.some(([chip, gs]) => chips.includes(chip) && gs.includes(g))) : [...GROUPS])
    .filter(g => g !== 'Goalkeeping' || !groupEmpty(g, all.flatMap(p => p.rows)));
  const oldest = [...ms].reverse();
  const [stored, change] = useSort('s:rating');
  const table = groups.map(g => ({ name: g as string, stats: byGroup(g) }));
  const stats = table.flatMap(g => g.stats);
  const sorting = stats.find(st => `s:${st.key}` === stored.key);
  const sort = sorting || ['name', 'pos', 'games'].includes(stored.key) ? stored : { key: 's:rating', asc: false };
  const rows = sortBy(cols, sort, p => (sort.key === 'name' ? p.name : sort.key === 'pos' ? POS[p.pos] : sort.key === 'games' ? p.rows.length : value(sorting ?? S.rating, p.rows, mode)));
  const column = (st: Stat) => cols.map(p => value(st, p.rows, mode));

  const toggle = (name: string) => setSlots(cur => {
    if (cur.includes(name)) return cur.map(s => (s === name ? null : s));
    const free = cur.indexOf(null);
    return free < 0 ? cur : cur.map((s, i) => (i === free ? name : s));
  });
  const colourOf = (name: string) => SERIES[slots.indexOf(name)];

  if (!all.length) return <p className="empty">No saved matches in this range yet.</p>;
  return (
    <>
      <div className="bar wrap">
        <h2>Players</h2>
        <Chips options={CHIPS.map(c => c[0])} value={chips} onChange={setChips} />
        <div className="spacer" />
        <div className="legend">more is better<i />more is worse<i className="neg" /></div>
        <Seg label="Scale" small value={mode} options={MODES} onChange={setMode} />
      </div>

      {comparing && (
        <div className="compare">
          <Radar axes={AXES} scaleTo={all.map(p => p.rows)} series={cols.map(p => ({ name: p.name, rows: p.rows, colour: colourOf(p.name) }))} />
          <div className="compare-side">
            <h3>Comparing {cols.length} players</h3>
            <ul className="key">
              {cols.map(p => <li key={p.name}><i style={{ background: colourOf(p.name) }} />{p.name}<span className="dim">{POS[p.pos]} · {p.rows.length} {p.rows.length === 1 ? 'game' : 'games'}</span></li>)}
            </ul>
            <p className="dim">Per game. Each spoke runs from zero at the centre to the squad's best at the edge (rating starts at 5.0). The table below has the figures.</p>
            <button className="btn" onClick={() => setSlots([null, null, null, null])}>Show everyone</button>
          </div>
        </div>
      )}

      <div className="scroll">
        <table className="rows wide squad">
          <thead>
            <tr className="groups">
              <th><span className="plain">{all.length} played in {rangeLabel.toLowerCase()} ({ms.length} {ms.length === 1 ? 'match' : 'matches'})</span></th>
              <th colSpan={3} />
              {table.map(g => <th key={g.name} className="gs" colSpan={g.stats.length}><span>{g.name} <small>{MODE_WORDS[mode]}</small></span></th>)}
            </tr>
            <tr>
              <SortTh id="name" sort={sort} change={change} text title="Sort by name">Player</SortTh>
              <SortTh id="pos" sort={sort} change={change} text left title="Sort by position">Pos</SortTh>
              <SortTh id="games" sort={sort} change={change} title="Sort by matches played in range">Games</SortTh>
              <th className="l">Ratings, oldest first</th>
              {table.map(g => g.stats.map((st, i) => (
                <SortTh key={st.key} id={`s:${st.key}`} sort={sort} change={change} start={!i} title={`Sort by ${st.label.toLowerCase()}`}>{st.label}<Approx s={st} /></SortTh>
              )))}
            </tr>
          </thead>
          <tbody>
            {rows.map(p => {
              const on = slots.includes(p.name);
              return (
                <tr key={p.name} className="link" onClick={() => go(playerPath(p.name))}>
                  <td className="who">
                    <button className={`tick${on ? ' on' : ''}`} aria-pressed={on} aria-label={`Compare ${p.name}`} title="Compare" disabled={!on && !slots.includes(null)} onClick={e => { e.stopPropagation(); toggle(p.name); }}>
                      <i style={on ? { background: colourOf(p.name), borderColor: colourOf(p.name) } : undefined} />
                    </button>
                    <a href={href(playerPath(p.name))} onClick={e => e.stopPropagation()}><b>{p.name}</b></a>
                    <span className="dim">{p.member ? `${p.member.pro} · ${p.member.ovr}` : 'left the club'}</span>
                  </td>
                  <td className="l"><span className="pos">{POS[p.pos]}</span></td>
                  <td className="n">{p.rows.length}/{ms.length}</td>
                  <td className="l"><RatingDots points={oldest.map(m => { const r = m.us.find(x => x.n === p.name); return r ? { r: r.r, label: m.opp.name } : null; })} /></td>
                  {table.map(g => g.stats.map((st, i) => {
                    const v = value(st, p.rows, mode);
                    return <td key={st.key} className={`n${i ? '' : ' gs'}`} style={heat(v, column(st), st.hi)} title={`${p.name} · ${st.label}`}>{format(st, v, mode)}</td>;
                  }))}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td className="who"><b className="quiet">Opponent</b><span className="dim">average human player</span></td>
              <td colSpan={3} />
              {table.map(g => g.stats.map((st, i) => <td key={st.key} className={`n${i ? '' : ' gs'}`}>{format(st, value(st, opp, mode), mode)}</td>))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="note">Colour compares the players shown, column by column. Tick the box by two to four names to compare them. A "~" marks stats whose event codes are only partly decoded, so counts can be low.</p>
    </>
  );
}
