import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  await initializeDatabase();
  const receiptIdOrToken = params.id;

  // Search by ID, receipt_number, or public_token
  const receiptRes = await query(
    `SELECT * FROM receipts
     WHERE id = $1 OR receipt_number = $1 OR public_token = $1`,
    [receiptIdOrToken]
  );

  if (receiptRes.rows.length === 0) {
    return NextResponse.json({ error: 'Receipt not found' }, { status: 404 });
  }

  const receipt = receiptRes.rows[0];

  // Fetch items
  const itemsRes = await query('SELECT * FROM receipt_items WHERE receipt_id = $1', [receipt.id]);

  // Fetch adjustments
  const adjRes = await query('SELECT * FROM receipt_adjustments WHERE receipt_id = $1', [receipt.id]);

  // Fetch payments
  const payRes = await query(
    'SELECT * FROM payments WHERE receipt_id = $1 ORDER BY created_at ASC',
    [receipt.id]
  );

  // Fetch shop profile
  const shopRes = await query('SELECT * FROM shops LIMIT 1');

  return NextResponse.json({
    receipt,
    items: itemsRes.rows,
    adjustments: adjRes.rows,
    payments: payRes.rows,
    shop: shopRes.rows[0] || null,
  });
}
