import { NextResponse } from 'next/server';
import {
  verifyAdminCredentialsAsync,
  createSessionToken,
  SESSION_COOKIE_NAME,
} from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { username, password, rememberMe = false } = body;

    const result = await verifyAdminCredentialsAsync(username, password);
    if (!result.valid) {
      return NextResponse.json(
        { error: 'अमान्य एडमिन आईडी या पासवर्ड (Invalid Admin ID or Password)' },
        { status: 401 }
      );
    }

    const remember = Boolean(rememberMe);
    const ttlMs = remember ? 7 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
    const token = createSessionToken(result.username, {
      ttlMs,
      authVersion: result.authVersion,
    });
    const isProduction = process.env.NODE_ENV === 'production';

    const response = NextResponse.json(
      {
        success: true,
        message: 'एडमिन लॉगिन सफल (Admin Login Successful)',
        username: result.username,
        rememberMe: remember,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );

    // Session-only cookie by default (clears when browser closes) so dashboard does not auto-open days later;
    // persists 7 days only when user explicitly opts in via Remember Me.
    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      ...(remember ? { maxAge: 7 * 24 * 60 * 60 } : {}),
    });

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'लॉगिन में त्रुटि हुई (Login Error)' },
      { status: 500 }
    );
  }
}
