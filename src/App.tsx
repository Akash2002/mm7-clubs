import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshButton, useRefresh, withLive } from './refresh';
import { day, load, loadReference, newBuild, result, stamp, type DB, type Last, type Match, type Mode, type Reference } from './data';
import { Crest, go, href, matchPath, playerPath } from './ui';
import { Overview } from './pages/Overview';
import { Players } from './pages/Players';
import { Player } from './pages/Player';
import { Matches } from './pages/Matches';

const TABS: [string, string][] = [['/', 'Overview'], ['/players', 'Players'], ['/matches', 'Matches']];

function useHash() {
  const read = () => {
    const [path, query = ''] = (location.hash.slice(1) || '/').split('?');
    return { path, query: new URLSearchParams(query) };
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => { setRoute(read()); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}

function useStored<T extends string>(key: string, initial: T, allowed: readonly T[]) {
  const [v, set] = useState<T>(() => {
    try { const s = localStorage.getItem(key) as T | null; return s && allowed.includes(s) ? s : initial; } catch { return initial; }
  });
  return [v, (next: T) => { set(next); try { localStorage.setItem(key, next); } catch { /* private window */ } }] as const;
}

function useStoredNumber(key: string, initial: number) {
  const [v, set] = useState<number>(() => {
    try { const s = Number(localStorage.getItem(key)); return Number.isInteger(s) && s >= 0 ? s : initial; } catch { return initial; }
  });
  return [v, (next: number) => { set(next); try { localStorage.setItem(key, String(next)); } catch { /* private window */ } }] as const;
}

/** "Last [ 20 ] matches" or sessions: empty means every saved match. Applies per player on the Players tab and player pages. */
function LastInput({ value, onChange }: { value: Last; onChange: (v: Last) => void }) {
  const [text, setText] = useState(value.n ? String(value.n) : '');
  useEffect(() => { setText(value.n ? String(value.n) : ''); }, [value.n]);
  const commit = (t: string) => { const n = Math.floor(Number(t)); onChange({ ...value, n: t.trim() && n > 0 ? Math.min(n, 9999) : 0 }); };
  return (
    <label className="last" title="How many recent matches or sessions to use. On the Players tab and player pages it is each player's own last ones. Three hours without a match ends a session. Leave empty for every saved match.">
      <span>Last</span>
      <input
        type="number" inputMode="numeric" min={1} placeholder="all" value={text} aria-label="How many to use, empty for all"
        onChange={e => { setText(e.target.value); if (e.target.value === '' || Number(e.target.value) > 0) commit(e.target.value); }}
        onKeyDown={e => { if (e.key === 'Escape') { setText(''); commit(''); (e.target as HTMLInputElement).blur(); } }}
      />
      <select aria-label="Count in" value={value.by} onChange={e => { const by = e.target.value as Last['by']; onChange({ by, n: by === 'sessions' ? 1 : 0 }); }}>
        <option value="matches">matches</option><option value="sessions">sessions</option>
      </select>
      {value.n > 0 && <button type="button" className="clear" onClick={() => commit('')} title="Use every saved match">All</button>}
    </label>
  );
}

type Hit = { group: string; label: string; hint: string; path: string };

export function App() {
  const [saved, setDb] = useState<DB | null>(null);
  const [live, setLive] = useState<Match[]>([]);
  const db = useMemo(() => (saved ? withLive(saved, live) : null), [saved, live]);
  const [error, setError] = useState('');
  const [ref, setRef] = useState<Reference | null>(null);
  const [lastN, setLastN] = useStoredNumber('mm7.last', 0);
  const [lastBy, setLastBy] = useStored<Last['by']>('mm7.lastBy', 'matches', ['matches', 'sessions']);
  const last: Last = { n: lastN, by: lastBy };
  const [mode, setMode] = useStored<Mode>('mm7.mode', 'game', ['game', 'p90', 'total']);
  const [finding, setFinding] = useState(false);
  const { path, query } = useHash();
  const refresh = useRefresh(saved, setDb, live, setLive);
  const refreshNow = useRef(refresh.run);
  refreshNow.current = refresh.run;

  useEffect(() => { load().then(setDb, e => setError(String(e.message ?? e))); loadReference().then(setRef); }, []);
  // Keeps an open page current: new matches every two minutes and on return to the tab, a new site build on return.
  useEffect(() => {
    const refresh = () => { if (!document.hidden) load().then(next => setDb(now => (now && now.updated === next.updated ? now : next)), () => { /* keep what is shown */ }); };
    const onShow = () => { if (document.hidden) return; refresh(); newBuild().then(yes => { if (yes) location.reload(); }); };
    const timer = setInterval(refresh, 120_000);
    document.addEventListener('visibilitychange', onShow);
    addEventListener('online', refresh);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onShow); removeEventListener('online', refresh); };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFinding(true); return; }
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, select, dialog')) return;
      if (e.key === '/') { e.preventDefault(); setFinding(true); }
      if (e.key.toLowerCase() === 'r') refreshNow.current();
      const tab = TABS[Number(e.key) - 1];
      if (tab) go(tab[0]);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (!path.startsWith('/match')) scrollTo(0, 0); }, [path]);

  if (error) return <p className="empty">{error}. Try reloading in a minute.</p>;
  if (!db) return <p className="empty">Loading…</p>;

  const seg = path.split('/').filter(Boolean);
  const active = seg[0] === 'players' || seg[0] === 'player' ? '/players' : seg[0] === 'matches' || seg[0] === 'match' ? '/matches' : '/';
  const oldest = db.matches[db.matches.length - 1];

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href={href('/')}><Crest own name={db.club.name} size={24} />{db.club.name}</a>
        <nav className="tabs" aria-label="Pages">
          {TABS.map(([p, label], i) => <a key={p} href={href(p)} className={p === active ? 'on' : ''} aria-current={p === active ? 'page' : undefined}>{label}<kbd>{i + 1}</kbd></a>)}
        </nav>
        <div className="spacer" />
        {active !== '/matches' && <LastInput value={last} onChange={v => { setLastN(v.n); setLastBy(v.by); }} />}
        <RefreshButton {...refresh} latest={db.updated ? stamp(db.updated) : 'not known'} />
        <button className="find" onClick={() => setFinding(true)}><span>Find a player or match</span><kbd>⌘K</kbd></button>
      </header>

      <main>
        {seg[0] === 'players' ? <Players db={db} reference={ref} last={last} mode={mode} setMode={setMode} />
          : seg[0] === 'player' ? <Player key={seg[1]} db={db} reference={ref} last={last} name={decodeURIComponent(seg[1] ?? '')} mode={mode} setMode={setMode} />
          : seg[0] === 'matches' || seg[0] === 'match' ? <Matches db={db} selected={seg[0] === 'match' ? seg[1] : undefined} player={query.get('p') ?? undefined} open={seg[0] === 'match'} />
          : <Overview db={db} reference={ref} last={last} />}
      </main>

      <footer className="foot">
        <span>Latest data {db.updated ? stamp(db.updated) : '–'}</span>
        <span>{db.matches.length} {db.matches.length === 1 ? 'match' : 'matches'} saved{oldest ? ` since ${day(oldest.ts)}` : ''}</span>
        <span>Data from EA's Pro Clubs service; event stats decoded by the community. Not affiliated with EA.</span>
      </footer>

      {finding && <Find db={db} close={() => setFinding(false)} />}
    </div>
  );
}

function Find({ db, close }: { db: DB; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  useEffect(() => { ref.current?.showModal(); }, []);

  const hits = useMemo(() => {
    const names = new Set([...db.members.map(m => m.name), ...db.matches.flatMap(m => m.us.map(r => r.n))]);
    const every: Hit[] = [
      ...TABS.map(([path, label]) => ({ group: 'Go to', label, hint: '', path })),
      ...[...names].map(n => ({ group: 'Players', label: n, hint: db.members.find(m => m.name === n)?.pro ?? '', path: playerPath(n) })),
      ...db.matches.map(m => ({ group: 'Matches', label: `${m.opp.name}`, hint: `${result(m)} ${m.gf}–${m.ga} · ${day(m.ts)}`, path: matchPath(m.id) })),
    ];
    const needle = q.trim().toLowerCase();
    return (needle ? every.filter(h => `${h.label} ${h.hint}`.toLowerCase().includes(needle)) : every).slice(0, 14);
  }, [db, q]);
  const choose = (h?: Hit) => { if (h) { go(h.path); close(); } };

  return (
    <dialog ref={ref} className="sheet" onClose={close} onClick={e => { if (e.target === ref.current) close(); }}>
      <input
        autoFocus placeholder="Find a player or match" value={q} aria-label="Find a player or match"
        onChange={e => { setQ(e.target.value); setAt(0); }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt(a => Math.min(hits.length - 1, a + 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setAt(a => Math.max(0, a - 1)); }
          if (e.key === 'Enter') choose(hits[at]);
        }}
      />
      <div className="hits">
        {hits.length === 0 && <p className="dim">Nothing matches "{q}".</p>}
        {hits.map((h, i) => (
          <div key={h.path + h.label}>
            {(i === 0 || hits[i - 1].group !== h.group) && <div className="hits-group">{h.group}</div>}
            <button className={i === at ? 'on' : ''} onMouseEnter={() => setAt(i)} onClick={() => choose(h)}><span>{h.label}</span><span className="dim">{h.hint}</span></button>
          </div>
        ))}
      </div>
      <div className="sheet-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span></div>
    </dialog>
  );
}
