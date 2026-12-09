#!/usr/bin/env node
// Polls EA's (undocumented) Pro Clubs API, saves each match's raw response once, and
// compiles everything saved so far into public/data/db.json for the site.
//
//   node collector/collect.mjs              fetch, save new matches, compile
//   node collector/collect.mjs --offline    compile only, from what is already saved
//   node collector/collect.mjs --import f.json --type leagueMatch   add matches from a saved response
import { readFile, writeFile, mkdir, readdir, appendFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLUB_ID = process.env.CLUB_ID || '744194';
const CLUB_NAME = process.env.CLUB_NAME || 'MM7 Games';
const PLATFORM = process.env.PLATFORM || 'common-gen5';
const DATA = path.join(ROOT, 'data');
const MATCH_DIR = path.join(DATA, 'matches');
const OUT = path.join(ROOT, 'public', 'data', 'db.json');
const MATCH_TYPES = ['leagueMatch', 'playoffMatch', 'friendlyMatch'];
const args = process.argv.slice(2);
const flag = name => args.includes(name);
const opt = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

// EA's edge (Akamai) rejects requests that don't look like a browser.
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: 'https://www.ea.com/',
  Origin: 'https://www.ea.com',
  'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"macOS"',
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'same-site',
};

async function ea(endpoint, params) {
  const url = `https://proclubs.ea.com/api/fc/${endpoint}?${new URLSearchParams({ platform: PLATFORM, ...params })}`;
  let last;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 25000);
    try {
      const res = await fetch(url, { headers: HEADERS, signal: ctl.signal });
      if (!res.ok) throw new Error(`${endpoint}: HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      last = err;
      await new Promise(r => setTimeout(r, 1500 * attempt));
    } finally {
      clearTimeout(timer);
    }
  }
  throw last;
}

const readJson = async (file, fallback) => (existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : fallback);
const writeJson = (file, value) => writeFile(file, JSON.stringify(value, null, 1) + '\n');

async function saveMatches(list, type) {
  let added = 0;
  for (const m of list || []) {
    if (!m || !m.matchId) continue;
    const file = path.join(MATCH_DIR, `${m.matchId}.json`);
    if (existsSync(file)) continue;
    const { timeAgo, ...rest } = m;           // "3 hours ago" goes stale; the timestamp stays
    await writeJson(file, { _type: type, ...rest });
    added++;
  }
  return added;
}

async function collect() {
  let ok = 0, added = 0;
  const failures = [];
  const attempt = async (label, fn) => {
    try { const v = await fn(); ok++; return v; } catch (err) { failures.push(`${label}: ${err.message}`); return undefined; }
  };

  for (const type of MATCH_TYPES) {
    const list = await attempt(type, () => ea('clubs/matches', { clubIds: CLUB_ID, matchType: type, maxResultCount: '50' }));
    if (Array.isArray(list)) added += await saveMatches(list, type);
  }

  const club = await readJson(path.join(DATA, 'club.json'), {});
  const before = JSON.stringify({ ...club, fetchedAt: 0 });
  const put = (key, value) => { if (value !== undefined && value !== null) club[key] = value; };
  const pickClub = list => (Array.isArray(list) ? list.find(c => String(c.clubId) === CLUB_ID) : undefined);
  put('info', (await attempt('info', () => ea('clubs/info', { clubIds: CLUB_ID })))?.[CLUB_ID]);
  put('overall', (await attempt('overall', () => ea('clubs/overallStats', { clubIds: CLUB_ID })))?.[0]);
  put('season', pickClub(await attempt('season', () => ea('currentSeasonLeaderboard/search', { clubName: CLUB_NAME, maxResultCount: '20' }))));
  put('allTime', pickClub(await attempt('allTime', () => ea('allTimeLeaderboard/search', { clubName: CLUB_NAME, maxResultCount: '20' }))));
  put('playoffs', await attempt('playoffs', () => ea('club/playoffAchievements', { clubId: CLUB_ID })));
  put('members', (await attempt('members', () => ea('members/stats', { clubId: CLUB_ID })))?.members);
  put('career', (await attempt('career', () => ea('members/career/stats', { clubId: CLUB_ID })))?.members);
  // Only touch the saved files when EA returned something new, so quiet polls leave no trace.
  if (ok && (added || JSON.stringify({ ...club, fetchedAt: 0 }) !== before)) {
    club.fetchedAt = Math.floor(Date.now() / 1000);
    await writeJson(path.join(DATA, 'club.json'), club);
    // A line each time the club's standing changes, for trends later.
    const o = club.overall || {}, s = club.season || {};
    const line = { skillRating: o.skillRating, division: s.currentDivision, played: o.gamesPlayed, wins: o.wins, ties: o.ties, losses: o.losses };
    const log = path.join(DATA, 'standing.jsonl');
    const prev = existsSync(log) ? (await readFile(log, 'utf8')).trim().split('\n').pop() : '';
    const same = prev && JSON.stringify({ ...JSON.parse(prev), ts: undefined }) === JSON.stringify({ ...line, ts: undefined });
    if (!same && o.gamesPlayed) await appendFile(log, JSON.stringify({ ts: club.fetchedAt, ...line }) + '\n');
  }
  for (const f of failures) console.error('failed', f);
  console.log(`fetched ${ok} of ${MATCH_TYPES.length + 7} endpoints, ${added} new match(es)`);
  return ok;
}

/* ── compile ─────────────────────────────────────────────────────────── */

const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

function events(p) {
  const e = {};
  for (let i = 0; i < 4; i++) {
    for (const part of String(p[`match_event_aggregate_${i}`] || '').split(',')) {
      const [id, count] = part.split(':');
      if (count !== undefined && id !== '') e[id] = (e[id] || 0) + num(count);
    }
  }
  return e;
}

function row(p) {
  const r = {
    n: p.playername, pos: p.pos, r: num(p.rating), mom: num(p.mom), secs: num(p.secondsPlayed),
    g: num(p.goals), a: num(p.assists), sh: num(p.shots), pm: num(p.passesmade), pa: num(p.passattempts),
    tm: num(p.tacklesmade), ta: num(p.tackleattempts), gc: num(p.goalsconceded), red: num(p.redcards),
    cs: Math.max(num(p.cleansheetsany), num(p.cleansheetsdef), num(p.cleansheetsgk)),
    arch: num(p.archetypeid), e: events(p),
  };
  const gk = { sv: num(p.saves), svDive: num(p.ballDiveSaves), svParry: num(p.parrySaves), svPunch: num(p.punchSaves), svReflex: num(p.reflexSaves), svCross: num(p.crossSaves), svDir: num(p.goodDirectionSaves) };
  if (Object.values(gk).some(Boolean)) r.gk = gk;
  return r;
}

async function compile() {
  const files = existsSync(MATCH_DIR) ? (await readdir(MATCH_DIR)).filter(f => f.endsWith('.json')) : [];
  const matches = [];
  for (const f of files) {
    const m = JSON.parse(await readFile(path.join(MATCH_DIR, f), 'utf8'));
    const us = m.clubs?.[CLUB_ID];
    const oppId = Object.keys(m.clubs || {}).find(k => k !== CLUB_ID);
    if (!us || !oppId) continue;
    const them = m.clubs[oppId];
    matches.push({
      id: String(m.matchId), ts: num(m.timestamp), type: m._type || 'leagueMatch',
      gf: num(us.goals), ga: num(them.goals),
      dnf: us.winnerByDnf === '1' || them.winnerByDnf === '1',
      opp: { id: oppId, name: them.details?.name || `Club ${oppId}`, crest: them.TEAM || them.details?.customKit?.crestAssetId || '' },
      us: Object.values(m.players?.[CLUB_ID] || {}).map(row),
      them: Object.values(m.players?.[oppId] || {}).map(row),
    });
  }
  matches.sort((a, b) => b.ts - a.ts);

  const c = await readJson(path.join(DATA, 'club.json'), {});
  const career = Object.fromEntries((c.career || []).map(m => [m.name, m]));
  const members = (c.members || []).map(m => ({
    name: m.name, pro: m.proName, ovr: num(m.proOverall), height: num(m.proHeight), pos: m.favoritePosition,
    gp: num(m.gamesPlayed), winRate: num(m.winRate), goals: num(m.goals), assists: num(m.assists), rating: num(m.ratingAve),
    motm: num(m.manOfTheMatch), shotPct: num(m.shotSuccessRate), passes: num(m.passesMade), passPct: num(m.passSuccessRate),
    tackles: num(m.tacklesMade), tacklePct: num(m.tackleSuccessRate), cleanSheets: num(m.cleanSheetsDef) + num(m.cleanSheetsGK), red: num(m.redCards),
    careerGp: num(career[m.name]?.gamesPlayed), careerGoals: num(career[m.name]?.goals), careerAssists: num(career[m.name]?.assists),
  }));
  const o = c.overall || {}, s = c.season || {}, kit = c.info?.customKit || {};
  const record = x => ({ played: num(x.gamesPlayed), wins: num(x.wins), ties: num(x.ties), losses: num(x.losses), goals: num(x.goals), goalsAgainst: num(x.goalsAgainst) });
  const db = {
    updated: c.fetchedAt || 0,
    club: {
      id: CLUB_ID, name: c.info?.name || CLUB_NAME, stadium: kit.stadName || '',
      division: num(s.currentDivision), skillRating: num(o.skillRating), reputation: num(o.reputationtier),
      season: { ...record(s), points: num(s.points), cleanSheets: num(s.cleanSheets), promotions: num(s.promotions), relegations: num(s.relegations), bestDivision: num(s.bestDivision) },
      allTime: { ...record(o), promotions: num(o.promotions), relegations: num(o.relegations), bestDivision: num(o.bestDivision), playoffGames: num(o.gamesPlayedPlayoff), winStreak: num(o.wstreak), unbeatenStreak: num(o.unbeatenstreak), cleanSheets: num(c.allTime?.cleanSheets) },
      playoffs: (c.playoffs || []).map(p => ({ season: num(p.seasonId), bestDivision: num(p.bestDivision), bestFinishGroup: num(p.bestFinishGroup) })),
    },
    members,
    matches,
  };
  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(db));
  console.log(`compiled ${matches.length} match(es), ${members.length} member(s)`);
}

await mkdir(MATCH_DIR, { recursive: true });
if (opt('--import')) {
  const added = await saveMatches(JSON.parse(await readFile(opt('--import'), 'utf8')), opt('--type') || 'leagueMatch');
  console.log(`imported ${added} match(es)`);
}
let ok = 1;
if (!flag('--offline') && !opt('--import')) ok = await collect();
await compile();
if (!ok) { console.error('EA answered nothing; site data left as it was'); process.exit(1); }
