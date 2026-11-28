import { NextResponse } from 'next/server';
import { verifyAdminCredentials, createSessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { username, password } = body;

    if (!verifyAdminCredentials(username, password)) {
      return NextResponse.json(
        { error: 'अमान्य एडमिन आईडी या पासवर्ड (Invalid Admin ID or Password)' },
        { status: 401 }
      );
    }

    const token = createSessionToken(username.trim());
    const isProduction = process.env.NODE_ENV === 'production';

    const response = NextResponse.json({
      success: true,
      message: 'एडमिन लॉगिन सफल (Admin Login Successful)',
      username: username.trim(),
    });

    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
    });

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'लॉगिन में त्रुटि हुई (Login Error)' },
      { status: 500 }
    );
  }
}
