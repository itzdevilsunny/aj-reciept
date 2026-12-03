import crypto from 'crypto';
import { cookies } from 'next/headers';
import { query } from './db';
import { initializeDatabase } from './init-db';

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'ananya';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'ananya@2026';
const AUTH_SECRET = process.env.AUTH_SECRET || 'ananya-jewellers-secret-key-2026-patna-naubatpur';

export const SESSION_COOKIE_NAME = 'aj_shop_session_v2';

// Unambiguous Crockford-like alphabet (excludes 0/O, 1/I/L for clean paper-card readability)
const BACKUP_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export interface SessionPayload {
  username: string;
  ver?: number;
  exp: number; // UNIX timestamp in ms
}

export interface AdminCredentialRecord {
  id: string;
  username: string;
  password_hash: string | null;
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
 * Hash a password with a random 16-byte salt using scrypt
 */
export function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verify a plaintext password against a stored scrypt `${salt}:${derivedHex}` hash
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
 * Normalizes a user-entered backup recovery code (strips spaces/hyphens, uppercases)
 */
export function normalizeRecoveryCode(code?: string | null): string {
  return String(code || '')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
}

/**
 * Keyed SHA-256 hash for deterministic, secure lookup in admin_recovery_codes.code_hash
 */
export function hashRecoveryCode(code: string): string {
  const normalized = normalizeRecoveryCode(code);
  return crypto.createHmac('sha256', AUTH_SECRET).update(`backup_code:${normalized}`).digest('hex');
}

/**
 * Generates N unique cryptographically random 8-character codes formatted as XXXX-XXXX
 */
export function generateBackupCodes(count = 8): string[] {
  const codes = new Set<string>();
  while (codes.size < count) {
    let raw = '';
    for (let i = 0; i < 8; i++) {
      raw += BACKUP_CODE_ALPHABET[crypto.randomInt(0, BACKUP_CODE_ALPHABET.length)];
    }
    codes.add(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return Array.from(codes);
}

/**
 * Fetch primary admin credentials row (initializeDatabase seeds from ADMIN_USERNAME/ADMIN_PASSWORD on first boot)
 */
export async function getAdminCredentialRecord(): Promise<AdminCredentialRecord | null> {
  await initializeDatabase();
  const res = await query(`SELECT * FROM admin_credentials WHERE id = $1 LIMIT 1`, ['primary']);
  return (res.rows[0] as AdminCredentialRecord) || null;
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
  // Allow 'ananya' if DB/env still holds default legacy 'admin'
  if (
    safeStringEquals(configured.toLowerCase(), 'admin') &&
    safeStringEquals(clean, 'ananya')
  ) {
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
 * Database-backed credential verification (checks DB password hash persisted in PostgreSQL, else env fallback)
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
 * Constant-time check against optional emergency env ADMIN_RECOVERY_KEY
 */
export function matchesEnvRecoveryKey(inputCode?: string | null): boolean {
  const envKey = process.env.ADMIN_RECOVERY_KEY?.trim();
  const trimmedInput = (inputCode || '').trim();
  if (!envKey || !trimmedInput) return false;
  return safeStringEquals(trimmedInput, envKey);
}

/**
 * Creates a signed HMAC-SHA256 session token
 */
export function createSessionToken(
  username: string,
  options: { ttlMs?: number; authVersion?: number } = {}
): string {
  const { ttlMs = 4 * 60 * 60 * 1000, authVersion = 1 } = options;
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
 * Updates primary admin_credentials password hash & bumps auth_version
 */
export async function upsertPrimaryAdminCredentials(fields: {
  username?: string;
  passwordHash?: string | null;
  bumpAuthVersion?: boolean;
}): Promise<AdminCredentialRecord> {
  const existing = await getAdminCredentialRecord();
  const nowIso = new Date().toISOString();
  const nextUsername = fields.username?.trim() || existing?.username || ADMIN_USERNAME;
  const nextPasswordHash =
    fields.passwordHash !== undefined ? fields.passwordHash : existing?.password_hash || null;
  const nextVersion = Number(existing?.auth_version || 1) + (fields.bumpAuthVersion ? 1 : 0);

  if (existing) {
    await query(
      `UPDATE admin_credentials
       SET username = $1,
           password_hash = $2,
           auth_version = $3,
           updated_at = $4
       WHERE id = $5`,
      [nextUsername, nextPasswordHash, nextVersion, nowIso, 'primary']
    );
  } else {
    await query(
      `INSERT INTO admin_credentials (id, username, password_hash, auth_version, updated_at)
       VALUES ($1, $2, $3, $4, $5)`,
      ['primary', nextUsername, nextPasswordHash, nextVersion, nowIso]
    );
  }

  return {
    id: 'primary',
    username: nextUsername,
    password_hash: nextPasswordHash,
    auth_version: nextVersion,
    updated_at: nowIso,
  };
}
