// The column search on every table: type part of a stat's name and only matching columns stay.
import { useState } from 'react';
import { GROUPS, STATS, groupEmpty, type Stat } from './stats';
import type { Row } from './data';

type Named = { label: string; group: string; alias?: string };

/**
 * Columns matching the query. All words must appear in the name; commas separate alternatives
 * ("goals, pass acc"). A group's name ("passing") brings the whole group.
 */
export function matchCols<T extends Named>(cols: T[], query: string): T[] {
  const terms = query.toLowerCase().split(',').map(t => t.trim()).filter(Boolean);
  if (!terms.length) return cols;
  const keep = new Set<T>();
  for (const term of terms) {
    const words = term.split(/\s+/);
    const named = cols.filter(c => { const text = `${c.label} ${c.alias ?? ''}`.toLowerCase(); return words.every(w => text.includes(w)); });
    const whole = cols.filter(c => c.group.toLowerCase() === term);
    const hits = named.length || whole.length ? [...named, ...whole] : cols.filter(c => words.every(w => c.group.toLowerCase().includes(w)));
    hits.forEach(c => keep.add(c));
  }
  return cols.filter(c => keep.has(c));
}

/** Every stat matching the query, for tables that normally show a short set. Null when nothing is typed. */
export function searchStats(query: string, rows: Row[], short: Record<string, string> = {}): Stat[] | null {
  if (!query.replace(/,/g, '').trim()) return null;
  const groups = GROUPS.filter(g => g !== 'Goalkeeping' || !groupEmpty(g, rows)) as string[];
  // Rating and minutes always have their own columns in these tables.
  const list = STATS.filter(s => groups.includes(s.group) && s.key !== 'rating' && s.key !== 'minutes');
  return matchCols(list.map(s => ({ label: s.label, group: s.group, alias: short[s.key], s })), query).map(x => x.s);
}

export const useColSearch = () => useState('');

export function ColSearch({ value, onChange, found }: { value: string; onChange: (v: string) => void; found: number }) {
  const on = !!value.replace(/,/g, '').trim();
  return (
    <span className={`colsearch${on ? ' on' : ''}`}>
      <input
        type="text" value={value} placeholder="Search columns" aria-label="Search columns" autoComplete="off" spellCheck={false}
        title={'Type part of a stat\'s name. Separate several with commas: "goals, pass accuracy"'}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape') { onChange(''); e.currentTarget.blur(); } }}
      />
      {on && <span className="count" role="status">{found ? `${found} found` : 'no match'}</span>}
      {value && <button type="button" onClick={() => onChange('')} aria-label="Clear column search" title="Clear">×</button>}
    </span>
  );
}
