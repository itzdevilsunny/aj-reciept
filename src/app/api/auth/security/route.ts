import { NextResponse } from 'next/server';
import {
  createSessionToken,
  getAdminCredentialRecord,
  getAdminSession,
  hashSecret,
  SESSION_COOKIE_NAME,
  upsertPrimaryAdminCredentials,
  verifyAdminCredentialsAsync,
} from '@/lib/auth';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await initializeDatabase();
  const record = await getAdminCredentialRecord();
  const countsRes = await query(
    `SELECT
       COUNT(*) AS total_count,
       COALESCE(SUM(CASE WHEN used_at IS NULL THEN 1 ELSE 0 END), 0) AS unused_count
     FROM admin_recovery_codes`
  );
  const row = countsRes.rows[0] || {};

  return NextResponse.json({
    username: record?.username || process.env.ADMIN_USERNAME || 'ananya',
    totalCodesCount: Number(row.total_count || 0),
    unusedCodesCount: Number(row.unused_count || 0),
    hasEnvRecoveryKey: Boolean(process.env.ADMIN_RECOVERY_KEY?.trim()),
    updatedAt: record?.updated_at || null,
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

      if (newPassword.length < 8) {
        return NextResponse.json(
          { error: 'नया पासवर्ड कम से कम 8 अक्षरों का होना चाहिए (Min 8 characters).' },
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

    return NextResponse.json({ error: 'Invalid security action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'सुरक्षा सेटिंग अपडेट विफल' },
      { status: 500 }
    );
  }
}
