import type { HistoricalMatch } from '../sports/types';
import type { NewsItem } from '../news/google-news';

/**
 * Pre-match research brief (posted by Hanțu in the chat for every selection and given to every agent).
 * Built only from real data: ESPN head-to-head + lineups, the teams' completed matches, the league table and
 * dated headlines. Nothing is inferred: a missing piece is reported as missing.
 */
export type BriefMatch = { date: string; text: string; result?: 'W' | 'D' | 'L' };
export type BriefFlag = { team: string; kind: 'absențe' | 'financiar' | 'formă'; title: string; source: string | null; date: string; link?: string };
export type MatchBrief = {
  /** Counter-Strike brief: recent matches instead of home/away form, Valve standings, rosters as lineups. */
  sport?: 'cs2';
  home: string; away: string;
  h2h: BriefMatch[];
  homeAtHome: BriefMatch[];
  awayAway: BriefMatch[];
  standings: { home: { rank: number | null; points: number | null; played: number | null } | null; away: { rank: number | null; points: number | null; played: number | null } | null };
  lineups: { home: string[] | null; away: string[] | null; formationHome?: string | null; formationAway?: string | null };
  flags: BriefFlag[];
  /** Days since each team's last known match and matches in the last 14 days (06.11); null when the history has nothing before kickoff. */
  rest?: { home: RestInfo | null; away: RestInfo | null };
  /** What the table says is at stake for each side (06.11); only where the source gives the whole table. */
  stakes?: { home: string | null; away: string | null };
  /** How Stake's main prices moved across the stored captures (06.11); null when there is a single capture or none. */
  movement?: string | null;
  /** 07.12: numeric form over the last 5 matches: overall and at home for the home side, overall and away for the visitors. */
  form?: { homeOverall: FormStats | null; homeAtHome: FormStats | null; awayOverall: FormStats | null; awayAway: FormStats | null; homeOverallList: BriefMatch[]; awayOverallList: BriefMatch[] };
  missing: string[];
};
/** Counts over a team's last matches (only completed matches before kickoff). */
export type FormStats = { n: number; w: number; d: number; l: number; gf: number; ga: number; btts: number; over25: number; cleanSheets: number; failedToScore: number };
export type RestInfo = { days: number; last14: number };

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

/** Last 5 head-to-head meetings before kickoff, from the ESPN summary's season series. */
export function h2hFromSummary(summary: Obj, kickoff: string): BriefMatch[] {
  const series = arr(summary.seasonseries).map(obj).find((s) => s.type === 'head-to-head') ?? arr(summary.seasonseries).map(obj)[0];
  const out: BriefMatch[] = [];
  for (const e of arr(series?.events).map(obj)) {
    const date = str(e.date);
    if (!date || Date.parse(date) >= Date.parse(kickoff) || obj(e.statusType).completed === false) continue;
    const cs = arr(e.competitors).map(obj);
    const h = cs.find((c) => c.homeAway === 'home'), a = cs.find((c) => c.homeAway === 'away');
    if (!h || !a || str(h.score) === '' || str(a.score) === '') continue;
    out.push({ date, text: `${str(obj(h.team).displayName)} ${str(h.score)}-${str(a.score)} ${str(obj(a.team).displayName)}` });
  }
  return out.sort((x, y) => Date.parse(y.date) - Date.parse(x.date)).slice(0, 5);
}

/** Announced starting XI (ESPN publishes it about an hour before kickoff); null while unannounced. */
export function lineupsFromSummary(summary: Obj): MatchBrief['lineups'] {
  const side = (ha: string) => {
    const t = arr(summary.rosters).map(obj).find((r) => r.homeAway === ha);
    const starters = arr(t?.roster).map(obj).filter((p) => p.starter === true).map((p) => str(obj(p.athlete).displayName)).filter(Boolean);
    return { names: starters.length >= 7 ? starters : null, formation: str(t?.formation) || null };
  };
  const h = side('home'), a = side('away');
  return { home: h.names, away: a.names, formationHome: h.formation, formationAway: a.formation };
}

/** Pure: rest days before kickoff and congestion, from the team's completed matches already loaded (all competitions the source lists). */
export function restInfo(matches: HistoricalMatch[], kickoff: string): RestInfo | null {
  const ko = Date.parse(kickoff);
  const before = matches.map((m) => Date.parse(m.date)).filter((t) => Number.isFinite(t) && t < ko).sort((a, b) => b - a);
  if (!before.length) return null;
  return { days: Math.max(0, Math.round(((ko - before[0]) / 86_400_000) * 10) / 10), last14: before.filter((t) => ko - t <= 14 * 86_400_000).length };
}
export const restText = (r: RestInfo | null) => (r ? `${r.days} zile de la ultimul meci, ${r.last14} meciuri în ultimele 14 zile${r.days < 3.5 ? ' — ODIHNĂ SCURTĂ' : ''}${r.last14 >= 4 ? ' — PROGRAM ÎNCĂRCAT' : ''}` : 'n/d');

type TableRow = { id: string; rank: number; points: number; played: number };
/** The league table from an ESPN summary (all teams), or [] when the source has none. */
export function tableFromSummary(summary: Obj | null): TableRow[] {
  const out: TableRow[] = [];
  for (const g of arr(obj(summary?.standings).groups)) for (const e of arr(obj(obj(g).standings).entries).map(obj)) {
    const stat = (n: string) => { const v = Number(arr(e.stats).map(obj).find((x) => x.name === n)?.value); return Number.isFinite(v) ? v : null; };
    const rank = stat('rank'), points = stat('points'), played = stat('gamesPlayed');
    if (str(e.id) && rank !== null && points !== null && played !== null) out.push({ id: str(e.id), rank, points, played });
  }
  return out;
}
/** Pure: what is at stake for a team given the table. Wording stays factual (points to the leader, to the bottom three); no guess about promotion or cups. */
export function stakesText(table: TableRow[], teamId: string | undefined): string | null {
  const me = teamId ? table.find((t) => t.id === teamId) : undefined;
  if (!me || table.length < 8) return null;
  const n = table.length, leader = Math.max(...table.map((t) => t.points));
  const ranked = [...table].sort((a, b) => a.rank - b.rank);
  const safe = ranked[n - 4]; // last team outside the bottom three
  if (me.played < 6) return `început de sezon (${me.played} meciuri jucate), miza încă neclară`;
  const behind = leader - me.points;
  if (me.rank <= 3 && behind <= 4) return `în lupta pentru titlu (locul ${me.rank}, ${behind === 0 ? 'lider' : `${behind} pct sub lider`})`;
  if (me.rank > n - 3) return `în zona retrogradării (locul ${me.rank} din ${n}, ${safe.points - me.points} pct sub primul loc sigur)`;
  if (me.rank > n - 6) return `aproape de retrogradare (locul ${me.rank} din ${n}, doar ${me.points - safe.points} pct peste zona roșie)`;
  if (me.rank <= 6) return `în partea de sus (locul ${me.rank}, ${behind} pct sub lider)`;
  return `mijlocul clasamentului (locul ${me.rank} din ${n}), miză mică`;
}

const fmtMatch = (m: HistoricalMatch): BriefMatch => ({ date: m.date, result: m.result, text: `${m.result === 'W' ? 'V' : m.result === 'D' ? 'E' : 'Î'} ${m.goalsFor}-${m.goalsAgainst} vs ${m.opponent}` });

/** Pure: W/D/L, goals and goal patterns over the given matches (already sorted newest first and cut to 5). */
export function formStats(ms: HistoricalMatch[]): FormStats | null {
  if (!ms.length) return null;
  const s: FormStats = { n: ms.length, w: 0, d: 0, l: 0, gf: 0, ga: 0, btts: 0, over25: 0, cleanSheets: 0, failedToScore: 0 };
  for (const m of ms) {
    if (m.result === 'W') s.w++; else if (m.result === 'D') s.d++; else s.l++;
    s.gf += m.goalsFor; s.ga += m.goalsAgainst;
    if (m.goalsFor > 0 && m.goalsAgainst > 0) s.btts++;
    if (m.goalsFor + m.goalsAgainst > 2.5) s.over25++;
    if (m.goalsAgainst === 0) s.cleanSheets++;
    if (m.goalsFor === 0) s.failedToScore++;
  }
  return s;
}
const avg = (x: number, n: number) => (x / n).toFixed(1).replace('.', ',');
/** "5 meciuri: 3V-1E-1Î · goluri 8-4 (1,6-0,8/meci) · GG 3/5 · peste 2,5: 2/5 · fără gol primit 2/5 · fără gol marcat 1/5" */
export function formText(s: FormStats | null | undefined) {
  if (!s) return 'n/d';
  return `${s.n} meciuri: ${s.w}V-${s.d}E-${s.l}Î · goluri ${s.gf}-${s.ga} (${avg(s.gf, s.n)}-${avg(s.ga, s.n)}/meci) · GG ${s.btts}/${s.n} · peste 2,5: ${s.over25}/${s.n} · fără gol primit ${s.cleanSheets}/${s.n} · fără gol marcat ${s.failedToScore}/${s.n}`;
}

const ABSENCE = /injur|injury|ruled out|sidelined|suspend|ban\b|doubt|absent|miss(es|ing)?\b|accident|indisponibil|absen|suspendat|lipsește|lipsesc|out for/i;
const FINANCE = /financ|debt|wage|salar|unpaid|administration|insolven|points deduct|datori|restan|faliment|sponsor|takeover|transfer ban/i;
const FORM = /crisis|sacked|fired|manager|coach|antrenor|demis|criz|winless|unbeaten|streak|serie/i;

export function newsFlags(home: string, away: string, news: { home: NewsItem[]; away: NewsItem[] } | undefined): BriefFlag[] {
  if (!news) return [];
  const out: BriefFlag[] = [];
  for (const [team, items] of [[home, news.home], [away, news.away]] as const) {
    for (const n of items) {
      const kind = ABSENCE.test(n.title) ? 'absențe' : FINANCE.test(n.title) ? 'financiar' : FORM.test(n.title) ? 'formă' : null;
      if (kind) out.push({ team, kind, title: n.title, source: n.source, date: n.publishedAt, link: n.link });
    }
  }
  return out.slice(0, 8);
}

export function buildMatchBrief(input: {
  home: string; away: string; kickoff: string; summary: Obj | null;
  homeMatches: HistoricalMatch[]; awayMatches: HistoricalMatch[];
  standings: MatchBrief['standings'];
  news?: { home: NewsItem[]; away: NewsItem[] };
  homeTeamId?: string; awayTeamId?: string; movement?: string | null;
}): MatchBrief {
  const before = (m: HistoricalMatch) => Date.parse(m.date) < Date.parse(input.kickoff);
  const recent = (ms: HistoricalMatch[]) => [...ms].filter(before).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const h2h = input.summary ? h2hFromSummary(input.summary, input.kickoff) : [];
  const lineups = input.summary ? lineupsFromSummary(input.summary) : { home: null, away: null };
  const homeHome5 = recent(input.homeMatches).filter((m) => m.venue === 'home').slice(0, 5);
  const awayAway5 = recent(input.awayMatches).filter((m) => m.venue === 'away').slice(0, 5);
  const homeAll5 = recent(input.homeMatches).slice(0, 5), awayAll5 = recent(input.awayMatches).slice(0, 5);
  const homeAtHome = homeHome5.map(fmtMatch);
  const awayAway = awayAway5.map(fmtMatch);
  const form = { homeOverall: formStats(homeAll5), homeAtHome: formStats(homeHome5), awayOverall: formStats(awayAll5), awayAway: formStats(awayAway5), homeOverallList: homeAll5.map(fmtMatch), awayOverallList: awayAll5.map(fmtMatch) };
  const flags = newsFlags(input.home, input.away, input.news);
  const missing: string[] = [];
  if (!h2h.length) missing.push('Meciurile directe nu sunt disponibile la sursă.');
  if (homeAtHome.length < 5) missing.push(`${input.home}: ${homeAtHome.length} meciuri acasă găsite (țintă 5).`);
  if (awayAway.length < 5) missing.push(`${input.away}: ${awayAway.length} meciuri în deplasare găsite (țintă 5).`);
  if (!input.standings.home || !input.standings.away) missing.push('Clasamentul nu este disponibil pentru ambele echipe.');
  if (!lineups.home || !lineups.away) missing.push('Echipele de start nu sunt anunțate încă (de obicei apar cu ~1h înainte).');
  if (!flags.some((f) => f.kind === 'absențe')) missing.push('Nicio știre recentă despre accidentări sau suspendări.');
  const table = tableFromSummary(input.summary);
  const rest = { home: restInfo(input.homeMatches, input.kickoff), away: restInfo(input.awayMatches, input.kickoff) };
  const stakes = { home: stakesText(table, input.homeTeamId), away: stakesText(table, input.awayTeamId) };
  return { home: input.home, away: input.away, h2h, homeAtHome, awayAway, standings: input.standings, lineups, flags, rest, stakes, movement: input.movement ?? null, form, missing };
}

const pos = (s: MatchBrief['standings']['home']) => (s && s.rank ? `locul ${s.rank}${s.points !== null ? `, ${s.points} pct` : ''}${s.played ? ` din ${s.played} meciuri` : ''}` : 'n/d');
const posCs = (s: MatchBrief['standings']['home']) => (s && s.rank ? `#${s.rank}${s.points !== null ? ` (${s.points} pct)` : ''}` : 'neclasată');
const form = (ms: BriefMatch[]) => (ms.length ? ms.map((m) => m.text).join('; ') : 'n/d');

/** Compact text for agent prompts (the same facts the chat shows). */
export function briefForPrompt(b: MatchBrief | undefined) {
  if (!b) return undefined;
  if (b.sport === 'cs2') return {
    directeUltimele5: form(b.h2h), gazdeUltimele5: form(b.homeAtHome), oaspetiUltimele5: form(b.awayAway),
    clasamentValve: `${b.home}: ${posCs(b.standings.home)} · ${b.away}: ${posCs(b.standings.away)}`,
    rostere: b.lineups.home && b.lineups.away ? `${b.home}: ${b.lineups.home.join(', ')} | ${b.away}: ${b.lineups.away.join(', ')}` : 'n/d',
  };
  return {
    h2hUltimele5: form(b.h2h),
    gazdeleAcasaUltimele5: form(b.homeAtHome),
    oaspetiiDeplasareUltimele5: form(b.awayAway),
    formaDetaliata: b.form ? {
      [`${b.home} general (ultimele 5)`]: `${formText(b.form.homeOverall)} | ${form(b.form.homeOverallList)}`,
      [`${b.home} acasă (ultimele 5)`]: formText(b.form.homeAtHome),
      [`${b.away} general (ultimele 5)`]: `${formText(b.form.awayOverall)} | ${form(b.form.awayOverallList)}`,
      [`${b.away} în deplasare (ultimele 5)`]: formText(b.form.awayAway),
    } : undefined,
    clasament: `${b.home}: ${pos(b.standings.home)} · ${b.away}: ${pos(b.standings.away)}`,
    titulari: b.lineups.home && b.lineups.away ? `${b.home}: ${b.lineups.home.join(', ')} | ${b.away}: ${b.lineups.away.join(', ')}` : 'neanunțați',
    odihna: `${b.home}: ${restText(b.rest?.home ?? null)} · ${b.away}: ${restText(b.rest?.away ?? null)}`,
    miza: b.stakes?.home || b.stakes?.away ? `${b.home}: ${b.stakes?.home ?? 'n/d'} · ${b.away}: ${b.stakes?.away ?? 'n/d'}` : 'n/d',
    miscareaCotelor: b.movement ?? 'o singură captură, fără istoric încă',
    absenteSiProbleme: b.flags.length ? b.flags.map((f) => `${f.team} (${f.kind}): ${f.title}`) : ['nicio știre de absențe/probleme financiare'],
  };
}

/** Chat text, one section per line. */
export function briefForChat(b: MatchBrief) {
  if (b.sport === 'cs2') return [
    `🎮 Counter-Strike 2`,
    `⚔ Ultimele directe: ${form(b.h2h)}`,
    `📈 ${b.home} (ultimele 5): ${form(b.homeAtHome)}`,
    `📈 ${b.away} (ultimele 5): ${form(b.awayAway)}`,
    `🏆 Clasament Valve: ${b.home} ${posCs(b.standings.home)} · ${b.away} ${posCs(b.standings.away)}`,
    `👥 Rostere: ${b.lineups.home && b.lineups.away ? `${b.home}: ${b.lineups.home.join(', ')} · ${b.away}: ${b.lineups.away.join(', ')}` : 'n/d'}`,
  ].join('\n');
  const lines = [
    `⚔ Ultimele 5 directe: ${form(b.h2h)}`,
    `🏠 ${b.home} acasă (ultimele 5): ${form(b.homeAtHome)}`,
    `✈ ${b.away} în deplasare (ultimele 5): ${form(b.awayAway)}`,
    ...(b.form ? [
      `📋 ${b.home} general: ${formText(b.form.homeOverall)} · acasă: ${formText(b.form.homeAtHome)}`,
      `📋 ${b.away} general: ${formText(b.form.awayOverall)} · deplasare: ${formText(b.form.awayAway)}`,
    ] : []),
    `📊 Clasament: ${b.home} ${pos(b.standings.home)} · ${b.away} ${pos(b.standings.away)}`,
    `👕 Titulari: ${b.lineups.home && b.lineups.away ? `${b.home}${b.lineups.formationHome ? ` (${b.lineups.formationHome})` : ''}: ${b.lineups.home.join(', ')} · ${b.away}${b.lineups.formationAway ? ` (${b.lineups.formationAway})` : ''}: ${b.lineups.away.join(', ')}` : 'neanunțați încă'}`,
    `😴 Odihnă: ${b.home}: ${restText(b.rest?.home ?? null)} · ${b.away}: ${restText(b.rest?.away ?? null)}`,
    `🎯 Miza: ${b.stakes?.home || b.stakes?.away ? `${b.home}: ${b.stakes?.home ?? 'n/d'} · ${b.away}: ${b.stakes?.away ?? 'n/d'}` : 'n/d'}`,
    `📉 Mișcarea cotelor: ${b.movement ?? 'încă o singură captură'}`,
    `🩹 Absențe / condiție: ${b.flags.filter((f) => f.kind !== 'financiar').map((f) => `${f.team}: ${f.title}`).join(' · ') || 'nicio știre recentă'}`,
    `💰 Probleme financiare: ${b.flags.filter((f) => f.kind === 'financiar').map((f) => `${f.team}: ${f.title}`).join(' · ') || 'nimic raportat în presă'}`,
  ];
  return lines.join('\n');
}
