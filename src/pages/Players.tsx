import { useState } from 'react';
import { MODES, POS, day, lastLabel, lastMatches, squad, type DB, type Last, type Mode, type Player, type Reference, type Row } from '../data';
import { CHIPS, GROUPS, S, byGroup, format, groupEmpty, value } from '../stats';
import { judgePlayer, mixText, playerSpots } from '../compare';
import { VerdictRows } from '../spots';
import { ColSearch, matchCols, useColSearch } from '../colsearch';
import { Approx, Chips, Radar, Rating, RatingDots, SERIES, Seg, SortTh, TierLegend, go, href, playerPath, sortBy, toneClass, toneTitle, useSort, type Axis } from '../ui';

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
/** Ratings drawn per player: their most recent ones, oldest first. */
const DOTS = 30;
/** Fewer matches than this and the strengths and weaknesses are flagged as thin. */
const THIN = 5;
const POS_NAME: Record<string, string> = { goalkeeper: 'GK', defender: 'DEF', midfielder: 'MID', forward: 'FWD' };

export function Players({ db, reference, last, mode, setMode }: { db: DB; reference: Reference | null; last: Last; mode: Mode; setMode: (m: Mode) => void }) {
  const [chips, setChips] = useState<string[]>([]);
  const [query, setQuery] = useColSearch();
  const searching = !!query.replace(/,/g, '').trim();
  // Four colour slots; a player keeps their slot (and colour) for as long as they stay ticked.
  const [slots, setSlots] = useState<(string | null)[]>([null, null, null, null]);
  const all = squad(db.matches, db.members, last);
  const picked = slots.filter((s): s is string => !!s && all.some(p => p.name === s));
  const comparing = picked.length >= 2;
  const cols = comparing ? all.filter(p => picked.includes(p.name)) : all;
  const ms = lastMatches(db.matches, last);
  const opp = ms.flatMap(m => m.them);
  const groups = (chips.length && !searching ? GROUPS.filter(g => CHIPS.some(([chip, gs]) => chips.includes(chip) && gs.includes(g))) : [...GROUPS])
    .filter(g => g !== 'Goalkeeping' || !groupEmpty(g, all.flatMap(p => p.rows)));
  const [stored, change] = useSort('s:rating');
  // A search looks through every group, whatever chips are on.
  const wanted = matchCols(groups.flatMap(g => byGroup(g)), query);
  const table = groups.map(g => ({ name: g as string, stats: wanted.filter(s => s.group === g) })).filter(g => g.stats.length);
  const stats = table.flatMap(g => g.stats);
  const sorting = stats.find(st => `s:${st.key}` === stored.key);
  const sort = sorting || ['name', 'pos', 'games', 'last'].includes(stored.key) ? stored : { key: 's:rating', asc: false };
  const rows = sortBy(cols, sort, p => (sort.key === 'name' ? p.name : sort.key === 'pos' ? POS[p.pos] : sort.key === 'games' ? p.rows.length : sort.key === 'last' ? p.rows[0].match.ts : value(sorting ?? S.rating, p.rows, mode)));
  const sampled = reference ? Object.values(reference.players).reduce((a, b) => a + b, 0) : 0;
  const scope = last ? `each player's own last ${last} matches` : 'every saved match';

  const toggle = (name: string) => setSlots(cur => {
    if (cur.includes(name)) return cur.map(s => (s === name ? null : s));
    const free = cur.indexOf(null);
    return free < 0 ? cur : cur.map((s, i) => (i === free ? name : s));
  });
  const colourOf = (name: string) => SERIES[slots.indexOf(name)];

  if (!all.length) return <p className="empty">No saved matches yet.</p>;
  return (
    <>
      <div className="bar wrap">
        <h2>Strengths and weaknesses</h2>
        <span className="dim">{reference ? `${scope}, against ${sampled.toLocaleString()} players in the same positions from ${reference.clubsVisited.toLocaleString()} randomly sampled clubs` : 'loading the sample…'}</span>
        <div className="spacer" />
        <Seg label="Scale" small value={mode} options={MODES} onChange={setMode} />
      </div>
      <div className="cards">
        {all.map(p => <PlayerCard key={p.name} p={p} reference={reference} mode={mode} />)}
      </div>

      <div className="bar wrap">
        <h2>Every stat</h2>
        <Chips options={CHIPS.map(c => c[0])} value={searching ? [] : chips} onChange={v => { setQuery(''); setChips(v); }} />
        <ColSearch value={query} onChange={setQuery} found={wanted.length} />
        <div className="spacer" />
        <TierLegend />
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
              <th><span className="plain">{all.length} players, {lastLabel(last)}</span></th>
              <th colSpan={4} />
              {table.map(g => <th key={g.name} className="gs" colSpan={g.stats.length}><span>{g.name} <small>{MODE_WORDS[mode]}</small></span></th>)}
            </tr>
            <tr>
              <SortTh id="name" sort={sort} change={change} text title="Sort by name">Player</SortTh>
              <SortTh id="pos" sort={sort} change={change} text left title="Sort by position">Pos</SortTh>
              <SortTh id="games" sort={sort} change={change} title="Sort by matches used">Games</SortTh>
              <SortTh id="last" sort={sort} change={change} left title="Sort by most recent match">Last played</SortTh>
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
                  <td className={`n${p.rows.length < THIN ? ' few' : ''}`} title={`${p.rows.length} of ${p.played} saved ${p.played === 1 ? 'match' : 'matches'}`}>{p.rows.length}</td>
                  <td className="l dim">{day(p.rows[0].match.ts)}</td>
                  <td className="l"><RatingDots points={p.rows.slice(0, DOTS).reverse().map(r => ({ r: r.r, label: r.match.opp.name }))} /></td>
                  {table.map(g => g.stats.map((st, i) => {
                    const verdict = judgePlayer(reference, p.rows, st, mode);
                    return <td key={st.key} className={`n${i ? '' : ' gs'}${toneClass(verdict)}`} title={toneTitle(verdict, `${p.name} · ${st.label}`, mode)}>{format(st, value(st, p.rows, mode), mode)}</td>;
                  }))}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td className="who"><b className="quiet">Opponent</b><span className="dim">average human player, club's {lastLabel(last)}</span></td>
              <td colSpan={4} />
              {table.map(g => g.stats.map((st, i) => <td key={st.key} className={`n${i ? '' : ' gs'}`}>{format(st, value(st, opp, mode), mode)}</td>))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="note">
        Each player is measured over their own {last ? `last ${last}` : 'saved'} matches, so everyone is compared on the same number of games (fewer only if they haven't played that many). Numbers are coloured by percentile against sampled players in the same positions: if someone plays 60% of their games in midfield and 40% up front, they are measured 60% against midfielders and 40% against forwards. Green is the top 40%, red the bottom 20%, no colour the middle; "more is worse" stats are flipped, so red is always bad. Strengths and weaknesses use the stats that players in those positions actually do, with at least 12 attempts for success rates. Tick the box by two to four names to compare them. A "~" marks stats whose event codes are only partly decoded.
      </p>
    </>
  );
}

function PlayerCard({ p, reference, mode }: { p: Player; reference: Reference | null; mode: Mode }) {
  const strong = playerSpots(reference, p.rows, mode, 'strong', 3);
  const weak = playerSpots(reference, p.rows, mode, 'weak', 3);
  const rating = value(S.rating, p.rows, 'game');
  return (
    <section className="card">
      <header>
        <a href={href(playerPath(p.name))}><b>{p.name}</b></a>
        <Rating v={rating} dp={2} />
        <span className="dim">{mixText(p.rows, POS_NAME)} · {p.rows.length} {p.rows.length === 1 ? 'match' : 'matches'}{p.rows.length < THIN ? ', too few to be sure' : ''}</span>
      </header>
      <div className="two">
        <div>
          <h4 className="good">Strengths</h4>
          <VerdictRows list={strong} kind="strong" mode={mode} empty="Nothing in the top 30%." />
        </div>
        <div>
          <h4 className="bad">Weaknesses</h4>
          <VerdictRows list={weak} kind="weak" mode={mode} empty="Nothing in the bottom 30%." />
        </div>
      </div>
    </section>
  );
}
