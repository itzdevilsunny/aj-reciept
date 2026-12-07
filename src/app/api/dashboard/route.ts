import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';
import { getAdminSession } from '@/lib/auth';
import { isReturnItem, isSilverItem } from '@/lib/number-to-words';

export const dynamic = 'force-dynamic';

function toIstDateString(d: Date): string {
  // Shift UTC to IST (+05:30)
  const istMs = d.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().split('T')[0];
}

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await initializeDatabase();
  const { searchParams } = new URL(request.url);
  const period = searchParams.get('period') || 'today';

  const now = new Date();
  const todayIst = toIstDateString(now);
  let startDateStr = todayIst;
  let endDateStr: string | null = null;

  if (period === 'yesterday') {
    const yest = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    startDateStr = toIstDateString(yest);
    endDateStr = todayIst;
  } else if (period === '7days') {
    const past7 = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    startDateStr = toIstDateString(past7);
  } else if (period === 'month') {
    startDateStr = `${todayIst.slice(0, 7)}-01`;
  }

  // 1. Sales & Bills Count (use issued_date with fallback to created_at prefix)
  const dateFilterSql = endDateStr
    ? `COALESCE(NULLIF(issued_date, ''), SUBSTRING(created_at::text, 1, 10)) >= $1 AND COALESCE(NULLIF(issued_date, ''), SUBSTRING(created_at::text, 1, 10)) < $2`
    : `COALESCE(NULLIF(issued_date, ''), SUBSTRING(created_at::text, 1, 10)) >= $1`;
  const dateParams = endDateStr ? [startDateStr, endDateStr] : [startDateStr];

  const salesRes = await query(
    `SELECT
       COALESCE(SUM(COALESCE(current_bill_total, grand_total, 0)), 0) as total_sales,
       COALESCE(SUM(COALESCE(total_net_wt, 0)), 0) as total_net_wt,
       COUNT(id) as bills_count
     FROM receipts
     WHERE ${dateFilterSql}`,
    dateParams
  );

  const totalSales = Number(salesRes.rows[0]?.total_sales || 0);
  const billsCount = Number(salesRes.rows[0]?.bills_count || 0);

  // 2. Metal Weight Breakdown (Gold vs Silver grams sold in period; exclude service & returns)
  const itemsRes = await query(
    `SELECT
       ri.item_type,
       ri.purity,
       COALESCE(ri.description, ri.name) as desc_name,
       COALESCE(ri.net_wt, ri.net_weight, 0) as wt,
       COALESCE(ri.amount, ri.total_price, 0) as amt
     FROM receipt_items ri
     INNER JOIN receipts r ON r.id = ri.receipt_id
     WHERE ${dateFilterSql.replace(/issued_date/g, 'r.issued_date').replace(/created_at/g, 'r.created_at')}`,
    dateParams
  );

  let goldSoldGrams = 0;
  let silverSoldGrams = 0;
  for (const row of itemsRes.rows) {
    const wt = Math.abs(Number(row.wt || 0));
    const amt = Number(row.amt || 0);
    const purity = String(row.purity || '');
    if (purity.toLowerCase().includes('service') || amt < 0 || isReturnItem(purity, row.desc_name)) {
      continue;
    }
    if (isSilverItem(purity, row.desc_name)) {
      silverSoldGrams += wt;
    } else {
      goldSoldGrams += wt;
    }
  }

  // 3. Realized Collections by Mode (from dues_payments or payments)
  const payDateFilter = endDateStr
    ? `COALESCE(NULLIF(paid_date, ''), SUBSTRING(created_at::text, 1, 10)) >= $1 AND COALESCE(NULLIF(paid_date, ''), SUBSTRING(created_at::text, 1, 10)) < $2`
    : `COALESCE(NULLIF(paid_date, ''), SUBSTRING(created_at::text, 1, 10)) >= $1`;

  let paymentsRows: any[] = [];
  const dpRes = await query(
    `SELECT payment_mode, COALESCE(SUM(amount_paid), 0) as mode_total
     FROM dues_payments
     WHERE ${payDateFilter}
     GROUP BY payment_mode`,
    dateParams
  );
  paymentsRows = dpRes.rows;

  // Fallback to legacy payments table if dues_payments is empty for historical records
  if (paymentsRows.length === 0) {
    const legacyPayFilter = endDateStr
      ? `SUBSTRING(created_at::text, 1, 10) >= $1 AND SUBSTRING(created_at::text, 1, 10) < $2`
      : `SUBSTRING(created_at::text, 1, 10) >= $1`;
    const pRes = await query(
      `SELECT payment_mode, COALESCE(SUM(amount), 0) as mode_total
       FROM payments
       WHERE ${legacyPayFilter}
       GROUP BY payment_mode`,
      dateParams
    );
    paymentsRows = pRes.rows;
  }

  let realizedAmount = 0;
  let cashAmount = 0;
  let upiAmount = 0;
  let bankCardAmount = 0;

  for (const row of paymentsRows) {
    const amt = Number(row.mode_total || 0);
    realizedAmount += amt;
    const mode = (row.payment_mode || '').toLowerCase();
    if (mode.includes('cash') || mode.includes('रोकड़')) {
      cashAmount += amt;
    } else if (mode.includes('upi') || mode.includes('qr')) {
      upiAmount += amt;
    } else {
      bankCardAmount += amt;
    }
  }

  // 4. Total Pending Khata Dues
  const duesRes = await query(
    `SELECT
       COALESCE(SUM(COALESCE(running_due_balance, khata_balance, 0)), 0) as total_dues,
       COUNT(id) as active_khata_count
     FROM customers
     WHERE COALESCE(running_due_balance, khata_balance, 0) > 0`
  );
  const pendingDues = Number(duesRes.rows[0]?.total_dues || 0);
  const activeKhataCount = Number(duesRes.rows[0]?.active_khata_count || 0);

  // 5. Urgent Khata Dues (Top 10)
  const urgentRes = await query(
    `SELECT
       id as customer_id,
       customer_code,
       name as customer_name,
       COALESCE(address, village_address, '') as village_address,
       phone,
       COALESCE(running_due_balance, khata_balance, 0) as due_amount,
       last_deposit_date,
       created_at
     FROM customers
     WHERE COALESCE(running_due_balance, khata_balance, 0) > 0
     ORDER BY COALESCE(running_due_balance, khata_balance, 0) DESC
     LIMIT 10`
  );

  const urgentDues = urgentRes.rows.map((c) => {
    const createdDate = new Date(c.created_at || now);
    const daysOverdue = Math.max(
      1,
      Math.floor((now.getTime() - createdDate.getTime()) / (1000 * 3600 * 24))
    );
    return {
      customer_id: c.customer_id,
      customer_code: c.customer_code,
      customer_name: c.customer_name,
      village_address: c.village_address,
      phone: c.phone,
      due_amount: Number(c.due_amount),
      last_deposit_date: c.last_deposit_date,
      days_overdue: daysOverdue,
    };
  });

  // 6. Recent Receipts
  const recentRes = await query(
    `SELECT r.*, c.customer_code as joined_customer_code,
      (SELECT COALESCE(description, name) FROM receipt_items WHERE receipt_id = r.id ORDER BY sr_no ASC LIMIT 1) as first_item_name,
      (SELECT purity FROM receipt_items WHERE receipt_id = r.id ORDER BY sr_no ASC LIMIT 1) as first_item_purity
     FROM receipts r
     LEFT JOIN customers c ON c.id = r.customer_id
     ORDER BY r.created_at DESC
     LIMIT 8`
  );

  const recentReceipts = recentRes.rows.map((r: any) => ({
    ...r,
    customer_code: r.customer_code ?? r.joined_customer_code ?? null,
  }));

  const ratesRes = await query(`SELECT * FROM bullion_rates WHERE id = 1`);
  const rates = ratesRes.rows[0] || {};

  return NextResponse.json({
    period,
    start_date: startDateStr,
    today_sales: Number(totalSales.toFixed(2)),
    bills_count: billsCount,
    gold_sold_grams: Number(goldSoldGrams.toFixed(3)),
    silver_sold_grams: Number(silverSoldGrams.toFixed(3)),
    realized_amount: Number(realizedAmount.toFixed(2)),
    cash_amount: Number(cashAmount.toFixed(2)),
    upi_amount: Number(upiAmount.toFixed(2)),
    card_amount: Number(bankCardAmount.toFixed(2)),
    pending_dues: Number(pendingDues.toFixed(2)),
    active_khata_count: activeKhataCount,
    urgent_dues: urgentDues,
    recent_receipts: recentReceipts,
    bullion_rates: rates,
  });
}
