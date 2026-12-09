import { useState } from 'react';
import { MODES, POS, day, squad, type DB, type Match, type Mode, type PlayerRow, type Reference } from '../data';
import { GROUPS, S, byGroup, format, groupEmpty, percentile, value, type Stat } from '../stats';
import { Approx, Block, KV, PassDirections, PitchThirds, Rating, RatingDots, ResultPill, Seg, ShotZones, SortTh, go, href, matchPath, sortBy, useSort } from '../ui';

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

export function Player({ db, reference, ms, name, mode, setMode, rangeLabel }: { db: DB; reference: Reference | null; ms: Match[]; name: string; mode: Mode; setMode: (m: Mode) => void; rangeLabel: string }) {
  const [set, setSet] = useState('Attack');
  const [stored, change] = useSort('match');
  const team = squad(ms, db.members);
  const me = team.find(p => p.name === name);
  const member = db.members.find(m => m.name === name);
  if (!me && !member) return <p className="empty">Nobody called "{name}" has played for the club in the saved matches.</p>;
  const rows: PlayerRow[] = me?.rows ?? [];
  const avg = rows.length ? value(S.rating, rows, 'game') : null;
  const oldest = [...ms].reverse();

  const pos = me?.pos ?? '';
  const pool = reference?.players[pos];
  const statRow = (s: Stat) => {
    const p = percentile(reference, pos, s, mode, rows);
    const band = p === null ? '' : s.hi === undefined ? 'plain' : `p${Math.min(5, Math.floor(p / 20) + 1)}`;
    return (
      <div className="srow" key={s.key}>
        <span>{s.label}<Approx s={s} /></span>
        <b>{format(s, value(s, rows, mode), mode)}</b>
        <em className={`pct ${band}`} title={p === null ? undefined : `Percentile among ${PLURAL[pos] ?? 'players'}${s.hi === false ? ' (flipped: fewer is better)' : ''}`}>{p ?? ''}</em>
      </div>
    );
  };
  const logKeys = LOG[set];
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
            {' · '}<b>{rows.length}</b> of {ms.length} {ms.length === 1 ? 'match' : 'matches'} in {rangeLabel.toLowerCase()}
          </div>
        </div>
        <div className="form">
          <div className="cap">Average rating <Rating v={avg} dp={2} /></div>
          <RatingDots width={220} height={30} points={oldest.map(m => { const r = m.us.find(x => x.n === name); return r ? { r: r.r, label: m.opp.name } : null; })} />
        </div>
      </header>

      {rows.length > 0 && (
        <>
          <div className="bar wrap">
            <h2>In {rangeLabel.toLowerCase()}</h2><span className="dim">{pool ? `Coloured number: percentile among ${pool.toLocaleString()} ${PLURAL[pos]} in the community's FC 27 dataset. Higher is always better.` : ''}</span>
            <div className="spacer" />
            <Seg label="Scale" small value={mode} options={MODES} onChange={setMode} />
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

          <div className="bar wrap"><h2>Matches</h2><Seg label="Columns" small value={set} options={Object.keys(LOG).map(k => [k, k] as [string, string])} onChange={setSet} /><div className="spacer" /><span className="dim">tinted against {name}'s own average rating</span></div>
          <div className="scroll">
            <table className="rows log">
              <thead>
                <tr>
                  <SortTh id="match" sort={sort} change={change} title="Sort by date">Match</SortTh>
                  <SortTh id="result" sort={sort} change={change} left title="Sort by goal difference">Result</SortTh>
                  <SortTh id="pos" sort={sort} change={change} text left title="Sort by position">Pos</SortTh>
                  {['rating', 'minutes', ...logKeys].map(k => <SortTh key={k} id={k} sort={sort} change={change} title={`Sort by ${S[k].label.toLowerCase()}`}>{k === 'rating' ? 'Rating' : k === 'minutes' ? 'Min' : SHORT[k]}</SortTh>)}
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
          <p className="empty">{name} has not played in {rangeLabel.toLowerCase()}. Detailed stats appear once a saved match includes them.</p>
        </>
      )}
    </>
  );
}
