import { NextResponse } from 'next/server';
import { query, transaction } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  await initializeDatabase();
  const { searchParams } = new URL(request.url);
  const onlyPending = searchParams.get('pending') !== 'false';

  let sql = 'SELECT * FROM customers';
  if (onlyPending) {
    sql += ' WHERE khata_balance > 0 ORDER BY khata_balance DESC';
  } else {
    sql += ' ORDER BY created_at DESC';
  }

  const res = await query(sql);
  return NextResponse.json(res.rows);
}

export async function POST(request: Request) {
  await initializeDatabase();
  const body = await request.json();
  const { customer_id, amount, payment_mode = 'Cash', notes, receipt_id = null } = body;

  const numAmount = Number(amount);
  if (!customer_id || isNaN(numAmount) || numAmount <= 0) {
    return NextResponse.json({ error: 'Valid customer_id and amount are required' }, { status: 400 });
  }

  try {
    const result = await transaction(async (tx) => {
      // 1. Get customer
      const custRes = await tx.query('SELECT * FROM customers WHERE id = $1', [customer_id]);
      if (custRes.rows.length === 0) {
        throw new Error('Customer not found');
      }
      const customer = custRes.rows[0];
      const prevBalance = Number(customer.khata_balance || 0);

      if (prevBalance <= 0) {
        throw new Error('इस ग्राहक का कोई बकाया उधार नहीं है (Customer has no outstanding dues to settle).');
      }
      if (numAmount > prevBalance) {
        throw new Error(`जमा राशि बाक़ी से अधिक नहीं हो सकती (Settlement amount ₹${numAmount} cannot exceed balance ₹${prevBalance}).`);
      }

      const newBalance = Math.max(0, prevBalance - numAmount);
      const nowIso = new Date().toISOString();

      // 2. Insert payment
      const paymentId = `pay_khata_${Date.now()}`;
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

      // 3. Update customer khata_balance
      await tx.query('UPDATE customers SET khata_balance = $1 WHERE id = $2', [newBalance, customer_id]);

      // 4. Insert Ledger Credit entry
      const ledgerId = `ledg_${Date.now()}`;
      await tx.query(
        `INSERT INTO customer_ledger (id, customer_id, receipt_id, payment_id, entry_type, amount, balance_after, description, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          ledgerId,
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

      // 5. Update receipts: Targeted receipt OR FIFO across all open customer receipts
      if (receipt_id) {
        const recRes = await tx.query('SELECT due_balance, paid_amount FROM receipts WHERE id = $1', [receipt_id]);
        if (recRes.rows.length > 0) {
          const recDue = Math.max(0, Number(recRes.rows[0].due_balance) - numAmount);
          const recPaid = Number(recRes.rows[0].paid_amount) + numAmount;
          const status = recDue === 0 ? 'PAID' : 'PARTIAL';
          await tx.query(
            'UPDATE receipts SET due_balance = $1, paid_amount = $2, payment_status = $3 WHERE id = $4',
            [recDue, recPaid, status, receipt_id]
          );
        }
      } else {
        // FIFO multi-receipt settlement
        const openRecs = await tx.query(
          'SELECT id, due_balance, paid_amount FROM receipts WHERE customer_id = $1 AND due_balance > 0 ORDER BY created_at ASC',
          [customer_id]
        );
        let remaining = numAmount;
        for (const rec of openRecs.rows) {
          if (remaining <= 0) break;
          const currentDue = Number(rec.due_balance || 0);
          const toDeduct = Math.min(remaining, currentDue);
          const nextDue = currentDue - toDeduct;
          const nextPaid = Number(rec.paid_amount || 0) + toDeduct;
          const nextStatus = nextDue === 0 ? 'PAID' : 'PARTIAL';

          await tx.query(
            'UPDATE receipts SET due_balance = $1, paid_amount = $2, payment_status = $3 WHERE id = $4',
            [nextDue, nextPaid, nextStatus, rec.id]
          );
          remaining -= toDeduct;
        }
      }

      return {
        payment_id: paymentId,
        customer_id,
        settled_amount: numAmount,
        previous_balance: prevBalance,
        new_balance: newBalance,
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err: any) {
    console.error('Khata settlement failed:', err);
    return NextResponse.json({ error: err.message || 'Settlement failed' }, { status: 500 });
  }
}
