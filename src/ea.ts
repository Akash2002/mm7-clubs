// Turns EA's raw Pro Clubs match responses into the site's rows. Shared by the collector
// (collector/collect.mjs), the sampler (collector/sample.ts) and the Refresh button, so a match
// reads the same everywhere. Runs in the browser and in Node (type-stripped), so no imports but types.
import type { Match, Row } from './data';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = Record<string, any>;
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/** Event counts from the four "match_event_aggregate" strings ("id:count,id:count"). */
export function events(p: Raw): Record<string, number> {
  const e: Record<string, number> = {};
  for (let i = 0; i < 4; i++) {
    for (const part of String(p[`match_event_aggregate_${i}`] || '').split(',')) {
      const [id, count] = part.split(':');
      if (count !== undefined && id !== '') e[id] = (e[id] || 0) + num(count);
    }
  }
  return e;
}

/** One player's line in one match. */
export function toRow(p: Raw): Row {
  const r: Row = {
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

/** A raw match seen from `clubId`'s side, or null if that club is not in it. */
export function toMatch(m: Raw, clubId: string, type?: string): Match | null {
  const us = m.clubs?.[clubId];
  const oppId = Object.keys(m.clubs || {}).find(k => k !== clubId);
  if (!us || !oppId) return null;
  const them = m.clubs[oppId];
  return {
    id: String(m.matchId), ts: num(m.timestamp), type: type || m._type || 'leagueMatch',
    gf: num(us.goals), ga: num(them.goals),
    dnf: us.winnerByDnf === '1' || them.winnerByDnf === '1',
    opp: { id: oppId, name: them.details?.name || `Club ${oppId}`, crest: them.TEAM || them.details?.customKit?.crestAssetId || '' },
    us: Object.values<Raw>(m.players?.[clubId] || {}).map(p => toRow(p)),
    them: Object.values<Raw>(m.players?.[oppId] || {}).map(p => toRow(p)),
  };
}
