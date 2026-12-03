import { NextResponse } from 'next/server';
import crypto from 'crypto';
import {
  generateBackupCodes,
  getAdminSession,
  hashRecoveryCode,
} from '@/lib/auth';
import { transaction } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';

export const dynamic = 'force-dynamic';

export async function POST() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await initializeDatabase();
    const plaintextCodes = generateBackupCodes(8);
    const nowIso = new Date().toISOString();

    await transaction(async (tx) => {
      // Invalidate/delete all previous backup recovery codes before inserting fresh 8 codes
      await tx.query('DELETE FROM admin_recovery_codes');

      for (const code of plaintextCodes) {
        await tx.query(
          `INSERT INTO admin_recovery_codes (id, code_hash, used_at, created_at)
           VALUES ($1, $2, NULL, $3)`,
          [crypto.randomUUID(), hashRecoveryCode(code), nowIso]
        );
      }
    });

    return NextResponse.json({
      success: true,
      codes: plaintextCodes,
      totalCount: plaintextCodes.length,
      unusedCount: plaintextCodes.length,
      generatedAt: nowIso,
      username: session.username,
    });
  } catch (err: any) {
    console.error('Failed to generate backup recovery codes:', err);
    return NextResponse.json(
      { error: err?.message || 'बैकअप कोड बनाने में त्रुटि हुई (Failed to generate codes)' },
      { status: 500 }
    );
  }
}
