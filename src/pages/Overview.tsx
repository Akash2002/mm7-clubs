import { POS, result, type DB, type Match, type Member } from '../data';
import { Block, Crest, KV, MirrorHead, MirrorRow, PitchThirds, Rating, ResultPill, SortTh, TeamMirror, go, href, matchPath, playerPath, sortBy, useSort } from '../ui';

const COLUMNS: [string, (m: Member) => number, (v: number) => string, boolean?][] = [
  ['Games', m => m.gp, String],
  ['Win %', m => m.winRate, v => `${v}%`],
  ['Goals', m => m.goals, String],
  ['Assists', m => m.assists, String],
  ['MOTM', m => m.motm, String],
  ['Shot %', m => m.shotPct, v => `${v}%`],
  ['Passes', m => m.passes, String],
  ['Pass %', m => m.passPct, v => `${v}%`],
  ['Tackles', m => m.tackles, String],
  ['Tackle %', m => m.tacklePct, v => `${v}%`],
  ['Clean sheets', m => m.cleanSheets, String],
  ['Red cards', m => m.red, String, false],
];

export function Overview({ db, ms, rangeLabel }: { db: DB; ms: Match[]; rangeLabel: string }) {
  const { club } = db;
  const [sort, change] = useSort('Games');
  const n = ms.length;
  const us = ms.flatMap(m => m.us), them = ms.flatMap(m => m.them);
  const w = ms.filter(m => result(m) === 'W').length, d = ms.filter(m => result(m) === 'D').length;
  const gf = ms.reduce((s, m) => s + m.gf, 0), ga = ms.reduce((s, m) => s + m.ga, 0);
  const strip = [...ms.slice(0, 10)].reverse();
  const note = `per game, ${rangeLabel.toLowerCase()}`;
  const one = (v: number | null) => (v === null ? '–' : v.toFixed(1));
  const column = COLUMNS.find(c => c[0] === sort.key);
  const members = sortBy(db.members, sort, m => (sort.key === 'name' ? m.name : sort.key === 'pos' ? POS[m.pos] ?? '' : sort.key === 'rating' ? m.rating : column![1](m)));
  const best = COLUMNS.map(([, get, , hi]) => (hi === false ? null : Math.max(...members.map(get))));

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
          <div className="cap">{rangeLabel} <b>{w}W {d}D {n - w - d}L</b> · goals <b>{gf}–{ga}</b></div>
          <div className="strip">
            {strip.map(m => (
              <a key={m.id} className="cell" href={href(matchPath(m.id))} title={`${m.opp.name}${m.dnf ? ' (ended by a team quitting)' : ''}`}>
                <ResultPill m={m} /><small>{m.opp.name}</small>
              </a>
            ))}
          </div>
        </div>
      </header>

      <div className="grid four">
        <Block title="Season" note="league, from EA">
          <KV label="Played">{club.season.played}</KV>
          <KV label="Won · drawn · lost">{club.season.wins} · {club.season.ties} · {club.season.losses}</KV>
          <KV label="Points">{club.season.points}</KV>
          <KV label="Goals for · against">{club.season.goals} · {club.season.goalsAgainst}</KV>
          <KV label="Clean sheets">{club.season.cleanSheets}</KV>
          <KV label="Promotions · relegations">{club.season.promotions} · {club.season.relegations}</KV>
          <KV label="Best division this season">{club.season.bestDivision}</KV>
        </Block>
        <Block title="Attack" note={note}>
          <MirrorHead left="MM7" right="Opponents" />
          <MirrorRow label="Goals" hi a={n ? gf / n : null} b={n ? ga / n : null} text={one} />
          <TeamMirror keys={['shots', 'onTarget', 'sotIn', 'shotAcc', 'through', 'beaten']} us={us} them={them} games={n} mode="game" />
        </Block>
        <Block title="Defense" note={note}>
          <MirrorHead left="MM7" right="Opponents" />
          <TeamMirror keys={['tackles', 'tackleAcc', 'clean', 'interceptions', 'dispossessed', 'aerialsDef', 'crossesBlocked']} us={us} them={them} games={n} mode="game" />
        </Block>
        <Block title="Passing" note={note}>
          <MirrorHead left="MM7" right="Opponents" />
          <TeamMirror keys={['passes', 'passAcc', 'fwd', 'fwdAcc', 'longAcc', 'crosses', 'firstTime']} us={us} them={them} games={n} mode="game" />
        </Block>

        <Block title="Club record" note="all time, from EA">
          <KV label="Played">{club.allTime.played}</KV>
          <KV label="Won · drawn · lost">{club.allTime.wins} · {club.allTime.ties} · {club.allTime.losses}</KV>
          <KV label="Goals for · against">{club.allTime.goals} · {club.allTime.goalsAgainst}</KV>
          <KV label="Promotions · relegations">{club.allTime.promotions} · {club.allTime.relegations}</KV>
          <KV label="Playoff games">{club.allTime.playoffGames}</KV>
          <KV label="Win streak · unbeaten">{club.allTime.winStreak} · {club.allTime.unbeatenStreak}</KV>
          <KV label="Best division by season">{club.playoffs.length ? [...club.playoffs].sort((a, b) => a.season - b.season).map(p => `S${p.season}: ${p.bestDivision}`).join(' · ') : '–'}</KV>
        </Block>
        <Block title="Ball won and lost" note={rangeLabel.toLowerCase()}>
          <PitchThirds rows={us} />
          <KV label="Opponents: won · lost in their final third">{them.reduce((t, r) => t + (r.e[110] ?? 0), 0)} · {them.reduce((t, r) => t + (r.e[107] ?? 0), 0)}</KV>
        </Block>
        <Block title="Discipline and set pieces" note={note}>
          <MirrorHead left="MM7" right="Opponents" />
          <TeamMirror keys={['fouls', 'yellow', 'dangerous', 'pens', 'cornersConceded', 'corners', 'offsidePasses']} us={us} them={them} games={n} mode="game" />
        </Block>
        <Block title="Decisions and positioning" note={note}>
          <MirrorHead left="MM7" right="Opponents" />
          <TeamMirror keys={['best', 'good', 'elsewhere', 'inPos', 'outPos', 'out4', 'out5']} us={us} them={them} games={n} mode="game" />
        </Block>
      </div>

      <div className="bar"><h2>Members</h2><span className="dim">totals with the club, from EA</span></div>
      <div className="scroll">
        <table className="rows">
          <thead>
            <tr>
              <SortTh id="name" sort={sort} change={change} text title="Sort by name">Player</SortTh>
              <SortTh id="pos" sort={sort} change={change} text left title="Sort by position">Pos</SortTh>
              <SortTh id="rating" sort={sort} change={change} title="Sort by rating">Rating</SortTh>
              {COLUMNS.map(c => <SortTh key={c[0]} id={c[0]} sort={sort} change={change} title={`Sort by ${c[0].toLowerCase()}`}>{c[0]}</SortTh>)}
            </tr>
          </thead>
          <tbody>
            {members.map(m => (
              <tr key={m.name} className="link" onClick={() => go(playerPath(m.name))}>
                <td className="who"><a href={href(playerPath(m.name))} onClick={e => e.stopPropagation()}><b>{m.name}</b></a><span className="dim">{m.pro} · {m.ovr}</span></td>
                <td className="l"><span className="pos">{POS[m.pos] ?? ''}</span></td>
                <td><Rating v={m.rating} /></td>
                {COLUMNS.map(([label, get, text], i) => <td key={label} className={`n${best[i] !== null && best[i]! > 0 && get(m) === best[i] ? ' lead' : ''}`}>{text(get(m))}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">
        Attack, defense, passing, discipline and decisions are built from the {n} saved {n === 1 ? 'match' : 'matches'} in range and count human players only (no AI teammates). Stats beyond goals, assists, passes, tackles and rating come from community-decoded event codes; a "~" marks ones whose counts can be low.
      </p>
    </>
  );
}
