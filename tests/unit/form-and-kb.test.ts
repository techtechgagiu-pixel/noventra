import { describe, expect, it } from 'vitest';
import { buildMatchBrief, briefForPrompt, formStats, formText } from '@/lib/scout/match-brief';
import { VOTING_AGENTS, systemPrompt } from '@/lib/ai/agents';
import { KNOWLEDGE_BASE } from '@/lib/ai/knowledge-base';
import type { HistoricalMatch } from '@/lib/sports/types';

const m = (date: string, venue: 'home' | 'away', gf: number, ga: number): HistoricalMatch => ({
  eventKey: date, date, competition: 'L', venue, opponent: 'X', goalsFor: gf, goalsAgainst: ga, result: gf > ga ? 'W' : gf === ga ? 'D' : 'L',
  shots: null, shotsOnTarget: null, opponentShots: null, opponentShotsOnTarget: null,
} as HistoricalMatch);

describe('forma detaliată', () => {
  it('numără V-E-Î, golurile, GG, peste 2,5 și meciurile fără gol', () => {
    const s = formStats([m('2026-12-01', 'home', 2, 1), m('2026-11-25', 'away', 0, 0), m('2026-11-20', 'home', 3, 0), m('2026-11-15', 'away', 1, 2), m('2026-11-10', 'home', 2, 2)]);
    expect(s).toEqual({ n: 5, w: 2, d: 2, l: 1, gf: 8, ga: 5, btts: 3, over25: 4, cleanSheets: 2, failedToScore: 1 });
    expect(formText(s)).toBe('5 meciuri: 2V-2E-1Î · goluri 8-5 (1,6-1,0/meci) · GG 3/5 · peste 2,5: 4/5 · fără gol primit 2/5 · fără gol marcat 1/5');
    expect(formText(null)).toBe('n/d');
  });

  it('separă forma generală de cea acasă / în deplasare și ignoră meciurile de după start', () => {
    const home = [m('2026-12-05', 'away', 0, 3), m('2026-12-01', 'home', 2, 0), m('2026-11-25', 'home', 1, 1), m('2026-12-20', 'home', 9, 0)];
    const away = [m('2026-12-03', 'away', 1, 0), m('2026-11-28', 'home', 0, 1)];
    const b = buildMatchBrief({ home: 'A', away: 'B', kickoff: '2026-12-10T18:00:00Z', summary: null, homeMatches: home, awayMatches: away, standings: { home: null, away: null } });
    expect(b.form?.homeOverall).toMatchObject({ n: 3, w: 1, d: 1, l: 1, gf: 3, ga: 4 });
    expect(b.form?.homeAtHome).toMatchObject({ n: 2, w: 1, d: 1, l: 0 });
    expect(b.form?.awayAway).toMatchObject({ n: 1, w: 1 });
    const p = briefForPrompt(b) as { formaDetaliata?: Record<string, string> };
    expect(Object.keys(p.formaDetaliata ?? {})).toEqual(['A general (ultimele 5)', 'A acasă (ultimele 5)', 'B general (ultimele 5)', 'B în deplasare (ultimele 5)']);
  });
});

describe('KB', () => {
  it('fiecare agent votant primește KB-ul în prompt', () => {
    for (const a of VOTING_AGENTS) expect(systemPrompt(a)).toContain('BAZA DE CUNOȘTINȚE');
    expect(KNOWLEDGE_BASE).toMatch(/ultimele 5/);
    expect(KNOWLEDGE_BASE.length).toBeLessThan(3000);
  });
});
