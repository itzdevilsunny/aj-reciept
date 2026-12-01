import { NextResponse } from 'next/server';
import {
  getAdminCredentialRecord,
  hashSecret,
  safeStringEquals,
  upsertPrimaryAdminCredentials,
  verifyOtpHash,
  verifyRecoverySecret,
} from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      username,
      mode = 'recovery_key',
      otp,
      recoveryKey,
      newPassword,
    } = body;

    const cleanUser = String(username || '').trim();
    const cleanNewPass = String(newPassword || '').trim();
    const record = await getAdminCredentialRecord();
    const expectedUsername = (record?.username || process.env.ADMIN_USERNAME || 'admin').trim();

    if (!cleanUser || !safeStringEquals(cleanUser.toLowerCase(), expectedUsername.toLowerCase())) {
      return NextResponse.json(
        { error: 'अमान्य एडमिन आईडी (Admin username does not match).' },
        { status: 400 }
      );
    }

    if (cleanNewPass.length < 6) {
      return NextResponse.json(
        { error: 'नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए (Min 6 characters).' },
        { status: 400 }
      );
    }

    if (mode === 'email') {
      const expiresMs = record?.reset_otp_expires ? Date.parse(record.reset_otp_expires) : 0;
      if (!record?.reset_otp_hash || !expiresMs || Date.now() > expiresMs) {
        return NextResponse.json(
          { error: 'OTP समाप्त हो गया है। कृपया नया OTP प्राप्त करें (OTP expired).' },
          { status: 400 }
        );
      }
      if (!verifyOtpHash(String(otp || ''), record.reset_otp_hash)) {
        return NextResponse.json(
          { error: 'गलत OTP दर्ज किया गया है (Invalid OTP).' },
          { status: 401 }
        );
      }
    } else {
      if (!record?.recovery_pin_hash && !process.env.ADMIN_RECOVERY_KEY?.trim()) {
        return NextResponse.json(
          {
            error:
              'रिकवरी PIN / Key सेट नहीं है। कृपया पहले Settings → Admin Security में Recovery PIN सेट करें या Vercel Env में ADMIN_RECOVERY_KEY / ADMIN_PASSWORD अपडेट करें।',
          },
          { status: 400 }
        );
      }
      if (!verifyRecoverySecret(recoveryKey, record)) {
        return NextResponse.json(
          { error: 'अमान्य Recovery PIN / Master Key (Verification failed).' },
          { status: 401 }
        );
      }
    }

    await upsertPrimaryAdminCredentials({
      passwordHash: hashSecret(cleanNewPass),
      resetOtpHash: null,
      resetOtpExpires: null,
      bumpAuthVersion: true,
    });

    return NextResponse.json({
      success: true,
      message:
        'पासवर्ड सफलतापूर्वक बदल दिया गया! अब नए पासवर्ड से लॉगिन करें। (Password restored successfully)',
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'पासवर्ड रीसेट करने में त्रुटि हुई' },
      { status: 500 }
    );
  }
}
