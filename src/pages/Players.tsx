import { useState } from 'react';
import { MODES, POS, squad, type DB, type Match, type Mode, type Row } from '../data';
import { CHIPS, GROUPS, S, byGroup, format, groupEmpty, value } from '../stats';
import { Approx, Chips, Radar, Rating, RatingDots, SERIES, Seg, heat, href, playerPath, type Axis } from '../ui';

const per = (key: string) => (rows: Row[]) => value(S[key], rows, 'game') ?? 0;
const AXES: Axis[] = [
  { label: 'Rating', of: rows => Math.max(0, per('rating')(rows) - 5), text: v => (v + 5).toFixed(2) },
  { label: 'Goals + assists', of: rows => per('goals')(rows) + per('assists')(rows), text: v => `${v.toFixed(2)} a game` },
  { label: 'On target', of: per('onTarget'), text: v => `${v.toFixed(1)} a game` },
  { label: 'Passes', of: per('passes'), text: v => `${v.toFixed(1)} a game` },
  { label: 'Players beaten', of: per('beaten'), text: v => `${v.toFixed(1)} a game` },
  { label: 'Tackles + interceptions', of: rows => per('tackles')(rows) + per('interceptions')(rows), text: v => `${v.toFixed(1)} a game` },
];
const MODE_WORDS: Record<Mode, string> = { game: 'a game', p90: 'per 90', total: 'in total' };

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
        <table className="matrix">
          <thead>
            <tr>
              <th><span className="dim">{all.length} played in {rangeLabel.toLowerCase()} ({ms.length} {ms.length === 1 ? 'match' : 'matches'}).<br />Tick two to four to compare.</span></th>
              {cols.map(p => {
                const on = slots.includes(p.name);
                const avg = value(S.rating, p.rows, 'game');
                return (
                  <th key={p.name} className="ph">
                    <a href={href(playerPath(p.name))}><b>{p.name}</b></a>
                    <span className="pn">{p.member ? `${p.member.pro} · ${p.member.ovr} OVR` : 'No longer a member'}</span>
                    <div className="line"><span>{POS[p.pos]}</span><Rating v={avg} /><span>{p.rows.length}/{ms.length}</span></div>
                    <RatingDots points={oldest.map(m => { const r = m.us.find(x => x.n === p.name); return r ? { r: r.r, label: m.opp.name } : null; })} />
                    <button className={`tick${on ? ' on' : ''}`} aria-pressed={on} disabled={!on && !slots.includes(null)} onClick={() => toggle(p.name)}>
                      <i style={on ? { background: colourOf(p.name), borderColor: colourOf(p.name) } : undefined} />Compare
                    </button>
                  </th>
                );
              })}
              <th className="ph"><b className="quiet">Opponent</b><span className="pn">average human player</span></th>
            </tr>
          </thead>
          <tbody>
            {groups.map(g => [
              <tr key={g} className="grp"><td colSpan={cols.length + 2}>{g}</td></tr>,
              ...byGroup(g).map(s => {
                const vals = cols.map(p => value(s, p.rows, mode));
                return (
                  <tr key={s.key}>
                    <td>{s.label}<Approx s={s} /></td>
                    {cols.map((p, i) => (
                      <td key={p.name} style={heat(vals[i], vals, s.hi)} title={`${p.name} · ${s.label}: ${format(s, vals[i], mode)}${s.kind === 'count' ? ` ${MODE_WORDS[mode]}` : ''}`}>{format(s, vals[i], mode)}</td>
                    ))}
                    <td className="ref">{format(s, value(s, opp, mode), mode)}</td>
                  </tr>
                );
              }),
            ])}
          </tbody>
        </table>
      </div>
      <p className="note">Colour compares the players shown, row by row. A "~" marks stats whose event codes are only partly decoded, so counts can be low.</p>
    </>
  );
}
