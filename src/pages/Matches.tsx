import { useEffect, useState } from 'react';
import { POS, TYPE, clock, day, result, sessions, type DB, type Row } from '../data';
import { GROUPS, S, byGroup, format, groupEmpty, value } from '../stats';
import { Approx, Block, Crest, MirrorRow, PassDirections, PitchThirds, Rating, Seg, ShotZones, SortTh, TeamMirror, go, href, matchPath, playerPath, sortBy, useSort } from '../ui';
import { ColSearch, searchStats, useColSearch } from '../colsearch';

/** Shown as a graphic instead of as rows, so nothing appears twice. */
const DRAWN = new Set(['sotIn', 'sotOut', 'offIn', 'offOut', 'fwd', 'fwdAcc', 'side', 'back']);

const SETS: Record<string, string[]> = {
  Attack: ['goals', 'assists', 'shots', 'onTarget', 'through', 'beaten', 'dribbles'],
  Passing: ['passes', 'passAcc', 'fwd', 'long', 'crosses', 'firstTime', 'badPasses'],
  Defense: ['tackles', 'tackleAcc', 'interceptions', 'dispossessed', 'wonD', 'lostD', 'aerialsDef'],
  Discipline: ['fouls', 'yellow', 'red', 'pens', 'corners', 'outPos', 'elsewhere'],
};
const SHORT: Record<string, string> = {
  goals: 'G', assists: 'A', shots: 'Shots', onTarget: 'On tgt', through: 'Through', beaten: 'Beaten', dribbles: 'Dribbles',
  passes: 'Passes', passAcc: 'Pass %', fwd: 'Forward', long: 'Long', crosses: 'Crosses', firstTime: 'First time', badPasses: 'Bad',
  tackles: 'Tkl won', tackleAcc: 'Tkl %', interceptions: 'Int', dispossessed: 'Disp', wonD: 'Won own 3rd', lostD: 'Lost own 3rd', aerialsDef: 'Aerials',
  fouls: 'Fouls', yellow: 'Yellow', red: 'Red', pens: 'Pens', corners: 'Corners', outPos: 'Out of pos', elsewhere: 'Wrong pass',
};
const SHEET = [['Output', 'Shooting'], ['Passing'], ['Defending', 'Carrying', 'Goalkeeping'], ['Discipline and set pieces', 'Positioning', 'Decisions']];
const scorers = (rows: Row[]) => rows.filter(r => r.g).map(r => `${r.n}${r.g > 1 ? ` ×${r.g}` : ''}`).join(', ');
const star = (rows: Row[]) => rows.find(r => r.mom) ?? [...rows].sort((a, b) => b.r - a.r)[0];

export function Matches({ db, selected, player, open }: { db: DB; selected?: string; player?: string; open: boolean }) {
  const all = db.matches;
  const m = all.find(x => x.id === selected) ?? all[0];
  const [side, setSide] = useState<'us' | 'them'>('us');
  const [set, setSet] = useState('Attack');
  const [query, setQuery] = useColSearch();
  const [stored, change] = useSort('rating');

  useEffect(() => { if (m && player) setSide(m.us.some(r => r.n === player) ? 'us' : 'them'); }, [m?.id, player]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!m || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, dialog')) return;
      const step = e.key === 'ArrowDown' || e.key === 'j' ? 1 : e.key === 'ArrowUp' || e.key === 'k' ? -1 : 0;
      if (!step) return;
      const next = all[all.indexOf(m) + step];
      if (next) { e.preventDefault(); go(matchPath(next.id)); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [all, m]);
  useEffect(() => { document.querySelector('.mrow.sel')?.scrollIntoView({ block: 'nearest' }); }, [m?.id]);

  if (!m) return <p className="empty">No matches saved yet. They appear here after the club's next game.</p>;
  const rows = side === 'us' ? m.us : m.them;
  // A search looks through every stat, not just the chosen set.
  const hits = searchStats(query, rows, SHORT);
  const keys = hits ? hits.map(s => s.key) : SETS[set];
  const shown = ['name', 'pos', 'rating', 'minutes', ...keys];
  const sort = shown.includes(stored.key) ? stored : { key: 'rating', asc: false };
  const sorted = sortBy(rows, sort, r => (sort.key === 'name' ? r.n : sort.key === 'pos' ? POS[r.pos] : value(S[sort.key], [r], 'total')));
  const pick = rows.find(r => r.n === player) ?? star(rows);
  const th = (key: string, label: string) => (
    <SortTh key={key} id={key} sort={sort} change={change} title={`Sort by ${S[key].label.toLowerCase()}`}>{label}</SortTh>
  );

  return (
    <div className={`split${open ? ' detail-open' : ''}`}>
      <nav className="rail" aria-label="Saved matches">
        {sessions(all).map(s => {
          const w = s.filter(x => result(x) === 'W').length, d = s.filter(x => result(x) === 'D').length;
          return (
            <div key={s[0].id}>
              <div className="sess"><b>{day(s[s.length - 1].ts)}</b><span>{w}W {d}D {s.length - w - d}L · {s.reduce((t, x) => t + x.gf, 0)}–{s.reduce((t, x) => t + x.ga, 0)}</span></div>
              {s.map(x => {
                const best = star(x.us);
                return (
                  <a key={x.id} className={`mrow${x === m ? ' sel' : ''}`} href={href(matchPath(x.id))} aria-current={x === m}>
                    <span className="t">{clock(x.ts)}</span>
                    <span className={`pill ${result(x)}`}>{result(x)}</span>
                    <span className="sc">{x.gf}–{x.ga}</span>
                    <span className="op">{x.opp.name}</span>
                    <span className="mm">{best ? `${best.n} ${best.r.toFixed(1)}` : ''}</span>
                  </a>
                );
              })}
            </div>
          );
        })}
        <p className="note">EA only serves a club's last 10 matches, so this list starts on the day the site began saving them and grows from there.</p>
      </nav>

      <div className="detail">
        <a className="back" href={href('/matches')}>← All matches</a>
        <header className="score">
          <div className="side"><Crest own name={db.club.name} /><div>{db.club.name}<div className="scorers">{scorers(m.us) || ' '}</div></div></div>
          <div className="big">
            <b>{m.gf} – {m.ga}</b>
            <div>{day(m.ts)} · {clock(m.ts)} · {TYPE[m.type] ?? m.type} · {m.us.length} v {m.them.length} human players</div>
            {m.dnf && <div className="flag">Ended early: a team quit</div>}
          </div>
          <div className="side r"><div>{m.opp.name}<div className="scorers">{scorers(m.them) || ' '}</div></div><Crest id={m.opp.crest} name={m.opp.name} /></div>
        </header>

        <div className="grid four">
          <Block title="Attack">
            <MirrorRow label="Goals" hi a={m.gf} b={m.ga} text={v => String(v)} />
            <TeamMirror keys={['shots', 'onTarget', 'sotIn', 'sotOut', 'through', 'beaten']} us={m.us} them={m.them} games={1} mode="total" />
          </Block>
          <Block title="Possession">
            <TeamMirror keys={['passes', 'passAcc', 'fwd', 'longAcc', 'crosses', 'dribbles', 'lostD']} us={m.us} them={m.them} games={1} mode="total" />
          </Block>
          <Block title="Defense">
            <TeamMirror keys={['tackles', 'tackleAcc', 'clean', 'interceptions', 'dispossessed', 'wonA', 'aerialsDef']} us={m.us} them={m.them} games={1} mode="total" />
          </Block>
          <Block title="Discipline and set pieces">
            <TeamMirror keys={['fouls', 'yellow', 'red', 'pens', 'corners', 'offsidePasses', 'outPos']} us={m.us} them={m.them} games={1} mode="total" />
          </Block>
        </div>

        <div className="bar wrap">
          <Seg label="Team" small value={side} options={[['us', db.club.name], ['them', m.opp.name]]} onChange={setSide} />
          <Seg label="Columns" small value={hits ? '' : set} options={Object.keys(SETS).map(k => [k, k] as [string, string])} onChange={v => { setQuery(''); setSet(v); }} />
          <ColSearch value={query} onChange={setQuery} found={keys.length} />
          <div className="spacer" /><span className="dim">pick a player for their full match</span>
        </div>
        <div className="scroll">
          <table className="rows">
            <thead><tr><SortTh id="name" sort={sort} change={change} text title="Sort by name">Player</SortTh><SortTh id="pos" sort={sort} change={change} text left title="Sort by position">Pos</SortTh>{th('rating', 'Rating')}{th('minutes', 'Min')}{keys.map(k => th(k, hits ? S[k].label : SHORT[k]))}</tr></thead>
            <tbody>
              {sorted.map(r => (
                <tr key={r.n} className={`link${r === pick ? ' sel' : ''}`} onClick={() => go(matchPath(m.id, r.n))}>
                  <td className="who"><a href={href(matchPath(m.id, r.n))} onClick={e => e.stopPropagation()}><b>{r.n}</b></a>{r.mom ? <span className="star" title="Player of the match">★</span> : null}</td>
                  <td className="l"><span className="pos">{POS[r.pos]}</span></td>
                  <td><Rating v={r.r} /></td>
                  <td className="n">{Math.round(r.secs / 60)}</td>
                  {keys.map(k => <td key={k} className="n">{format(S[k], value(S[k], [r], 'total'), 'total')}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {pick && (
          <>
            <div className="bar wrap">
              <h2>{pick.n}</h2><span className="dim">{POS[pick.pos]}{pick.mom ? ' · player of the match' : ''} · this match</span><Rating v={pick.r} />
              <div className="spacer" />
              {side === 'us' && <a className="btn" href={href(playerPath(pick.n))}>Open player page</a>}
            </div>
            <div className="grid four tops">
              {SHEET.map((col, i) => (
                <div key={i} className="stack">
                  {col.filter(g => (GROUPS as readonly string[]).includes(g) && !(g === 'Goalkeeping' && groupEmpty(g, [pick]))).map(g => (
                    <Block key={g} title={g}>
                      {g === 'Shooting' && <ShotZones rows={[pick]} />}
                      {g === 'Passing' && <PassDirections rows={[pick]} />}
                      {byGroup(g).filter(s => s.key !== 'rating' && !DRAWN.has(s.key)).map(s => (
                        <div className="srow two" key={s.key}><span>{s.label}<Approx s={s} /></span><b>{format(s, value(s, [pick], 'total'), 'total')}</b></div>
                      ))}
                    </Block>
                  ))}
                  {i === 2 && <Block title="Ball won and lost"><PitchThirds rows={[pick]} height={160} /></Block>}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
