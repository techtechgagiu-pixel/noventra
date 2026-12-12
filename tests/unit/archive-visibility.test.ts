import { describe, expect, it } from 'vitest';
import { archiveResult } from '@/lib/archive-visibility';
const ticket = (...outcomes: string[]) => ({ generation_status: 'COMPLETED', selections: outcomes.map((outcome) => ({ outcome })) });
describe('archive display follows saved selection results', () => {
  it('sorts pending, green, one red and more reds, including a loss before other matches finish', () => {
    expect(archiveResult(ticket('WON', 'PENDING'))).toBe('PENDING');
    expect(archiveResult(ticket('WON', 'WON', 'VOID'))).toBe('WON');
    expect(archiveResult(ticket('LOST', 'WON'))).toBe('ONE_LOSS');
    expect(archiveResult(ticket('LOST', 'PENDING'))).toBe('ONE_LOSS');
    expect(archiveResult(ticket('LOST', 'LOST', 'PENDING'))).toBe('LOST');
  });
  it('reclassifies as results arrive without trusting an outdated ticket-level status', () => {
    const t = { ...ticket('PENDING', 'PENDING'), outcome_status: 'PENDING' };
    expect(archiveResult(t)).toBe('PENDING');
    t.selections[0].outcome = 'LOST'; expect(archiveResult(t)).toBe('ONE_LOSS');
    t.selections[1].outcome = 'LOST'; expect(archiveResult(t)).toBe('LOST');
  });
  it('uses accepted picks from incomplete tickets, lists every ticket and never labels void/empty/unknown as green', () => {
    expect(archiveResult({ generation_status: 'INCOMPLETE', selections: [], partialSelections: ticket('WON', 'PENDING').selections })).toBe('PENDING');
    expect(archiveResult({ generation_status: 'INCOMPLETE', selections: [], partialSelections: ticket('WON', 'LOST', 'LOST').selections })).toBe('LOST');
    expect(archiveResult(ticket('VOID', 'VOID'))).toBe('VOID');
    expect(archiveResult(ticket())).toBe('NO_BET');
    expect(archiveResult(ticket('UNKNOWN'))).toBe('VOID');
    expect(archiveResult({ ...ticket('PENDING'), generation_status: 'NO_BET' })).toBe('NO_BET');
  });
});
