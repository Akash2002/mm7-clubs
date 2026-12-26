import { POS, lastLabel, lastMatches, spanLabel, result, type DB, type Last, type Member, type Reference } from '../data';
import { S, format } from '../stats';
import { TEAM, clubSpots, judgeClub, judgeTeam } from '../compare';
import { VerdictRows } from '../spots';
import { ColSearch, matchCols, useColSearch } from '../colsearch';
import { Approx, Block, Crest, KV, Pct, PitchThirds, Rating, ResultPill, SortTh, TierLegend, go, href, matchPath, playerPath, sortBy, toneClass, toneTitle, useSort } from '../ui';

/** The club against the sample, block by block. Counts are per player per 90 so clubs with more humans don't look busier. */
const BLOCKS: [string, string[]][] = [
  ['Shooting', ['shots', 'onTarget', 'shotAcc', 'conversion', 'firstTimeGoals']],
  ['Passing', ['passes', 'passAcc', 'fwd', 'fwdAcc', 'back', 'side', 'shortAcc', 'long', 'longAcc', 'crosses', 'crossAcc', 'through', 'firstTime', 'switches']],
  ['Carrying', ['dribbles', 'carries', 'beaten', 'skillBeats', 'fouled']],
  ['Defending', ['tackles', 'tackleAcc', 'interceptions', 'dispossessed', 'aerialsDef', 'aerialsAtt', 'crossesBlocked', 'clean', 'dangerous']],
  ['Ball won and lost', ['wonD', 'wonM', 'wonA', 'lostD', 'lostM', 'lostA']],
  ['Discipline and set pieces', ['fouls', 'yellow', 'pens', 'cornersConceded', 'offsidePasses']],
  ['Decisions and positioning', ['rating', 'best', 'good', 'elsewhere', 'inPos', 'outPos']],
];

/* ── members: EA's lifetime figures, with the per-game rates and the counts EA's rates imply ── */
type Col = { id: string; label: string; group: string; /** Extra words the column search matches. */ alias?: string; get: (m: Member) => number | null; text: (v: number) => string; approx?: string; hi?: boolean };
const per = (m: Member, n: number) => (m.gp ? n / m.gp : null);
/** EA's rates are whole percentages of goals per shot, passes and tackles completed per attempt. */
const implied = (made: number, pct: number) => (pct > 0 ? Math.round(made / (pct / 100)) : null);
const i0 = (v: number) => Math.round(v).toLocaleString(), d2 = (v: number) => v.toFixed(2), d1 = (v: number) => v.toFixed(1), pc = (v: number) => `${Math.round(v)}%`;
const COLS: Col[] = [
  { id: 'gp', group: 'Overall', label: 'Games', get: m => m.gp, text: i0 },
  { id: 'win', group: 'Overall', label: 'Win %', get: m => m.winRate, text: pc },
  { id: 'rating', group: 'Overall', label: 'Rating', get: m => m.rating, text: d1 },
  { id: 'motm', alias: 'player of the match', group: 'Overall', label: 'MOTM', get: m => m.motm, text: i0 },
  { id: 'motmG', alias: 'player of the match', group: 'Overall', label: 'MOTM / game', get: m => per(m, m.motm), text: d2 },
  { id: 'goals', group: 'Scoring', label: 'Goals', get: m => m.goals, text: i0 },
  { id: 'goalsG', group: 'Scoring', label: 'Goals / game', get: m => per(m, m.goals), text: d2 },
  { id: 'assists', group: 'Scoring', label: 'Assists', get: m => m.assists, text: i0 },
  { id: 'assistsG', group: 'Scoring', label: 'Assists / game', get: m => per(m, m.assists), text: d2 },
  { id: 'gaG', alias: 'goals assists', group: 'Scoring', label: 'G+A / game', get: m => per(m, m.goals + m.assists), text: d2 },
  { id: 'shots', group: 'Scoring', label: 'Shots', get: m => implied(m.goals, m.shotPct), text: i0, approx: 'goals ÷ shot success' },
  { id: 'shotsG', group: 'Scoring', label: 'Shots / game', get: m => { const s = implied(m.goals, m.shotPct); return s === null ? null : per(m, s); }, text: d1, approx: 'goals ÷ shot success ÷ games' },
  { id: 'shotPct', alias: 'shot % conversion', group: 'Scoring', label: 'Goals per shot', get: m => m.shotPct, text: pc },
  { id: 'passes', group: 'Passing', label: 'Passes', get: m => m.passes, text: i0 },
  { id: 'passesG', group: 'Passing', label: 'Passes / game', get: m => per(m, m.passes), text: d1 },
  { id: 'passAtt', alias: 'pass passes', group: 'Passing', label: 'Attempted', get: m => implied(m.passes, m.passPct), text: i0, approx: 'passes ÷ pass success' },
  { id: 'passMiss', alias: 'pass passes', group: 'Passing', label: 'Misplaced / game', get: m => { const a = implied(m.passes, m.passPct); return a === null ? null : per(m, a - m.passes); }, text: d1, approx: '(attempted − completed) ÷ games', hi: false },
  { id: 'passPct', group: 'Passing', label: 'Pass %', get: m => m.passPct, text: pc },
  { id: 'tackles', group: 'Tackling', label: 'Tackles won', get: m => m.tackles, text: i0 },
  { id: 'tacklesG', alias: 'tackles', group: 'Tackling', label: 'Won / game', get: m => per(m, m.tackles), text: d2 },
  { id: 'tackleAtt', alias: 'tackles', group: 'Tackling', label: 'Attempted', get: m => implied(m.tackles, m.tacklePct), text: i0, approx: 'tackles ÷ tackle success' },
  { id: 'tackleAttG', alias: 'tackles', group: 'Tackling', label: 'Attempted / game', get: m => { const a = implied(m.tackles, m.tacklePct); return a === null ? null : per(m, a); }, text: d1, approx: 'tackles ÷ tackle success ÷ games' },
  { id: 'tacklePct', group: 'Tackling', label: 'Tackle %', get: m => m.tacklePct, text: pc },
  { id: 'cs', group: 'Other', label: 'Clean sheets', get: m => m.cleanSheets, text: i0 },
  { id: 'red', group: 'Other', label: 'Red cards', get: m => m.red, text: i0, hi: false },
];

export function Overview({ db, reference, last }: { db: DB; reference: Reference | null; last: Last }) {
  const { club } = db;
  const ms = lastMatches(db.matches, last);
  const [sort, change] = useSort('gp');
  const [query, setQuery] = useColSearch();
  const cols = matchCols(COLS, query);
  const colGroups = [...new Set(cols.map(c => c.group))];
  const n = ms.length;
  const us = ms.flatMap(m => m.us);
  const w = ms.filter(m => result(m) === 'W').length, d = ms.filter(m => result(m) === 'D').length;
  const gf = ms.reduce((s, m) => s + m.gf, 0), ga = ms.reduce((s, m) => s + m.ga, 0);
  const strip = [...ms.slice(0, 10)].reverse();
  const col = COLS.find(c => c.id === sort.key);
  const members = sortBy(db.members, sort, m => (sort.key === 'name' ? m.name : sort.key === 'pos' ? POS[m.pos] ?? '' : (col ?? COLS[0]).get(m)));
  const best = cols.map(c => { const vs = db.members.map(c.get).filter((v): v is number => v !== null); return vs.length ? (c.hi === false ? Math.min(...vs) : Math.max(...vs)) : null; });
  const sample = reference ? `${reference.clubs.n.toLocaleString()} randomly sampled clubs` : 'the sample';
  const humans = n ? us.length / n : 0;
  const of = 'sampled clubs';

  return (
    <>
      <header className="mast">
        <Crest own name={club.name} size={48} />
        <div>
          <h1>{club.name}</h1>
          <div className="meta">
            Division <b>{club.division}</b> · Skill rating <b>{club.skillRating}</b> · Best finish Division <b>{club.allTime.bestDivision}</b> · <b>{db.members.length}</b> members
          </div>
        </div>
        <div className="form">
          <div className="cap">{!last.n ? `All ${n} saved` : last.by === 'sessions' ? `${lastLabel(last).replace('l', 'L')}, ${n} ${n === 1 ? 'match' : 'matches'}` : `Last ${n}`} <b>{w}W {d}D {n - w - d}L</b> · goals <b>{gf}–{ga}</b></div>
          <div className="strip">
            {strip.map(m => (
              <a key={m.id} className="cell" href={href(matchPath(m.id))} title={`${m.opp.name}${m.dnf ? ' (ended by a team quitting)' : ''}`}>
                <ResultPill m={m} /><small>{m.opp.name}</small>
              </a>
            ))}
          </div>
        </div>
      </header>

      <div className="bar wrap">
        <h2>What we do well, and what to work on</h2>
        <span className="dim">our {last.n ? spanLabel(last) : `${n} saved matches`} against {sample}</span>
      </div>
      <div className="grid three tops">
        <Block title="Keep doing" note="top 30% of clubs">
          <VerdictRows list={clubSpots(reference, us, 'strong')} kind="strong" mode="p90" who="MM7" advice fine of={of} empty={reference ? 'Nothing in the top 30% of clubs.' : 'Loading the sample…'} />
        </Block>
        <Block title="Work on" note="bottom 30% of clubs">
          <VerdictRows list={clubSpots(reference, us, 'weak')} kind="weak" mode="p90" who="MM7" advice fine of={of} empty={reference ? 'Nothing in the bottom 30% of clubs.' : 'Loading the sample…'} />
        </Block>
        <Block title="Results" note="whole team, from the scoreboard">
          <div className="vlist">
            <div className="vrow head"><span /><b>MM7</b><em>Avg</em><em>Pct</em></div>
            {TEAM.map(t => {
              const j = judgeTeam(reference, ms, t);
              return (
                <div className="vrow" key={t.key} title={j ? `${t.label}: ${j.pct}th percentile among sampled clubs` : undefined}>
                  <span>{t.label}</span>
                  <b className={j ? `t${j.tier}` : undefined}>{n ? t.text(t.get(ms)) : '–'}</b>
                  <em>{j ? t.text(j.avg) : '–'}</em>
                  {j ? <Pct v={j} /> : <em />}
                </div>
              );
            })}
            <div className="vrow">
              <span>Human players a match</span>
              <b>{humans.toFixed(1)}</b>
              <em>{reference?.clubs.q.humans ? reference.clubs.q.humans.m.toFixed(1) : '–'}</em>
              <em />
            </div>
          </div>
          <p className="dim spot-empty">Everything else here counts human players only, per player per 90 minutes, so a club of four and a club of nine compare fairly.</p>
        </Block>
      </div>

      <div className="bar wrap">
        <h2>Every stat against other clubs</h2>
        <TierLegend label="of clubs" />
        <div className="spacer" />
        <span className="dim">MM7 · average club · our percentile. Counts per player per 90.</span>
      </div>
      <div className="grid four tops">
        {[[0, 1], [2, 3], [4, 5], [6]].map((ix, i) => (
          <div key={i} className="stack">
            {ix.map(j => {
              const [title, keys] = BLOCKS[j];
              return (
                <Block key={title} title={title}>
                  {keys.map(k => {
                    const s = S[k], v = judgeClub(reference, us, s);
                    return (
                      <div className="srow three" key={k} title={toneTitle(v, s.label, 'p90', of)}>
                        <span>{s.label}<Approx s={s} /></span>
                        <b className={toneClass(v).trim() || undefined}>{v ? format(s, v.v, 'p90', true) : '–'}</b>
                        <em>{v ? format(s, v.avg, 'p90', true) : ''}</em>
                        {v ? <Pct v={v} /> : <em />}
                      </div>
                    );
                  })}
                </Block>
              );
            })}
          </div>
        ))}
      </div>

      <div className="bar wrap">
        <h2>Members</h2><span className="dim">lifetime with the club, from EA. "≈" columns are worked out from EA's success rates.</span>
        <div className="spacer" />
        <ColSearch value={query} onChange={setQuery} found={cols.length} />
      </div>
      <div className="scroll">
        <table className="rows wide squad members">
          <thead>
            <tr className="groups">
              <th colSpan={2} />
              {colGroups.map(g => <th key={g} className="gs" colSpan={cols.filter(c => c.group === g).length}><span>{g}</span></th>)}
            </tr>
            <tr>
              <SortTh id="name" sort={sort} change={change} text title="Sort by name">Player</SortTh>
              <SortTh id="pos" sort={sort} change={change} text left title="Sort by position">Pos</SortTh>
              {cols.map((c, i) => <SortTh key={c.id} id={c.id} sort={sort} change={change} start={i === 0 || cols[i - 1].group !== c.group} title={c.approx ? `Worked out: ${c.approx}` : `Sort by ${c.label.toLowerCase()}`}>{c.approx ? '≈ ' : ''}{c.label}</SortTh>)}
            </tr>
          </thead>
          <tbody>
            {members.map(m => (
              <tr key={m.name} className="link" onClick={() => go(playerPath(m.name))}>
                <td className="who"><a href={href(playerPath(m.name))} onClick={e => e.stopPropagation()}><b>{m.name}</b></a><span className="dim">{m.pro} · {m.ovr}</span></td>
                <td className="l"><span className="pos">{POS[m.pos] ?? ''}</span></td>
                {cols.map((c, i) => {
                  const v = c.get(m);
                  const start = i === 0 || cols[i - 1].group !== c.group;
                  if (c.id === 'rating') return <td key={c.id} className={start ? 'gs' : undefined}><Rating v={v} /></td>;
                  return <td key={c.id} className={`n${start ? ' gs' : ''}${v !== null && best[i] !== null && v === best[i] && v > 0 ? ' lead' : ''}`} title={c.approx && v !== null ? `≈ ${c.approx}` : undefined}>{v === null ? '–' : c.text(v)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid three tops spaced">
        <Block title="Season" note="league, from EA">
          <KV label="Played">{club.season.played}</KV>
          <KV label="Won · drawn · lost">{club.season.wins} · {club.season.ties} · {club.season.losses}</KV>
          <KV label="Points">{club.season.points}</KV>
          <KV label="Goals for · against">{club.season.goals} · {club.season.goalsAgainst}</KV>
          <KV label="Clean sheets">{club.season.cleanSheets}</KV>
          <KV label="Promotions · relegations">{club.season.promotions} · {club.season.relegations}</KV>
        </Block>
        <Block title="Club record" note="all time, from EA">
          <KV label="Played">{club.allTime.played}</KV>
          <KV label="Won · drawn · lost">{club.allTime.wins} · {club.allTime.ties} · {club.allTime.losses}</KV>
          <KV label="Goals for · against">{club.allTime.goals} · {club.allTime.goalsAgainst}</KV>
          <KV label="Promotions · relegations">{club.allTime.promotions} · {club.allTime.relegations}</KV>
          <KV label="Win streak · unbeaten">{club.allTime.winStreak} · {club.allTime.unbeatenStreak}</KV>
          <KV label="Best division by season">{club.playoffs.length ? [...club.playoffs].sort((a, b) => a.season - b.season).map(p => `S${p.season}: ${p.bestDivision}`).join(' · ') : '–'}</KV>
        </Block>
        <Block title="Ball won and lost" note={`${lastLabel(last)}, totals`}>
          <PitchThirds rows={us} />
        </Block>
      </div>
      <p className="note">
        {reference ? <>The sample: {reference.clubsVisited.toLocaleString()} clubs reached by a random walk on {reference.collected} (from the all-time top 100, clubs we have played and clubs found by name search, then each club's opponents in turn), {reference.matches.toLocaleString()} matches. Clubs with at least {reference.minMatches} of those matches count; each is measured over its last league and playoff matches. </> : null}
        Stats come from human players only; beyond goals, assists, passes, tackles and rating they come from community-decoded event codes, and a "~" marks ones whose counts can be low.
      </p>
    </>
  );
}
