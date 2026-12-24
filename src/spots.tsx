// Lists of strengths or weaknesses: the stat (or what to do about it), our figure, the sample's
// average and our percentile.
import { ADVICE, type Verdict } from './compare';
import type { Mode } from './data';
import { format } from './stats';
import { Approx, Pct, toneTitle } from './ui';

export function VerdictRows({ list, kind, mode, empty, who = 'Them', advice = false, of, fine = false }: {
  list: Verdict[]; kind: 'weak' | 'strong'; mode: Mode; empty: string; who?: string;
  /** Lead with what to do ("Shoot more") and put the stat underneath. */
  advice?: boolean; of?: string;
  /** Two decimals for small figures (club counts). */
  fine?: boolean;
}) {
  if (!list.length) return <p className="dim spot-empty">{empty}</p>;
  const m = mode === 'total' ? 'game' : mode;
  return (
    <div className={`vlist${advice ? ' advice' : ''}`}>
      <div className="vrow head"><span /><b>{who}</b><em>Avg</em><em>Pct</em></div>
      {list.map(x => (
        <div className="vrow" key={x.s.key} title={toneTitle(x, x.s.label, m, of)}>
          {advice
            ? <span className="what"><b>{ADVICE[x.s.key]?.[kind === 'weak' ? 0 : 1] ?? x.s.label}</b><small>{x.s.label}<Approx s={x.s} /></small></span>
            : <span>{x.s.label}<Approx s={x.s} /></span>}
          <b className={x.tier ? `t${x.tier}` : undefined}>{format(x.s, x.v, m, fine)}</b>
          <em>{format(x.s, x.avg, m, fine)}</em>
          <Pct v={x} />
        </div>
      ))}
    </div>
  );
}
