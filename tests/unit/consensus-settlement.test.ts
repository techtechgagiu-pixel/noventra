import { describe, expect, it } from 'vitest';
import { canonicalMarket, consensus, contested, toPosition, type FinalPosition } from '@/lib/jobs/analysis';
import { settleMarket, ticketOutcome } from '@/lib/settlement';
import { seededShuffle } from '@/lib/jobs/pipeline';
import { teamDossier } from '@/lib/scout/dossier';

const pos = (agentId: string, marketKey: string | null): FinalPosition => ({ agentId, decision: marketKey ? 'BET_CANDIDATE' : 'NO_BET', marketKey, estimatedProbability: 0.6, confidence: 60, risk: 'MEDIUM', round: 0, rationale: '', provider: 'groq', model: 'm' });
describe('voting', () => {
  it('4/6 on the same canonical key qualifies; the broader key backed by more agents wins (prudence)', () => {
    const c = consensus([pos('a', '1X2:HOME'), pos('b', '1X2:HOME'), pos('c', '1X2:HOME'), pos('d', '1X2:HOME'), pos('e', null), pos('f', 'DC:1X')], 4);
    expect(c).toMatchObject({ outcome: 'QUALIFIED', marketKey: 'DC:1X', votesFor: 5, directVotes: 1 });
    const only = consensus([pos('a', '1X2:HOME'), pos('b', '1X2:HOME'), pos('c', '1X2:HOME'), pos('d', '1X2:HOME'), pos('e', null), pos('f', null)], 4);
    expect(only).toMatchObject({ outcome: 'QUALIFIED', marketKey: '1X2:HOME', votesFor: 4 });
  });
  it('3/6 is NO CONSENSUS; 4 NO_BET is NO BET; failed agents are abstentions, not votes', () => {
    expect(consensus([pos('a', '1X2:HOME'), pos('b', '1X2:HOME'), pos('c', '1X2:HOME'), pos('d', 'TOTAL:OVER:2.5'), pos('e', null), pos('f', null)], 4).outcome).toBe('NO_CONSENSUS');
    expect(consensus([pos('a', null), pos('b', null), pos('c', null), pos('d', null), pos('e', '1X2:HOME')], 4, 6)).toMatchObject({ outcome: 'NO_BET', abstentions: 1 });
    expect(consensus([pos('a', '1X2:HOME'), pos('b', '1X2:HOME'), pos('c', '1X2:HOME')], 4).outcome).toBe('NO_CONSENSUS');
  });
  it('normalises equivalent selections and rejects keys not in the market list', () => {
    const keys = new Set(['1X2:HOME', 'DC:1X']);
    expect(canonicalMarket(' 1x2:home ', keys)).toBe('1X2:HOME');
    expect(canonicalMarket('1X', keys)).toBe('DC:1X');
    expect(canonicalMarket('BTTS:YES', keys)).toBeNull();
    expect(toPosition('a', { fixtureId: 'f', decision: 'BET_CANDIDATE', marketKey: 'INVENTED', estimatedProbability: 0.7, confidence: 80, risk: 'LOW', evidence: [], counterarguments: [], missingData: [], failureReasons: [], rationale: '', alternatives: [] }, 0, 'groq', 'm', keys).decision).toBe('NO_BET');
  });
  it('debate only for contested fixtures', () => {
    expect(contested([pos('a', '1X2:HOME'), pos('b', '1X2:HOME'), pos('c', null)])).toBe(true);
    expect(contested(['a', 'b', 'c', 'd', 'e', 'f'].map((x) => pos(x, '1X2:HOME')))).toBe(false);
    expect(contested(['a', 'b', 'c'].map((x) => pos(x, null)))).toBe(false);
  });
});
describe('settlement', () => {
  it('canonical market settlement', () => {
    expect(settleMarket('1X2:HOME', 2, 1)).toBe('WON');
    expect(settleMarket('DC:X2', 1, 1)).toBe('WON');
    expect(settleMarket('TOTAL:OVER:2.5', 1, 1)).toBe('LOST');
    expect(settleMarket('AH:AWAY:1.5', 2, 1)).toBe('WON');
    expect(ticketOutcome(['WON', 'VOID'])).toBe('PARTIAL_VOID');
    expect(ticketOutcome(['WON', 'LOST', 'PENDING'])).toBe('LOST');
    expect(ticketOutcome(['WON', 'PENDING'])).toBe('PENDING');
  });
});
describe('random discovery', () => {
  it('same seed → same order; different seeds → different order', () => {
    const items = Array.from({ length: 30 }, (_, i) => i);
    expect(seededShuffle(items, 'abc')).toEqual(seededShuffle(items, 'abc'));
    expect(seededShuffle(items, 'abc')).not.toEqual(seededShuffle(items, 'abd'));
    expect([...seededShuffle(items, 'x')].sort((a, b) => a - b)).toEqual(items);
  });
});
describe('SCOUT', () => {
  const base = { eventKey: 'e', date: '2026-09-01', competition: 'L', venue: 'home' as const, opponent: 'Y', shots: 10, possession: 50, redCardsFor: 0, redCardsAgainst: 0, penaltyGoalsFor: 0, penaltyGoalsAgainst: 0, ownGoalsFor: 0, ownGoalsAgainst: 0, deflectedGoalsFor: 0, earlyRedCard: false, xg: null, opponentShots: 10, source: 't' };
  it('classifies verified events vs possible fortune vs insufficient evidence', () => {
    const d = teamDossier('X', [
      { ...base, goalsFor: 1, goalsAgainst: 0, result: 'W', shotsOnTarget: 1, opponentShotsOnTarget: 6, penaltyGoalsFor: 1 },
      { ...base, goalsFor: 2, goalsAgainst: 2, result: 'D', shotsOnTarget: null, opponentShotsOnTarget: null },
    ]);
    const classes = d.anomalies.map((a) => a.classification);
    expect(classes).toContain('VERIFIED EVENT');
    expect(classes).toContain('POSSIBLE FORTUITOUS INFLUENCE');
    expect(classes).toContain('INSUFFICIENT EVIDENCE');
    expect(d.shotsOnTargetFor).toBe(1); // average over available values only, missing ≠ 0
  });
});

describe('logical vote normalisation', () => {
  const keys = [{ key: '1X2:AWAY', odds: 2.15 }, { key: 'DC:X2', odds: 1.4 }, { key: 'AH:AWAY:1.5', odds: 1.2 }, { key: 'TOTAL:UNDER:2.5', odds: 1.9 }];
  it('a vote for "Away wins" also supports "Draw or Away" and "+1.5"', async () => {
    const { selectionImplies } = await import('@/lib/stats/engine');
    expect(selectionImplies('1X2:AWAY', 'DC:X2')).toBe(true);
    expect(selectionImplies('DC:X2', '1X2:AWAY')).toBe(false);
    expect(selectionImplies('1X2:AWAY', 'AH:AWAY:1.5')).toBe(true);
    expect(selectionImplies('TOTAL:UNDER:2.5', 'DC:X2')).toBe(false);
  });
  it('among keys reaching the threshold, the safest (lowest price, same support) wins and supporters are reported', () => {
    const c = consensus([pos('a', '1X2:AWAY'), pos('b', '1X2:AWAY'), pos('c', 'DC:X2'), pos('d', 'DC:X2'), pos('e', null), pos('f', 'TOTAL:UNDER:2.5')], 4, 6, keys);
    expect(c).toMatchObject({ outcome: 'QUALIFIED', marketKey: 'AH:AWAY:1.5', votesFor: 4 });
    expect(c.supporters.sort()).toEqual(['a', 'b', 'c', 'd']);
    const noAh = consensus([pos('a', '1X2:AWAY'), pos('b', '1X2:AWAY'), pos('c', 'DC:X2'), pos('d', 'DC:X2'), pos('e', null), pos('f', null)], 4, 6, keys.filter((k) => !k.key.startsWith('AH')));
    expect(noAh).toMatchObject({ marketKey: 'DC:X2', votesFor: 4, directVotes: 2 });
  });
  it('Draw-or-Away needs the whole team (rule 12.12): 7 of 10 leave the away win; 10 of 10 make X2 win', () => {
    const ten = ['victor', 'andrei', 'mihai', 'alex', 'diana', 'robert', 'ioana', 'radu', 'elena', 'cosmin'];
    const keys2 = [{ key: '1X2:AWAY', odds: 2.8 }, { key: 'DC:X2', odds: 1.55 }];
    const votes = ten.map((a, i) => pos(a, i < 5 ? '1X2:AWAY' : i < 7 ? 'DC:X2' : null));
    expect(consensus(votes, 3, 10, keys2)).toMatchObject({ marketKey: '1X2:AWAY', votesFor: 5 });
    const all = ten.map((a, i) => pos(a, i < 5 ? '1X2:AWAY' : 'DC:X2'));
    expect(consensus(all, 3, 10, keys2)).toMatchObject({ marketKey: 'DC:X2', votesFor: 10 });
  });
  it('cautious veto: when Victor and Robert both refuse, 3/10 is not enough (5 required)', () => {
    const v = (a: string, k: string | null) => pos(a, k);
    const three = [v('alex', 'DC:X2'), v('andrei', 'DC:X2'), v('cosmin', 'DC:X2'), v('victor', null), v('robert', null)];
    expect(consensus(three, 3, 10, keys)).toMatchObject({ outcome: 'NO_CONSENSUS', cautiousVeto: true, requiredVotes: 5 });
    const withVictor = [...three.slice(0, 3), v('victor', 'DC:X2'), v('robert', null)];
    expect(consensus(withVictor, 3, 10, keys)).toMatchObject({ outcome: 'QUALIFIED', requiredVotes: 3 });
  });
  it('never counts unrelated markets together', () => {
    const c = consensus([pos('a', '1X2:AWAY'), pos('b', 'TOTAL:UNDER:2.5'), pos('c', 'TOTAL:UNDER:2.5'), pos('d', '1X2:AWAY'), pos('e', null), pos('f', null)], 4, 6, keys);
    expect(c.outcome).toBe('NO_CONSENSUS');
  });
});

describe('ten agents, threshold 3/10', () => {
  it('3 of 10 matching votes qualify; 2 of 10 do not', () => {
    const p = (id: string, k: string | null) => pos(id, k);
    const ten = (keys: Array<string | null>) => keys.map((k, i) => p(`a${i}`, k));
    expect(consensus(ten(['1X2:HOME', '1X2:HOME', 'DC:1X', null, null, null, null, null, null, null]), 3, 10, [{ key: '1X2:HOME', odds: 1.9 }, { key: 'DC:1X', odds: 1.3 }])).toMatchObject({ outcome: 'QUALIFIED', marketKey: 'DC:1X', votesFor: 3 });
    expect(consensus(ten(['1X2:HOME', '1X2:HOME', 'TOTAL:OVER:2.5', null, null, null, null, null, null, null]), 3, 10, [{ key: '1X2:HOME', odds: 1.9 }, { key: 'TOTAL:OVER:2.5', odds: 1.8 }]).outcome).toBe('NO_BET');
  });
  it('team totals settle and imply correctly', async () => {
    const { selectionImplies } = await import('@/lib/stats/engine');
    expect(selectionImplies('TT:HOME:OVER:1.5', 'TT:HOME:OVER:0.5')).toBe(true);
    expect(selectionImplies('TT:HOME:OVER:1.5', 'TOTAL:OVER:1.5')).toBe(true);
    expect(settleMarket('TT:AWAY:UNDER:1.5', 3, 1)).toBe('WON');
  });
});

describe('character guard', () => {
  it('sets aside votes above the agent cap, below its own probability floor, or below the ticket floor', async () => {
    const { characterViolation } = await import('@/lib/jobs/analysis');
    const elena = { name: 'Elena', maxOdds: 1.7, minProbability: 0.62 };
    const five = { minOdds: 1.15, maxOdds: 1.65, minProbability: 0.6 };
    const p = (k: string, est: number | null) => ({ ...pos('elena', k), estimatedProbability: est });
    expect(characterViolation(p('1X2:AWAY', 0.36), elena, five, { odds: 2.8, estimatedProbability: 0.36 })).toMatch(/depășește limita 1.65/);
    expect(characterViolation(p('DC:X2', 0.55), elena, five, { odds: 1.4, estimatedProbability: 0.7 })).toMatch(/pragul personal de 62%/);
    expect(characterViolation(p('DC:X2', 0.7), elena, five, { odds: 1.4, estimatedProbability: 0.52 })).toMatch(/motorul statistic/);
    expect(characterViolation(p('DC:X2', 0.7), elena, five, { odds: 1.4, estimatedProbability: 0.7 })).toBeNull();
    expect(characterViolation(pos('elena', null), elena, five, undefined)).toBeNull();
  });
});

describe('weekly COTĂ 100 picking', () => {
  it("'highest' picks the biggest price that still has the required votes; agent caps get the weekly bonus", async () => {
    const { characterViolation } = await import('@/lib/jobs/analysis');
    const keys = [{ key: '1X2:AWAY', odds: 1.9 }, { key: 'DC:X2', odds: 1.38 }];
    const votes = [pos('alex', '1X2:AWAY'), pos('andrei', '1X2:AWAY'), pos('cosmin', '1X2:AWAY'), pos('victor', 'DC:X2'), pos('robert', 'DC:X2')];
    // Rule 12.12: X2 would need all 11 agents, so the away win (3 votes) is the backed selection.
    expect(consensus(votes, 3, 11, keys).marketKey).toBe('1X2:AWAY');
    expect(consensus(votes, 3, 11, keys, 'highest').marketKey).toBe('1X2:AWAY');
    // 10.11: custom tickets take the backed price closest to what each leg needs, not the biggest one.
    const wide = [...votes, pos('mihai', 'DC:X2')];
    expect(consensus(wide, 3, 11, keys, 'nearest', null, 1.36).marketKey).toBe('1X2:AWAY'); // X2 lacks the whole team (rule 12.12)
    expect(consensus(wide, 3, 11, keys, 'nearest', null, 1.85).marketKey).toBe('1X2:AWAY');
    expect(consensus(wide, 3, 11, keys, 'nearest').marketKey).toBe('1X2:AWAY'); // without an aim it behaves like 'highest'
    const sandu = { name: 'Mircea Sandu', maxOdds: 1.55, minProbability: 0.6 };
    const weekly = { minOdds: 1.35, maxOdds: 2.0, minProbability: 0.5, agentCapBonus: 0.3 };
    const p = { ...pos('victor', 'DC:X2'), estimatedProbability: 0.62 };
    expect(characterViolation(p, sandu, weekly, { odds: 1.8, estimatedProbability: 0.6 })).toBeNull();
    expect(characterViolation(p, sandu, weekly, { odds: 1.9, estimatedProbability: 0.6 })).toMatch(/depășește limita 1.85/);
  });
});

describe('no Under selections', () => {
  it('every Under market (match or team total) is banned and its votes are set aside', async () => {
    const { characterViolation, isBannedMarket } = await import('@/lib/jobs/analysis');
    expect(isBannedMarket('TOTAL:UNDER:2.5')).toBe(true);
    expect(isBannedMarket('TT:HOME:UNDER:1.5')).toBe(true);
    expect(isBannedMarket('TOTAL:OVER:1.5')).toBe(false);
    expect(isBannedMarket('DC:1X')).toBe(false);
    const agent = { name: 'Cristi Chivu', maxOdds: 1.85, minProbability: 0.58 };
    const five = { minOdds: 1.15, maxOdds: 1.65, minProbability: 0.6 };
    const p = { ...pos('ioana', 'TOTAL:UNDER:3.5'), estimatedProbability: 0.8 };
    expect(characterViolation(p, agent, five, { odds: 1.3, estimatedProbability: 0.8 })).toMatch(/interzise/);
  });
});

describe('new markets (settlement & implication)', () => {
  it('settles from the final score, the half-time score and corners — and waits when a fact is missing', async () => {
    const { settleMarket } = await import('@/lib/settlement');
    expect(settleMarket('BTTS:YES', 2, 1)).toBe('WON');
    expect(settleMarket('BTTS:NO', 2, 1)).toBe('LOST');
    expect(settleMarket('CS:HOME:YES', 2, 0)).toBe('WON');
    expect(settleMarket('CS:AWAY:NO', 2, 0)).toBe('WON');
    expect(settleMarket('WIN2:HOME', 2, 1)).toBe('LOST');
    expect(settleMarket('HT1X2:HOME', 2, 2, { ht: [2, 1] })).toBe('WON');
    expect(settleMarket('H21X2:AWAY', 2, 2, { ht: [2, 1] })).toBe('WON');
    expect(settleMarket('WBH:HOME', 3, 1, { ht: [1, 0] })).toBe('WON');
    expect(settleMarket('HTTOT:OVER:1.5', 2, 2, { ht: [2, 1] })).toBe('WON');
    expect(settleMarket('CORN:OVER:9.5', 1, 0, { corners: [6, 5] })).toBe('WON');
    expect(settleMarket('TCORN:AWAY:OVER:4.5', 1, 0, { corners: [6, 4] })).toBe('LOST');
    expect(settleMarket('HT1X2:HOME', 2, 2)).toBeNull();
    expect(settleMarket('CORN:OVER:9.5', 1, 0)).toBeNull();
  });
  it('score-based new markets join the logical implication (Home wins by 2+ ⇒ Home wins)', async () => {
    const { selectionImplies } = await import('@/lib/stats/engine');
    expect(selectionImplies('WIN2:HOME', '1X2:HOME')).toBe(true);
    expect(selectionImplies('CS:HOME:YES', 'BTTS:NO')).toBe(true);
    expect(selectionImplies('BTTS:YES', 'TOTAL:OVER:1.5')).toBe(true);
    expect(selectionImplies('HT1X2:HOME', '1X2:HOME')).toBe(false); // needs half-time data: never assumed
  });
});

describe('shortlist for the brain', () => {
  it('alternatives count as support; only proposed (not merely implied) selections reach the shortlist', () => {
    const keys = [{ key: 'DC:1X', odds: 1.3 }, { key: 'BTTS:YES', odds: 1.6 }, { key: 'TOTAL:OVER:1.5', odds: 1.25 }, { key: '1X2:HOME', odds: 1.9 }];
    const p = (a: string, k: string, alts: string[] = []) => ({ ...pos(a, k), alternatives: alts });
    const c = consensus([p('a', '1X2:HOME', ['BTTS:YES']), p('b', 'DC:1X', ['BTTS:YES']), p('c', 'BTTS:YES'), p('d', 'DC:1X')], 3, 11, keys);
    const sl = c.shortlist.map((x) => x.key);
    expect(sl).toContain('BTTS:YES');
    expect(sl).toContain('DC:1X');
    expect(sl).not.toContain('TOTAL:OVER:1.5'); // implied by BTTS, but nobody proposed it
  });
});
