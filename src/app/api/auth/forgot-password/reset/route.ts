import { NextResponse } from 'next/server';
import {
  getAdminCredentialRecord,
  hashRecoveryCode,
  hashSecret,
  isAdminUsernameMatch,
  matchesEnvRecoveryKey,
  normalizeRecoveryCode,
  SESSION_COOKIE_NAME,
} from '@/lib/auth';
import { transaction } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';
import {
  clearRateLimit,
  getClientIp,
  isRateLimited,
  recordFailedAttempt,
} from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rateKey = `pwd_reset:${ip}`;
  const limitStatus = isRateLimited(rateKey, MAX_ATTEMPTS);

  if (limitStatus.limited) {
    const mins = Math.max(1, Math.ceil(limitStatus.retryAfterSec / 60));
    return NextResponse.json(
      {
        error: `बहुत अधिक गलत प्रयास। कृपया ${mins} मिनट बाद पुनः प्रयास करें। (Too many failed attempts. Try again in ${mins} min.)`,
      },
      { status: 429 }
    );
  }

  try {
    await initializeDatabase();
    const body = await request.json();
    const cleanUser = String(body?.username || '').trim();
    const rawCode = String(body?.recoveryCode || body?.recoveryKey || '').trim();
    const cleanNewPass = String(body?.newPassword || '').trim();
    const cleanConfirmPass =
      body?.confirmPassword !== undefined ? String(body.confirmPassword).trim() : cleanNewPass;

    if (cleanNewPass.length < 8) {
      return NextResponse.json(
        { error: 'नया पासवर्ड कम से कम 8 अक्षरों का होना चाहिए (Min 8 characters required).' },
        { status: 400 }
      );
    }

    if (cleanNewPass !== cleanConfirmPass) {
      return NextResponse.json(
        { error: 'दोनों पासवर्ड मेल नहीं खा रहे (Passwords do not match).' },
        { status: 400 }
      );
    }

    const record = await getAdminCredentialRecord();
    const { matched, resolvedUsername } = isAdminUsernameMatch(cleanUser, record);

    if (!matched) {
      const fail = recordFailedAttempt(rateKey, MAX_ATTEMPTS, WINDOW_MS);
      return NextResponse.json(
        {
          error: `अमान्य एडमिन आईडी (Invalid Admin ID). ${fail.remaining} प्रयास शेष।`,
        },
        { status: 401 }
      );
    }

    const normalizedCode = normalizeRecoveryCode(rawCode);
    const isEnvMaster = matchesEnvRecoveryKey(rawCode);
    const candidateHash = normalizedCode.length === 8 ? hashRecoveryCode(normalizedCode) : null;

    if (!isEnvMaster && !candidateHash) {
      const fail = recordFailedAttempt(rateKey, MAX_ATTEMPTS, WINDOW_MS);
      return NextResponse.json(
        {
          error: `कृपया मान्य 8-अक्षर का बैकअप रिकवरी कोड (XXXX-XXXX) दर्ज करें। ${fail.remaining} प्रयास शेष।`,
        },
        { status: 401 }
      );
    }

    const nowIso = new Date().toISOString();
    const newPassHash = hashSecret(cleanNewPass);

    const txResult = await transaction(async (tx) => {
      if (!isEnvMaster) {
        const codeRes = await tx.query(
          `SELECT id FROM admin_recovery_codes WHERE code_hash = $1 AND used_at IS NULL LIMIT 1`,
          [candidateHash]
        );
        if (codeRes.rows.length === 0) {
          return { valid: false, remainingCodes: 0 };
        }

        const matchedId = codeRes.rows[0].id;
        const markRes = await tx.query(
          `UPDATE admin_recovery_codes SET used_at = $1 WHERE id = $2 AND used_at IS NULL`,
          [nowIso, matchedId]
        );
        if (markRes.rowCount === 0) {
          return { valid: false, remainingCodes: 0 };
        }
      }

      // Persist hashed password & bump auth_version inside same transaction
      const credRes = await tx.query(`SELECT id FROM admin_credentials WHERE id = $1 LIMIT 1`, [
        'primary',
      ]);
      if (credRes.rows.length > 0) {
        await tx.query(
          `UPDATE admin_credentials
           SET username = $1,
               password_hash = $2,
               auth_version = COALESCE(auth_version, 1) + 1,
               updated_at = $3
           WHERE id = $4`,
          [resolvedUsername, newPassHash, nowIso, 'primary']
        );
      } else {
        await tx.query(
          `INSERT INTO admin_credentials (id, username, password_hash, auth_version, updated_at)
           VALUES ($1, $2, $3, 2, $4)`,
          ['primary', resolvedUsername, newPassHash, nowIso]
        );
      }

      const remRes = await tx.query(
        `SELECT COALESCE(SUM(CASE WHEN used_at IS NULL THEN 1 ELSE 0 END), 0) AS remaining FROM admin_recovery_codes`
      );
      const remainingCodes = Number(remRes.rows[0]?.remaining || 0);
      return { valid: true, remainingCodes };
    });

    if (!txResult.valid) {
      const fail = recordFailedAttempt(rateKey, MAX_ATTEMPTS, WINDOW_MS);
      return NextResponse.json(
        {
          error: `अमान्य या पहले उपयोग किया गया रिकवरी कोड। ${fail.remaining} प्रयास शेष। (Invalid or already used recovery code.)`,
        },
        { status: 401 }
      );
    }

    clearRateLimit(rateKey);

    const response = NextResponse.json({
      success: true,
      remainingCodes: txResult.remainingCodes,
      usedEnvMasterKey: isEnvMaster,
      message:
        'पासवर्ड सफलतापूर्वक रीसेट हो गया! अब नए पासवर्ड से लॉगिन करें। (Password restored successfully)',
    });

    // Clear any existing session cookies cleanly
    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: '',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
    response.cookies.set({
      name: 'aj_admin_session',
      value: '',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });

    return response;
  } catch (err: any) {
    console.error('Password reset error:', err);
    return NextResponse.json(
      { error: err?.message || 'पासवर्ड रीसेट करने में त्रुटि हुई' },
      { status: 500 }
    );
  }
}
