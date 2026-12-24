// The Refresh button: asks the relay (supabase/functions/mm7-refresh) for the club's latest matches
// straight from EA, adds any the site hasn't saved yet, and reloads the published data. EA refuses
// requests from web pages, so the page cannot ask EA itself. New matches are saved to the repository
// by the regular collection run within about 20 minutes; until then they live in the open page.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { load, newBuild, type DB, type Match } from './data';
import { toMatch } from './ea';

export const RELAY: string = import.meta.env.VITE_RELAY ?? 'https://pfgthbbfbtbcmgtfctel.supabase.co/functions/v1/mm7-refresh';

type Stage = 'idle' | 'asking' | 'collecting' | 'loading' | 'done' | 'failed';
const WORDS: Record<Stage, string> = { idle: 'Refresh', asking: 'Asking EA', collecting: 'Reading matches', loading: 'Loading', done: 'Up to date', failed: 'Could not refresh' };
/** Where the bar heads during each stage, and how long it takes to get there. It never arrives before the stage ends. */
const BAR: Record<Stage, [number, number]> = { idle: [0, 0], asking: [0.55, 5], collecting: [0.75, 1], loading: [0.95, 2], done: [1, 0.25], failed: [1, 0.25] };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Matches from EA, seen from our side. */
async function fromEA(clubId: string): Promise<Match[]> {
  const res = await fetch(RELAY, { method: 'POST', signal: AbortSignal.timeout(45_000) });
  if (!res.ok) throw new Error(String(res.status));
  const body: { matches?: Record<string, unknown>[] } = await res.json();
  return (body.matches ?? []).map(m => toMatch(m, clubId)).filter((m): m is Match => !!m);
}

/** Saved matches plus any newer ones only the open page has seen, newest first. */
export function withLive(db: DB, live: Match[]): DB {
  if (!live.length) return db;
  const have = new Set(db.matches.map(m => m.id));
  const extra = live.filter(m => !have.has(m.id));
  return extra.length ? { ...db, matches: [...extra, ...db.matches].sort((a, b) => b.ts - a.ts) } : db;
}

export function useRefresh(db: DB | null, setDb: (db: DB) => void, live: Match[], setLive: (m: Match[]) => void) {
  const [stage, setStage] = useState<Stage>('idle');
  const [word, setWord] = useState('');
  const [found, setFound] = useState(0);
  const now = useRef({ db, live, busy: false });
  now.current.db = db; now.current.live = live;

  const run = useCallback(async () => {
    const before = now.current.db;
    if (!before || now.current.busy) return;
    now.current.busy = true;
    const began = Date.now();
    const had = new Set([...before.matches, ...now.current.live].map(m => m.id));
    let failed = false, fresh: Match[] = [];
    setFound(0); setWord(''); setStage('asking');
    if (RELAY) {
      try { fresh = await fromEA(before.club.id); setStage('collecting'); } catch { failed = true; }
    }
    setStage('loading');
    try {
      const next = await load(true);
      const live = [...now.current.live, ...fresh.filter(m => !now.current.live.some(l => l.id === m.id))].filter(m => !next.matches.some(s => s.id === m.id));
      setLive(live);
      if (next.updated !== before.updated) setDb(next);
      const added = new Set([...next.matches, ...live].map(m => m.id).filter(id => !had.has(id))).size;
      if (await newBuild()) { location.reload(); return; }
      await sleep(Math.max(0, 900 - (Date.now() - began)));        // long enough to read
      setFound(added);
      setWord(added ? `${added} new ${added === 1 ? 'match' : 'matches'}` : failed ? 'EA not reachable' : 'Up to date');
      setStage(failed && !added ? 'failed' : 'done');
    } catch { setStage('failed'); }
    await sleep(3200);
    setStage('idle'); setWord('');
    now.current.busy = false;
  }, [setDb, setLive]);

  return { stage, word: word || WORDS[stage], found, run };
}

export function RefreshButton({ stage, word, found, run, latest }: { stage: Stage; word: string; found: number; run: () => void; latest: string }) {
  const busy = stage !== 'idle' && stage !== 'done' && stage !== 'failed';
  const [p, t] = BAR[stage];
  // The bar's target is set a frame after the stage changes so the browser animates towards it.
  const [bar, setBar] = useState<[number, number]>([0, 0]);
  useEffect(() => { const id = requestAnimationFrame(() => setBar([p, t])); return () => cancelAnimationFrame(id); }, [p, t]);
  return (
    <button
      className={`refresh ${stage}${busy ? ' busy' : ''}${found ? ' found' : ''}`}
      style={{ '--p': bar[0], '--t': `${bar[1]}s` } as CSSProperties}
      onClick={run} aria-disabled={busy} aria-busy={busy}
      title={busy ? word : `${RELAY ? 'Check EA for new matches now' : 'Load the latest saved data'} (R). Latest saved data ${latest}`}
    >
      <span className="fill" />
      <svg viewBox="0 0 16 16" aria-hidden="true">
        {stage === 'done'
          ? <path className="check" d="M3.2 8.4l3.1 3.1 6.5-7" />
          : stage === 'failed'
            ? <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
            : <g className="arrows"><path d="M13.2 8a5.2 5.2 0 0 1-9.3 3.2M2.8 8a5.2 5.2 0 0 1 9.3-3.2" /><path d="M12.6 1.9v3.2H9.4M3.4 14.1v-3.2h3.2" /></g>}
      </svg>
      <span className="word" key={word} aria-live="polite">{word}</span>
    </button>
  );
}
