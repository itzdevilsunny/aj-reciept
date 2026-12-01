import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';
import { getAdminSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await initializeDatabase();
  const customerRes = await query('SELECT * FROM customers WHERE id = $1', [params.id]);
  if (customerRes.rows.length === 0) {
    return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
  }

  const customer = customerRes.rows[0];

  // Fetch receipts
  const receiptsRes = await query(
    'SELECT * FROM receipts WHERE customer_id = $1 ORDER BY created_at DESC',
    [params.id]
  );

  // Fetch ledger
  const ledgerRes = await query(
    'SELECT * FROM customer_ledger WHERE customer_id = $1 ORDER BY created_at DESC',
    [params.id]
  );

  return NextResponse.json({
    customer,
    receipts: receiptsRes.rows,
    ledger: ledgerRes.rows,
  });
}
