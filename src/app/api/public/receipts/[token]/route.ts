import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: { token: string } }
) {
  await initializeDatabase();
  const token = params.token;

  if (!token || typeof token !== 'string' || token.trim().length < 8) {
    return NextResponse.json({ error: 'अमान्य टोकन (Invalid token)' }, { status: 400 });
  }

  // STRICT ISOLATION: Query ONLY by public_token
  const receiptRes = await query(
    `SELECT * FROM receipts WHERE public_token = $1 LIMIT 1`,
    [token.trim()]
  );

  if (receiptRes.rows.length === 0) {
    return NextResponse.json({ error: 'रसीद नहीं मिली (Receipt not found)' }, { status: 404 });
  }

  const receipt = receiptRes.rows[0];

  // Fetch items
  const itemsRes = await query(
    'SELECT * FROM receipt_items WHERE receipt_id = $1 ORDER BY id ASC',
    [receipt.id]
  );

  // Fetch adjustments (old gold exchange, discounts)
  const adjRes = await query(
    'SELECT * FROM receipt_adjustments WHERE receipt_id = $1',
    [receipt.id]
  );

  // Fetch payment records
  const payRes = await query(
    'SELECT * FROM payments WHERE receipt_id = $1 ORDER BY created_at ASC',
    [receipt.id]
  );

  // Fetch shop details
  const shopRes = await query('SELECT * FROM shops LIMIT 1');

  return NextResponse.json({
    receipt,
    items: itemsRes.rows,
    adjustments: adjRes.rows,
    payments: payRes.rows,
    shop: shopRes.rows[0] || null,
  });
}
