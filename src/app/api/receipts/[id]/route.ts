import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { query, transaction, getDatabaseType } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';
import { getAdminSession } from '@/lib/auth';
import { amountInWordsIndian, computeAutoRoundOff, isReturnItem, isSilverItem } from '@/lib/number-to-words';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await initializeDatabase();
  const receiptIdOrToken = params.id;

  const receiptRes = await query(
    `SELECT r.*, c.customer_code as joined_customer_code, c.email as customer_email
     FROM receipts r
     LEFT JOIN customers c ON c.id = r.customer_id
     WHERE r.id = $1 OR r.receipt_number = $1 OR r.public_token = $1`,
    [receiptIdOrToken]
  );

  if (receiptRes.rows.length === 0) {
    return NextResponse.json({ error: 'Receipt not found' }, { status: 404 });
  }

  const rawReceipt = receiptRes.rows[0];
  const receipt = {
    ...rawReceipt,
    customer_code: rawReceipt.customer_code ?? rawReceipt.joined_customer_code ?? null,
  };

  const itemsRes = await query(
    'SELECT * FROM receipt_items WHERE receipt_id = $1 ORDER BY COALESCE(sr_no, 1) ASC, id ASC',
    [receipt.id]
  );

  const adjRes = await query('SELECT * FROM receipt_adjustments WHERE receipt_id = $1', [receipt.id]);

  const payRes = await query(
    'SELECT * FROM dues_payments WHERE receipt_id = $1 ORDER BY created_at ASC',
    [receipt.id]
  );

  const shopRes = await query('SELECT * FROM shops LIMIT 1');

  return NextResponse.json({
    receipt,
    items: itemsRes.rows,
    adjustments: adjRes.rows,
    payments: payRes.rows,
    shop: shopRes.rows[0] || null,
  });
}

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
    `SELECT id, receipt_number, customer_id, old_dues, final_dues, memo_type
     FROM receipts WHERE id = $1 OR receipt_number = $1`,
    [receiptIdOrNumber]
  );

  if (check.rows.length === 0) {
    return NextResponse.json({ error: 'रसीद नहीं मिली (Receipt not found)' }, { status: 404 });
  }

  const rec = check.rows[0];

  try {
    await transaction(async (tx) => {
      await tx.query('DELETE FROM customer_ledger WHERE receipt_id = $1', [rec.id]);
      await tx.query('DELETE FROM dues_payments WHERE receipt_id = $1', [rec.id]);
      await tx.query('DELETE FROM payments WHERE receipt_id = $1', [rec.id]);
      await tx.query('DELETE FROM receipt_adjustments WHERE receipt_id = $1', [rec.id]);
      await tx.query('DELETE FROM receipt_items WHERE receipt_id = $1', [rec.id]);
      await tx.query('DELETE FROM receipts WHERE id = $1', [rec.id]);

      // Restore customer's running balance to latest remaining receipt or old_dues
      const latestRec = await tx.query(
        `SELECT final_dues, due_balance, last_deposit_date FROM receipts
         WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [rec.customer_id]
      );
      const restoredDue =
        latestRec.rows.length > 0
          ? Number(latestRec.rows[0].final_dues ?? latestRec.rows[0].due_balance ?? 0)
          : Number(rec.old_dues ?? 0);
      const restoredLdt =
        latestRec.rows.length > 0 ? latestRec.rows[0].last_deposit_date : null;

      await tx.query(
        `UPDATE customers SET running_due_balance = $1, khata_balance = $2, last_deposit_date = $3 WHERE id = $4`,
        [restoredDue, restoredDue, restoredLdt, rec.customer_id]
      );
    });

    return NextResponse.json({
      success: true,
      message: `रसीद #${rec.receipt_number} सफलतापूर्वक हटा दी गई (Receipt deleted successfully)`,
    });
  } catch (err: any) {
    console.error('Error deleting receipt:', err);
    return NextResponse.json(
      { error: err.message || 'रसीद हटाने में विफल (Failed to delete receipt)' },
      { status: 500 }
    );
  }
}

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
    memo_type,
    items,
    discount_amount,
    discount = 0,
    round_off: requestedRoundOff,
    apply_gst = false,
    old_dues,
    amount_received,
    paid_amount = 0,
    final_dues: requestedFinalDues,
    manual_dues_override = false,
    payment_mode = 'CASH',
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
  const effectiveMemoType = 'CASH MEMO';

  try {
    const updated = await transaction(async (tx) => {
      let totalGrossWt = 0;
      let totalNetWt = 0;
      let totalMetalValue = 0;
      let totalMakingCharges = 0;
      let itemsSubtotal = 0;

      const processedItems = items.map((item: any, idx: number) => {
        const srNo = Number(item.sr_no ?? idx + 1);
        const desc = String(item.description || item.name || 'Gold Ornament').trim();
        const purity = item.purity || '22K (916)';
        const pcs = Math.max(0, Math.round(Number(item.pcs ?? 1)));
        const isReturn = isReturnItem(purity, desc);
        let grossWt = Number(item.gross_wt ?? item.gross_weight ?? 0);
        const lessWt = Number(item.less_wt ?? 0);
        if (isReturn && grossWt > 0) {
          grossWt = -grossWt;
        }
        const computedNet =
          grossWt < 0
            ? Number((-(Math.max(0, Math.abs(grossWt) - lessWt))).toFixed(3))
            : Number((grossWt - lessWt).toFixed(3));
        let netWt =
          item.net_wt !== undefined && item.net_wt !== null
            ? Number(item.net_wt)
            : item.net_weight !== undefined && item.net_weight !== null
            ? Number(item.net_weight)
            : computedNet;
        if (isReturn && netWt > 0) {
          netWt = -netWt;
        }
        const rate = Number(item.rate ?? item.metal_rate ?? 0);
        const makingType = isReturn
          ? 'percent'
          : item.making_charge_type === 'per_gram' || item.making_charge_type === 'percent'
          ? item.making_charge_type
          : 'flat';
        const makingRate = isReturn ? 0 : Number(item.making_charge_rate ?? item.making_charge ?? 0);
        const metalVal = Number((netWt * rate).toFixed(2));
        const makingCharge = isReturn
          ? 0
          : makingType === 'percent'
            ? Number((Math.abs(metalVal) * (Math.max(0, makingRate) / 100)).toFixed(2))
            : makingType === 'per_gram' && makingRate > 0
            ? Number((Math.abs(netWt) * makingRate).toFixed(2))
            : item.making_charge !== undefined && item.making_charge !== null
            ? Number(item.making_charge)
            : Number(makingRate.toFixed(2));

        const computedAmt = Number((metalVal + (netWt < 0 ? -Math.abs(makingCharge) : makingCharge)).toFixed(2));
        let amount =
          item.manual_amount_override && item.amount !== undefined
            ? Number(Number(item.amount).toFixed(2))
            : computedAmt;
        if (isReturn && amount > 0) {
          amount = -amount;
        }

        totalGrossWt += grossWt;
        totalNetWt += netWt;
        totalMetalValue += metalVal;
        totalMakingCharges += makingCharge;
        itemsSubtotal += amount;

        return {
          id: crypto.randomUUID(),
          sr_no: srNo,
          item_type: isSilverItem(purity, desc) ? 'silver' : 'gold',
          name: desc,
          description: desc,
          purity,
          huid: item.huid || null,
          pcs,
          gross_wt: Number(grossWt.toFixed(3)),
          less_wt: Number(lessWt.toFixed(3)),
          net_wt: Number(netWt.toFixed(3)),
          rate: Number(rate.toFixed(2)),
          metal_value: metalVal,
          making_charge_type: makingType,
          making_charge_rate: Number(makingRate.toFixed(2)),
          making_charge: Number(makingCharge.toFixed(2)),
          amount: Number(amount.toFixed(2)),
          manual_amount_override: Boolean(item.manual_amount_override),
        };
      });

      totalGrossWt = Number(totalGrossWt.toFixed(3));
      totalNetWt = Number(totalNetWt.toFixed(3));
      itemsSubtotal = Number(itemsSubtotal.toFixed(2));

      const numDiscount = Math.max(0, Number(discount_amount ?? discount ?? 0));
      const afterDiscount = itemsSubtotal >= 0 ? Math.max(0, itemsSubtotal - numDiscount) : itemsSubtotal - numDiscount;
      const gstAmount = apply_gst && afterDiscount > 0 ? Number((afterDiscount * 0.03).toFixed(2)) : 0;
      const rawCurrentBill = afterDiscount + gstAmount;

      const autoRo = computeAutoRoundOff(rawCurrentBill);
      const roundOff =
        requestedRoundOff !== undefined && requestedRoundOff !== null && requestedRoundOff !== ''
          ? Number(Number(requestedRoundOff).toFixed(2))
          : autoRo.roundOff;

      const currentBillTotal = Number((rawCurrentBill + roundOff).toFixed(2));
      const effectiveOldDues =
        old_dues !== undefined && old_dues !== null
          ? Number(Number(old_dues).toFixed(2))
          : Number(existingReceipt.old_dues ?? 0);

      const combinedTotal = Number((currentBillTotal + effectiveOldDues).toFixed(2));
      const numPaid = Math.max(0, Number(amount_received ?? paid_amount ?? 0));

      const finalDues =
        manual_dues_override && requestedFinalDues !== undefined && requestedFinalDues !== null
          ? Number(Number(requestedFinalDues).toFixed(2))
          : Number(Math.max(0, combinedTotal - numPaid).toFixed(2));

      const effectiveDate = existingReceipt.issued_date || new Date().toISOString().split('T')[0];
      const newLdt = numPaid > 0 ? effectiveDate : existingReceipt.last_deposit_date;
      const amountInWords = amountInWordsIndian(currentBillTotal);

      let paymentStatus: 'PAID' | 'PARTIAL' | 'DUE' = 'PAID';
      if (finalDues <= 0) paymentStatus = 'PAID';
      else if (numPaid > 0) paymentStatus = 'PARTIAL';
      else paymentStatus = 'DUE';

      const isPg = getDatabaseType() === 'postgres';
      const toDbBool = (v: boolean) => (isPg ? Boolean(v) : v ? 1 : 0);

      await tx.query(
        `UPDATE receipts
         SET memo_type = $1,
             customer_name = $2,
             customer_phone = $3,
             customer_address = $4,
             total_gross_wt = $5,
             total_net_wt = $6,
             items_subtotal = $7,
             metal_value = $8,
             making_charges = $9,
             discount = $10,
             discount_amount = $11,
             round_off = $12,
             taxable_amount = $13,
             apply_gst = $14,
             gst_amount = $15,
             current_bill_total = $16,
             grand_total = $17,
             old_dues = $18,
             combined_total = $19,
             paid_amount = $20,
             amount_received = $21,
             last_deposit_date = $22,
             due_balance = $23,
             final_dues = $24,
             manual_dues_override = $25,
             amount_in_words = $26,
             payment_mode = $27,
             payment_status = $28,
             notes = $29
         WHERE id = $30`,
        [
          effectiveMemoType,
          customer_name.trim(),
          customer_phone?.trim() || existingReceipt.customer_phone,
          customer_address?.trim() || existingReceipt.customer_address,
          totalGrossWt,
          totalNetWt,
          itemsSubtotal,
          Math.round(totalMetalValue),
          Math.round(totalMakingCharges),
          numDiscount,
          numDiscount,
          roundOff,
          afterDiscount,
          toDbBool(Boolean(apply_gst)),
          gstAmount,
          currentBillTotal,
          currentBillTotal,
          effectiveOldDues,
          combinedTotal,
          numPaid,
          numPaid,
          newLdt,
          finalDues,
          finalDues,
          toDbBool(Boolean(manual_dues_override)),
          amountInWords,
          payment_mode,
          paymentStatus,
          notes,
          receiptId,
        ]
      );

      await tx.query('DELETE FROM receipt_items WHERE receipt_id = $1', [receiptId]);
      for (const it of processedItems) {
        await tx.query(
          `INSERT INTO receipt_items (
            id, receipt_id, sr_no, item_type, name, description, purity, huid, pcs,
            gross_weight, gross_wt, less_wt, net_weight, net_wt,
            metal_rate, rate, metal_value,
            making_charge_type, making_charge_rate, making_charge_total, making_charge,
            total_price, amount, manual_amount_override
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9,
            $10, $11, $12, $13, $14,
            $15, $16, $17,
            $18, $19, $20, $21,
            $22, $23, $24
          )`,
          [
            it.id,
            receiptId,
            it.sr_no,
            it.item_type,
            it.name,
            it.description,
            it.purity,
            it.huid,
            it.pcs,
            it.gross_wt,
            it.gross_wt,
            it.less_wt,
            it.net_wt,
            it.net_wt,
            it.rate,
            it.rate,
            it.metal_value,
            it.making_charge_type,
            it.making_charge_rate,
            it.making_charge,
            it.making_charge,
            it.amount,
            it.amount,
            toDbBool(Boolean(it.manual_amount_override)),
          ]
        );
      }

      await tx.query('DELETE FROM customer_ledger WHERE receipt_id = $1', [receiptId]);
      await tx.query('DELETE FROM dues_payments WHERE receipt_id = $1', [receiptId]);
      await tx.query('DELETE FROM payments WHERE receipt_id = $1', [receiptId]);
      let updatedPayId: string | null = null;
      if (numPaid > 0) {
        updatedPayId = crypto.randomUUID();
        const nowIso = new Date().toISOString();
        await tx.query(
          `INSERT INTO dues_payments (id, receipt_id, customer_id, amount_paid, payment_mode, paid_date, note, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [updatedPayId, receiptId, existingReceipt.customer_id, numPaid, payment_mode, effectiveDate, `Memo #${existingReceipt.receipt_number} (Updated)`, nowIso]
        );
        await tx.query(
          `INSERT INTO payments (id, receipt_id, customer_id, amount, payment_mode, reference_note, payment_type, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [updatedPayId, receiptId, existingReceipt.customer_id, numPaid, payment_mode, `Memo #${existingReceipt.receipt_number} (Updated)`, 'BILL_PAYMENT', nowIso]
        );
      }

      // Update customer running balance
      await tx.query(
        `UPDATE customers
         SET running_due_balance = $1,
             khata_balance = $2,
             last_deposit_date = COALESCE($3, last_deposit_date),
             updated_at = $4
         WHERE id = $5`,
        [finalDues, finalDues, newLdt, new Date().toISOString(), existingReceipt.customer_id]
      );

      // Record updated ledger audit entry
      await tx.query(
        `INSERT INTO customer_ledger (id, customer_id, receipt_id, payment_id, entry_type, amount, balance_after, description, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          crypto.randomUUID(),
          existingReceipt.customer_id,
          receiptId,
          updatedPayId,
          finalDues > 0 ? 'DEBIT' : 'CREDIT',
          Math.abs(currentBillTotal),
          finalDues,
          `${effectiveMemoType} #${existingReceipt.receipt_number} (Updated: Bill ₹${currentBillTotal}, Paid ₹${numPaid})`,
          new Date().toISOString(),
        ]
      );

      const updatedRes = await tx.query(
        `SELECT r.*, c.customer_code as joined_customer_code, c.email as customer_email
         FROM receipts r
         LEFT JOIN customers c ON c.id = r.customer_id
         WHERE r.id = $1`,
        [receiptId]
      );
      const rawUpdated = updatedRes.rows[0];
      return {
        ...rawUpdated,
        customer_code: rawUpdated.customer_code ?? rawUpdated.joined_customer_code ?? null,
        items: processedItems,
      };
    });

    return NextResponse.json({
      success: true,
      message: 'रसीद सफलतापूर्वक संशोधित की गई (Receipt updated successfully)',
      receipt: updated,
      items: updated?.items || [],
    });
  } catch (err: any) {
    console.error('Error updating receipt:', err);
    return NextResponse.json(
      { error: err.message || 'रसीद संशोधित करने में विफल (Failed to update receipt)' },
      { status: 500 }
    );
  }
}
