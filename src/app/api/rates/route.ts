import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';
import { getAdminSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function normalizeRateRow(row: any) {
  if (!row) return {};
  const g24 = Number(row.gold_24k_10g || 72450);
  return {
    ...row,
    gold_14k_10g: Number(row.gold_14k_10g || Math.round(g24 * 0.585)),
  };
}

export async function GET() {
  try {
    await initializeDatabase();
    const res = await query('SELECT * FROM bullion_rates WHERE id = 1');
    return NextResponse.json(normalizeRateRow(res.rows[0]), {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      },
    });
  } catch (error: any) {
    console.error('Error fetching bullion rates:', error);
    return NextResponse.json(
      { error: error?.message || 'दरें लोड करने में विफल' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await initializeDatabase();
    const body = await request.json();

    const gold_24k_10g = Number(body.gold_24k_10g || 72450);
    const gold_22k_10g = Number(body.gold_22k_10g || 66800);
    const gold_18k_10g = Number(body.gold_18k_10g || Math.round(gold_24k_10g * 0.75));
    const gold_14k_10g = Number(body.gold_14k_10g || Math.round(gold_24k_10g * 0.585));
    const silver_1g = Number(body.silver_1g || 88.5);
    const silver_1kg = Number(body.silver_1kg || Math.round(silver_1g * 1000));
    const updatedAt = new Date().toISOString();

    if (
      isNaN(gold_24k_10g) ||
      isNaN(gold_22k_10g) ||
      isNaN(gold_14k_10g) ||
      isNaN(silver_1g) ||
      gold_24k_10g <= 0 ||
      gold_22k_10g <= 0 ||
      gold_14k_10g <= 0 ||
      silver_1g <= 0
    ) {
      return NextResponse.json(
        { error: 'कृपया मान्य भाव दर्ज करें (Please enter valid positive numbers)' },
        { status: 400 }
      );
    }

    // Atomic UPSERT so row id=1 is guaranteed to update or insert properly
    await query(
      `INSERT INTO bullion_rates (id, gold_24k_10g, gold_22k_10g, gold_18k_10g, gold_14k_10g, silver_1kg, silver_1g, updated_at)
       VALUES (1, $1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE
       SET gold_24k_10g = EXCLUDED.gold_24k_10g,
           gold_22k_10g = EXCLUDED.gold_22k_10g,
           gold_18k_10g = EXCLUDED.gold_18k_10g,
           gold_14k_10g = EXCLUDED.gold_14k_10g,
           silver_1kg = EXCLUDED.silver_1kg,
           silver_1g = EXCLUDED.silver_1g,
           updated_at = EXCLUDED.updated_at`,
      [gold_24k_10g, gold_22k_10g, gold_18k_10g, gold_14k_10g, silver_1kg, silver_1g, updatedAt]
    );

    const updated = await query('SELECT * FROM bullion_rates WHERE id = 1');
    return NextResponse.json(normalizeRateRow(updated.rows[0]), {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      },
    });
  } catch (error: any) {
    console.error('Failed to update bullion rates:', error);
    return NextResponse.json(
      { error: error?.message || 'दर अपडेट करने में विफल (Failed to update rates)' },
      { status: 500 }
    );
  }
}
