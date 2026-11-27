import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';

export async function GET() {
  await initializeDatabase();
  const res = await query('SELECT * FROM shops LIMIT 1');
  return NextResponse.json(res.rows[0] || {});
}

export async function PUT(request: Request) {
  await initializeDatabase();
  const body = await request.json();
  const { name, hindi_name, branch, proprietor, address, phone, gstin, pos_id } = body;

  await query(
    `UPDATE shops
     SET name = $1, hindi_name = $2, branch = $3, proprietor = $4, address = $5, phone = $6, gstin = $7, pos_id = $8
     WHERE id = (SELECT id FROM shops LIMIT 1)`,
    [name, hindi_name, branch, proprietor, address, phone, gstin, pos_id]
  );

  const res = await query('SELECT * FROM shops LIMIT 1');
  return NextResponse.json(res.rows[0]);
}
