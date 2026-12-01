import crypto from 'crypto';
import { cookies } from 'next/headers';
import { query } from './db';
import { initializeDatabase } from './init-db';

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'ananya';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'ananya@2026';
const AUTH_SECRET = process.env.AUTH_SECRET || 'ananya-jewellers-secret-key-2026-patna-naubatpur';

export const SESSION_COOKIE_NAME = 'aj_shop_session_v2';

export interface SessionPayload {
  username: string;
  ver?: number;
  exp: number; // UNIX timestamp in ms
}

export interface AdminCredentialRecord {
  id: string;
  username: string;
  password_hash: string | null;
  recovery_email: string | null;
  recovery_pin_hash: string | null;
  reset_otp_hash: string | null;
  reset_otp_expires: string | null;
  auth_version: number;
  updated_at: string | null;
}

/**
 * Constant-time SHA-256 string equality helper
 */
export function safeStringEquals(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Hash a secret (password or recovery PIN) with random 16-byte salt using scrypt
 */
export function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verify a plaintext secret against a stored scrypt `${salt}:${derivedHex}` hash
 */
export function verifyHashedSecret(plain: string, storedHash?: string | null): boolean {
  if (!plain || !storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(plain, salt, keyBuf.length);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

/**
 * Hash a short-lived numeric OTP with HMAC-SHA256
 */
export function hashOtp(otp: string): string {
  return crypto.createHmac('sha256', AUTH_SECRET).update(`otp:${otp.trim()}`).digest('hex');
}

export function verifyOtpHash(otp: string, storedHash?: string | null): boolean {
  if (!otp || !storedHash) return false;
  return safeStringEquals(hashOtp(otp), storedHash);
}

export function maskEmail(email?: string | null): string {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  const visible = local.length <= 2 ? local[0] || '*' : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

/**
 * Fetch primary admin credentials row (auto-initializes table safely)
 */
export async function getAdminCredentialRecord(): Promise<AdminCredentialRecord | null> {
  await initializeDatabase();
  const res = await query(`SELECT * FROM admin_credentials WHERE id = $1 LIMIT 1`, ['primary']);
  return (res.rows[0] as AdminCredentialRecord) || null;
}

export function getEffectiveRecoveryEmail(record?: AdminCredentialRecord | null): string {
  return (
    record?.recovery_email?.trim() ||
    process.env.ADMIN_RECOVERY_EMAIL?.trim() ||
    process.env.OWNER_EMAIL?.trim() ||
    ''
  );
}

/**
 * Checks if inputUsername matches configured admin ID ('ananya' or ADMIN_USERNAME env / DB record)
 */
export function isAdminUsernameMatch(
  inputUsername?: string,
  record?: AdminCredentialRecord | null
): { matched: boolean; resolvedUsername: string } {
  const clean = (inputUsername || '').trim().toLowerCase();
  const configured = (record?.username || process.env.ADMIN_USERNAME || 'ananya').trim();
  if (!clean) return { matched: false, resolvedUsername: configured };

  if (safeStringEquals(clean, configured.toLowerCase())) {
    return { matched: true, resolvedUsername: configured };
  }
  // Allow 'ananya' cleanly even if remote deployment env still holds legacy ADMIN_USERNAME="admin"
  if (!record?.username && safeStringEquals(clean, 'ananya')) {
    return { matched: true, resolvedUsername: 'ananya' };
  }
  return { matched: false, resolvedUsername: configured };
}

/**
 * Synchronous env-only fallback credential check
 */
export function verifyAdminCredentials(username?: string, password?: string): boolean {
  if (!username || !password) return false;
  const { matched } = isAdminUsernameMatch(username, null);
  const pMatches = safeStringEquals(password.trim(), ADMIN_PASSWORD);
  return matched && pMatches;
}

/**
 * Database-backed credential verification (checks custom DB password hash first, else env fallback)
 */
export async function verifyAdminCredentialsAsync(
  username?: string,
  password?: string
): Promise<{ valid: boolean; authVersion: number; username: string }> {
  if (!username || !password) {
    return { valid: false, authVersion: 1, username: '' };
  }

  let record: AdminCredentialRecord | null = null;
  try {
    record = await getAdminCredentialRecord();
  } catch (err) {
    console.warn('Could not read admin_credentials table, using env fallback:', err);
  }

  const { matched, resolvedUsername } = isAdminUsernameMatch(username, record);
  const authVersion = Number(record?.auth_version || 1);

  if (!matched) {
    return { valid: false, authVersion, username: resolvedUsername };
  }

  const trimmedPass = password.trim();
  const valid = record?.password_hash
    ? verifyHashedSecret(trimmedPass, record.password_hash)
    : safeStringEquals(trimmedPass, ADMIN_PASSWORD);

  return { valid, authVersion, username: resolvedUsername };
}

/**
 * Verifies user-supplied Recovery PIN (stored hashed in DB) or ADMIN_RECOVERY_KEY env secret
 */
export function verifyRecoverySecret(
  inputSecret?: string | null,
  record?: AdminCredentialRecord | null
): boolean {
  const cleaned = (inputSecret || '').trim();
  if (!cleaned) return false;

  if (record?.recovery_pin_hash && verifyHashedSecret(cleaned, record.recovery_pin_hash)) {
    return true;
  }
  const envKey = process.env.ADMIN_RECOVERY_KEY?.trim();
  if (envKey && safeStringEquals(cleaned, envKey)) {
    return true;
  }
  return false;
}

/**
 * Creates a signed HMAC-SHA256 session token
 */
export function createSessionToken(
  username: string,
  options: { ttlMs?: number; authVersion?: number } = {}
): string {
  const { ttlMs = 12 * 60 * 60 * 1000, authVersion = 1 } = options;
  const payload: SessionPayload = {
    username,
    ver: authVersion,
    exp: Date.now() + ttlMs,
  };
  const jsonPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(jsonPayload)
    .digest('base64url');
  return `${jsonPayload}.${signature}`;
}

/**
 * Verifies the HMAC-SHA256 signature and expiration of a session token
 */
export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [jsonPayload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(jsonPayload)
    .digest('base64url');

  if (!safeStringEquals(signature, expectedSig)) {
    return null;
  }

  try {
    const payload: SessionPayload = JSON.parse(
      Buffer.from(jsonPayload, 'base64url').toString('utf-8')
    );
    if (!payload.exp || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/**
 * Server-side helper to read and verify admin session from cookies (including auth_version check)
 */
export async function getAdminSession(): Promise<SessionPayload | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  try {
    const record = await getAdminCredentialRecord();
    const currentVer = Number(record?.auth_version || 1);
    if ((payload.ver ?? 1) !== currentVer) {
      return null;
    }
  } catch {
    // Allow signature check if DB unavailable during static analysis
  }

  return payload;
}

/**
 * Upserts admin_credentials row for id = 'primary'
 */
export async function upsertPrimaryAdminCredentials(fields: {
  username?: string;
  passwordHash?: string | null;
  clearPasswordHash?: boolean;
  recoveryEmail?: string | null;
  recoveryPinHash?: string | null;
  resetOtpHash?: string | null;
  resetOtpExpires?: string | null;
  bumpAuthVersion?: boolean;
}): Promise<AdminCredentialRecord> {
  const existing = await getAdminCredentialRecord();
  const nowIso = new Date().toISOString();
  const nextUsername = fields.username?.trim() || existing?.username || ADMIN_USERNAME;
  const nextPasswordHash = fields.clearPasswordHash
    ? null
    : fields.passwordHash !== undefined
    ? fields.passwordHash
    : existing?.password_hash || null;
  const nextRecoveryEmail =
    fields.recoveryEmail !== undefined ? fields.recoveryEmail : existing?.recovery_email || null;
  const nextRecoveryPinHash =
    fields.recoveryPinHash !== undefined
      ? fields.recoveryPinHash
      : existing?.recovery_pin_hash || null;
  const nextOtpHash =
    fields.resetOtpHash !== undefined ? fields.resetOtpHash : existing?.reset_otp_hash || null;
  const nextOtpExpires =
    fields.resetOtpExpires !== undefined
      ? fields.resetOtpExpires
      : existing?.reset_otp_expires || null;
  const nextVersion =
    (Number(existing?.auth_version || 1)) + (fields.bumpAuthVersion ? 1 : 0);

  if (existing) {
    await query(
      `UPDATE admin_credentials
       SET username = $1,
           password_hash = $2,
           recovery_email = $3,
           recovery_pin_hash = $4,
           reset_otp_hash = $5,
           reset_otp_expires = $6,
           auth_version = $7,
           updated_at = $8
       WHERE id = $9`,
      [
        nextUsername,
        nextPasswordHash,
        nextRecoveryEmail,
        nextRecoveryPinHash,
        nextOtpHash,
        nextOtpExpires,
        nextVersion,
        nowIso,
        'primary',
      ]
    );
  } else {
    await query(
      `INSERT INTO admin_credentials (
        id, username, password_hash, recovery_email, recovery_pin_hash,
        reset_otp_hash, reset_otp_expires, auth_version, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        'primary',
        nextUsername,
        nextPasswordHash,
        nextRecoveryEmail,
        nextRecoveryPinHash,
        nextOtpHash,
        nextOtpExpires,
        nextVersion,
        nowIso,
      ]
    );
  }

  return {
    id: 'primary',
    username: nextUsername,
    password_hash: nextPasswordHash,
    recovery_email: nextRecoveryEmail,
    recovery_pin_hash: nextRecoveryPinHash,
    reset_otp_hash: nextOtpHash,
    reset_otp_expires: nextOtpExpires,
    auth_version: nextVersion,
    updated_at: nowIso,
  };
}
