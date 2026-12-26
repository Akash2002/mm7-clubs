import { useState } from 'react';
import { MODES, POS, day, lastLabel, lastMatches, playerSessions, record, spanLabel, squad, type DB, type Last, type Match, type Mode, type Player, type PlayerSession, type Reference, type Row } from '../data';
import { CHIPS, GROUPS, S, byGroup, format, groupEmpty, value } from '../stats';
import { judgePlayer, mixText, playerSpots, type Verdict } from '../compare';
import { BEST_MIN, Record, avgRating, bestSession } from '../sessions';
import { ColSearch, matchCols, useColSearch } from '../colsearch';
import { Approx, Chips, Pct, Radar, Rating, RatingDots, SERIES, Seg, SortTh, TierLegend, go, href, playerPath, sortBy, toneClass, toneTitle, useSort, type Axis } from '../ui';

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
  const scope = last.n ? `each player's own ${spanLabel(last)}` : 'every saved match';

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
        <h2>Player overview</h2>
        <span className="dim">{reference ? `${scope}; colours are against ${sampled.toLocaleString()} players in the same positions from ${reference.clubsVisited.toLocaleString()} randomly sampled clubs` : 'loading the sample…'}</span>
        <div className="spacer" />
        <TierLegend />
        <Seg label="Scale" small value={mode} options={MODES} onChange={setMode} />
      </div>
      <div className="cards">
        {all.map(p => <PlayerCard key={p.name} p={p} all={db.matches} reference={reference} mode={mode} />)}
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
        Each player is measured over their own {spanLabel(last)}, so everyone is compared on the same number of games (fewer only if they haven't played that many). Numbers are coloured by percentile against sampled players in the same positions: if someone plays 60% of their games in midfield and 40% up front, they are measured 60% against midfielders and 40% against forwards. Green is the top 40%, red the bottom 20%, no colour the middle; "more is worse" stats are flipped, so red is always bad. The last and best sessions on the cards always come from every saved match; a best session needs at least {BEST_MIN} matches. Strengths and weaknesses use the stats that players in those positions actually do, with at least 12 attempts for success rates. Tick the box by two to four names to compare them. A "~" marks stats whose event codes are only partly decoded.
      </p>
    </>
  );
}

/** The figures on a card, whatever the position. */
const CARD = ['goals', 'assists', 'onTarget', 'passAcc', 'beaten', 'tackles', 'interceptions', 'lostD'];
const CARD_LABEL: Record<string, string> = { onTarget: 'On target', passAcc: 'Pass accuracy', tackles: 'Tackles won', lostD: 'Lost, own third' };

function PlayerCard({ p, all, reference, mode }: { p: Player; all: Match[]; reference: Reference | null; mode: Mode }) {
  const nights = playerSessions(all, p.name);
  const latest = nights[0], best = bestSession(nights);
  const usual = avgRating(nights.flatMap(s => s.rows));
  const { w, d } = record(p.rows.map(r => r.match));
  return (
    <section className="card link" onClick={() => go(playerPath(p.name))}>
      <header>
        <a href={href(playerPath(p.name))} onClick={e => e.stopPropagation()}><b>{p.name}</b></a>
        <Rating v={avgRating(p.rows)} dp={2} />
        <span className="spacer" />
        <RatingDots width={150} points={p.rows.slice(0, 15).reverse().map(r => ({ r: r.r, label: r.match.opp.name }))} />
        <span className="meta dim"><span>{p.member ? `${p.member.pro} · ${p.member.ovr} · ` : ''}{mixText(p.rows, POS_NAME)}</span><span>{p.rows.length} {p.rows.length === 1 ? 'match' : 'matches'}{p.rows.length < THIN ? ', too few to be sure' : ''} · {w}W {d}D {p.rows.length - w - d}L · {Math.round((w / p.rows.length) * 100)}% won</span></span>
      </header>
      <dl className="tiles">
        {CARD.map(k => {
          const v = judgePlayer(reference, p.rows, S[k], mode);
          return <div key={k} title={toneTitle(v, S[k].label, mode)}><dt>{CARD_LABEL[k] ?? S[k].label}</dt><dd className={toneClass(v).trim() || undefined}>{format(S[k], value(S[k], p.rows, mode), mode)}</dd></div>;
        })}
      </dl>
      <div className="nights">
        {latest && <Night label={latest === best ? 'Last and best' : 'Last session'} s={latest} usual={usual} />}
        {latest === best ? null : best ? <Night label="Best session" s={best} /> : <p className="dim">No session of {BEST_MIN}+ matches yet, so no best one.</p>}
      </div>
      <div className="spots">
        <Spots label="Strengths" good list={playerSpots(reference, p.rows, mode, 'strong', 3)} empty={reference ? 'nothing in the top 30%' : 'loading…'} />
        <Spots label="Weaknesses" list={playerSpots(reference, p.rows, mode, 'weak', 3)} empty={reference ? 'nothing in the bottom 30%' : 'loading…'} />
      </div>
    </section>
  );
}

function Night({ label, s, usual }: { label: string; s: PlayerSession; usual?: number }) {
  const r = avgRating(s.rows), gap = usual === undefined ? null : r - usual;
  const sum = (k: string) => format(S[k], value(S[k], s.rows, 'total'), 'total');
  return (
    <div className="night">
      <span>{label}</span><b>{day(s.start)}</b>
      <span className="figs"><Record matches={s.matches} /> · {sum('goals')} G · {sum('assists')} A</span>
      <em className={gap === null || Math.abs(gap) < 0.2 ? undefined : gap > 0 ? 'up' : 'down'} title="Against their usual rating">{gap === null ? '' : `${gap >= 0 ? '+' : '−'}${Math.abs(gap).toFixed(1)}`}</em>
      <Rating v={r} dp={2} />
    </div>
  );
}

const Spots = ({ label, list, good, empty }: { label: string; list: Verdict[]; good?: boolean; empty: string }) => (
  <div className="spotline"><h4 className={good ? 'good' : 'bad'}>{label}</h4>{list.length ? list.map(v => <span key={v.s.key} className="spotchip" title={toneTitle(v, v.s.label)}>{v.s.label}<Pct v={v} /></span>) : <span className="dim">{empty}</span>}</div>
);
