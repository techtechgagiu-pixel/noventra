const num = (name: string, fallback: number) => {
  const raw = process.env[name];
  const value = raw === undefined || raw === '' ? fallback : Number(raw);
  return Number.isFinite(value) ? value : fallback;
};

/** Server-side configuration. Every limit is a hard cap enforced in code. */
export const config = {
  appBaseUrl: (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  timezone: process.env.APP_TIMEZONE || 'Europe/Bucharest',
  databaseUrl: process.env.DATABASE_URL || '',
  authSecret: process.env.AUTH_SECRET || '',
  ownerAccessCodeHash: process.env.OWNER_ACCESS_CODE_HASH || '',
  /** OPEN_ACCESS=1: the site opens without a code, as an ordinary (non-admin) user. Import, import key and admin still need the code. */
  openAccess: process.env.OPEN_ACCESS === '1',
  /** 07.12 (owner: "de la 0"): statistics, coaching, calibration and the analyses list count only from this moment (ISO, UTC). Older data stays in D1. */
  learningSince: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(process.env.LEARNING_SINCE ?? '') ? process.env.LEARNING_SINCE! : '2026-12-07T00:00:00Z',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  /** Redirect registered at Google; may be the old domain, which forwards (308) to the app with the code. */
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI || '',
  adminEmails: (process.env.ADMIN_EMAILS || '').split(',').map((s:string) => s.trim().toLowerCase()).filter(Boolean),
  groqApiKey: process.env.GROQ_API_KEY || '',
  geminiApiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY || '',
  openRouterApiKey: process.env.OPENROUTER_API_KEY || '',
  /** Daily spend cap for paid OpenRouter models (USD, UTC day). Over the cap, agents fall back to their free models. */
  /** Accounts (emails, comma separated) allowed to remove tickets from Bilete create. Kept out of the code on purpose. */
  /** Credits are charged only when CREDITS_ENABLED=1 (founder accounts never pay). Stripe keys are secrets set in Cloudflare. */
  creditsEnabled: process.env.CREDITS_ENABLED === '1',
  ticketRemovers: (process.env.TICKET_REMOVE_EMAILS || '').split(',').map((x: string) => x.trim().toLowerCase()).filter(Boolean),
  openRouterDailyUsd: Number(process.env.OPENROUTER_DAILY_USD || '5'),
  oddsApiKey: process.env.ODDS_API_KEY || '',
  limits: {
    aiDailyCalls: num('AI_DAILY_CALL_LIMIT', 8000),
    aiDailyTokens: num('AI_DAILY_TOKEN_LIMIT', 23_000_000), // +15% at the owner's request (28.10)
    sportsDailyRequests: num('SPORTS_API_DAILY_LIMIT', 30000), // 28.10: 15000 was reached with 30 tickets/day (ESPN is free; this is only our safety cap)
    maxConcurrentJobs: num('MAX_CONCURRENT_ANALYSES', 3), // owner 06.11: at most 3 analyses at once
    maxQueuedJobs: num('MAX_QUEUED_ANALYSES', 100), // tickets waiting in line before new ones are refused
    maxFixturesDaily: num('MAX_FIXTURES_PER_JOB', 30),
    maxFixturesWeekly: num('MAX_FIXTURES_WEEKLY_JOB', 48),
    batchSize: num("ANALYSIS_BATCH_SIZE", 4),
    /** A fixture enters the analysis only with at least this many real, allowed (non-„sub”) priced selections. */
    minMarkets: num('MIN_MARKETS_PER_FIXTURE', 30),
    debateRounds: Math.min(2, num('DEBATE_ROUNDS', 1)),
    maxOutputTokens: num('AI_MAX_OUTPUT_TOKENS', 2200),
    consensusThreshold: num('CONSENSUS_THRESHOLD', 3),
    oddsMaxAgeMinutes: num('ODDS_MAX_AGE_MINUTES', 180),
    /** Owner decision 28.10: The Odds API prices are fetched every 3 days and used as they are for up to 4 days. */
    oddsApiMaxAgeMinutes: num('ODDS_API_MAX_AGE_MINUTES', 4 * 24 * 60),
    /** Odds from the owner's Stake export: 4 days at first (29.10), 24 hours since the laptop exports on its own (02.11). */
    importedOddsMaxAgeMinutes: num('IMPORTED_ODDS_MAX_AGE_MINUTES', 24 * 60),
    /** Owner decision 02.11: while a fresh Stake export exists, the football offer is Stake's alone (ESPN = history and
     *  results, its prices are not used). STAKE_ONLY_OFFER=0 restores the mixed offer. */
    stakeOnlyOffer: process.env.STAKE_ONLY_OFFER !== '0',
    /** Owner rule 03.11: a custom ticket is never left incomplete (built from what was validated). 0 = old behaviour. */
    customAlwaysFinish: process.env.CUSTOM_ALWAYS_FINISH !== '0',
    /** CS2 prices from OddsPapi (refreshed every 6 h; esports prices move fast): accepted up to 12 hours. */
    oddspapiMaxAgeMinutes: num('ODDSPAPI_MAX_AGE_MINUTES', 12 * 60),
    targetTolerance: num('TARGET_TOLERANCE', 0.15),
  },
  /** DEMO data is only allowed in test runs. Production never substitutes synthetic data. */
  allowDemoProviders: process.env.BETMIND_TEST_MODE === '1',
};

export const isProduction = process.env.NODE_ENV === 'production';
