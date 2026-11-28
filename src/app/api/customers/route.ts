import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  await initializeDatabase();
  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q')?.trim() || '';

  if (q) {
    const searchPattern = `%${q}%`;
    const res = await query(
      `SELECT * FROM customers
       WHERE name LIKE $1 OR phone LIKE $2 OR village_address LIKE $3 OR hindi_name LIKE $4
       ORDER BY total_purchases DESC
       LIMIT 20`,
      [searchPattern, searchPattern, searchPattern, searchPattern]
    );
    return NextResponse.json(res.rows);
  }

  const res = await query(`SELECT * FROM customers ORDER BY created_at DESC LIMIT 50`);
  return NextResponse.json(res.rows);
}

export async function POST(request: Request) {
  await initializeDatabase();
  const body = await request.json();
  const { name, hindi_name, phone, village_address } = body;

  if (!name || !phone) {
    return NextResponse.json({ error: 'Name and Phone are mandatory' }, { status: 400 });
  }

  // Check if customer already exists
  const existing = await query('SELECT * FROM customers WHERE phone = $1', [phone]);
  if (existing.rows.length > 0) {
    return NextResponse.json(existing.rows[0]);
  }

  const customerId = `cust_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();

  await query(
    `INSERT INTO customers (id, name, hindi_name, phone, village_address, is_regular, total_purchases, khata_balance, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      customerId,
      name.trim(),
      hindi_name?.trim() || null,
      phone.trim(),
      village_address?.trim() || 'Naubatpur',
      0,
      0,
      0,
      now
    ]
  );

  const created = await query('SELECT * FROM customers WHERE id = $1', [customerId]);
  return NextResponse.json(created.rows[0], { status: 201 });
}
