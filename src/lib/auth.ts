import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { config, isProduction } from './config';
import { one, query, SQL_NOW, timeCompare } from './db';
import { OWNER_CUSTOM_LIMIT } from './slots';

export const SESSION_COOKIE = 'bm_sid';
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export type User = { id: string; email: string; name: string | null; picture: string | null; role: 'user' | 'admin'; soundEnabled: boolean; soundVolume: number;
  /** Daily custom-ticket limit set for this account by the owner; null = the default. */
  customDailyLimit?: number | null };
export const hashAccessCode = (code: string) => sha256(code.trim().toUpperCase().replace(/[\s-]/g, ''));
export const newAccessCode = () => `P11-${randomBytes(16).toString('hex').toUpperCase().match(/.{8}/g)!.join('-')}`;
export const cookieBase = { httpOnly: true, sameSite: 'lax' as const, secure: isProduction || config.appBaseUrl.startsWith('https://'), path: '/' };
export const authConfigured = () => /^[a-f0-9]{64}$/i.test(config.ownerAccessCodeHash);

/** Only a verified owner code opens a session. */
export async function createSession(userId: string, userAgent?: string, ownerCodeHash = config.ownerAccessCodeHash) {
  if (!ownerCodeHash) throw new Error('Codul de acces este necesar.');
  const raw = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + 14 * 86400_000);
  await query(`INSERT INTO sessions (id,user_id,expires_at,user_agent,owner_code_hash) VALUES ($1,$2,$3,$4,$5)`,
    [sha256(raw), userId, expiresAt, userAgent?.slice(0, 200) ?? null, ownerCodeHash]);
  return { token: raw, maxAge: Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000)) };
}

/** Expiration and owner-code rotation take effect on every request. */
export async function userFromToken(raw: string | undefined): Promise<User | null> {
  const verified = await verifiedUser(raw);
  return verified ?? (config.openAccess ? await openVisitor() : null);
}

async function verifiedUser(raw: string | undefined): Promise<User | null> {
  if (!raw || raw.length > 100 || !authConfigured()) return null;
  const r = await one<{ id: string; email: string; name: string | null; picture: string | null; sound_enabled: boolean; sound_volume: number; custom_daily_limit: number | null }>(
    `SELECT u.id,u.email,u.name,u.picture,u.custom_daily_limit,u.sound_enabled,u.sound_volume
     FROM sessions s JOIN users u ON u.id=s.user_id
     WHERE s.id=$1 AND ${timeCompare('s.expires_at','>',SQL_NOW())} AND s.owner_code_hash=$2`,
    [sha256(raw), config.ownerAccessCodeHash]);
  return r ? { id: r.id, email: r.email, name: r.name, picture: r.picture, role: 'admin', soundEnabled: r.sound_enabled, soundVolume: r.sound_volume, customDailyLimit: r.custom_daily_limit ?? null } : null;
}

/**
 * OPEN_ACCESS=1: whoever opens the site is the owner's account, but only as an ordinary user. The role is 'user' and the email is not in
 * TICKET_REMOVE_EMAILS, so the Stake import, the import key and the admin pages (role admin / canSeeAccounts) keep asking for the code.
 * The daily ticket limit is the owner's, since the owner is the one using the site this way.
 */
const OPEN_VISITOR_EMAIL = 'vizitator@primul11.local';
async function openVisitor(): Promise<User | null> {
  const owner = await ownerUser();
  const r = await one<{ sound_enabled: boolean; sound_volume: number }>('SELECT sound_enabled,sound_volume FROM users WHERE id=$1', [owner.id]);
  return { id: owner.id, email: OPEN_VISITOR_EMAIL, name: 'Vizitator', picture: null, role: 'user', soundEnabled: r?.sound_enabled ?? false, soundVolume: r?.sound_volume ?? 0.5, customDailyLimit: OWNER_CUSTOM_LIMIT };
}

/** Reuses the existing owner's identity and archive, only after verifying the permanent code. */
async function ownerUser() {
  // 07.12: the open site and the code login must be the same account. The account of the latest code login wins (that is where
  // the tickets are); the e-mail settings decide only before any code login (with two admin e-mails the first one hid every ticket).
  const used = await one<{ id: string }>('SELECT user_id AS id FROM sessions WHERE owner_code_hash IS NOT NULL ORDER BY created_at DESC LIMIT 1');
  if (used) return used;
  const email = (process.env.OWNER_EMAIL || config.adminEmails[0] || 'owner@primul11.local').toLowerCase();
  const row = await one<{ id: string }>('SELECT id FROM users WHERE lower(email)=$1 ORDER BY created_at LIMIT 1', [email]);
  if (row) return row;
  return (await one<{ id: string }>(`INSERT INTO users(google_sub,email,name,role) VALUES ('owner:primary',$1,'Administrator','admin')
    ON CONFLICT(google_sub) DO UPDATE SET role='admin' RETURNING id`, [email]))!;
}

export async function loginWithCode(code: string, userAgent?: string) {
  if (code.length < 20 || code.length > 100 || !authConfigured()) return null;
  const hash = hashAccessCode(code);
  if (!timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(config.ownerAccessCodeHash, 'hex'))) return null;
  const owner = await ownerUser();
  return createSession(owner.id, userAgent);
}

export const loginDestination = (intent: unknown) => intent === 'custom' ? '/?tab=custom' : '/';

export async function currentUser(): Promise<User | null> {
  return userFromToken((await cookies()).get(SESSION_COOKIE)?.value);
}
export async function destroySession(raw: string | undefined) {
  if (raw) await query('DELETE FROM sessions WHERE id=$1', [sha256(raw)]);
}
