import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';
import { getAdminSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await initializeDatabase();
  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q')?.trim() || '';

  if (q) {
    const searchPattern = `%${q}%`;
    const res = await query(
      `SELECT *,
        COALESCE(running_due_balance, khata_balance, 0) as running_due_balance,
        COALESCE(address, village_address, '') as address
       FROM customers
       WHERE LOWER(name) LIKE LOWER($1)
          OR phone LIKE $2
          OR LOWER(COALESCE(address, village_address, '')) LIKE LOWER($3)
          OR CAST(COALESCE(customer_code, 0) AS TEXT) LIKE $4
       ORDER BY COALESCE(running_due_balance, khata_balance, 0) DESC, created_at DESC
       LIMIT 20`,
      [searchPattern, searchPattern, searchPattern, searchPattern]
    );
    return NextResponse.json(res.rows);
  }

  const res = await query(
    `SELECT *,
      COALESCE(running_due_balance, khata_balance, 0) as running_due_balance,
      COALESCE(address, village_address, '') as address
     FROM customers
     ORDER BY created_at DESC
     LIMIT 50`
  );
  return NextResponse.json(res.rows);
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await initializeDatabase();
  const body = await request.json();
  const { name, hindi_name, phone, email, address, village_address, customer_code } = body;

  if (!name || !phone) {
    return NextResponse.json({ error: 'Name and Phone are mandatory' }, { status: 400 });
  }

  const cleanPhone = String(phone).trim();
  const cleanAddress = String(address || village_address || 'Naubatpur').trim();
  const cleanEmail = email ? String(email).trim() : null;

  // Check if customer already exists by phone (ignoring generic walk-in placeholder)
  if (!/^(\d)\1{9}$/.test(cleanPhone.replace(/\D/g, ''))) {
    const existing = await query('SELECT * FROM customers WHERE phone = $1 LIMIT 1', [cleanPhone]);
    if (existing.rows.length > 0) {
      return NextResponse.json(existing.rows[0]);
    }
  }

  // Resolve customer_code (custom or auto-increment starting from 1001)
  let assignedCode: number;
  if (customer_code && Number(customer_code) > 0) {
    assignedCode = Math.floor(Number(customer_code));
    const codeCollision = await query('SELECT id FROM customers WHERE customer_code = $1', [assignedCode]);
    if (codeCollision.rows.length > 0) {
      return NextResponse.json(
        { error: `Customer Code [${assignedCode}] already exists.` },
        { status: 400 }
      );
    }
  } else {
    const maxRes = await query('SELECT COALESCE(MAX(customer_code), 1000) as max_code FROM customers');
    assignedCode = Math.max(1000, Number(maxRes.rows[0]?.max_code || 1000)) + 1;
  }

  const customerId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  await query(
    `INSERT INTO customers (
      id, customer_code, name, hindi_name, phone, email, village_address, address,
      is_regular, total_purchases, khata_balance, running_due_balance, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      customerId,
      assignedCode,
      name.trim(),
      hindi_name?.trim() || null,
      cleanPhone,
      cleanEmail,
      cleanAddress,
      cleanAddress,
      1,
      0,
      0,
      0,
      nowIso,
      nowIso,
    ]
  );

  const created = await query('SELECT * FROM customers WHERE id = $1', [customerId]);
  return NextResponse.json(created.rows[0], { status: 201 });
}
