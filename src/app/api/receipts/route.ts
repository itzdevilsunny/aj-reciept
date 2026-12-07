import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { query, transaction, getDatabaseType } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';
import { getAdminSession } from '@/lib/auth';
import {
  amountInWordsIndian,
  computeAutoRoundOff,
  formatTimeHHMMSS,
  isReturnItem,
  isSilverItem,
} from '@/lib/number-to-words';

export const dynamic = 'force-dynamic';

async function getNextReceiptSerial(executor: { query: typeof query }): Promise<string> {
  const res = await executor.query(
    `SELECT receipt_number FROM receipts ORDER BY created_at DESC LIMIT 200`
  );
  let maxNum = 0;
  for (const row of res.rows) {
    const rn = String(row.receipt_number || '').trim();
    if (/^\d+$/.test(rn)) {
      maxNum = Math.max(maxNum, Number(rn));
    } else {
      const m = rn.match(/-(\d+)$/);
      if (m) {
        maxNum = Math.max(maxNum, Number(m[1]));
      }
    }
  }
  return String(maxNum + 1);
}

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await initializeDatabase();
  const { searchParams } = new URL(request.url);

  if (searchParams.get('nextNumber') === '1') {
    const nextNumber = await getNextReceiptSerial({ query });
    return NextResponse.json({ nextNumber });
  }

  const limit = Number(searchParams.get('limit') || 50);

  const res = await query(
    `SELECT r.*,
      c.customer_code as joined_customer_code,
      c.email as customer_email,
      (SELECT COALESCE(description, name) FROM receipt_items WHERE receipt_id = r.id ORDER BY COALESCE(sr_no, 1) ASC, id ASC LIMIT 1) as first_item_name,
      (SELECT purity FROM receipt_items WHERE receipt_id = r.id ORDER BY COALESCE(sr_no, 1) ASC, id ASC LIMIT 1) as first_item_purity
     FROM receipts r
     LEFT JOIN customers c ON c.id = r.customer_id
     ORDER BY r.created_at DESC
     LIMIT $1`,
    [limit]
  );

  // Batch-load all line items so Saved Bills list & WhatsApp/Email shares include every product on each receipt
  const receiptIds = res.rows.map((r: any) => r.id).filter(Boolean);
  const itemsByReceiptId: Record<string, any[]> = {};
  if (receiptIds.length > 0) {
    const placeholders = receiptIds.map((_, i) => `$${i + 1}`).join(', ');
    const itemsRes = await query(
      `SELECT * FROM receipt_items WHERE receipt_id IN (${placeholders}) ORDER BY COALESCE(sr_no, 1) ASC, id ASC`,
      receiptIds
    );
    for (const item of itemsRes.rows) {
      if (!itemsByReceiptId[item.receipt_id]) {
        itemsByReceiptId[item.receipt_id] = [];
      }
      itemsByReceiptId[item.receipt_id].push(item);
    }
  }

  const rows = res.rows.map((r: any) => ({
    ...r,
    customer_code: r.customer_code ?? r.joined_customer_code ?? null,
    items: itemsByReceiptId[r.id] || [],
  }));

  return NextResponse.json(rows);
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized. Admin login required.' }, { status: 401 });
  }

  await initializeDatabase();
  const body = await request.json();

  const {
    customer_id,
    customer_code,
    customer_name,
    customer_phone,
    customer_email,
    customer_address,
    memo_type = 'CASH MEMO',
    receipt_number: requestedReceiptNumber,
    issued_date,
    issued_time,
    items,
    discount_amount = 0,
    discount = 0,
    round_off: requestedRoundOff,
    apply_gst = false,
    old_dues: requestedOldDues,
    amount_received: requestedAmountReceived,
    paid_amount = 0,
    final_dues: requestedFinalDues,
    manual_dues_override = false,
    payment_mode = 'CASH',
    notes = null,
  } = body;

  if (!customer_name || !String(customer_name).trim()) {
    return NextResponse.json({ error: 'ग्राहक का नाम आवश्यक है (Customer name is required).' }, { status: 400 });
  }
  if (!items || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: 'कम से कम एक आभूषण जोड़ें (At least one item is required).' }, { status: 400 });
  }

  const effectiveMemoType = 'CASH MEMO';

  // Validate 8-column line items (allow negative gross_wt for old gold deductions/returns!)
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const desc = (it.description || it.name || '').trim();
    if (!desc) {
      return NextResponse.json(
        { error: `Item #${i + 1}: Description is required.` },
        { status: 400 }
      );
    }
    const pcs = Number(it.pcs ?? 1);
    const gross = Number(it.gross_wt ?? it.gross_weight ?? 0);
    const rate = Number(it.rate ?? it.metal_rate ?? 0);
    if (isNaN(pcs) || pcs < 0) {
      return NextResponse.json({ error: `Item #${i + 1}: Pcs cannot be negative.` }, { status: 400 });
    }
    if (isNaN(gross)) {
      return NextResponse.json({ error: `Item #${i + 1}: Invalid gross weight.` }, { status: 400 });
    }
    if (isNaN(rate) || rate < 0) {
      return NextResponse.json({ error: `Item #${i + 1}: Rate cannot be negative.` }, { status: 400 });
    }
  }

  const numDiscount = Math.max(0, Number(discount_amount ?? discount ?? 0));
  const numAmountReceived = Math.max(0, Number(requestedAmountReceived ?? paid_amount ?? 0));
  if (isNaN(numDiscount) || isNaN(numAmountReceived)) {
    return NextResponse.json({ error: 'Invalid discount or amount received.' }, { status: 400 });
  }

  const cleanPhone = String(customer_phone || '').trim() || '9999999999';
  const cleanAddress = String(customer_address || '').trim() || 'Naubatpur';
  const cleanEmail = customer_email ? String(customer_email).trim() : null;
  const now = new Date();
  const nowIso = now.toISOString();
  const effectiveDate = issued_date || nowIso.split('T')[0];
  const effectiveTime = issued_time || formatTimeHHMMSS(now);

  try {
    const result = await transaction(async (tx) => {
      // 1. Resolve shop ID
      const shopRes = await tx.query('SELECT id FROM shops LIMIT 1');
      let shopId = shopRes.rows[0]?.id;
      if (!shopId) {
        shopId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO shops (id, name_hi, name_en, proprietor_name, address, phone, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            shopId,
            'अनन्या ज्वेलर्स',
            'ANANYA JEWELLERS',
            'Arun Kumar (अरुण कुमार)',
            'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109',
            '+91 7488545091',
            nowIso,
          ]
        );
      }

      // 2. Resolve or create customer + get running_due_balance & LDT
      let effectiveCustomerId = customer_id || null;
      let resolvedCustomerCode: number | null = customer_code ? Number(customer_code) : null;
      let customerPrevDue = 0;
      let customerPrevLdt: string | null = null;
      let customerPrevPurchases = 0;

      if (effectiveCustomerId) {
        const custRes = await tx.query(
          `SELECT id, customer_code, COALESCE(running_due_balance, khata_balance, 0) as due,
                  last_deposit_date, COALESCE(total_purchases, 0) as total_purchases
           FROM customers WHERE id = $1`,
          [effectiveCustomerId]
        );
        if (custRes.rows.length > 0) {
          const row = custRes.rows[0];
          resolvedCustomerCode = resolvedCustomerCode ?? (row.customer_code ? Number(row.customer_code) : null);
          customerPrevDue = Number(row.due || 0);
          customerPrevLdt = row.last_deposit_date || null;
          customerPrevPurchases = Number(row.total_purchases || 0);

          // Sync any edited contact info
          await tx.query(
            `UPDATE customers SET name = $1, phone = $2, email = COALESCE($3, email),
             address = $4, village_address = $4, updated_at = $5 WHERE id = $6`,
            [customer_name.trim(), cleanPhone, cleanEmail, cleanAddress, nowIso, effectiveCustomerId]
          );
        } else {
          effectiveCustomerId = null;
        }
      }

      if (!effectiveCustomerId && !/^(\d)\1{9}$/.test(cleanPhone.replace(/\D/g, ''))) {
        const custCheck = await tx.query(
          `SELECT id, customer_code, COALESCE(running_due_balance, khata_balance, 0) as due,
                  last_deposit_date, COALESCE(total_purchases, 0) as total_purchases
           FROM customers WHERE phone = $1 LIMIT 1`,
          [cleanPhone]
        );
        if (custCheck.rows.length > 0) {
          const row = custCheck.rows[0];
          effectiveCustomerId = row.id;
          resolvedCustomerCode = resolvedCustomerCode ?? (row.customer_code ? Number(row.customer_code) : null);
          customerPrevDue = Number(row.due || 0);
          customerPrevLdt = row.last_deposit_date || null;
          customerPrevPurchases = Number(row.total_purchases || 0);
        }
      }

      if (!effectiveCustomerId) {
        effectiveCustomerId = crypto.randomUUID();
        if (!resolvedCustomerCode || resolvedCustomerCode <= 0) {
          const maxRes = await tx.query('SELECT COALESCE(MAX(customer_code), 1000) as max_code FROM customers');
          resolvedCustomerCode = Math.max(1000, Number(maxRes.rows[0]?.max_code || 1000)) + 1;
        }
        await tx.query(
          `INSERT INTO customers (
            id, customer_code, name, phone, email, village_address, address,
            is_regular, total_purchases, khata_balance, running_due_balance, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, 1, 0, 0, 0, $8, $9)`,
          [
            effectiveCustomerId,
            resolvedCustomerCode,
            customer_name.trim(),
            cleanPhone,
            cleanEmail,
            cleanAddress,
            cleanAddress,
            nowIso,
            nowIso,
          ]
        );
      }

      // 3. Receipt serial number & unguessable public token
      let receiptNumber = requestedReceiptNumber ? String(requestedReceiptNumber).trim() : '';
      if (!receiptNumber) {
        receiptNumber = await getNextReceiptSerial(tx);
      } else {
        const dupCheck = await tx.query('SELECT id FROM receipts WHERE receipt_number = $1', [receiptNumber]);
        if (dupCheck.rows.length > 0) {
          receiptNumber = await getNextReceiptSerial(tx);
        }
      }

      const publicToken = crypto.randomBytes(24).toString('base64url');
      const receiptId = crypto.randomUUID();

      // 4. Process 8-column line items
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

      // 5. Discount, optional GST (3%), Round Off, Current Bill Total, 4-Metric Khata Block
      const afterDiscount = itemsSubtotal >= 0 ? Math.max(0, itemsSubtotal - numDiscount) : itemsSubtotal - numDiscount;
      const gstAmount = apply_gst && afterDiscount > 0 ? Number((afterDiscount * 0.03).toFixed(2)) : 0;
      const rawCurrentBill = afterDiscount + gstAmount;

      const autoRo = computeAutoRoundOff(rawCurrentBill);
      const roundOff =
        requestedRoundOff !== undefined && requestedRoundOff !== null && requestedRoundOff !== ''
          ? Number(Number(requestedRoundOff).toFixed(2))
          : autoRo.roundOff;

      const currentBillTotal = Number((rawCurrentBill + roundOff).toFixed(2));
      const oldDues =
        requestedOldDues !== undefined && requestedOldDues !== null
          ? Number(Number(requestedOldDues).toFixed(2))
          : Number(customerPrevDue.toFixed(2));

      const combinedTotal = Number((currentBillTotal + oldDues).toFixed(2));

      const finalDues =
        manual_dues_override && requestedFinalDues !== undefined && requestedFinalDues !== null
          ? Number(Number(requestedFinalDues).toFixed(2))
          : Number(Math.max(0, combinedTotal - numAmountReceived).toFixed(2));

      const newLdt = numAmountReceived > 0 ? effectiveDate : customerPrevLdt;
      const amountInWords = amountInWordsIndian(currentBillTotal);

      let paymentStatus: 'PAID' | 'PARTIAL' | 'DUE' = 'PAID';
      if (finalDues <= 0) {
        paymentStatus = 'PAID';
      } else if (numAmountReceived > 0) {
        paymentStatus = 'PARTIAL';
      } else {
        paymentStatus = 'DUE';
      }

      const isPg = getDatabaseType() === 'postgres';
      const toDbBool = (v: boolean) => (isPg ? Boolean(v) : v ? 1 : 0);

      // 6. Insert Receipt
      await tx.query(
        `INSERT INTO receipts (
          id, shop_id, receipt_number, public_token, memo_type, issued_date, issued_time,
          customer_id, customer_code, customer_name, customer_phone, customer_address,
          total_gross_wt, total_net_wt, items_subtotal,
          metal_value, making_charges, exchange_deduction,
          discount, discount_amount, round_off, taxable_amount, apply_gst, gst_amount,
          current_bill_total, grand_total, old_dues, combined_total,
          paid_amount, amount_received, last_deposit_date,
          due_balance, final_dues, manual_dues_override,
          amount_in_words, payment_mode, payment_status, notes, created_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12,
          $13, $14, $15,
          $16, $17, 0,
          $18, $19, $20, $21, $22, $23,
          $24, $25, $26, $27,
          $28, $29, $30,
          $31, $32, $33,
          $34, $35, $36, $37, $38
        )`,
        [
          receiptId,
          shopId,
          receiptNumber,
          publicToken,
          effectiveMemoType,
          effectiveDate,
          effectiveTime,
          effectiveCustomerId,
          resolvedCustomerCode,
          customer_name.trim(),
          cleanPhone,
          cleanAddress,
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
          oldDues,
          combinedTotal,
          numAmountReceived,
          numAmountReceived,
          newLdt,
          finalDues,
          finalDues,
          toDbBool(Boolean(manual_dues_override)),
          amountInWords,
          payment_mode,
          paymentStatus,
          notes,
          nowIso,
        ]
      );

      // 7. Insert Line Items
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

      // 8. Record Payment in dues_payments & payments if amount_received > 0
      let paymentId: string | null = null;
      if (numAmountReceived > 0) {
        paymentId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO dues_payments (id, receipt_id, customer_id, amount_paid, payment_mode, paid_date, note, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            paymentId,
            receiptId,
            effectiveCustomerId,
            numAmountReceived,
            payment_mode,
            effectiveDate,
            `${effectiveMemoType} #${receiptNumber}`,
            nowIso,
          ]
        );

        await tx.query(
          `INSERT INTO payments (id, receipt_id, customer_id, amount, payment_mode, reference_note, payment_type, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            paymentId,
            receiptId,
            effectiveCustomerId,
            numAmountReceived,
            payment_mode,
            `Memo #${receiptNumber}`,
            'BILL_PAYMENT',
            nowIso,
          ]
        );
      }

      // 9. Atomically update Customer running_due_balance, khata_balance & last_deposit_date
      const nextCustomerBalance = finalDues;
      const nextTotalPurchases = customerPrevPurchases + currentBillTotal;

      await tx.query(
        `UPDATE customers
         SET running_due_balance = $1,
             khata_balance = $2,
             last_deposit_date = $3,
             total_purchases = $4,
             is_regular = 1,
             updated_at = $5
         WHERE id = $6`,
        [nextCustomerBalance, nextCustomerBalance, newLdt, nextTotalPurchases, nowIso, effectiveCustomerId]
      );

      // Ledger entry for auditability
      const netChange = nextCustomerBalance - customerPrevDue;
      if (netChange !== 0 || numAmountReceived > 0) {
        await tx.query(
          `INSERT INTO customer_ledger (id, customer_id, receipt_id, payment_id, entry_type, amount, balance_after, description, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            crypto.randomUUID(),
            effectiveCustomerId,
            receiptId,
            paymentId,
            netChange >= 0 ? 'DEBIT' : 'CREDIT',
            Math.abs(netChange || numAmountReceived),
            nextCustomerBalance,
            `${effectiveMemoType} #${receiptNumber} (Bill ₹${currentBillTotal}, Paid ₹${numAmountReceived})`,
            nowIso,
          ]
        );
      }

      return {
        id: receiptId,
        shop_id: shopId,
        receipt_number: receiptNumber,
        public_token: publicToken,
        memo_type: effectiveMemoType,
        issued_date: effectiveDate,
        issued_time: effectiveTime,
        customer_id: effectiveCustomerId,
        customer_code: resolvedCustomerCode,
        customer_name: customer_name.trim(),
        customer_phone: cleanPhone,
        customer_email: cleanEmail,
        customer_address: cleanAddress,
        total_gross_wt: totalGrossWt,
        total_net_wt: totalNetWt,
        items_subtotal: itemsSubtotal,
        discount_amount: numDiscount,
        round_off: roundOff,
        apply_gst: Boolean(apply_gst),
        gst_amount: gstAmount,
        current_bill_total: currentBillTotal,
        old_dues: oldDues,
        combined_total: combinedTotal,
        amount_received: numAmountReceived,
        last_deposit_date: newLdt,
        final_dues: finalDues,
        manual_dues_override: Boolean(manual_dues_override),
        amount_in_words: amountInWords,
        payment_mode,
        payment_status: paymentStatus,
        notes,
        created_at: nowIso,
        // Legacy aliases
        grand_total: currentBillTotal,
        paid_amount: numAmountReceived,
        due_balance: finalDues,
        items: processedItems,
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err: any) {
    console.error('Receipt creation failed in transaction:', err);
    return NextResponse.json({ error: err.message || 'Transaction failed' }, { status: 500 });
  }
}
