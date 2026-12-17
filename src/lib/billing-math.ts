import {
  amountInWordsIndian,
  computeAutoRoundOff,
  isReturnItem,
  isSilverItem,
} from './number-to-words';

export interface BillTotalsInput {
  items: any[];
  discountAmount?: number;
  applyGst?: boolean;
  requestedRoundOff?: number | null;
  oldDues?: number;
  amountReceived?: number;
  manualDuesOverride?: boolean;
  requestedFinalDues?: number | null;
}

export interface BillTotalsResult {
  newItemsSubtotal: number;
  returnValue: number;
  isReturnOnly: boolean;
  isNetReturnPayout: boolean;
  hasRemainingCustomerDue: boolean;
  totalPcs: number;
  totalGrossWt: number;
  totalNetWt: number;
  itemsSubtotal: number;
  afterDiscount: number;
  gstAmount: number;
  autoRoundOff: number;
  roundOff: number;
  currentBillTotal: number;
  combinedTotal: number;
  autoFinalDues: number;
  finalDues: number;
  khataDueBalance: number;
  amountInWords: string;
}

/**
 * Normalizes physical item weights (Gross Wt, Less Wt, Net Wt) so they are
 * always non-negative and mutually consistent (Gross Wt - Less Wt = Net Wt,
 * with Net Wt never exceeding Gross Wt).
 */
export function normalizeItemWeights(
  next: { gross_wt?: number; less_wt?: number; net_wt?: number },
  changedFields: { gross?: boolean; less?: boolean; net?: boolean }
): { gross_wt: number; less_wt: number; net_wt: number } {
  let g = Number(Math.abs(Number(next.gross_wt || 0)).toFixed(3));
  let l = Number(Math.abs(Number(next.less_wt || 0)).toFixed(3));
  let n = Number(Math.abs(Number(next.net_wt || 0)).toFixed(3));

  if (changedFields.gross && changedFields.net) {
    if (n > g) g = n;
    l = Number(Math.max(0, g - n).toFixed(3));
  } else if (changedFields.gross || changedFields.less) {
    if (l > g) l = g;
    n = Number(Math.max(0, g - l).toFixed(3));
  } else if (changedFields.net) {
    if (n > g) {
      g = n;
      l = 0;
    } else {
      l = Number(Math.max(0, g - n).toFixed(3));
    }
  } else {
    if (n > g) g = n;
    if (l > g) l = 0;
  }

  return { gross_wt: g, less_wt: l, net_wt: n };
}

/**
 * Strips "925" and "(925 Silver)" artifacts from silver item descriptions/purity labels.
 */
export function sanitizeSilverText(text?: string | null): string {
  return String(text || '')
    .replace(/\(\s*925(?:\s+silver)?\s*\)/gi, '')
    .replace(/\b925\b(?:\s+silver)?/gi, (m) => (m.toLowerCase().includes('silver') ? 'Silver' : ''))
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePurityValue(purity?: string | null): string {
  const raw = String(purity || '').trim();
  if (!raw) return '22K (916)';
  if (/^925(?:\s*silver)?$/i.test(raw)) return 'Silver';
  return raw;
}

/**
 * Formats an item's description and optional purity suffix for receipts & shares.
 * For ALL silver items, removes "925" and suppresses redundant "(925 Silver)" / "(Silver)" tags.
 */
export function formatReceiptItemLabel(it: any): { description: string; purityTag: string } {
  const rawDesc = String(it?.description || it?.name || 'Ornament').trim();
  const rawPurity = String(it?.purity || '').trim();
  const silver = isSilverItem(rawPurity, rawDesc) || it?.making_charge_type === 'per_gram';

  if (silver) {
    const cleanDesc = sanitizeSilverText(rawDesc) || 'Silver Jewellery';
    const cleanPurity = sanitizeSilverText(rawPurity);
    const suppressPurity =
      !cleanPurity ||
      /^silver$/i.test(cleanPurity) ||
      cleanDesc.toLowerCase().includes(cleanPurity.toLowerCase());
    return {
      description: cleanDesc,
      purityTag: suppressPurity ? '' : ` (${cleanPurity})`,
    };
  }

  return {
    description: rawDesc,
    purityTag: rawPurity ? ` (${rawPurity})` : '',
  };
}

/**
 * Returns whether an item row represents an Old Gold / Silver Return item.
 */
export function isRowReturnItem(it: any): boolean {
  const desc = it?.description ?? it?.name ?? '';
  const amt = Number(it?.amount ?? it?.total_price ?? 0);
  return isReturnItem(it?.purity, desc) || amt < 0;
}

/**
 * Returns the display/persisted amount for a single line item:
 * - Case A (new ornament items exist): return rows are negative (-amount) so they subtract.
 * - Case B (return-only, no new items): return rows stay POSITIVE (+amount, never minus).
 */
export function getLineDisplayAmount(it: any, isReturnOnly: boolean): number {
  const absAmt = Number(Math.abs(Number(it?.amount ?? it?.total_price ?? 0)).toFixed(2));
  if (isRowReturnItem(it)) {
    return isReturnOnly ? absAmt : absAmt > 0 ? -absAmt : 0;
  }
  return absAmt;
}

/**
 * Single source of truth for New Ornament vs. Return totals across the billing form,
 * live voucher preview, Edit Modal, database persistence, `/r/[token]` PDF, and sharing.
 */
export function calculateBillTotals(input: BillTotalsInput): BillTotalsResult {
  const items = Array.isArray(input.items) ? input.items : [];
  const numDiscount = Math.max(0, Number(input.discountAmount || 0));
  const numOldDues = Math.max(0, Number(input.oldDues || 0));
  const numReceived = Math.max(0, Number(input.amountReceived || 0));

  let newItemsSubtotal = 0;
  let returnValue = 0;
  let totalPcs = 0;
  let totalGrossWt = 0;
  let totalNetWt = 0;

  for (const it of items) {
    const absAmt = Math.abs(Number(it?.amount ?? it?.total_price ?? 0));
    const grossWt = Math.abs(Number(it?.gross_wt ?? it?.gross_weight ?? 0));
    const lessWt = Math.abs(Number(it?.less_wt ?? 0));
    const netWt = Math.abs(Number(it?.net_wt ?? it?.net_weight ?? Math.max(0, grossWt - lessWt)));
    totalPcs += Number(it?.pcs ?? 1);
    totalGrossWt += grossWt;
    totalNetWt += netWt;

    if (isRowReturnItem(it)) {
      returnValue += absAmt;
    } else {
      newItemsSubtotal += absAmt;
    }
  }

  newItemsSubtotal = Number(newItemsSubtotal.toFixed(2));
  returnValue = Number(returnValue.toFixed(2));
  totalGrossWt = Number(totalGrossWt.toFixed(3));
  totalNetWt = Number(totalNetWt.toFixed(3));

  const isReturnOnly = newItemsSubtotal === 0 && returnValue > 0;
  const isNetReturnPayout = isReturnOnly || (newItemsSubtotal > 0 && returnValue > newItemsSubtotal);

  // Case B (Return-Only): positive return value with zero minus prefixes
  if (isReturnOnly) {
    const itemsSubtotal = returnValue;
    const afterDiscount = Number(Math.max(0, returnValue - numDiscount).toFixed(2));
    const gstAmount = 0;
    const autoRo = computeAutoRoundOff(afterDiscount);
    const roundOff =
      input.requestedRoundOff !== undefined &&
      input.requestedRoundOff !== null &&
      !Number.isNaN(Number(input.requestedRoundOff))
        ? Number(Number(input.requestedRoundOff).toFixed(2))
        : autoRo.roundOff;

    const currentBillTotal = Number(Math.max(0, afterDiscount + roundOff).toFixed(2));
    const hasRemainingCustomerDue = numOldDues > currentBillTotal;
    const combinedTotal =
      numOldDues > 0
        ? Number(Math.abs(currentBillTotal - numOldDues).toFixed(2))
        : currentBillTotal;
    const autoFinalDues = Number(Math.max(0, Number((combinedTotal - numReceived).toFixed(2))).toFixed(2));
    const finalDues = autoFinalDues;
    const khataDueBalance = hasRemainingCustomerDue ? finalDues : 0;
    const amountInWords = amountInWordsIndian(currentBillTotal);

    return {
      newItemsSubtotal,
      returnValue,
      isReturnOnly,
      isNetReturnPayout,
      hasRemainingCustomerDue,
      totalPcs,
      totalGrossWt,
      totalNetWt,
      itemsSubtotal,
      afterDiscount,
      gstAmount,
      autoRoundOff: autoRo.roundOff,
      roundOff,
      currentBillTotal,
      combinedTotal,
      autoFinalDues,
      finalDues,
      khataDueBalance,
      amountInWords,
    };
  }

  // Case A: New ornament items exist -> subtract returnValue automatically
  const itemsSubtotal = Number((newItemsSubtotal - returnValue).toFixed(2));

  if (isNetReturnPayout) {
    // Mixed bill where returnValue exceeds newItemsSubtotal -> clean positive net payout
    const netRefundRaw = Number(Math.max(0, returnValue - newItemsSubtotal + numDiscount).toFixed(2));
    const gstAmount = 0;
    const autoRo = computeAutoRoundOff(netRefundRaw);
    const roundOff =
      input.requestedRoundOff !== undefined &&
      input.requestedRoundOff !== null &&
      !Number.isNaN(Number(input.requestedRoundOff))
        ? Number(Number(input.requestedRoundOff).toFixed(2))
        : autoRo.roundOff;

    const currentBillTotal = Number(Math.max(0, netRefundRaw + roundOff).toFixed(2));
    const hasRemainingCustomerDue = numOldDues > currentBillTotal;
    const combinedTotal =
      numOldDues > 0
        ? Number(Math.abs(currentBillTotal - numOldDues).toFixed(2))
        : currentBillTotal;
    const autoFinalDues = Number(Math.max(0, Number((combinedTotal - numReceived).toFixed(2))).toFixed(2));
    const finalDues = autoFinalDues;
    const khataDueBalance = hasRemainingCustomerDue ? finalDues : 0;
    const amountInWords = `${amountInWordsIndian(currentBillTotal)} (Return Payout)`;

    return {
      newItemsSubtotal,
      returnValue,
      isReturnOnly,
      isNetReturnPayout,
      hasRemainingCustomerDue,
      totalPcs,
      totalGrossWt,
      totalNetWt,
      itemsSubtotal,
      afterDiscount: netRefundRaw,
      gstAmount,
      autoRoundOff: autoRo.roundOff,
      roundOff,
      currentBillTotal,
      combinedTotal,
      autoFinalDues,
      finalDues,
      khataDueBalance,
      amountInWords,
    };
  }

  // Standard Sale / Mixed bill where newItemsSubtotal >= returnValue
  const afterDiscount = Number(Math.max(0, itemsSubtotal - numDiscount).toFixed(2));
  const gstAmount =
    input.applyGst && afterDiscount > 0 ? Number((afterDiscount * 0.03).toFixed(2)) : 0;
  const rawCurrentBill = afterDiscount + gstAmount;
  const autoRo = computeAutoRoundOff(rawCurrentBill);
  const roundOff =
    input.requestedRoundOff !== undefined &&
    input.requestedRoundOff !== null &&
    !Number.isNaN(Number(input.requestedRoundOff))
      ? Number(Number(input.requestedRoundOff).toFixed(2))
      : autoRo.roundOff;

  const currentBillTotal = Number(Math.max(0, rawCurrentBill + roundOff).toFixed(2));
  const combinedTotal = Number((currentBillTotal + numOldDues).toFixed(2));
  const autoFinalDues = Number(Math.max(0, Number((combinedTotal - numReceived).toFixed(2))).toFixed(2));
  const finalDues = autoFinalDues;

  return {
    newItemsSubtotal,
    returnValue,
    isReturnOnly,
    isNetReturnPayout: false,
    hasRemainingCustomerDue: true,
    totalPcs,
    totalGrossWt,
    totalNetWt,
    itemsSubtotal,
    afterDiscount,
    gstAmount,
    autoRoundOff: autoRo.roundOff,
    roundOff,
    currentBillTotal,
    combinedTotal,
    autoFinalDues,
    finalDues,
    khataDueBalance: finalDues,
    amountInWords: amountInWordsIndian(currentBillTotal),
  };
}

export interface ProcessedLineItem {
  id: string;
  sr_no: number;
  item_type: 'gold' | 'silver';
  name: string;
  description: string;
  purity: string;
  huid: string | null;
  pcs: number;
  gross_wt: number;
  less_wt: number;
  net_wt: number;
  rate: number;
  metal_value: number;
  making_charge_type: 'per_gram' | 'flat' | 'percent';
  making_charge_rate: number;
  making_charge: number;
  amount: number;
  manual_amount_override: boolean;
  is_return: boolean;
}

/**
 * Shared server-side line-item processor used by both POST /api/receipts and PUT /api/receipts/[id].
 * Keeps physical weights positive and syncs Case A (subtraction) vs Case B (positive Return-Only).
 */
export function processBillLineItems(
  items: any[],
  generateId: () => string
): {
  processedItems: ProcessedLineItem[];
  totalMetalValue: number;
  totalMakingCharges: number;
} {
  let totalMetalValue = 0;
  let totalMakingCharges = 0;

  const staged = items.map((item: any, idx: number) => {
    const srNo = Number(item.sr_no ?? idx + 1);
    const rawDesc = String(item.description || item.name || 'Gold Ornament').trim();
    const rawPurity = normalizePurityValue(item.purity || '22K (916)');
    const silver = isSilverItem(rawPurity, rawDesc) || item.making_charge_type === 'per_gram';
    const desc = silver ? sanitizeSilverText(rawDesc) || 'Silver Jewellery' : rawDesc;
    const purity = silver ? (sanitizeSilverText(rawPurity) || 'Silver') : rawPurity;
    const pcs = Math.max(0, Math.round(Number(item.pcs ?? 1)));
    const isReturn = isReturnItem(purity, desc);

    const hasExplicitNet =
      (item.net_wt !== undefined && item.net_wt !== null) ||
      (item.net_weight !== undefined && item.net_weight !== null);
    const syncedWt = normalizeItemWeights(
      {
        gross_wt: Number(item.gross_wt ?? item.gross_weight ?? 0),
        less_wt: Number(item.less_wt ?? 0),
        net_wt: hasExplicitNet ? Number(item.net_wt ?? item.net_weight ?? 0) : 0,
      },
      { gross: true, less: !hasExplicitNet, net: hasExplicitNet }
    );

    const rate = Number(item.rate ?? item.metal_rate ?? 0);
    const makingType: 'per_gram' | 'flat' | 'percent' = isReturn
      ? 'percent'
      : item.making_charge_type === 'per_gram' || item.making_charge_type === 'percent'
      ? item.making_charge_type
      : 'flat';
    const makingRate = isReturn ? 0 : Number(item.making_charge_rate ?? item.making_charge ?? 0);
    const metalVal = Number((syncedWt.net_wt * rate).toFixed(2));
    const makingCharge = isReturn
      ? 0
      : makingType === 'percent'
      ? Number((Math.abs(metalVal) * (Math.max(0, makingRate) / 100)).toFixed(2))
      : makingType === 'per_gram' && makingRate > 0
      ? Number((syncedWt.net_wt * makingRate).toFixed(2))
      : item.making_charge !== undefined && item.making_charge !== null
      ? Number(item.making_charge)
      : Number(makingRate.toFixed(2));

    const computedAmt = isReturn
      ? Number(Math.abs(metalVal).toFixed(2))
      : Number((metalVal + makingCharge).toFixed(2));
    const absAmount =
      item.manual_amount_override && item.amount !== undefined
        ? Number(Math.abs(Number(item.amount)).toFixed(2))
        : Number(Math.abs(computedAmt).toFixed(2));

    totalMakingCharges += makingCharge;

    return {
      id: generateId(),
      sr_no: srNo,
      item_type: isSilverItem(purity, desc) ? ('silver' as const) : ('gold' as const),
      name: desc,
      description: desc,
      purity,
      huid: item.huid || null,
      pcs,
      gross_wt: syncedWt.gross_wt,
      less_wt: syncedWt.less_wt,
      net_wt: syncedWt.net_wt,
      rate: Number(rate.toFixed(2)),
      metal_value: metalVal,
      making_charge_type: makingType,
      making_charge_rate: Number(makingRate.toFixed(2)),
      making_charge: Number(makingCharge.toFixed(2)),
      amount: absAmount,
      manual_amount_override: Boolean(item.manual_amount_override),
      is_return: isReturn,
    };
  });

  const hasNewItems = staged.some((it) => !it.is_return && it.amount > 0);
  const processedItems = staged.map((it) => {
    const signedAmt = it.is_return
      ? hasNewItems && it.amount > 0
        ? Number((-it.amount).toFixed(2))
        : it.amount
      : it.amount;
    totalMetalValue += it.is_return && hasNewItems ? -Math.abs(it.metal_value) : it.metal_value;
    return { ...it, amount: signedAmt };
  });

  return {
    processedItems,
    totalMetalValue: Number(totalMetalValue.toFixed(2)),
    totalMakingCharges: Number(totalMakingCharges.toFixed(2)),
  };
}

