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

  // STRICT ISOLATION: Query ONLY by exact public_token
  const receiptRes = await query(
    `SELECT r.*, c.customer_code as joined_customer_code
     FROM receipts r
     LEFT JOIN customers c ON c.id = r.customer_id
     WHERE r.public_token = $1
     LIMIT 1`,
    [token.trim()]
  );

  if (receiptRes.rows.length === 0) {
    return NextResponse.json({ error: 'रसीद नहीं मिली (Receipt not found)' }, { status: 404 });
  }

  const rawReceipt = receiptRes.rows[0];
  const receipt = {
    ...rawReceipt,
    customer_code: rawReceipt.customer_code ?? rawReceipt.joined_customer_code ?? null,
  };

  // Fetch 8-column line items
  const itemsRes = await query(
    'SELECT * FROM receipt_items WHERE receipt_id = $1 ORDER BY COALESCE(sr_no, 1) ASC, id ASC',
    [receipt.id]
  );

  // Fetch adjustments
  const adjRes = await query(
    'SELECT * FROM receipt_adjustments WHERE receipt_id = $1',
    [receipt.id]
  );

  // Fetch shop details only
  const shopRes = await query('SELECT * FROM shops LIMIT 1');

  return NextResponse.json({
    receipt,
    items: itemsRes.rows,
    adjustments: adjRes.rows,
    shop: shopRes.rows[0] || null,
  });
}
