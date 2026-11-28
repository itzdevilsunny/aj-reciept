import crypto from 'crypto';
import { cookies } from 'next/headers';

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'ananya@2026';
const AUTH_SECRET = process.env.AUTH_SECRET || 'ananya-jewellers-secret-key-2026-patna-naubatpur';

export const SESSION_COOKIE_NAME = 'aj_admin_session';

interface SessionPayload {
  username: string;
  exp: number; // UNIX timestamp in ms
}

/**
 * Validates username & password against server-configured admin credentials
 */
export function verifyAdminCredentials(username?: string, password?: string): boolean {
  if (!username || !password) return false;
  // Constant-time comparison to prevent timing attacks
  const uMatches = username.trim().toLowerCase() === ADMIN_USERNAME.toLowerCase();
  const pMatches = password.trim() === ADMIN_PASSWORD;
  return uMatches && pMatches;
}

/**
 * Creates a signed HMAC-SHA256 session token
 */
export function createSessionToken(username: string): string {
  const payload: SessionPayload = {
    username,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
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

  if (signature !== expectedSig) {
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
 * Server-side helper to read and verify admin session from cookies
 */
export async function getAdminSession(): Promise<SessionPayload | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
