import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  await initializeDatabase();
  const { searchParams } = new URL(request.url);
  const period = searchParams.get('period') || 'today';

  const now = new Date();
  let startDateStr: string;

  // Compute ISO date cutoff
  if (period === 'yesterday') {
    const yest = new Date(now);
    yest.setDate(yest.getDate() - 1);
    startDateStr = yest.toISOString().split('T')[0];
  } else if (period === '7days') {
    const past7 = new Date(now);
    past7.setDate(past7.getDate() - 7);
    startDateStr = past7.toISOString().split('T')[0];
  } else if (period === 'month') {
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    startDateStr = monthStart.toISOString().split('T')[0];
  } else {
    // today
    startDateStr = now.toISOString().split('T')[0];
  }

  // 1. Sales & Bills Count
  let salesRes;
  if (period === 'yesterday') {
    const nextDay = new Date(now);
    const todayStr = nextDay.toISOString().split('T')[0];
    salesRes = await query(
      `SELECT COALESCE(SUM(grand_total), 0) as total_sales, COUNT(id) as bills_count
       FROM receipts
       WHERE created_at >= $1 AND created_at < $2`,
      [startDateStr, todayStr]
    );
  } else {
    salesRes = await query(
      `SELECT COALESCE(SUM(grand_total), 0) as total_sales, COUNT(id) as bills_count
       FROM receipts
       WHERE created_at >= $1`,
      [startDateStr]
    );
  }
  const totalSales = Number(salesRes.rows[0]?.total_sales || 0);
  const billsCount = Number(salesRes.rows[0]?.bills_count || 0);

  // 2. Realized Payments & Breakdown by Mode
  const paymentsRes = await query(
    `SELECT payment_mode, COALESCE(SUM(amount), 0) as mode_total
     FROM payments
     WHERE created_at >= $1
     GROUP BY payment_mode`,
    [startDateStr]
  );

  let realizedAmount = 0;
  let cashAmount = 0;
  let upiAmount = 0;
  let cardAmount = 0;

  for (const row of paymentsRes.rows) {
    const amt = Number(row.mode_total || 0);
    realizedAmount += amt;
    const mode = (row.payment_mode || '').toLowerCase();
    if (mode.includes('cash') || mode.includes('रोकड़')) {
      cashAmount += amt;
    } else if (mode.includes('upi') || mode.includes('qr')) {
      upiAmount += amt;
    } else {
      cardAmount += amt;
    }
  }

  // 3. Pending Dues & Active Khata
  const duesRes = await query(
    `SELECT COALESCE(SUM(khata_balance), 0) as total_dues, COUNT(id) as active_khata_count
     FROM customers
     WHERE khata_balance > 0`
  );
  const pendingDues = Number(duesRes.rows[0]?.total_dues || 0);
  const activeKhataCount = Number(duesRes.rows[0]?.active_khata_count || 0);

  // 4. Urgent Khata Dues
  const urgentRes = await query(
    `SELECT id as customer_id, name as customer_name, hindi_name, village_address, phone, khata_balance as due_amount, created_at
     FROM customers
     WHERE khata_balance > 0
     ORDER BY khata_balance DESC
     LIMIT 10`
  );

  const urgentDues = urgentRes.rows.map((c) => {
    const createdDate = new Date(c.created_at || now);
    const daysOverdue = Math.max(1, Math.floor((now.getTime() - createdDate.getTime()) / (1000 * 3600 * 24)));
    return {
      customer_id: c.customer_id,
      customer_name: c.customer_name,
      hindi_name: c.hindi_name,
      village_address: c.village_address,
      phone: c.phone,
      due_amount: Number(c.due_amount),
      days_overdue: daysOverdue,
    };
  });

  // 5. Recent Receipts
  const recentRes = await query(
    `SELECT r.*,
      (SELECT name FROM receipt_items WHERE receipt_id = r.id LIMIT 1) as first_item_name,
      (SELECT purity FROM receipt_items WHERE receipt_id = r.id LIMIT 1) as first_item_purity
     FROM receipts r
     ORDER BY r.created_at DESC
     LIMIT 5`
  );

  // 6. Bullion rates
  const ratesRes = await query(`SELECT * FROM bullion_rates WHERE id = 1`);
  const rates = ratesRes.rows[0] || {
    gold_24k_10g: 72450,
    gold_22k_10g: 66800,
    gold_18k_10g: 54650,
    silver_1kg: 88500,
    silver_1g: 88.5,
  };

  const realizedPercentage = totalSales > 0 ? Math.min(100, Math.round((realizedAmount / totalSales) * 100)) : 0;

  return NextResponse.json({
    period,
    today_sales: totalSales,
    bills_count: billsCount,
    sales_growth_pct: 0,
    realized_amount: realizedAmount,
    cash_amount: cashAmount,
    upi_amount: upiAmount,
    card_amount: cardAmount,
    pending_dues: pendingDues,
    active_khata_count: activeKhataCount,
    realized_percentage: realizedPercentage,
    urgent_dues: urgentDues,
    recent_receipts: recentRes.rows,
    bullion_rates: rates,
  });
}
