import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    await initializeDatabase();
    const res = await query('SELECT * FROM shops LIMIT 1');
    return NextResponse.json(res.rows[0] || {}, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      },
    });
  } catch (error: any) {
    console.error('Error fetching shop:', error);
    return NextResponse.json(
      { error: error?.message || 'दुकान विवरण लोड करने में विफल' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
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
    return NextResponse.json(res.rows[0], {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      },
    });
  } catch (error: any) {
    console.error('Error updating shop:', error);
    return NextResponse.json(
      { error: error?.message || 'दुकान विवरण अपडेट करने में विफल' },
      { status: 500 }
    );
  }
}
