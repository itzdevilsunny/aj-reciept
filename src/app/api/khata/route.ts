import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { query, transaction } from '@/lib/db';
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
  const onlyPending = searchParams.get('pending') !== 'false';

  let sql = `
    SELECT *,
      COALESCE(running_due_balance, khata_balance, 0) as running_due_balance,
      COALESCE(running_due_balance, khata_balance, 0) as khata_balance,
      COALESCE(address, village_address, '') as address
    FROM customers
  `;
  if (onlyPending) {
    sql += ' WHERE COALESCE(running_due_balance, khata_balance, 0) > 0 ORDER BY COALESCE(running_due_balance, khata_balance, 0) DESC';
  } else {
    sql += ' ORDER BY created_at DESC';
  }

  const res = await query(sql);
  return NextResponse.json(res.rows);
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await initializeDatabase();
  const body = await request.json();
  const { customer_id, amount, payment_mode = 'CASH', notes, receipt_id = null } = body;

  const numAmount = Number(amount);
  if (!customer_id || isNaN(numAmount) || numAmount <= 0) {
    return NextResponse.json({ error: 'Valid customer_id and amount are required' }, { status: 400 });
  }

  try {
    const result = await transaction(async (tx) => {
      const custRes = await tx.query('SELECT * FROM customers WHERE id = $1', [customer_id]);
      if (custRes.rows.length === 0) {
        throw new Error('Customer not found');
      }
      const customer = custRes.rows[0];
      const prevBalance = Number(customer.running_due_balance ?? customer.khata_balance ?? 0);

      if (prevBalance <= 0) {
        throw new Error('इस ग्राहक का कोई बकाया उधार नहीं है (Customer has no outstanding dues to settle).');
      }
      if (numAmount > prevBalance) {
        throw new Error(`जमा राशि बाक़ी से अधिक नहीं हो सकती (Settlement amount ₹${numAmount} cannot exceed balance ₹${prevBalance}).`);
      }

      const newBalance = Math.max(0, Number((prevBalance - numAmount).toFixed(2)));
      const nowIso = new Date().toISOString();
      const paidDate = nowIso.split('T')[0];

      const paymentId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO dues_payments (id, receipt_id, customer_id, amount_paid, payment_mode, paid_date, note, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          paymentId,
          receipt_id,
          customer_id,
          numAmount,
          payment_mode,
          paidDate,
          notes || 'खाता जमा (Khata Settlement)',
          nowIso,
        ]
      );

      await tx.query(
        `INSERT INTO payments (id, receipt_id, customer_id, amount, payment_mode, reference_note, payment_type, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          paymentId,
          receipt_id,
          customer_id,
          numAmount,
          payment_mode,
          notes || 'खाता जमा (Khata Settlement)',
          'KHATA_SETTLEMENT',
          nowIso,
        ]
      );

      await tx.query(
        `UPDATE customers
         SET running_due_balance = $1, khata_balance = $2, last_deposit_date = $3, updated_at = $4
         WHERE id = $5`,
        [newBalance, newBalance, paidDate, nowIso, customer_id]
      );

      await tx.query(
        `INSERT INTO customer_ledger (id, customer_id, receipt_id, payment_id, entry_type, amount, balance_after, description, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          crypto.randomUUID(),
          customer_id,
          receipt_id,
          paymentId,
          'CREDIT',
          numAmount,
          newBalance,
          notes || `जमा राशि (${payment_mode}) • Khata Payment Received`,
          nowIso,
        ]
      );

      if (receipt_id) {
        const recRes = await tx.query(
          `SELECT COALESCE(final_dues, due_balance, 0) as due,
                  COALESCE(amount_received, paid_amount, 0) as paid,
                  COALESCE(combined_total, COALESCE(current_bill_total, grand_total, 0) + COALESCE(old_dues, 0)) as combined
           FROM receipts WHERE id = $1`,
          [receipt_id]
        );
        if (recRes.rows.length > 0) {
          const prevRecDue = Number(recRes.rows[0].due || 0);
          const combined = Number(recRes.rows[0].combined || 0);
          const recPaid = Number((Number(recRes.rows[0].paid || 0) + numAmount).toFixed(2));
          const recDue = Math.max(0, Number(Math.min(prevRecDue - numAmount, combined - recPaid).toFixed(2)));
          const status = recDue === 0 ? 'PAID' : 'PARTIAL';
          await tx.query(
            `UPDATE receipts SET due_balance = $1, final_dues = $2, paid_amount = $3, amount_received = $4,
             last_deposit_date = $5, payment_status = $6 WHERE id = $7`,
            [recDue, recDue, recPaid, recPaid, paidDate, status, receipt_id]
          );
        }
      } else {
        const openRecs = await tx.query(
          `SELECT id,
                  COALESCE(final_dues, due_balance, 0) as due,
                  COALESCE(amount_received, paid_amount, 0) as paid,
                  COALESCE(combined_total, COALESCE(current_bill_total, grand_total, 0) + COALESCE(old_dues, 0)) as combined
           FROM receipts WHERE customer_id = $1 AND COALESCE(final_dues, due_balance, 0) > 0 ORDER BY created_at ASC`,
          [customer_id]
        );
        let remaining = numAmount;
        for (const rec of openRecs.rows) {
          if (remaining <= 0) break;
          const currentDue = Number(rec.due || 0);
          const combined = Number(rec.combined || 0);
          const toDeduct = Math.min(remaining, currentDue);
          const nextPaid = Number((Number(rec.paid || 0) + toDeduct).toFixed(2));
          const nextDue = Math.max(0, Number((combined - nextPaid).toFixed(2)));
          const nextStatus = nextDue === 0 ? 'PAID' : 'PARTIAL';

          await tx.query(
            `UPDATE receipts SET due_balance = $1, final_dues = $2, paid_amount = $3, amount_received = $4,
             last_deposit_date = $5, payment_status = $6 WHERE id = $7`,
            [nextDue, nextDue, nextPaid, nextPaid, paidDate, nextStatus, rec.id]
          );
          remaining = Number((remaining - toDeduct).toFixed(2));
        }
      }

      return {
        payment_id: paymentId,
        customer_id,
        settled_amount: numAmount,
        previous_balance: prevBalance,
        new_balance: newBalance,
        last_deposit_date: paidDate,
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err: any) {
    console.error('Khata settlement failed:', err);
    return NextResponse.json({ error: err.message || 'Settlement failed' }, { status: 500 });
  }
}
