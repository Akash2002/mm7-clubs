// The relay behind the site's Refresh button, deployed as a Supabase Edge Function (project mm7-clubs).
// EA refuses requests made from web pages, so the site asks this function, which asks EA for the club's
// latest matches and hands them back. The site adds any it hasn't saved; the regular collection run
// (every 20 minutes) saves them to the repository.
//
//   POST /         the club's last league, playoff and friendly matches, raw from EA
//   GET  /?ping    keeps the project awake (free projects pause after a week without requests)
//
// Optional secret MM7_GITHUB_TOKEN (fine-grained, Akash2002/mm7-clubs, Actions: read and write): when
// set, a refresh also starts a collection run so the new matches are saved and published sooner.
//
// Deploy: supabase functions deploy mm7-refresh --project-ref pfgthbbfbtbcmgtfctel --no-verify-jwt
const CLUB_ID = '744194';
const PLATFORM = 'common-gen5';
const TYPES = ['leagueMatch', 'playoffMatch', 'friendlyMatch'];
const REPO = 'Akash2002/mm7-clubs';
const ALLOWED = ['https://akash2002.github.io', 'http://localhost:5173', 'http://localhost:4173', 'http://localhost:4179'];
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9',
  Referer: 'https://www.ea.com/', Origin: 'https://www.ea.com',
  'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Site': 'same-site',
};

async function matches(type: string): Promise<Record<string, unknown>[]> {
  const url = `https://proclubs.ea.com/api/fc/clubs/matches?${new URLSearchParams({ platform: PLATFORM, clubIds: CLUB_ID, matchType: type, maxResultCount: '10' })}`;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15000) });
      if (res.ok) return ((await res.json()) as Record<string, unknown>[]).map(m => ({ _type: type, ...m }));
    } catch { /* retry */ }
  }
  throw new Error(`EA did not answer for ${type}`);
}

async function startRun() {
  const token = Deno.env.get('MM7_GITHUB_TOKEN');
  if (!token) return false;
  const res = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/update.yml/dispatches`, {
    method: 'POST', body: JSON.stringify({ ref: 'main' }),
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'mm7-refresh' },
  });
  return res.ok;
}

Deno.serve(async req => {
  const origin = req.headers.get('origin') ?? '';
  const cors = { 'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0], 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info', Vary: 'Origin' };
  const json = (body: unknown, code = 200) => new Response(JSON.stringify(body), { status: code, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method === 'GET') {
    // A request to the project's own API counts as activity, so the free project is not paused.
    const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_ANON_KEY');
    if (url && key) await fetch(`${url}/rest/v1/`, { headers: { apikey: key } }).catch(() => undefined);
    return json({ ok: true });
  }
  if (req.method !== 'POST') return json({ error: 'POST for matches, GET to ping' }, 405);
  const results = await Promise.allSettled(TYPES.map(matches));
  const got = results.flatMap(r => (r.status === 'fulfilled' ? r.value : []));
  if (!got.length && results.every(r => r.status === 'rejected')) return json({ error: 'EA did not answer' }, 502);
  const started = await startRun().catch(() => false);
  return json({ fetched: Math.floor(Date.now() / 1000), started, matches: got });
});
