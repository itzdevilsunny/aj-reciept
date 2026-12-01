import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const SESSION_COOKIE_NAME = 'aj_shop_session_v2';
const AUTH_SECRET = process.env.AUTH_SECRET || 'ananya-jewellers-secret-key-2026-patna-naubatpur';

// Web Crypto API verification compatible with Next.js Edge Runtime
async function isValidSession(token?: string): Promise<boolean> {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [data, signature] = parts;
  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(AUTH_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    // Decode base64url signature to binary
    const base64 = signature.replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 ? '='.repeat(4 - (base64.length % 4)) : '';
    const rawSig = atob(base64 + pad);
    const sigBytes = new Uint8Array(rawSig.length);
    for (let i = 0; i < rawSig.length; i++) {
      sigBytes[i] = rawSig.charCodeAt(i);
    }

    const verified = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      enc.encode(data)
    );

    if (!verified) return false;

    // Decode payload
    const payloadBase64 = data.replace(/-/g, '+').replace(/_/g, '/');
    const payloadPad = payloadBase64.length % 4 ? '='.repeat(4 - (payloadBase64.length % 4)) : '';
    const payloadJson = decodeURIComponent(escape(atob(payloadBase64 + payloadPad)));
    const payload = JSON.parse(payloadJson);

    if (!payload.exp || Date.now() > payload.exp) {
      return false;
    }

    return true;
  } catch (e) {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Static and internal Next.js assets
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/static') ||
    pathname === '/favicon.ico' ||
    pathname.endsWith('.png') ||
    pathname.endsWith('.jpg') ||
    pathname.endsWith('.svg') ||
    pathname.endsWith('.ico')
  ) {
    return NextResponse.next();
  }

  // 2. Public Auth APIs (login, logout, session check, password recovery)
  if (
    pathname === '/api/auth/login' ||
    pathname === '/api/auth/logout' ||
    pathname === '/api/auth/me' ||
    pathname === '/api/auth/forgot-password' ||
    pathname === '/api/auth/reset-password'
  ) {
    return NextResponse.next();
  }

  // 3. Public Customer Receipt Route & Public Receipt API
  // STRICT CUSTOMER ISOLATION: /r/[token] is completely public and isolated
  if (pathname.startsWith('/r/') || pathname.startsWith('/api/public')) {
    return NextResponse.next();
  }

  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const authenticated = await isValidSession(sessionToken);

  // 4. Login page handling
  if (pathname === '/login') {
    if (authenticated) {
      // Already logged in, redirect to home
      const redir = NextResponse.redirect(new URL('/', request.url));
      redir.headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
      return redir;
    }
    const res = NextResponse.next();
    res.headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
    return res;
  }

  // 5. Protected Admin Routes & APIs
  if (!authenticated) {
    // If it's an API route, return 401 Unauthorized
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Unauthorized. Admin login required.' },
        { status: 401 }
      );
    }

    // For web pages, redirect to /login with redirect callback (never cache redirect)
    const loginUrl = new URL('/login', request.url);
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', pathname);
    }
    const redir = NextResponse.redirect(loginUrl);
    redir.headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
    return redir;
  }

  const res = NextResponse.next();
  res.headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  return res;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
