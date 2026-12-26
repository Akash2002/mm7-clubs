import { useState } from 'react';
import { MODES, POS, day, spanLabel, squad, type DB, type Last, type Mode, type PlayerRow, type Reference } from '../data';
import { GROUPS, S, byGroup, format, groupEmpty, value, type Stat } from '../stats';
import { judgePlayer, mixOf, playerSpots } from '../compare';
import { VerdictRows } from '../spots';
import { Sessions } from '../sessions';
import { ColSearch, searchStats, useColSearch } from '../colsearch';
import { Approx, Block, KV, PassDirections, Pct, PitchThirds, Rating, RatingDots, ResultPill, Seg, ShotZones, SortTh, TierLegend, go, href, matchPath, sortBy, toneClass, toneTitle, useSort } from '../ui';

/** Shown as a graphic instead of as rows, so nothing appears twice. */
const DRAWN = new Set(['sotIn', 'sotOut', 'offIn', 'offOut', 'fwd', 'fwdAcc', 'side', 'back']);
const PLURAL: Record<string, string> = { goalkeeper: 'goalkeepers', defender: 'defenders', midfielder: 'midfielders', forward: 'forwards' };

const LOG: Record<string, string[]> = {
  Attack: ['goals', 'assists', 'shots', 'onTarget', 'through', 'beaten', 'dribbles'],
  Passing: ['passes', 'passAcc', 'fwd', 'long', 'crosses', 'firstTime', 'badPasses'],
  Defense: ['tackles', 'tackleAcc', 'interceptions', 'dispossessed', 'wonD', 'lostD', 'conceded'],
  Discipline: ['fouls', 'yellow', 'red', 'pens', 'corners', 'outPos', 'elsewhere'],
};
const SHORT: Record<string, string> = {
  goals: 'G', assists: 'A', shots: 'Shots', onTarget: 'On tgt', through: 'Through', beaten: 'Beaten', dribbles: 'Dribbles',
  passes: 'Passes', passAcc: 'Pass %', fwd: 'Forward', long: 'Long', crosses: 'Crosses', firstTime: 'First time', badPasses: 'Bad',
  tackles: 'Tkl won', tackleAcc: 'Tkl %', interceptions: 'Int', dispossessed: 'Disp', wonD: 'Won own 3rd', lostD: 'Lost own 3rd', conceded: 'Conceded',
  fouls: 'Fouls', yellow: 'Yellow', red: 'Red', pens: 'Pens', corners: 'Corners', outPos: 'Out of pos', elsewhere: 'Wrong pass',
};
/** Blocks in a fixed order, packed into columns of similar length. */
const COLUMNS = [['Output', 'Shooting'], ['Passing'], ['Defending', 'Carrying', 'Goalkeeping'], ['Discipline and set pieces', 'Positioning', 'Decisions']];

export function Player({ db, reference, last, name, mode, setMode }: { db: DB; reference: Reference | null; last: Last; name: string; mode: Mode; setMode: (m: Mode) => void }) {
  const [set, setSet] = useState('Attack');
  const [query, setQuery] = useColSearch();
  const [stored, change] = useSort('match');
  const me = squad(db.matches, db.members, last).find(p => p.name === name);
  const member = db.members.find(m => m.name === name);
  if (!me && !member) return <p className="empty">Nobody called "{name}" has played for the club in the saved matches.</p>;
  const rows: PlayerRow[] = me?.rows ?? [];
  const avg = rows.length ? value(S.rating, rows, 'game') : null;
  const matches = `${rows.length} ${rows.length === 1 ? 'match' : 'matches'}`;
  const scope = !last.n ? `all ${matches}` : last.by === 'sessions' ? `${spanLabel(last)}, ${matches}` : rows.length < last.n ? `all ${matches} they have played` : spanLabel(last);

  const mix = mixOf(rows);
  const sampled = mix.map(([p, share]) => `${reference?.players[p]?.toLocaleString() ?? 0} ${PLURAL[p] ?? p} (${Math.round(share * 100)}%)`).join(' and ');
  const statRow = (s: Stat) => {
    const v = judgePlayer(reference, rows, s, mode);
    return (
      <div className="srow" key={s.key}>
        <span>{s.label}<Approx s={s} /></span>
        <b className={toneClass(v).trim() || undefined} title={toneTitle(v, s.label, mode)}>{format(s, value(s, rows, mode), mode)}</b>
        {v ? <Pct v={v} /> : <em />}
      </div>
    );
  };
  // A search looks through every stat, not just the chosen set.
  const hits = searchStats(query, rows, SHORT);
  const logKeys = hits ? hits.map(s => s.key) : LOG[set];
  const sort = ['match', 'result', 'pos', 'rating', 'minutes', ...logKeys].includes(stored.key) ? stored : { key: 'match', asc: false };
  const log = sortBy(rows, sort, r => (sort.key === 'match' ? r.match.ts : sort.key === 'result' ? r.match.gf - r.match.ga : sort.key === 'pos' ? POS[r.pos] : value(S[sort.key], [r], 'total')));

  return (
    <>
      <header className="mast">
        <div className="avatar" aria-hidden>{name.slice(0, 2).toUpperCase()}</div>
        <div>
          <h1>{name}</h1>
          <div className="meta">
            {member ? <>{member.pro} · <b>{member.ovr}</b> overall · {POS[me?.pos ?? member.pos] ?? ''} · <b>{member.height}</b> cm</> : 'No longer a member'}
            {' · '}{rows.length ? <>{scope}, <b>{day(rows[rows.length - 1].match.ts)}</b> to <b>{day(rows[0].match.ts)}</b></> : 'no saved matches'}
          </div>
        </div>
        <div className="form">
          <div className="cap">Average rating <Rating v={avg} dp={2} /></div>
          <RatingDots width={220} height={30} points={rows.slice(0, 40).reverse().map(r => ({ r: r.r, label: r.match.opp.name }))} />
        </div>
      </header>

      {rows.length > 0 && (
        <>
          <Sessions db={db} name={name} sets={LOG} short={SHORT} mode={mode} setMode={setMode} />

          <div className="bar wrap">
            <h2>Strengths and weaknesses</h2><span className="dim">{scope}, against {sampled} from {reference?.clubsVisited.toLocaleString() ?? 'the'} sampled clubs</span>
            <div className="spacer" />
            <Seg label="Scale" small value={mode} options={MODES} onChange={setMode} />
          </div>
          <div className="grid two tops">
            <Block title="Strengths" note="top 30% of the sample, best first">
              <VerdictRows list={playerSpots(reference, rows, mode, 'strong', 6)} kind="strong" mode={mode} advice empty={reference ? `Nothing in the top 30% for these positions over the ${spanLabel(last)}.` : 'Loading the sample…'} />
            </Block>
            <Block title="Weaknesses" note="bottom 30% of the sample, worst first">
              <VerdictRows list={playerSpots(reference, rows, mode, 'weak', 6)} kind="weak" mode={mode} advice empty={reference ? `Nothing in the bottom 30% for these positions over the ${spanLabel(last)}.` : 'Loading the sample…'} />
            </Block>
          </div>

          <div className="bar wrap">
            <h2>Every stat</h2>
            <TierLegend />
            <div className="spacer" />
            <span className="dim">Box beside each: percentile against sampled players in the same positions, higher is better.</span>
          </div>
          <div className="grid four tops">
            {COLUMNS.map((col, i) => (
              <div key={i} className="stack">
                {i === 0 && member && (
                  <Block title="With the club" note="all time, from EA">
                    <KV label="Games · win rate">{member.gp} · {member.winRate}%</KV>
                    <KV label="Goals · assists">{member.goals} · {member.assists}</KV>
                    <KV label="Average rating">{member.rating.toFixed(1)}</KV>
                    <KV label="Player of the match">{member.motm}</KV>
                    <KV label="Shot · pass · tackle success">{member.shotPct}% · {member.passPct}% · {member.tacklePct}%</KV>
                    <KV label="Clean sheets · red cards">{member.cleanSheets} · {member.red}</KV>
                  </Block>
                )}
                {col.filter(g => (GROUPS as readonly string[]).includes(g) && !(g === 'Goalkeeping' && groupEmpty(g, rows))).map(g => (
                  <Block key={g} title={g}>
                    {g === 'Shooting' && <ShotZones rows={rows} />}
                    {g === 'Passing' && <PassDirections rows={rows} />}
                    {byGroup(g).filter(s => !DRAWN.has(s.key)).map(statRow)}
                  </Block>
                ))}
                {i === 2 && (
                  <Block title="Ball won and lost" note={`${rows.length} ${rows.length === 1 ? 'match' : 'matches'}, totals`}>
                    <PitchThirds rows={rows} height={160} />
                  </Block>
                )}
              </div>
            ))}
          </div>

          <div className="bar wrap"><h2>Matches</h2><Seg label="Columns" small value={hits ? '' : set} options={Object.keys(LOG).map(k => [k, k] as [string, string])} onChange={v => { setQuery(''); setSet(v); }} /><ColSearch value={query} onChange={setQuery} found={logKeys.length} /><div className="spacer" /><span className="dim">tinted against {name}'s own average rating</span></div>
          <div className="scroll">
            <table className="rows log">
              <thead>
                <tr>
                  <SortTh id="match" sort={sort} change={change} title="Sort by date">Match</SortTh>
                  <SortTh id="result" sort={sort} change={change} left title="Sort by goal difference">Result</SortTh>
                  <SortTh id="pos" sort={sort} change={change} text left title="Sort by position">Pos</SortTh>
                  {['rating', 'minutes', ...logKeys].map(k => <SortTh key={k} id={k} sort={sort} change={change} title={`Sort by ${S[k].label.toLowerCase()}`}>{k === 'rating' ? 'Rating' : k === 'minutes' ? 'Min' : hits ? <>{S[k].label}<Approx s={S[k]} /></> : SHORT[k]}</SortTh>)}
                </tr>
              </thead>
              <tbody>
                {log.map(r => {
                  const diff = avg === null ? 0 : r.r - avg;
                  const tone = Math.abs(diff) < 0.4 ? undefined : diff > 0 ? 'good' : 'bad';
                  return (
                    <tr key={r.match.id} className="link" data-tone={tone} style={{ ['--tone' as string]: Math.min(1, Math.abs(diff) / 1.5) }} onClick={() => go(matchPath(r.match.id, name))}>
                      <td className="who"><a href={href(matchPath(r.match.id, name))} onClick={e => e.stopPropagation()}><b>{r.match.opp.name}</b></a><span className="dim">{day(r.match.ts)}</span></td>
                      <td className="l"><ResultPill m={r.match} /></td>
                      <td className="l"><span className="pos">{POS[r.pos]}</span></td>
                      <td><Rating v={r.r} />{r.mom ? <span className="star" title="Player of the match">★</span> : null}</td>
                      <td className="n">{Math.round(r.secs / 60)}</td>
                      {logKeys.map(k => <td key={k} className="n">{format(S[k], value(S[k], [r], 'total'), 'total')}</td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {!rows.length && member && (
        <>
          <div className="grid four">
            <Block title="With the club" note="all time, from EA">
              <KV label="Games · win rate">{member.gp} · {member.winRate}%</KV>
              <KV label="Goals · assists">{member.goals} · {member.assists}</KV>
              <KV label="Average rating">{member.rating.toFixed(1)}</KV>
              <KV label="Player of the match">{member.motm}</KV>
              <KV label="Shot · pass · tackle success">{member.shotPct}% · {member.passPct}% · {member.tacklePct}%</KV>
              <KV label="Clean sheets · red cards">{member.cleanSheets} · {member.red}</KV>
            </Block>
          </div>
          <p className="empty">{name} has no saved matches yet. Detailed stats appear once a saved match includes them.</p>
        </>
      )}
    </>
  );
}

