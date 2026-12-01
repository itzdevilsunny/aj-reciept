'use client';

import React from 'react';
import { amountInWordsIndian, formatDateDDMMYYYY } from '@/lib/number-to-words';

interface JewelleryMemoVoucherProps {
  id?: string;
  shop?: any;
  receipt: any;
  items: any[];
}

export default function JewelleryMemoVoucher({
  id = 'jewelleryMemo',
  shop,
  receipt,
  items = [],
}: JewelleryMemoVoucherProps) {
  const shopHindi = shop?.name_hi || shop?.hindi_name || 'अनन्या ज्वेलर्स';
  const shopEn = shop?.name_en || (shop?.name ? String(shop.name).toUpperCase() : 'ANANYA JEWELLERS');
  const proprietor = shop?.proprietor_name || shop?.proprietor || 'Arun Kumar (अरुण कुमार)';
  const address = shop?.address || 'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109';
  const phone = shop?.phone || '+91 7488545091';
  const hallmarkNote =
    shop?.hallmark_note ||
    '750.18K, 916.22K • Govt BIS Hallmark & HUID Accredited Retailer • Gold, Silver & Gemstones';

  const memoType = receipt?.memo_type || 'CREDIT MEMO';
  const receiptNumber = receipt?.receipt_number || '1';
  const dateDisplay = receipt?.issued_date
    ? formatDateDDMMYYYY(receipt.issued_date)
    : receipt?.created_at
    ? formatDateDDMMYYYY(receipt.created_at)
    : formatDateDDMMYYYY(new Date());
  const timeDisplay = receipt?.issued_time || '12:00:00';

  const customerName = receipt?.customer_name?.trim() || 'नकद ग्राहक (Cash Counter)';
  const customerCode = receipt?.customer_code ? ` [${receipt.customer_code}]` : '';
  const customerPhone =
    receipt?.customer_phone && receipt.customer_phone !== '9999999999'
      ? receipt.customer_phone
      : '-';
  const customerAddress = receipt?.customer_address?.trim() || 'Naubatpur, Patna';
  const customerEmail = receipt?.customer_email?.trim() || '';

  const totalPcs = items.reduce((s, it) => s + Number(it.pcs ?? 1), 0);
  const totalGrossWt =
    receipt?.total_gross_wt !== undefined
      ? Number(receipt.total_gross_wt)
      : items.reduce((s, it) => s + Number(it.gross_wt ?? it.gross_weight ?? 0), 0);
  const totalNetWt =
    receipt?.total_net_wt !== undefined
      ? Number(receipt.total_net_wt)
      : items.reduce((s, it) => s + Number(it.net_wt ?? it.net_weight ?? 0), 0);
  const itemsSubtotal =
    receipt?.items_subtotal !== undefined
      ? Number(receipt.items_subtotal)
      : items.reduce((s, it) => s + Number(it.amount ?? it.total_price ?? 0), 0);

  const discountAmount = Number(receipt?.discount_amount ?? receipt?.discount ?? 0);
  const gstAmount = Number(receipt?.gst_amount ?? 0);
  const roundOff = Number(receipt?.round_off ?? 0);
  const currentBillTotal = Number(
    receipt?.current_bill_total ?? receipt?.grand_total ?? itemsSubtotal - discountAmount + gstAmount + roundOff
  );

  const oldDues = Number(receipt?.old_dues ?? 0);
  const combinedTotal = Number(receipt?.combined_total ?? currentBillTotal + oldDues);
  const amountReceived = Number(receipt?.amount_received ?? receipt?.paid_amount ?? 0);
  const finalDues = Number(
    receipt?.final_dues ?? receipt?.due_balance ?? Math.max(0, combinedTotal - amountReceived)
  );
  const ldtDisplay = receipt?.last_deposit_date
    ? formatDateDDMMYYYY(receipt.last_deposit_date)
    : '-';
  const paymentMode = receipt?.payment_mode || 'CASH';
  const manualOverride = Boolean(receipt?.manual_dues_override);
  const amountInWords = receipt?.amount_in_words || amountInWordsIndian(currentBillTotal);

  return (
    <div
      id={id}
      className="bg-white text-slate-900 rounded-xl shadow-lg border border-slate-300 overflow-hidden print:shadow-none print:border-slate-700 print:rounded-none"
    >
      {/* Top Gold Accent Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#7c5800] via-[#d4af37] to-[#7c5800]" />

      {/* 1. HEADER: SHOP IDENTITY (LEFT) + MEMO META (RIGHT) */}
      <div className="p-3 sm:p-4 bg-[#fcfaf5] border-b border-slate-300 flex flex-col sm:flex-row justify-between gap-3">
        {/* Left: Shop Branding */}
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#7c5800] text-white flex items-center justify-center font-bold text-xs shrink-0">
              AJ
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight">
                {shopHindi} <span className="text-[#7c5800] font-extrabold">/ {shopEn}</span>
              </h2>
              <p className="text-[11px] font-semibold text-slate-700">
                Prop: {proprietor}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-slate-700 leading-snug">{address}</p>
          <p className="text-[11px] font-semibold text-slate-800">
            Phone: {phone}
            {shop?.gstin ? <span className="ml-2 font-mono text-[10px] text-slate-600">• GSTIN: {shop.gstin}</span> : null}
          </p>
          <p className="text-[10px] font-bold text-[#7c5800] tracking-tight pt-0.5">
            ★ {hallmarkNote}
          </p>
        </div>

        {/* Right: Memo Type, Sr. No., Date & Time */}
        <div className="sm:text-right flex flex-col justify-between bg-white border border-slate-300 rounded-lg px-3 py-2 shrink-0 min-w-[185px]">
          <div className="border-b border-slate-200 pb-1 mb-1">
            <span className="inline-block px-2 py-0.5 rounded bg-[#7c5800] text-white text-[10px] font-bold tracking-wider uppercase">
              {memoType}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-1 gap-x-3 gap-y-0.5 text-[11px]">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 font-medium">Sr. No.:</span>
              <span className="font-mono font-bold text-slate-900">{receiptNumber}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 font-medium">Date:</span>
              <span className="font-mono font-semibold text-slate-900">{dateDisplay}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 font-medium">Time:</span>
              <span className="font-mono font-medium text-slate-700">{timeDisplay}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. CUSTOMER & KHATA IDENTIFIER BLOCK */}
      <div className="px-3 sm:px-4 py-2 bg-slate-50 border-b border-slate-300 grid grid-cols-1 sm:grid-cols-12 gap-1.5 text-xs">
        <div className="sm:col-span-7">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold block">
            Customer &amp; Khata A/C:
          </span>
          <span className="font-bold text-slate-900 text-sm">
            {customerName}
            {customerCode && <span className="text-[#7c5800] font-mono ml-1">{customerCode}</span>}
          </span>
          <span className="block text-[11px] text-slate-600 truncate">
            Address: {customerAddress}
          </span>
        </div>
        <div className="sm:col-span-5 sm:text-right flex flex-col justify-center">
          <div className="text-[11px]">
            <span className="text-slate-500 font-medium">Phone: </span>
            <span className="font-mono font-semibold text-slate-900">{customerPhone}</span>
          </div>
          {customerEmail && (
            <div className="text-[11px] truncate">
              <span className="text-slate-500 font-medium">Email: </span>
              <span className="text-slate-800">{customerEmail}</span>
            </div>
          )}
        </div>
      </div>

      {/* 3. 8-COLUMN ORNAMENT ITEM TABLE */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
              <th className="py-1.5 px-1.5 text-center border-r border-slate-200 w-9">Sr No</th>
              <th className="py-1.5 px-2 text-left border-r border-slate-200">Description</th>
              <th className="py-1.5 px-1.5 text-center border-r border-slate-200 w-10">Pcs</th>
              <th className="py-1.5 px-1.5 text-right border-r border-slate-200 w-16">Gross Wt</th>
              <th className="py-1.5 px-1.5 text-right border-r border-slate-200 w-16">Net Wt</th>
              <th className="py-1.5 px-1.5 text-right border-r border-slate-200 w-16">Rate (₹)</th>
              <th className="py-1.5 px-1.5 text-right border-r border-slate-200 w-16">Making</th>
              <th className="py-1.5 px-2 text-right w-20">Amount (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.length > 0 ? (
              items.map((it, idx) => {
                const srNo = it.sr_no ?? idx + 1;
                const desc = it.description || it.name || 'Ornament';
                const purity = it.purity ? ` (${it.purity})` : '';
                const huid = it.huid ? ` • HUID:${it.huid}` : '';
                const pcs = Number(it.pcs ?? 1);
                const grossWt = Number(it.gross_wt ?? it.gross_weight ?? 0);
                const lessWt = Number(it.less_wt ?? 0);
                const netWt = Number(it.net_wt ?? it.net_weight ?? grossWt - lessWt);
                const rate = Number(it.rate ?? it.metal_rate ?? 0);
                const making = Number(it.making_charge ?? it.making_charge_total ?? 0);
                const amount = Number(it.amount ?? it.total_price ?? 0);
                const isNegative = grossWt < 0 || netWt < 0 || amount < 0;

                return (
                  <tr key={it.id || idx} className={isNegative ? 'bg-red-50/50 text-red-700' : 'text-slate-900'}>
                    <td className="py-1.5 px-1.5 text-center border-r border-slate-200 font-mono">
                      {srNo}
                    </td>
                    <td className="py-1.5 px-2 border-r border-slate-200">
                      <span className="font-semibold">{desc}</span>
                      <span className="text-[10px] text-slate-600">{purity}{huid}</span>
                      {lessWt > 0 && (
                        <span className="block text-[9px] text-slate-500">
                          Less Wt: {lessWt.toFixed(3)}g
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 px-1.5 text-center border-r border-slate-200 font-mono">
                      {pcs}
                    </td>
                    <td className="py-1.5 px-1.5 text-right border-r border-slate-200 font-mono">
                      {grossWt.toFixed(3)}
                    </td>
                    <td className="py-1.5 px-1.5 text-right border-r border-slate-200 font-mono font-semibold">
                      {netWt.toFixed(3)}
                    </td>
                    <td className="py-1.5 px-1.5 text-right border-r border-slate-200 font-mono">
                      {rate.toLocaleString('en-IN')}
                    </td>
                    <td className="py-1.5 px-1.5 text-right border-r border-slate-200 font-mono">
                      {making.toLocaleString('en-IN')}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold">
                      {amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={8} className="py-4 text-center text-slate-400 italic">
                  No ornament items added yet
                </td>
              </tr>
            )}
          </tbody>
          {/* Table Footer Column Totals */}
          <tfoot>
            <tr className="bg-slate-100 border-t border-b border-slate-300 font-bold text-slate-900">
              <td colSpan={2} className="py-1.5 px-2 text-right border-r border-slate-200 uppercase text-[10px]">
                Total Weight &amp; Items Subtotal:
              </td>
              <td className="py-1.5 px-1.5 text-center border-r border-slate-200 font-mono">
                {totalPcs}
              </td>
              <td className="py-1.5 px-1.5 text-right border-r border-slate-200 font-mono">
                {totalGrossWt.toFixed(3)}g
              </td>
              <td className="py-1.5 px-1.5 text-right border-r border-slate-200 font-mono text-[#7c5800]">
                {totalNetWt.toFixed(3)}g
              </td>
              <td colSpan={2} className="py-1.5 px-1.5 text-right border-r border-slate-200 text-[10px] text-slate-600">
                Subtotal:
              </td>
              <td className="py-1.5 px-2 text-right font-mono text-xs">
                ₹{itemsSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* 4. AMOUNT IN WORDS + 4-METRIC KHATA DUES SETTLEMENT BLOCK */}
      <div className="p-3 sm:p-4 bg-[#fcfaf5] grid grid-cols-1 sm:grid-cols-12 gap-3 border-b border-slate-300 text-xs">
        {/* Left: Amount in words & notes */}
        <div className="sm:col-span-6 flex flex-col justify-between space-y-2">
          <div className="p-2 bg-white border border-slate-200 rounded">
            <span className="text-[10px] font-bold text-slate-500 uppercase block">
              Amount in Words (Current Bill):
            </span>
            <p className="font-semibold text-slate-900 text-[11px] leading-snug mt-0.5">
              {amountInWords}
            </p>
          </div>

          {receipt?.notes && (
            <div className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded px-2 py-1">
              <span className="font-semibold">Note:</span> {receipt.notes}
            </div>
          )}

          {/* Terms Block */}
          <div className="text-[10px] text-slate-600 space-y-0.5 leading-tight pt-1">
            <p className="font-bold text-slate-800">Terms &amp; Conditions:</p>
            <p>• No Credit | (NO EXCHANGE)</p>
            {memoType === 'ROUGH ESTIMATE' && (
              <p className="font-semibold text-[#7c5800]">
                • GST will be charged after confirmation this bill.
              </p>
            )}
            <p>• 750.18K, 916.22K BIS Hallmark Purity Guaranteed. E.&amp;O.E.</p>
          </div>
        </div>

        {/* Right: Adjustments + 4-Metric Khata Dues Settlement */}
        <div className="sm:col-span-6 bg-white border border-slate-300 rounded-lg p-2.5">
          <table className="w-full text-[11px] border-collapse">
            <tbody>
              <tr>
                <td className="py-0.5 text-slate-600">Items Subtotal:</td>
                <td className="py-0.5 text-right font-mono font-semibold text-slate-900">
                  ₹{itemsSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </tr>
              {discountAmount > 0 && (
                <tr className="text-red-700">
                  <td className="py-0.5">Discount (-):</td>
                  <td className="py-0.5 text-right font-mono font-semibold">
                    -₹{discountAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              {gstAmount > 0 && (
                <tr>
                  <td className="py-0.5 text-slate-600">GST (3%):</td>
                  <td className="py-0.5 text-right font-mono font-semibold text-slate-900">
                    ₹{gstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              )}
              <tr>
                <td className="py-0.5 text-slate-600">R.Off (Round Off):</td>
                <td className="py-0.5 text-right font-mono text-slate-800">
                  {roundOff >= 0 ? '+' : ''}
                  {roundOff.toFixed(2)}
                </td>
              </tr>
              <tr className="border-t border-slate-300 font-bold text-slate-900 text-xs">
                <td className="py-1">Current Bill Total:</td>
                <td className="py-1 text-right font-mono text-[#7c5800] text-sm">
                  ₹{currentBillTotal.toLocaleString('en-IN')}
                </td>
              </tr>

              {/* 4-METRIC KHATA DUES BLOCK */}
              <tr className="border-t border-dashed border-slate-300">
                <td className="pt-1 pb-0.5 text-slate-600">1. Old Dues (पिछला बकाया):</td>
                <td className="pt-1 pb-0.5 text-right font-mono font-semibold text-slate-900">
                  ₹{oldDues.toLocaleString('en-IN')}
                </td>
              </tr>
              <tr className="font-bold text-slate-900">
                <td className="py-0.5">2. Total (Bill + Old Dues):</td>
                <td className="py-0.5 text-right font-mono">
                  ₹{combinedTotal.toLocaleString('en-IN')}
                </td>
              </tr>
              <tr className="text-emerald-800 font-semibold">
                <td className="py-0.5">
                  3. Amount Received ({paymentMode})
                  <span className="block text-[9px] text-slate-500 font-normal">
                    LDT (Last Deposit Date): {ldtDisplay}
                  </span>
                </td>
                <td className="py-0.5 text-right font-mono align-top">
                  ₹{amountReceived.toLocaleString('en-IN')}
                </td>
              </tr>
              <tr
                className={`border-t border-slate-300 font-extrabold text-xs ${
                  finalDues > 0 ? 'text-red-700 bg-red-50/60' : 'text-emerald-800 bg-emerald-50/60'
                }`}
              >
                <td className="py-1 px-1">
                  4. Final Dues (कुल बकाया)
                  {manualOverride && (
                    <span className="ml-1 text-[9px] font-semibold uppercase text-amber-700">
                      [Manual]
                    </span>
                  )}
                </td>
                <td className="py-1 px-1 text-right font-mono text-sm">
                  ₹{finalDues.toLocaleString('en-IN')}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. SIGNATURE BLOCK */}
      <div className="px-4 py-3 bg-white flex justify-between items-end text-[11px]">
        <div className="text-center">
          <div className="w-32 border-b border-slate-400 h-6 mb-1" />
          <span className="text-slate-600 font-medium">Customer Signature</span>
        </div>

        <div className="text-center">
          <span className="text-[10px] text-slate-500 block mb-5">For {shopEn}</span>
          <div className="w-40 border-b border-slate-800 mb-1" />
          <span className="font-bold text-slate-900">Authorized Signatory</span>
        </div>
      </div>
    </div>
  );
}
