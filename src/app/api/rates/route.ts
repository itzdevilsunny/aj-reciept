import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';

export async function GET() {
  await initializeDatabase();
  const res = await query('SELECT * FROM bullion_rates WHERE id = 1');
  return NextResponse.json(res.rows[0] || {});
}

export async function PUT(request: Request) {
  await initializeDatabase();
  const body = await request.json();
  const { gold_24k_10g, gold_22k_10g, gold_18k_10g, silver_1kg, silver_1g } = body;

  await query(
    `UPDATE bullion_rates
     SET gold_24k_10g = $1, gold_22k_10g = $2, gold_18k_10g = $3, silver_1kg = $4, silver_1g = $5, updated_at = $6
     WHERE id = 1`,
    [
      Number(gold_24k_10g),
      Number(gold_22k_10g),
      Number(gold_18k_10g),
      Number(silver_1kg),
      Number(silver_1g),
      new Date().toISOString()
    ]
  );

  const updated = await query('SELECT * FROM bullion_rates WHERE id = 1');
  return NextResponse.json(updated.rows[0]);
}
