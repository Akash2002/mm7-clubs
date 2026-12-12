// The relay behind the site's Refresh button, deployed as a Supabase Edge Function.
// The site cannot start a GitHub run by itself (that needs a token, and a public page cannot keep one),
// so it asks this function, which holds the token.
//
//   POST /          start a collection, or join the one already running
//   GET  /?run=ID   how far that run is
//
// Secret: MM7_GITHUB_TOKEN, a fine-grained token for Akash2002/mm7-clubs with Actions: read and write.
const REPO = 'Akash2002/mm7-clubs';
const WORKFLOW = 'update.yml';
const ALLOWED = ['https://akash2002.github.io', 'http://localhost:5173', 'http://localhost:4179'];
const COOLDOWN = 45_000;      // a run that began this recently is joined rather than repeated

type Run = { id: number; status: string; conclusion: string | null; created_at: string; event: string };
type Step = { name: string; status: string };
type Job = { name: string; status: string; conclusion: string | null; steps?: Step[] };

const gh = (path: string, init: RequestInit = {}) => fetch(`https://api.github.com/repos/${REPO}${path}`, {
  ...init,
  headers: { Authorization: `Bearer ${Deno.env.get('MM7_GITHUB_TOKEN')}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'mm7-refresh' },
});
const runs = async (): Promise<Run[]> => (await (await gh(`/actions/workflows/${WORKFLOW}/runs?per_page=5`)).json()).workflow_runs ?? [];
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function status(id: number) {
  const run: Run = await (await gh(`/actions/runs/${id}`)).json();
  const jobs: Job[] = (await (await gh(`/actions/runs/${id}/jobs`)).json()).jobs ?? [];
  const build = jobs.find(j => j.name === 'build'), deploy = jobs.find(j => j.name === 'deploy');
  if (run.status === 'completed') return { run: id, stage: 'done', ok: run.conclusion === 'success', changed: deploy?.conclusion === 'success' };
  const doing = build?.steps?.find(s => s.status === 'in_progress')?.name ?? '';
  const stage = !build || build.status === 'queued' ? 'queued'
    : build.status === 'completed' || /^Build|upload|Decide/i.test(doing) ? 'publishing'
      : /Save/.test(doing) ? 'saving'
        : /Collect/.test(doing) ? 'collecting' : 'queued';
  return { run: id, stage };
}

async function start() {
  const recent = await runs();
  const live = recent.find(r => r.status !== 'completed') ?? recent.find(r => Date.now() - Date.parse(r.created_at) < COOLDOWN);
  if (live) return status(live.id);
  const since = new Date(Date.now() - 5000).toISOString();
  const res = await gh(`/actions/workflows/${WORKFLOW}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main' }) });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  for (let i = 0; i < 6; i++) {             // the new run takes a moment to be listed
    await sleep(1200);
    const mine = (await runs()).find(r => r.created_at >= since);
    if (mine) return status(mine.id);
  }
  return { run: null, since, stage: 'queued' };
}

Deno.serve(async req => {
  const origin = req.headers.get('origin') ?? '';
  const cors = { 'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0], 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type, authorization, apikey', Vary: 'Origin' };
  const json = (body: unknown, code = 200) => new Response(JSON.stringify(body), { status: code, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  try {
    if (req.method === 'POST') return json(await start());
    const q = new URL(req.url).searchParams;
    const id = Number(q.get('run'));
    if (id) return json(await status(id));
    const since = q.get('since');
    if (since) {
      const mine = (await runs()).find(r => r.created_at >= since);
      return json(mine ? await status(mine.id) : { run: null, since, stage: 'queued' });
    }
    return json({ error: 'POST to start, or GET ?run=ID' }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 502);
  }
});
