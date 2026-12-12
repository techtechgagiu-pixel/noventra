/** Display rules only: never delete tickets or change their canonical results/statistics. */
export type ArchiveResult = 'PENDING' | 'WON' | 'ONE_LOSS' | 'LOST' | 'NO_BET' | 'VOID';
type OutcomePick = { outcome: string };
type ArchiveTicket = { generation_status: string; selections: OutcomePick[]; partialSelections?: OutcomePick[] };

/** 12.12 (owner): every created ticket is listed; this only sorts it into a filter. Green still needs at least one WON and no loss. */
export function archiveResult(ticket: ArchiveTicket): ArchiveResult {
  if (ticket.generation_status === 'NO_BET') return 'NO_BET';
  const picks = ticket.selections.length ? ticket.selections : ticket.generation_status === 'INCOMPLETE' ? ticket.partialSelections ?? [] : [];
  if (!picks.length) return 'NO_BET';
  const lost = picks.filter((s) => s.outcome === 'LOST').length;
  if (lost > 1) return 'LOST';
  if (lost === 1) return 'ONE_LOSS';
  if (picks.some((s) => s.outcome === 'PENDING')) return 'PENDING';
  if (picks.every((s) => ['WON', 'VOID'].includes(s.outcome)) && picks.some((s) => s.outcome === 'WON')) return 'WON';
  return 'VOID'; // all void or unknown outcomes: listed, never green
}
