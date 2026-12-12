// The Refresh button: asks the relay to collect from EA now, follows the run, then loads what it saved.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { load, newBuild, type DB } from './data';

/** Address of the relay that starts a collection on GitHub (see supabase/functions/mm7-refresh). Empty: the button only reloads what is already published. */
export const RELAY: string = import.meta.env.VITE_RELAY ?? '';

type Stage = 'idle' | 'asking' | 'queued' | 'collecting' | 'saving' | 'publishing' | 'loading' | 'done' | 'failed';
const WORDS: Record<Stage, string> = {
  idle: 'Refresh', asking: 'Requesting', queued: 'Starting', collecting: 'Collecting from EA', saving: 'Saving matches',
  publishing: 'Publishing', loading: 'Loading', done: 'Up to date', failed: 'Could not refresh',
};
/** Where the bar heads during each stage, and how long it takes to get there. It never arrives before the stage ends. */
const BAR: Record<Stage, [number, number]> = {
  idle: [0, 0], asking: [0.1, 1.2], queued: [0.38, 14], collecting: [0.58, 8], saving: [0.74, 6], publishing: [0.92, 30], loading: [0.97, 4], done: [1, 0.25], failed: [1, 0.25],
};
type Status = { run: number | null; since?: string; stage: 'queued' | 'collecting' | 'saving' | 'publishing' | 'done'; ok?: boolean; changed?: boolean };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const ask = async (url: string, method = 'GET'): Promise<Status> => {
  const res = await fetch(url, { method });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
};

export function useRefresh(db: DB | null, setDb: (db: DB) => void) {
  const [stage, setStage] = useState<Stage>('idle');
  const [word, setWord] = useState('');
  const [found, setFound] = useState(0);
  const now = useRef({ db, busy: false });
  now.current.db = db;

  const run = useCallback(async () => {
    const before = now.current.db;
    if (!before || now.current.busy) return;
    now.current.busy = true;
    const began = Date.now();
    let changed = false, failed = false;
    setFound(0); setWord(''); setStage('asking');
    if (RELAY) {
      try {
        let s = await ask(RELAY, 'POST');
        for (const until = Date.now() + 240_000; s.stage !== 'done' && Date.now() < until;) {
          setStage(s.stage);
          await sleep(2500);
          s = await ask(`${RELAY}?${s.run ? `run=${s.run}` : `since=${encodeURIComponent(s.since ?? '')}`}`);
        }
        failed = s.stage !== 'done' || s.ok === false;
        changed = !!s.changed;
      } catch { failed = true; }
    }
    setStage('loading');
    try {
      let next = await load(true);
      // New data takes a few seconds to appear on the site after the run that saved it.
      for (let i = 0; changed && next.updated === before.updated && i < 16; i++) { await sleep(2500); next = await load(true); }
      const had = new Set(before.matches.map(m => m.id));
      const added = next.matches.filter(m => !had.has(m.id)).length;
      if (next.updated !== before.updated) setDb(next);
      if (await newBuild()) { location.reload(); return; }
      await sleep(Math.max(0, 900 - (Date.now() - began)));        // long enough to read
      setFound(added);
      setWord(added ? `${added} new ${added === 1 ? 'match' : 'matches'}` : failed ? 'Could not reach EA' : 'Up to date');
      setStage(failed && !added ? 'failed' : 'done');
    } catch { setStage('failed'); }
    await sleep(3200);
    setStage('idle'); setWord('');
    now.current.busy = false;
  }, [setDb]);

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
      title={busy ? word : `${RELAY ? 'Check EA for new matches now' : 'Load the latest saved data'} (R). Latest data ${latest}`}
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
