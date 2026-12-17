'use client';

import React from 'react';
import {
  formatDateDDMMYYYY,
  getItemMakingPercent,
  isSilverItem,
} from '@/lib/number-to-words';
import {
  calculateBillTotals,
  formatReceiptItemLabel,
  getLineDisplayAmount,
  isRowReturnItem,
} from '@/lib/billing-math';

interface JewelleryMemoVoucherProps {
  id?: string;
  shop?: any;
  receipt: any;
  items: any[];
  printSize?: 'A4' | 'A5' | '80mm';
}

export default function JewelleryMemoVoucher({
  id = 'jewelleryMemo',
  shop,
  receipt,
  items = [],
  printSize = 'A4',
}: JewelleryMemoVoucherProps) {
  const shopHindi = shop?.name_hi || shop?.hindi_name || 'अनन्या ज्वेलर्स';
  const shopEn = shop?.name_en || (shop?.name ? String(shop.name).toUpperCase() : 'ANANYA JEWELLERS');
  const proprietor = shop?.proprietor_name || shop?.proprietor || 'Arun Kumar (अरुण कुमार)';
  const address = shop?.address || 'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109';
  const phone = shop?.phone || '+91 7488545091';

  const memoType = receipt?.memo_type || 'CASH MEMO';
  const receiptNumber = receipt?.receipt_number || '1';
  const dateDisplay = receipt?.issued_date
    ? formatDateDDMMYYYY(receipt.issued_date)
    : receipt?.created_at
    ? formatDateDDMMYYYY(receipt.created_at)
    : '--/--/----';
  const timeDisplay = receipt?.issued_time || '--:--:--';

  const customerName = receipt?.customer_name?.trim() || 'Walk-in Cash Customer';
  const customerCode = receipt?.customer_code ? ` [${receipt.customer_code}]` : '';
  const customerPhone =
    receipt?.customer_phone && receipt.customer_phone !== '9999999999'
      ? receipt.customer_phone
      : '-';
  const customerAddress = receipt?.customer_address?.trim() || 'Naubatpur, Patna';
  const customerEmail = receipt?.customer_email?.trim() || '';

  const discountAmount = Number(receipt?.discount_amount ?? receipt?.discount ?? 0);
  const oldDues = Number(receipt?.old_dues ?? 0);
  const amountReceived = Number(receipt?.amount_received ?? receipt?.paid_amount ?? 0);
  const manualOverride = Boolean(receipt?.manual_dues_override);

  const computedTotals = calculateBillTotals({
    items,
    discountAmount,
    applyGst: Boolean(receipt?.apply_gst) || Number(receipt?.gst_amount ?? 0) > 0,
    requestedRoundOff:
      receipt?.round_off !== undefined && receipt?.round_off !== null
        ? Number(receipt.round_off)
        : undefined,
    oldDues,
    amountReceived,
    manualDuesOverride: manualOverride,
    requestedFinalDues:
      receipt?.final_dues !== undefined && receipt?.final_dues !== null
        ? Number(receipt.final_dues)
        : receipt?.due_balance !== undefined && receipt?.due_balance !== null
        ? Number(receipt.due_balance)
        : undefined,
  });

  const isReturnOnly =
    items.length > 0 ? computedTotals.isReturnOnly : Boolean(receipt?.is_return_only);
  const isNetReturnPayout =
    items.length > 0 ? computedTotals.isNetReturnPayout : Boolean(receipt?.is_net_return_payout);
  const hasRemainingCustomerDue =
    items.length > 0
      ? computedTotals.hasRemainingCustomerDue
      : receipt?.has_remaining_customer_due !== undefined
      ? Boolean(receipt.has_remaining_customer_due)
      : true;

  const totalPcs = items.reduce((s, it) => s + Number(it.pcs ?? 1), 0);
  const totalGrossWt =
    items.length > 0
      ? computedTotals.totalGrossWt
      : Math.abs(Number(receipt?.total_gross_wt ?? 0));
  const totalNetWt =
    items.length > 0
      ? computedTotals.totalNetWt
      : Math.abs(Number(receipt?.total_net_wt ?? 0));
  const itemsSubtotal =
    items.length > 0
      ? computedTotals.itemsSubtotal
      : Number(receipt?.items_subtotal ?? 0);
  const gstAmount =
    items.length > 0 ? computedTotals.gstAmount : Number(receipt?.gst_amount ?? 0);
  const roundOff =
    items.length > 0 ? computedTotals.roundOff : Number(receipt?.round_off ?? 0);
  const currentBillTotal =
    items.length > 0
      ? computedTotals.currentBillTotal
      : Math.abs(Number(receipt?.current_bill_total ?? receipt?.grand_total ?? 0));
  const combinedTotal =
    items.length > 0
      ? computedTotals.combinedTotal
      : Math.abs(Number(receipt?.combined_total ?? currentBillTotal + oldDues));
  const finalDues =
    items.length > 0
      ? computedTotals.finalDues
      : Math.abs(Number(receipt?.final_dues ?? receipt?.due_balance ?? Math.max(0, combinedTotal - amountReceived)));
  const ldtDisplay = receipt?.last_deposit_date
    ? formatDateDDMMYYYY(receipt.last_deposit_date)
    : '-';
  const paymentMode = receipt?.payment_mode || 'CASH';
  const amountInWords =
    items.length > 0
      ? computedTotals.amountInWords
      : String(receipt?.amount_in_words || '').replace(/^Minus\s+/i, '') || 'Rs. Zero Only';

  return (
    <div
      id={id}
      data-print-size={printSize}
      className={`bg-white text-slate-900 rounded-xl shadow-lg border border-slate-400 overflow-hidden print:shadow-none print:border-slate-700 print:rounded-none ${
        printSize === 'A5' ? 'print-a5' : printSize === '80mm' ? 'print-80mm max-w-[340px] mx-auto' : ''
      }`}
    >
      {/* Top Gold Accent Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#7c5800] via-[#d4af37] to-[#7c5800]" />

      <div className="p-2.5 sm:p-3.5 space-y-2">
        {/* 1. HEADER BOX: SHOP IDENTITY (LEFT) + BIS HALLMARK LOGO & CASH MEMO (RIGHT) */}
        <div className="grid grid-cols-12 border border-slate-500 rounded-lg overflow-hidden bg-[#fcfaf5]">
          {/* Left 8 Cols: Shop Branding */}
          <div className="col-span-8 p-2.5 sm:p-3 border-r border-slate-500 text-center flex flex-col justify-center">
            <h2 className="text-base sm:text-xl font-extrabold text-slate-900 tracking-tight leading-tight">
              {shopHindi} <span className="text-[#7c5800]">/ {shopEn}</span>
            </h2>
            <p className="text-[10px] sm:text-[11px] font-semibold text-slate-700 mt-0.5">
              Prop: {proprietor}
            </p>
            <p className="text-[10px] sm:text-[11px] text-slate-800 font-medium leading-snug">
              {address}
            </p>
            <p className="text-[10px] sm:text-[11px] font-bold text-slate-900 mt-0.5">
              {phone}
            </p>
            <p className="text-[9.5px] font-bold text-[#7c5800] mt-0.5">
              750.18K, 916.22K • Govt BIS Hallmark &amp; HUID Accredited Retailer
            </p>
          </div>

          {/* Right 4 Cols: Authentic BIS Hallmark Triangle Emblem + Memo Title */}
          <div className="col-span-4 p-2 flex flex-col items-center justify-center bg-white text-center">
            {/* BIS Hallmark SVG Triangle Logo */}
            <svg
              className="w-10 h-9 mb-1 text-[#1e3a8a]"
              viewBox="0 0 64 56"
              fill="none"
              aria-label="BIS Hallmark"
            >
              <path
                d="M32 4 L58 50 L6 50 Z"
                stroke="currentColor"
                strokeWidth="3.5"
                strokeLinejoin="round"
                fill="#eff6ff"
              />
              <circle cx="32" cy="31" r="6.5" fill="#7c5800" />
              <path
                d="M21 43 L32 18 L43 43"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="text-[9px] font-bold tracking-widest text-slate-500 uppercase leading-none">
              BIS 916 • HUID
            </span>
            <span className="mt-1 px-2.5 py-0.5 rounded bg-[#7c5800] text-white text-[10px] sm:text-xs font-extrabold tracking-wider uppercase">
              {memoType}
            </span>
          </div>
        </div>

        {/* 2. CUSTOMER (LEFT) + DATE / TIME / SR.NO. (RIGHT) */}
        <div className="grid grid-cols-12 border border-slate-500 rounded-lg overflow-hidden text-[11px]">
          <div className="col-span-7 sm:col-span-8 p-2 border-r border-slate-500 bg-white space-y-0.5">
            <div className="flex gap-1.5">
              <span className="font-semibold text-red-900/80 w-14 shrink-0">Name :</span>
              <span className="font-bold text-slate-900">
                {customerName}
                {customerCode && <span className="font-mono text-[#7c5800]">{customerCode}</span>}
              </span>
            </div>
            <div className="flex gap-1.5">
              <span className="font-semibold text-red-900/80 w-14 shrink-0">Address :</span>
              <span className="text-slate-800 truncate">{customerAddress}</span>
            </div>
            <div className="flex gap-1.5">
              <span className="font-semibold text-red-900/80 w-14 shrink-0">Phone :</span>
              <span className="font-mono font-semibold text-slate-900">
                {customerPhone}
                {customerEmail && (
                  <span className="ml-2 font-sans text-[10px] font-normal text-slate-600">
                    ({customerEmail})
                  </span>
                )}
              </span>
            </div>
          </div>

          <div className="col-span-5 sm:col-span-4 p-2 bg-[#fcfaf5] space-y-0.5 flex flex-col justify-center">
            <div className="flex justify-between gap-2">
              <span className="font-semibold text-red-900/80">Date :</span>
              <span suppressHydrationWarning className="font-mono font-semibold text-slate-900">{dateDisplay}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-semibold text-red-900/80">Time :</span>
              <span suppressHydrationWarning className="font-mono text-slate-800">{timeDisplay}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-semibold text-red-900/80">Sr.No. :</span>
              <span className="font-mono font-bold text-[#7c5800]">{receiptNumber}</span>
            </div>
          </div>
        </div>

        {/* 3. 8-COLUMN COMPUTERIZED ORNAMENT TABLE */}
        <div className="border border-slate-500 rounded-lg overflow-hidden">
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-500 text-red-900/90 font-bold">
                <th className="py-1.5 px-1 text-center border-r border-slate-400 w-9">Sr No</th>
                <th className="py-1.5 px-2 text-left border-r border-slate-400">Description</th>
                <th className="py-1.5 px-1 text-center border-r border-slate-400 w-9">Pcs</th>
                <th className="py-1.5 px-1.5 text-right border-r border-slate-400 w-16">Gross Wt</th>
                <th className="py-1.5 px-1.5 text-right border-r border-slate-400 w-16">Net Wt</th>
                <th className="py-1.5 px-1.5 text-right border-r border-slate-400 w-16">Rate</th>
                <th className="py-1.5 px-1.5 text-right border-r border-slate-400 w-16">Making</th>
                <th className="py-1.5 px-2 text-right w-20">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.length > 0 ? (
                items.map((it, idx) => {
                  const srNo = it.sr_no ?? idx + 1;
                  const { description: desc, purityTag: purity } = formatReceiptItemLabel(it);
                  const huid = it.huid ? ` • HUID:${it.huid}` : '';
                  const pcs = Number(it.pcs ?? 1);
                  const grossWt = Math.abs(Number(it.gross_wt ?? it.gross_weight ?? 0));
                  const lessWt = Math.abs(Number(it.less_wt ?? 0));
                  const netWt = Math.abs(Number(it.net_wt ?? it.net_weight ?? Math.max(0, grossWt - lessWt)));
                  const rate = Number(it.rate ?? it.metal_rate ?? 0);
                  const silver = isSilverItem(it.purity, desc) || it.making_charge_type === 'per_gram';
                  const makingAmt = Number(it.making_charge ?? it.making_charge_total ?? 0);
                  const makingRate = Number(it.making_charge_rate ?? 0);
                  const effectiveSilverRate =
                    makingRate > 0
                      ? makingRate
                      : netWt > 0 && makingAmt > 0
                      ? Number((makingAmt / netWt).toFixed(2))
                      : 0;
                  const makingPct = getItemMakingPercent(it);
                  const rawAmount = Number(it.amount ?? it.total_price ?? 0);
                  const isRetRow = isRowReturnItem(it);
                  const amount =
                    items.length > 0
                      ? getLineDisplayAmount(it, isReturnOnly)
                      : isReturnOnly
                      ? Math.abs(rawAmount)
                      : rawAmount;
                  const isNegative = isRetRow && !isReturnOnly;

                  return (
                    <tr
                      key={it.id || idx}
                      className={
                        isNegative
                          ? 'bg-red-50/50 text-red-700'
                          : isRetRow
                          ? 'bg-amber-50/50 text-amber-900'
                          : 'text-slate-900'
                      }
                    >
                      <td className="py-1.5 px-1 text-center border-r border-slate-300 font-mono">
                        {srNo}
                      </td>
                      <td className="py-1.5 px-2 border-r border-slate-300">
                        <span className="font-semibold">{desc}</span>
                        <span className="text-[10px] text-slate-600">
                          {purity}
                          {huid}
                        </span>
                        {lessWt > 0 && (
                          <span className="block text-[9px] text-slate-500">
                            Less Wt: {lessWt.toFixed(3)}g
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-1 text-center border-r border-slate-300 font-mono">
                        {pcs}
                      </td>
                      <td className="py-1.5 px-1.5 text-right border-r border-slate-300 font-mono">
                        {grossWt.toFixed(3)}
                      </td>
                      <td className="py-1.5 px-1.5 text-right border-r border-slate-300 font-mono font-semibold">
                        {netWt.toFixed(3)}
                      </td>
                      <td className="py-1.5 px-1.5 text-right border-r border-slate-300 font-mono">
                        {rate > 0 ? rate.toLocaleString('en-IN') : '-'}
                      </td>
                      <td className="py-1.5 px-1.5 text-right border-r border-slate-300 font-mono">
                        {isRetRow ? (
                          '-'
                        ) : silver ? (
                          effectiveSilverRate > 0 ? `₹${effectiveSilverRate}/g` : '₹0/g'
                        ) : (
                          `${makingPct}%`
                        )}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono font-bold">
                        {amount.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-400 italic">
                    Add ornament items on the left (or tap a Quick Item chip)...
                  </td>
                </tr>
              )}
              {/* Spacer row when few items for authentic slip look */}
              {items.length > 0 && items.length < 3 && (
                <tr className="h-8">
                  <td className="border-r border-slate-300" />
                  <td className="border-r border-slate-300" />
                  <td className="border-r border-slate-300" />
                  <td className="border-r border-slate-300" />
                  <td className="border-r border-slate-300" />
                  <td className="border-r border-slate-300" />
                  <td className="border-r border-slate-300" />
                  <td />
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 border-t border-slate-500 font-bold text-slate-900">
                <td className="py-1.5 px-1 border-r border-slate-300" />
                <td className="py-1.5 px-2 border-r border-slate-300">Total</td>
                <td className="py-1.5 px-1 text-center border-r border-slate-300 font-mono">
                  {totalPcs}
                </td>
                <td className="py-1.5 px-1.5 text-right border-r border-slate-300 font-mono">
                  {totalGrossWt.toFixed(3)}
                </td>
                <td className="py-1.5 px-1.5 text-right border-r border-slate-300 font-mono text-[#7c5800]">
                  {totalNetWt.toFixed(3)}
                </td>
                <td className="py-1.5 px-1.5 border-r border-slate-300" />
                <td className="py-1.5 px-1.5 border-r border-slate-300" />
                <td className="py-1.5 px-2 text-right font-mono">
                  {isNetReturnPayout && !isReturnOnly
                    ? `${Math.abs(itemsSubtotal).toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })} (Return)`
                    : itemsSubtotal.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* 4. BOTTOM SPLIT: LEFT (AMOUNT IN WORDS + 2x2 KHATA DUES BOX) | RIGHT (DISCOUNT / GST / R.OFF / TOTAL) */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-stretch text-[11px]">
          {/* Left 8 Cols: Amount in Words + 2x2 Khata Dues Box */}
          <div className="sm:col-span-8 flex flex-col gap-1.5 justify-between">
            <div className="px-2.5 py-1 border border-slate-500 rounded-md bg-white font-semibold italic text-slate-900">
              {amountInWords}
            </div>

            <div className="px-2.5 py-1.5 border border-slate-500 rounded-lg bg-[#fcfaf5] grid grid-cols-2 gap-x-4 gap-y-1">
              <div className="flex items-start justify-between gap-2">
                <span className="font-bold text-slate-800 whitespace-nowrap shrink-0">Old Dues :</span>
                <span className="font-mono font-bold text-slate-900 text-right">
                  {oldDues.toFixed(2)}
                </span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="font-bold text-slate-800 whitespace-nowrap shrink-0">
                  {isNetReturnPayout && !hasRemainingCustomerDue
                    ? 'Payout Paid :'
                    : 'Amount Received :'}
                </span>
                <div className="font-mono text-right leading-tight">
                  <span className="font-bold text-emerald-800 block">
                    {amountReceived.toFixed(2)}
                  </span>
                  <span className="text-[9px] font-normal text-slate-600 whitespace-nowrap block">
                    LDT: {ldtDisplay}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800 whitespace-nowrap shrink-0">
                  {isNetReturnPayout && !hasRemainingCustomerDue
                    ? 'Return Value :'
                    : 'Total :'}
                </span>
                <span className="font-mono font-bold text-slate-900 text-right">
                  {combinedTotal.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800 whitespace-nowrap shrink-0">
                  {isNetReturnPayout && !hasRemainingCustomerDue
                    ? 'Return Payout :'
                    : 'Final Dues :'}
                </span>
                <span
                  className={`font-mono font-extrabold text-right ${
                    isNetReturnPayout && !hasRemainingCustomerDue
                      ? 'text-amber-700'
                      : finalDues > 0
                      ? 'text-red-700'
                      : 'text-emerald-800'
                  }`}
                >
                  {finalDues.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Right 4 Cols: Discount / GST / R.Off / Bill Total Box */}
          <div className="sm:col-span-4 px-2.5 py-1.5 border border-slate-500 rounded-lg bg-white flex flex-col justify-center space-y-0.5">
            <div className="flex justify-between">
              <span className="text-slate-700">Discount</span>
              <span className="font-mono font-semibold text-slate-900">
                {discountAmount.toFixed(2)}
              </span>
            </div>
            {gstAmount > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-700">GST (3%)</span>
                <span className="font-mono font-semibold text-slate-900">
                  {gstAmount.toFixed(2)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-700">R.Off</span>
              <span className="font-mono font-semibold text-slate-900">
                {roundOff.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-0.5 font-extrabold text-xs text-slate-900">
              <span>{isNetReturnPayout ? 'Return Value' : 'Total'}</span>
              <span className="font-mono text-[#7c5800]">
                {currentBillTotal.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        {/* 5. BOTTOM TERMS & SIGNATURE */}
        <div className="pt-2 flex flex-wrap justify-between items-end gap-2 text-[10px] sm:text-[11px]">
          <div className="space-y-0.5 text-slate-700">
            <div className="flex flex-wrap items-center gap-3 font-bold text-slate-900">
              <span>No Credit</span>
              <span>(NO EXCHANGE)</span>
              <span className="text-[9.5px] font-semibold text-slate-600">
                • Mode: {paymentMode} • 750.18K / 916.22K BIS Certified
              </span>
            </div>
            {receipt?.notes && (
              <p className="text-[10px] text-slate-600 italic">Note: {receipt.notes}</p>
            )}
          </div>

          <div className="text-right ml-auto pt-3">
            <div className="w-32 border-t border-slate-500 pt-0.5 text-center font-semibold text-red-900/90">
              Signature
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
