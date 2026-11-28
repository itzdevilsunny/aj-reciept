import { NextResponse } from 'next/server';
import { query, transaction } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  await initializeDatabase();
  const { searchParams } = new URL(request.url);
  const limit = Number(searchParams.get('limit') || 50);

  const res = await query(
    `SELECT r.*,
      (SELECT name FROM receipt_items WHERE receipt_id = r.id LIMIT 1) as first_item_name,
      (SELECT purity FROM receipt_items WHERE receipt_id = r.id LIMIT 1) as first_item_purity
     FROM receipts r
     ORDER BY r.created_at DESC
     LIMIT $1`,
    [limit]
  );

  return NextResponse.json(res.rows);
}

export async function POST(request: Request) {
  await initializeDatabase();
  const body = await request.json();

  const {
    customer_id,
    customer_name,
    customer_phone,
    customer_address,
    items,
    exchange,
    discount = 0,
    paid_amount = 0,
    payment_mode = 'Cash',
    due_date = null,
    notes = null,
  } = body;

  if (!customer_name || !customer_phone || !items || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: 'Missing customer or ornament items' }, { status: 400 });
  }

  // Validate items for zero/negative weights or rates
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const gross = Number(it.gross_weight);
    const net = Number(it.net_weight || gross);
    const rate = Number(it.metal_rate);
    const making = Number(it.making_charge_rate || 0);

    if (isNaN(gross) || gross <= 0) {
      return NextResponse.json(
        { error: `Item #${i + 1} (${it.name || 'Ornament'}): Gross weight must be greater than 0.` },
        { status: 400 }
      );
    }
    if (isNaN(net) || net <= 0) {
      return NextResponse.json(
        { error: `Item #${i + 1} (${it.name || 'Ornament'}): Net weight must be greater than 0.` },
        { status: 400 }
      );
    }
    if (net > gross) {
      return NextResponse.json(
        { error: `Item #${i + 1} (${it.name || 'Ornament'}): Net weight (${net}g) cannot exceed gross weight (${gross}g).` },
        { status: 400 }
      );
    }
    if (isNaN(rate) || rate <= 0) {
      return NextResponse.json(
        { error: `Item #${i + 1} (${it.name || 'Ornament'}): Metal rate must be greater than 0.` },
        { status: 400 }
      );
    }
    if (isNaN(making) || making < 0) {
      return NextResponse.json(
        { error: `Item #${i + 1} (${it.name || 'Ornament'}): Making charge cannot be negative.` },
        { status: 400 }
      );
    }
  }

  // Validate exchange if provided
  if (exchange && typeof exchange === 'object') {
    const exGross = Number(exchange.gross_weight || 0);
    const exPurity = Number(exchange.melting_purity_percent || 0);
    const exRate = Number(exchange.rate_per_gram || 0);

    if (exGross < 0 || isNaN(exGross)) {
      return NextResponse.json({ error: 'Exchange gross weight cannot be negative.' }, { status: 400 });
    }
    if (exPurity < 0 || exPurity > 100 || isNaN(exPurity)) {
      return NextResponse.json({ error: 'Exchange melting purity percent must be between 0 and 100.' }, { status: 400 });
    }
    if (exRate < 0 || isNaN(exRate)) {
      return NextResponse.json({ error: 'Exchange metal rate cannot be negative.' }, { status: 400 });
    }
  }

  const numDiscount = Number(discount || 0);
  if (isNaN(numDiscount) || numDiscount < 0) {
    return NextResponse.json({ error: 'Discount cannot be negative.' }, { status: 400 });
  }

  const rawPaid = Number(paid_amount || 0);
  if (isNaN(rawPaid) || rawPaid < 0) {
    return NextResponse.json({ error: 'Paid amount cannot be negative.' }, { status: 400 });
  }

  // Execute in an atomic transaction
  try {
    const result = await transaction(async (tx) => {
      // 1. Resolve or create customer
      let effectiveCustomerId = customer_id;
      if (!effectiveCustomerId) {
        const custCheck = await tx.query('SELECT id, khata_balance FROM customers WHERE phone = $1', [customer_phone]);
        if (custCheck.rows.length > 0) {
          effectiveCustomerId = custCheck.rows[0].id;
        } else {
          effectiveCustomerId = `cust_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          await tx.query(
            `INSERT INTO customers (id, name, phone, village_address, is_regular, total_purchases, khata_balance, created_at)
             VALUES ($1, $2, $3, $4, 0, 0, 0, $5)`,
            [effectiveCustomerId, customer_name, customer_phone, customer_address || 'Naubatpur', new Date().toISOString()]
          );
        }
      }

      // 2. Calculate sequential receipt number
      const year = new Date().getFullYear();
      const countRes = await tx.query('SELECT COUNT(id) as total FROM receipts');
      const seqNumber = String(Number(countRes.rows[0]?.total || 0) + 1).padStart(3, '0');
      const receiptNumber = `AJ-${year}-${seqNumber}`;
      const publicToken = crypto.randomBytes(24).toString('base64url');
      const receiptId = `rec_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const nowIso = new Date().toISOString();

      // 3. Line items financial calculation
      let totalMetalValue = 0;
      let totalMakingCharges = 0;

      const processedItems = items.map((item: any, idx: number) => {
        const gross = Number(item.gross_weight || 0);
        const net = Number(item.net_weight || gross);
        const rate = Number(item.metal_rate || 0);
        const metalVal = Math.round(net * rate);
        totalMetalValue += metalVal;

        const makingRate = Number(item.making_charge_rate || 0);
        let makingTotal = 0;
        if (item.making_charge_type === 'flat') {
          makingTotal = makingRate;
        } else {
          makingTotal = Math.round(net * makingRate);
        }
        totalMakingCharges += makingTotal;

        return {
          id: `item_${Date.now()}_${idx}`,
          item_type: item.item_type || 'gold',
          name: item.name || 'Gold Ornament',
          hindi_name: item.hindi_name || null,
          purity: item.purity || '22K (916)',
          huid: item.huid || null,
          tag_number: item.tag_number || null,
          gross_weight: gross,
          net_weight: net,
          metal_rate: rate,
          metal_value: metalVal,
          making_charge_type: item.making_charge_type || 'per_gram',
          making_charge_rate: makingRate,
          making_charge_total: makingTotal,
          total_price: metalVal + makingTotal,
        };
      });

      // 4. Old gold exchange calculation
      let exchangeDeduction = 0;
      let processedExchange: any = null;
      if (exchange && Number(exchange.credit_amount || 0) > 0) {
        exchangeDeduction = Number(exchange.credit_amount);
        processedExchange = {
          id: `adj_${Date.now()}`,
          description: exchange.description || 'Old Gold Exchange',
          gross_weight: Number(exchange.gross_weight || 0),
          melting_purity_percent: Number(exchange.melting_purity_percent || 0),
          rate_per_gram: Number(exchange.rate_per_gram || 0),
          credit_amount: exchangeDeduction,
        };
      }

      // 5. Final invoice breakdown
      const numDiscount = Number(discount || 0);
      const taxableAmount = Math.max(0, totalMetalValue + totalMakingCharges - exchangeDeduction - numDiscount);
      const gstAmount = Math.round(taxableAmount * 0.03); // 3% GST (1.5% CGST + 1.5% SGST)
      const grandTotal = taxableAmount + gstAmount;

      const numPaid = Math.min(grandTotal, Number(paid_amount || 0));
      const dueBalance = Math.max(0, grandTotal - numPaid);

      let paymentStatus: 'PAID' | 'PARTIAL' | 'DUE' = 'PAID';
      if (dueBalance === 0) {
        paymentStatus = 'PAID';
      } else if (numPaid > 0) {
        paymentStatus = 'PARTIAL';
      } else {
        paymentStatus = 'DUE';
      }

      // 6. Insert Receipt
      await tx.query(
        `INSERT INTO receipts (
          id, receipt_number, public_token, customer_id, customer_name, customer_phone, customer_address,
          metal_value, making_charges, exchange_deduction, discount, taxable_amount, gst_amount,
          grand_total, paid_amount, due_balance, payment_mode, payment_status, due_date, notes, created_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21
        )`,
        [
          receiptId,
          receiptNumber,
          publicToken,
          effectiveCustomerId,
          customer_name,
          customer_phone,
          customer_address || 'Naubatpur',
          totalMetalValue,
          totalMakingCharges,
          exchangeDeduction,
          numDiscount,
          taxableAmount,
          gstAmount,
          grandTotal,
          numPaid,
          dueBalance,
          payment_mode,
          paymentStatus,
          due_date,
          notes,
          nowIso,
        ]
      );

      // 7. Insert Line Items
      for (const item of processedItems) {
        await tx.query(
          `INSERT INTO receipt_items (
            id, receipt_id, item_type, name, hindi_name, purity, huid, tag_number,
            gross_weight, net_weight, metal_rate, metal_value, making_charge_type,
            making_charge_rate, making_charge_total, total_price
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16
          )`,
          [
            item.id,
            receiptId,
            item.item_type,
            item.name,
            item.hindi_name,
            item.purity,
            item.huid,
            item.tag_number,
            item.gross_weight,
            item.net_weight,
            item.metal_rate,
            item.metal_value,
            item.making_charge_type,
            item.making_charge_rate,
            item.making_charge_total,
            item.total_price,
          ]
        );
      }

      // 8. Insert Exchange if present
      if (processedExchange) {
        await tx.query(
          `INSERT INTO receipt_adjustments (
            id, receipt_id, description, gross_weight, melting_purity_percent, rate_per_gram, credit_amount
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            processedExchange.id,
            receiptId,
            processedExchange.description,
            processedExchange.gross_weight,
            processedExchange.melting_purity_percent,
            processedExchange.rate_per_gram,
            processedExchange.credit_amount,
          ]
        );
      }

      // 9. Payment Record
      let paymentId: string | null = null;
      if (numPaid > 0) {
        paymentId = `pay_${Date.now()}`;
        await tx.query(
          `INSERT INTO payments (id, receipt_id, customer_id, amount, payment_mode, reference_note, payment_type, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [paymentId, receiptId, effectiveCustomerId, numPaid, payment_mode, `Bill #${receiptNumber}`, 'BILL_PAYMENT', nowIso]
        );
      }

      // 10. Update Customer Khata & Ledger
      const currentCust = (await tx.query('SELECT khata_balance, total_purchases FROM customers WHERE id = $1', [effectiveCustomerId])).rows[0];
      const prevBalance = Number(currentCust?.khata_balance || 0);
      const prevPurchases = Number(currentCust?.total_purchases || 0);

      const newKhataBalance = prevBalance + dueBalance;
      const newPurchases = prevPurchases + grandTotal;

      await tx.query(
        `UPDATE customers
         SET khata_balance = $1, total_purchases = $2, is_regular = 1
         WHERE id = $3`,
        [newKhataBalance, newPurchases, effectiveCustomerId]
      );

      // Ledger Debit (Invoice issued)
      if (dueBalance > 0) {
        await tx.query(
          `INSERT INTO customer_ledger (id, customer_id, receipt_id, payment_id, entry_type, amount, balance_after, description, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            `ledg_${Date.now()}_1`,
            effectiveCustomerId,
            receiptId,
            null,
            'DEBIT',
            dueBalance,
            newKhataBalance,
            `Bill #${receiptNumber} - उधार (Due added)`,
            nowIso,
          ]
        );
      }

      // Return complete created receipt
      return {
        id: receiptId,
        receipt_number: receiptNumber,
        public_token: publicToken,
        customer_id: effectiveCustomerId,
        customer_name,
        customer_phone,
        customer_address: customer_address || 'Naubatpur',
        metal_value: totalMetalValue,
        making_charges: totalMakingCharges,
        exchange_deduction: exchangeDeduction,
        discount: numDiscount,
        taxable_amount: taxableAmount,
        gst_amount: gstAmount,
        grand_total: grandTotal,
        paid_amount: numPaid,
        due_balance: dueBalance,
        payment_mode,
        payment_status: paymentStatus,
        due_date,
        notes,
        created_at: nowIso,
        items: processedItems,
        exchange: processedExchange,
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err: any) {
    console.error('Receipt creation failed in transaction:', err);
    return NextResponse.json({ error: err.message || 'Transaction failed' }, { status: 500 });
  }
}
