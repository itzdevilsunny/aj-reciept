import { NextResponse } from 'next/server';
import {
  createSessionToken,
  getAdminCredentialRecord,
  getAdminSession,
  getEffectiveRecoveryEmail,
  hashSecret,
  maskEmail,
  SESSION_COOKIE_NAME,
  upsertPrimaryAdminCredentials,
  verifyAdminCredentialsAsync,
} from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const record = await getAdminCredentialRecord();
  const recoveryEmail = getEffectiveRecoveryEmail(record);
  const resendKey = process.env.RESEND_API_KEY?.trim();

  return NextResponse.json({
    username: record?.username || process.env.ADMIN_USERNAME || 'ananya',
    hasCustomPassword: Boolean(record?.password_hash),
    hasRecoveryPin: Boolean(record?.recovery_pin_hash),
    recoveryEmail: record?.recovery_email || '',
    maskedRecoveryEmail: recoveryEmail ? maskEmail(recoveryEmail) : '',
    hasEnvRecoveryKey: Boolean(process.env.ADMIN_RECOVERY_KEY?.trim()),
    hasResendConfigured: Boolean(resendKey && !resendKey.includes('xxxx')),
  });
}

export async function PUT(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { action } = body;

    if (action === 'change_password') {
      const currentPassword = String(body.currentPassword || '');
      const newPassword = String(body.newPassword || '').trim();

      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: 'नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए (Min 6 chars).' },
          { status: 400 }
        );
      }

      const check = await verifyAdminCredentialsAsync(session.username, currentPassword);
      if (!check.valid) {
        return NextResponse.json(
          { error: 'वर्तमान पासवर्ड गलत है (Current password is incorrect).' },
          { status: 401 }
        );
      }

      const updated = await upsertPrimaryAdminCredentials({
        passwordHash: hashSecret(newPassword),
        resetOtpHash: null,
        resetOtpExpires: null,
        bumpAuthVersion: true,
      });

      const refreshedToken = createSessionToken(updated.username, {
        authVersion: updated.auth_version,
      });
      const res = NextResponse.json({
        success: true,
        message: 'लॉगिन पासवर्ड सफलतापूर्वक बदला गया! अन्य डिवाइस स्वतः लॉगआउट हो गए हैं।',
      });
      res.cookies.set({
        name: SESSION_COOKIE_NAME,
        value: refreshedToken,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
      });
      return res;
    }

    if (action === 'update_recovery') {
      const recoveryEmail = String(body.recoveryEmail || '').trim();
      const recoveryPin = String(body.recoveryPin || '').trim();

      if (recoveryEmail && !recoveryEmail.includes('@')) {
        return NextResponse.json(
          { error: 'कृपया मान्य रिकवरी ईमेल दर्ज करें (Valid email required).' },
          { status: 400 }
        );
      }
      if (recoveryPin && recoveryPin.length < 4) {
        return NextResponse.json(
          { error: 'रिकवरी PIN कम से कम 4 अक्षर/अंक का होना चाहिए (Min 4 chars).' },
          { status: 400 }
        );
      }

      await upsertPrimaryAdminCredentials({
        recoveryEmail: recoveryEmail || null,
        ...(recoveryPin ? { recoveryPinHash: hashSecret(recoveryPin) } : {}),
      });

      return NextResponse.json({
        success: true,
        message: 'पासवर्ड रिकवरी सेटिंग्स सुरक्षित सहेजी गईं!',
      });
    }

    if (action === 'restore_default') {
      const currentPassword = String(body.currentPassword || '');
      const check = await verifyAdminCredentialsAsync(session.username, currentPassword);
      if (!check.valid) {
        return NextResponse.json(
          { error: 'वर्तमान पासवर्ड गलत है (Current password is incorrect).' },
          { status: 401 }
        );
      }

      const updated = await upsertPrimaryAdminCredentials({
        clearPasswordHash: true,
        resetOtpHash: null,
        resetOtpExpires: null,
        bumpAuthVersion: true,
      });

      const refreshedToken = createSessionToken(updated.username, {
        authVersion: updated.auth_version,
      });
      const res = NextResponse.json({
        success: true,
        message: 'पासवर्ड डिफ़ॉल्ट एनवायरनमेंट सेटिंग पर रिस्टोर हो गया!',
      });
      res.cookies.set({
        name: SESSION_COOKIE_NAME,
        value: refreshedToken,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
      });
      return res;
    }

    return NextResponse.json({ error: 'Invalid security action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'सुरक्षा सेटिंग अपडेट विफल' },
      { status: 500 }
    );
  }
}
