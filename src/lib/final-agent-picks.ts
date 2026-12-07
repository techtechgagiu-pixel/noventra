import { config } from './config';
import { dialect, timeCompare } from './db';

/** One final round per analysis, then the latest analysis of each match by each agent.
 * Select the final position BEFORE filtering bets/results, so a later NO_BET cannot revive an older win.
 * Scope is a fixed SQL fragment, never user-provided SQL.
 */
/** Sport of the picks: football and Counter-Strike (fixtures ps:…) are judged separately (owner request 30.10), so CS
 * results never move an agent's football record, coaching, calibration or vote weight. 'all' = both (ticket pages). */
export type PickSport = 'football' | 'cs' | 'all';
/** `fixtureScope` (perf 07.11): an optional, fixed SQL condition on p.fixture_id. The final pick is decided per match and agent,
 * so limiting the window to the matches a page needs (one ticket, one month) gives the same rows without ranking all
 * 55,000 predictions — that full ranking blocked the database for everyone. Never user-provided SQL. */
export function finalAgentPicksCte(mine = false, sport: PickSport = 'football', fixtureScope = '') {
  // 07.12: learning starts from config.learningSince (a validated ISO literal, never user input); it also keeps the ranking small.
  const where = [timeCompare('p.created_at', '>=', `'${config.learningSince}'`), mine ? `(${dialect('$1::uuid', '$1')} IS NULL OR j.user_id=$1)` : '', sport === 'cs' ? "p.fixture_id LIKE 'ps:%'" : sport === 'football' ? "p.fixture_id NOT LIKE 'ps:%'" : '', fixtureScope].filter(Boolean);
  return `WITH rounds_ranked AS (
    SELECT p.id,p.job_id,p.fixture_id,p.agent_id,p.round,p.created_at,
           ROW_NUMBER() OVER (PARTITION BY p.job_id,p.fixture_id,p.agent_id ORDER BY p.round DESC,p.id DESC) AS rn_round
    FROM agent_predictions p JOIN ticket_generation_jobs j ON j.id=p.job_id
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
  ), final_round AS (
    SELECT * FROM rounds_ranked WHERE rn_round=1
  ), picks_ranked AS (
    SELECT final_round.*,ROW_NUMBER() OVER (PARTITION BY fixture_id,agent_id ORDER BY created_at DESC,id DESC) AS rn_pick FROM final_round
  ), final_picks AS (
    SELECT p.* FROM picks_ranked latest JOIN agent_predictions p ON p.id=latest.id WHERE latest.rn_pick=1
  )`;
}
