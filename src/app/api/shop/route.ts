import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';
import { getAdminSession } from '@/lib/auth';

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
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await initializeDatabase();
    const body = await request.json();
    const {
      name,
      hindi_name,
      branch,
      proprietor,
      address,
      phone,
      gstin,
      pos_id,
      hallmark_note,
      default_terms,
    } = body;

    const cleanName = name || 'Ananya Jewellers';
    const cleanHindi = hindi_name || 'अनन्या ज्वेलर्स';
    const cleanProp = proprietor || 'Arun Kumar (अरुण कुमार)';

    await query(
      `UPDATE shops
       SET name = $1,
           name_en = $2,
           hindi_name = $3,
           name_hi = $3,
           branch = $4,
           proprietor = $5,
           proprietor_name = $5,
           address = $6,
           phone = $7,
           gstin = $8,
           pos_id = $9,
           hallmark_note = COALESCE($10, hallmark_note),
           default_terms = COALESCE($11, default_terms),
           updated_at = $12
       WHERE id = (SELECT id FROM shops LIMIT 1)`,
      [
        cleanName,
        cleanName.toUpperCase(),
        cleanHindi,
        branch || 'नौबतपुर',
        cleanProp,
        address || 'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109',
        phone || '+91 7488545091',
        gstin || '10AABCA1234F1Z8',
        pos_id || '08-PAT',
        hallmark_note || null,
        default_terms || null,
        new Date().toISOString(),
      ]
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
