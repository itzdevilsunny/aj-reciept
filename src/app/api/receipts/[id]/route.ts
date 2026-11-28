import { NextResponse } from 'next/server';
import { query, transaction } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';
import { getAdminSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  await initializeDatabase();
  const receiptIdOrToken = params.id;

  // Search by ID, receipt_number, or public_token
  const receiptRes = await query(
    `SELECT * FROM receipts
     WHERE id = $1 OR receipt_number = $1 OR public_token = $1`,
    [receiptIdOrToken]
  );

  if (receiptRes.rows.length === 0) {
    return NextResponse.json({ error: 'Receipt not found' }, { status: 404 });
  }

  const receipt = receiptRes.rows[0];

  // Fetch items
  const itemsRes = await query(
    'SELECT * FROM receipt_items WHERE receipt_id = $1 ORDER BY id ASC',
    [receipt.id]
  );

  // Fetch adjustments
  const adjRes = await query('SELECT * FROM receipt_adjustments WHERE receipt_id = $1', [receipt.id]);

  // Fetch payments
  const payRes = await query(
    'SELECT * FROM payments WHERE receipt_id = $1 ORDER BY created_at ASC',
    [receipt.id]
  );

  // Fetch shop profile
  const shopRes = await query('SELECT * FROM shops LIMIT 1');

  return NextResponse.json({
    receipt,
    items: itemsRes.rows,
    adjustments: adjRes.rows,
    payments: payRes.rows,
    shop: shopRes.rows[0] || null,
  });
}

/**
 * DELETE /api/receipts/[id] - ADMIN ONLY
 * Permanently removes a receipt and all associated records.
 */
export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  await initializeDatabase();

  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: 'अनधिकृत: केवल व्यवस्थापक ही रसीद हटा सकते हैं (Admin login required)' },
      { status: 401 }
    );
  }

  const receiptIdOrNumber = params.id;

  const check = await query(
    `SELECT id, receipt_number FROM receipts WHERE id = $1 OR receipt_number = $1`,
    [receiptIdOrNumber]
  );

  if (check.rows.length === 0) {
    return NextResponse.json({ error: 'रसीद नहीं मिली (Receipt not found)' }, { status: 404 });
  }

  const receiptId = check.rows[0].id;
  const receiptNumber = check.rows[0].receipt_number;

  try {
    await transaction(async (tx) => {
      await tx.query('DELETE FROM receipt_items WHERE receipt_id = $1', [receiptId]);
      await tx.query('DELETE FROM receipt_adjustments WHERE receipt_id = $1', [receiptId]);
      await tx.query('DELETE FROM payments WHERE receipt_id = $1', [receiptId]);
      await tx.query('DELETE FROM customer_ledger WHERE receipt_id = $1', [receiptId]);
      await tx.query('DELETE FROM receipts WHERE id = $1', [receiptId]);
    });

    return NextResponse.json({
      success: true,
      message: `रसीद #${receiptNumber} सफलतापूर्वक हटा दी गई (Receipt deleted successfully)`,
    });
  } catch (err: any) {
    console.error('Error deleting receipt:', err);
    return NextResponse.json(
      { error: err.message || 'रसीद हटाने में विफल (Failed to delete receipt)' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/receipts/[id] - ADMIN ONLY
 * Updates customer details, items, gold/silver rates, making charges, and paid amount.
 */
export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  await initializeDatabase();

  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: 'अनधिकृत: केवल व्यवस्थापक ही रसीद संशोधित कर सकते हैं (Admin login required)' },
      { status: 401 }
    );
  }

  const receiptIdOrNumber = params.id;
  const body = await request.json();

  const {
    customer_name,
    customer_phone,
    customer_address,
    items,
    exchange,
    discount = 0,
    paid_amount = 0,
    payment_mode = 'Cash',
    apply_gst = true,
    notes = null,
  } = body;

  if (!customer_name || !items || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json(
      { error: 'ग्राहक का नाम और आभूषण सूची आवश्यक है (Missing customer name or items)' },
      { status: 400 }
    );
  }

  const existingRes = await query(
    `SELECT * FROM receipts WHERE id = $1 OR receipt_number = $1`,
    [receiptIdOrNumber]
  );

  if (existingRes.rows.length === 0) {
    return NextResponse.json({ error: 'रसीद नहीं मिली (Receipt not found)' }, { status: 404 });
  }

  const existingReceipt = existingRes.rows[0];
  const receiptId = existingReceipt.id;

  try {
    const updated = await transaction(async (tx) => {
      // 1. Line items calculations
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
          id: item.id || `item_${Date.now()}_${idx}`,
          receipt_id: receiptId,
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

      // 2. Old gold exchange calculation
      let exchangeDeduction = 0;
      let processedExchange: any = null;
      if (exchange && Number(exchange.credit_amount || 0) > 0) {
        exchangeDeduction = Number(exchange.credit_amount);
        processedExchange = {
          id: `adj_${Date.now()}`,
          receipt_id: receiptId,
          description: exchange.description || 'Old Gold Exchange',
          gross_weight: Number(exchange.gross_weight || 0),
          melting_purity_percent: Number(exchange.melting_purity_percent || 0),
          rate_per_gram: Number(exchange.rate_per_gram || 0),
          credit_amount: exchangeDeduction,
        };
      }

      // 3. Tax and Grand Total
      const numDiscount = Math.max(0, Number(discount || 0));
      const taxableAmount = Math.max(
        0,
        totalMetalValue + totalMakingCharges - exchangeDeduction - numDiscount
      );
      const gstAmount = apply_gst ? Math.round(taxableAmount * 0.03) : 0;
      const grandTotal = taxableAmount + gstAmount;

      const numPaid = Math.max(0, Number(paid_amount || 0));
      const dueBalance = Math.max(0, grandTotal - numPaid);

      let paymentStatus: 'PAID' | 'PARTIAL' | 'DUE' = 'PAID';
      if (dueBalance === 0) {
        paymentStatus = 'PAID';
      } else if (numPaid > 0) {
        paymentStatus = 'PARTIAL';
      } else {
        paymentStatus = 'DUE';
      }

      // 4. Update receipts table
      await tx.query(
        `UPDATE receipts
         SET customer_name = $1,
             customer_phone = $2,
             customer_address = $3,
             metal_value = $4,
             making_charges = $5,
             exchange_deduction = $6,
             discount = $7,
             taxable_amount = $8,
             gst_amount = $9,
             grand_total = $10,
             paid_amount = $11,
             due_balance = $12,
             payment_mode = $13,
             payment_status = $14,
             notes = $15
         WHERE id = $16`,
        [
          customer_name.trim(),
          customer_phone?.trim() || existingReceipt.customer_phone,
          customer_address?.trim() || existingReceipt.customer_address,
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
          notes,
          receiptId,
        ]
      );

      // 5. Replace items
      await tx.query('DELETE FROM receipt_items WHERE receipt_id = $1', [receiptId]);
      for (const it of processedItems) {
        await tx.query(
          `INSERT INTO receipt_items (
            id, receipt_id, item_type, name, hindi_name, purity, huid, tag_number,
            gross_weight, net_weight, metal_rate, metal_value,
            making_charge_type, making_charge_rate, making_charge_total, total_price
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16
          )`,
          [
            it.id,
            it.receipt_id,
            it.item_type,
            it.name,
            it.hindi_name,
            it.purity,
            it.huid,
            it.tag_number,
            it.gross_weight,
            it.net_weight,
            it.metal_rate,
            it.metal_value,
            it.making_charge_type,
            it.making_charge_rate,
            it.making_charge_total,
            it.total_price,
          ]
        );
      }

      // 6. Replace adjustments if any
      await tx.query('DELETE FROM receipt_adjustments WHERE receipt_id = $1', [receiptId]);
      if (processedExchange) {
        await tx.query(
          `INSERT INTO receipt_adjustments (
            id, receipt_id, description, gross_weight, melting_purity_percent, rate_per_gram, credit_amount
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            processedExchange.id,
            processedExchange.receipt_id,
            processedExchange.description,
            processedExchange.gross_weight,
            processedExchange.melting_purity_percent,
            processedExchange.rate_per_gram,
            processedExchange.credit_amount,
          ]
        );
      }

      // 7. Update payments
      await tx.query('DELETE FROM payments WHERE receipt_id = $1', [receiptId]);
      if (numPaid > 0) {
        await tx.query(
          `INSERT INTO payments (id, receipt_id, customer_id, amount, payment_mode, reference_note, payment_type, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            `pay_${Date.now()}`,
            receiptId,
            existingReceipt.customer_id,
            numPaid,
            payment_mode,
            `Bill #${existingReceipt.receipt_number} (Updated)`,
            'BILL_PAYMENT',
            new Date().toISOString(),
          ]
        );
      }

      // 8. Fetch updated receipt
      const updatedRes = await tx.query('SELECT * FROM receipts WHERE id = $1', [receiptId]);
      return updatedRes.rows[0];
    });

    return NextResponse.json({
      success: true,
      message: 'रसीद सफलतापूर्वक संशोधित की गई (Receipt updated successfully)',
      receipt: updated,
    });
  } catch (err: any) {
    console.error('Error updating receipt:', err);
    return NextResponse.json(
      { error: err.message || 'रसीद संशोधित करने में विफल (Failed to update receipt)' },
      { status: 500 }
    );
  }
}
