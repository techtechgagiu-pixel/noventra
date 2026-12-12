import { describe, expect, it } from 'vitest';
import { consensus, type FinalPosition } from '@/lib/jobs/analysis';

const pos = (agentId: string, marketKey: string | null): FinalPosition => ({ agentId, decision: marketKey ? 'BET_CANDIDATE' : 'NO_BET', marketKey, estimatedProbability: 0.6, confidence: 60, risk: 'MEDIUM', round: 0, rationale: '', provider: 'groq', model: 'm' } as FinalPosition);
const team = ['a', 'b', 'c', 'd', 'e', 'f'];

describe('X2 doar cu toți agenții (regula 12.12)', () => {
  it('5 din 6 pe X2 nu ajung, chiar dacă pragul obișnuit e 2', () => {
    const c = consensus([...team.slice(0, 5).map((a) => pos(a, 'DC:X2')), pos('f', null)], 2, 6);
    expect(c.marketKey === 'DC:X2' && c.outcome === 'QUALIFIED').toBe(false);
  });
  it('un agent care lipsește blochează X2', () => {
    const c = consensus(team.slice(0, 5).map((a) => pos(a, 'DC:X2')), 2, 6);
    expect(c.outcome === 'QUALIFIED' && c.marketKey === 'DC:X2').toBe(false);
  });
  it('6 din 6 pe X2 (sau pe victoria oaspeților, care o implică) trec', () => {
    expect(consensus(team.map((a) => pos(a, 'DC:X2')), 2, 6)).toMatchObject({ outcome: 'QUALIFIED', marketKey: 'DC:X2' });
    const mixed = consensus([...team.slice(0, 5).map((a) => pos(a, 'DC:X2')), pos('f', '1X2:AWAY')], 2, 6);
    expect(mixed).toMatchObject({ outcome: 'QUALIFIED' });
    expect(['DC:X2', '1X2:AWAY']).toContain(mixed.marketKey);
  });
  it('X2 la pauză are aceeași regulă; 1X rămâne la pragul obișnuit', () => {
    expect(consensus([pos('a', 'HDC:X2'), pos('b', 'HDC:X2'), pos('c', 'HDC:X2'), pos('d', null), pos('e', null), pos('f', null)], 2, 6).outcome === 'QUALIFIED').toBe(false);
    expect(consensus([pos('a', 'DC:1X'), pos('b', 'DC:1X'), pos('c', null), pos('d', null), pos('e', null), pos('f', null)], 2, 6)).toMatchObject({ outcome: 'QUALIFIED', marketKey: 'DC:1X' });
  });
});
