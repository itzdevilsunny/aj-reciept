'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import JewelleryMemoVoucher from '@/components/JewelleryMemoVoucher';
import RateTicker from '@/components/RateTicker';
import { MemoType } from '@/lib/types';
import {
  formatDateDDMMYYYY,
  formatTimeHHMMSS,
  isReturnItem,
  isSilverItem,
} from '@/lib/number-to-words';
import {
  calculateBillTotals,
  isRowReturnItem,
  normalizeItemWeights,
} from '@/lib/billing-math';
import { exportElementToPdf } from '@/lib/pdf-export';
import { shareBillOnWhatsApp, shareBillViaEmail } from '@/lib/share-bill';

interface BuilderItem {
  id: string;
  sr_no: number;
  description: string;
  purity: string;
  huid: string;
  pcs: number;
  gross_wt: number;
  less_wt: number;
  net_wt: number;
  rate: number;
  making_charge_type: 'per_gram' | 'flat' | 'percent';
  making_charge_rate: number;
  making_charge: number;
  amount: number;
  manual_amount_override: boolean;
  touch_percent?: number;
  show_advanced?: boolean;
}

const QUICK_ITEM_PRESETS: Array<{
  label: string;
  description: string;
  purity: string;
  metal: '22k' | '24k' | '18k' | '14k' | 'silver' | 'old';
  defaultMakingType: 'per_gram' | 'percent';
}> = [
  { label: 'Ring (अंगूठी)', description: 'Gold Ring', purity: '22K (916)', metal: '22k', defaultMakingType: 'percent' },
  { label: 'Chain (चेन)', description: 'Gold Chain', purity: '22K (916)', metal: '22k', defaultMakingType: 'percent' },
  { label: 'Mangalsutra', description: 'Gold Mangalsutra', purity: '22K (916)', metal: '22k', defaultMakingType: 'percent' },
  { label: 'Earrings (झुमका)', description: 'Gold Earrings', purity: '22K (916)', metal: '22k', defaultMakingType: 'percent' },
  { label: 'Bangles (कंगन)', description: 'Gold Bangles', purity: '22K (916)', metal: '22k', defaultMakingType: 'percent' },
  { label: 'Payal (पायल)', description: 'Silver Payal', purity: '925 Silver', metal: 'silver', defaultMakingType: 'per_gram' },
  { label: 'Bichiya (बिछिया)', description: 'Silver Bichiya', purity: '925 Silver', metal: 'silver', defaultMakingType: 'per_gram' },
  { label: 'Coin (सिक्का)', description: 'Silver Coin', purity: '999 Fine', metal: 'silver', defaultMakingType: 'per_gram' },
  { label: 'Repair (मरम्मत)', description: 'Jewellery Repair', purity: 'Service', metal: '22k', defaultMakingType: 'percent' },
  { label: 'Old Gold Return (-)', description: 'Old Gold Return', purity: 'Old Metal', metal: 'old', defaultMakingType: 'percent' },
];

function createEmptyItem(srNo: number, defaultRate = 0): BuilderItem {
  return {
    id: `item_${Date.now()}_${srNo}`,
    sr_no: srNo,
    description: '',
    purity: '22K (916)',
    huid: '',
    pcs: 1,
    gross_wt: 0,
    less_wt: 0,
    net_wt: 0,
    rate: defaultRate,
    making_charge_type: 'percent',
    making_charge_rate: 0,
    making_charge: 0,
    amount: 0,
    manual_amount_override: false,
    touch_percent: 80,
    show_advanced: false,
  };
}

export default function CashMemoBuilderPage() {
  const [shop, setShop] = useState<any>(null);
  const [rates, setRates] = useState<any>(null);

  // Memo Header & Meta (Single Final CASH MEMO)
  const memoType: MemoType = 'CASH MEMO';
  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState<string>('');
  const [billTime, setBillTime] = useState<string>('');
  const [showMoreHeader, setShowMoreHeader] = useState(false);

  // Customer & Khata Search / Selection (Zero dummy defaults)
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerCode, setCustomerCode] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerResults, setCustomerResults] = useState<any[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);

  // Prior Customer Khata Balance & LDT
  const [oldDues, setOldDues] = useState<number>(0);
  const [priorLdt, setPriorLdt] = useState<string | null>(null);

  // 8-Column Ornament Items
  const [items, setItems] = useState<BuilderItem[]>([createEmptyItem(1, 0)]);
  const [returnPresetMode, setReturnPresetMode] = useState(false);

  // Built-in Reverse Budget-to-Weight Calculator (Percentage Making only)
  const [showBudgetCalc, setShowBudgetCalc] = useState(false);
  const [budgetRs, setBudgetRs] = useState<number>(25000);
  const [budgetPurity, setBudgetPurity] = useState<string>('22K (916)');
  const [budgetMakingVal, setBudgetMakingVal] = useState<number>(10);

  // Totals & Adjustments
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [applyGst, setApplyGst] = useState<boolean>(false);
  const [manualRoundOff, setManualRoundOff] = useState<boolean>(false);
  const [customRoundOff, setCustomRoundOff] = useState<number>(0);
  const [showExtraAdjustments, setShowExtraAdjustments] = useState<boolean>(false);

  // 4-Metric Settlement
  const [amountReceived, setAmountReceived] = useState<number>(0);
  const [paymentMode, setPaymentMode] = useState<string>('CASH');
  const [manualDuesOverride, setManualDuesOverride] = useState<boolean>(false);
  const [customFinalDues, setCustomFinalDues] = useState<number>(0);
  const [notes, setNotes] = useState('');

  // Action Status
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<any>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string>('');
  const [printSize, setPrintSize] = useState<'A4' | 'A5' | '80mm'>('A4');

  useEffect(() => {
    try {
      const savedSize = localStorage.getItem('aj_print_size');
      if (savedSize === 'A4' || savedSize === 'A5' || savedSize === '80mm') {
        setPrintSize(savedSize);
      }
    } catch {}
  }, []);

  const handleSelectPrintSize = (sz: 'A4' | 'A5' | '80mm') => {
    setPrintSize(sz);
    try {
      localStorage.setItem('aj_print_size', sz);
    } catch {}
  };

  const getRateForPurity = useCallback(
    (purity: string, currentRates: any = rates): number => {
      if (!currentRates) return 0;
      const p = purity.toLowerCase();
      if (p.includes('24k') || p.includes('24')) return Math.round(Number(currentRates.gold_24k_10g || 0) / 10);
      if (p.includes('18k') || p.includes('750')) return Math.round(Number(currentRates.gold_18k_10g || 0) / 10);
      if (p.includes('14k') || p.includes('585')) {
        const g14 =
          Number(currentRates.gold_14k_10g || 0) ||
          Math.round(Number(currentRates.gold_24k_10g || 0) * 0.585);
        return Math.round(g14 / 10);
      }
      if (p.includes('silver') || p.includes('925') || p.includes('999 fine')) return Number(currentRates.silver_1g || 0);
      if (p.includes('service')) return 0;
      return Math.round(Number(currentRates.gold_22k_10g || 0) / 10);
    },
    [rates]
  );

  const fetchRates = useCallback(() => {
    fetch('/api/rates', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        setRates(data);
        const g22 = data?.gold_22k_10g ? Math.round(Number(data.gold_22k_10g) / 10) : 0;
        const g24 = data?.gold_24k_10g ? Math.round(Number(data.gold_24k_10g) / 10) : 0;
        const g18 = data?.gold_18k_10g ? Math.round(Number(data.gold_18k_10g) / 10) : 0;
        const g14 = data?.gold_14k_10g
          ? Math.round(Number(data.gold_14k_10g) / 10)
          : Math.round((Number(data?.gold_24k_10g || 0) * 0.585) / 10);
        const s1g = data?.silver_1g ? Number(data.silver_1g) : 0;

        setItems((prev) =>
          prev.map((it, i) => {
            // Auto-fill initial empty row OR update rows when ticker is edited (if weight is still 0 or rate matches empty)
            if (i === 0 && it.rate === 0 && !it.description && g22 > 0) {
              return { ...it, rate: g22 };
            }
            if (it.gross_wt === 0 && !it.manual_amount_override) {
              const p = it.purity.toLowerCase();
              const newRate = p.includes('24k')
                ? g24
                : p.includes('18k') || p.includes('750')
                ? g18
                : p.includes('14k') || p.includes('585')
                ? g14
                : p.includes('silver') || p.includes('925') || p.includes('999 fine')
                ? s1g
                : p.includes('service')
                ? 0
                : g22;
              return { ...it, rate: newRate };
            }
            return it;
          })
        );
      })
      .catch((err) => console.error(err));
  }, []);

  // Populate initial date/time on client mount (avoids SSR/client clock hydration mismatch) and tick until saved
  useEffect(() => {
    setBillDate((prev) => prev || new Date().toISOString().split('T')[0]);
    if (lastSaved) return;
    setBillTime(formatTimeHHMMSS(new Date()));
    const timer = setInterval(() => {
      setBillTime(formatTimeHHMMSS(new Date()));
    }, 1000);
    return () => clearInterval(timer);
  }, [lastSaved]);

  useEffect(() => {
    fetch('/api/shop', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => setShop(data))
      .catch((err) => console.error(err));

    fetchRates();

    fetch('/api/receipts?nextNumber=1', { cache: 'no-store' })
      .then((res) => res.json())
      .then((d) => {
        if (d?.nextNumber) setBillNumber(String(d.nextNumber));
      })
      .catch(() => setBillNumber('1'));
  }, [fetchRates]);

  // Customer search autocomplete
  useEffect(() => {
    const q = customerSearch.trim();
    if (q.length < 1) {
      setCustomerResults([]);
      return;
    }
    const handle = setTimeout(() => {
      fetch(`/api/customers?q=${encodeURIComponent(q)}`, { cache: 'no-store' })
        .then((res) => res.json())
        .then((rows) => {
          if (Array.isArray(rows)) setCustomerResults(rows);
        })
        .catch(() => {});
    }, 150);
    return () => clearTimeout(handle);
  }, [customerSearch]);

  const selectExistingCustomer = (c: any) => {
    setCustomerId(c.id);
    setCustomerCode(c.customer_code ? String(c.customer_code) : '');
    setCustomerName(c.name || '');
    setCustomerPhone(c.phone === '9999999999' ? '' : c.phone || '');
    setCustomerEmail(c.email || '');
    setCustomerAddress(c.address || c.village_address || '');
    setOldDues(Number(c.running_due_balance ?? c.khata_balance ?? 0));
    setPriorLdt(c.last_deposit_date || null);
    setCustomerSearch('');
    setShowDropdown(false);
    setLastSaved(null);
    setSaveSuccess(null);
  };

  const fillWalkInCustomer = () => {
    setCustomerId(null);
    setCustomerCode('');
    setCustomerName('Walk-in Cash Customer');
    setCustomerPhone('');
    setCustomerEmail('');
    setCustomerAddress('Naubatpur Counter');
    setOldDues(0);
    setPriorLdt(null);
    setCustomerSearch('');
    setShowDropdown(false);
  };

  const clearCustomerSelection = () => {
    setCustomerId(null);
    setCustomerCode('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setCustomerAddress('');
    setOldDues(0);
    setPriorLdt(null);
  };

  // Keep return rows positive in Return-Only mode (no new items), negative when new ornament items exist
  const syncReturnRowSigns = (list: BuilderItem[]): BuilderItem[] => {
    const newSubtotal = list.reduce((sum, it) => {
      if (isRowReturnItem(it)) return sum;
      return sum + Math.abs(Number(it.amount || 0));
    }, 0);
    const returnOnly = newSubtotal === 0;
    return list.map((it) => {
      if (!isRowReturnItem(it)) return it;
      const absAmt = Number(Math.abs(Number(it.amount || 0)).toFixed(2));
      const signedAmt = returnOnly ? absAmt : absAmt > 0 ? -absAmt : 0;
      return signedAmt === it.amount ? it : { ...it, amount: signedAmt };
    });
  };

  // Core item auto-calculator (handles per_gram, flat, percent, and touch% for old gold)
  const updateItem = (index: number, patch: Partial<BuilderItem>) => {
    setItems((prev) => {
      const updated = prev.map((it, idx) => {
        if (idx !== index) return it;
        const next: BuilderItem = { ...it, ...patch };

        // Auto-fill live rate when purity changes
        if ('purity' in patch && patch.purity && !('rate' in patch)) {
          const liveRate = getRateForPurity(patch.purity);
          if (liveRate > 0 || patch.purity === 'Service') {
            next.rate = liveRate;
          }
        }

        // Normalize weights (always >= 0, Gross Wt - Less Wt = Net Wt)
        const syncedWt = normalizeItemWeights(next, {
          gross: 'gross_wt' in patch,
          less: 'less_wt' in patch,
          net: 'net_wt' in patch,
        });
        next.gross_wt = syncedWt.gross_wt;
        next.less_wt = syncedWt.less_wt;
        next.net_wt = syncedWt.net_wt;

        // Old Gold / Return items keep positive physical weights
        const isReturn = isReturnItem(next.purity, next.description);

        // Re-enable auto-calculation if user edits any underlying math field
        if (
          'purity' in patch ||
          'gross_wt' in patch ||
          'less_wt' in patch ||
          'net_wt' in patch ||
          'rate' in patch ||
          'making_charge_type' in patch ||
          'making_charge_rate' in patch
        ) {
          next.manual_amount_override = false;
        }

        // Return items carry zero making charge; Silver = ₹/g; Gold = %
        const silver = isSilverItem(next.purity, next.description);
        if (isReturn) {
          next.making_charge_type = 'percent';
          next.making_charge_rate = 0;
          next.making_charge = 0;
        } else {
          next.making_charge_type = silver ? 'per_gram' : 'percent';
          const absNet = Math.abs(Number(next.net_wt || 0));
          const rate = Number(next.rate || 0);
          const mRate = Math.max(0, Number(next.making_charge_rate || 0));

          next.making_charge = silver
            ? Number((absNet * mRate).toFixed(2))
            : Number((absNet * rate * (mRate / 100)).toFixed(2));
        }

        // Auto-update line total Amount unless manually overridden (sign resolved by syncReturnRowSigns)
        const rate = Number(next.rate || 0);
        if (!next.manual_amount_override && !('amount' in patch)) {
          const netVal = Number(next.net_wt || 0) * rate;
          next.amount = isReturn
            ? Number(Math.abs(netVal).toFixed(2))
            : Number((netVal + Number(next.making_charge || 0)).toFixed(2));
        }
        if (isReturn && 'amount' in patch) {
          next.amount = Number(Math.abs(Number(next.amount || 0)).toFixed(2));
        }

        return next;
      });
      return syncReturnRowSigns(updated);
    });
  };

  // Apply Old Gold Touch % helper on a row -> converts Gross Wt * (Touch% / 100) into pure Net Wt & subtracts Amount
  const applyOldGoldTouch = (idx: number, touchPct: number) => {
    const it = items[idx];
    const absGross = Math.abs(Number(it.gross_wt || it.net_wt || 0));
    if (absGross <= 0) {
      alert('कृपया पहले Gross Wt दर्ज करें (Enter Gross Weight first)');
      return;
    }
    const pureNet = Number((absGross * (touchPct / 100)).toFixed(3));
    const lessWt = Number(Math.max(0, absGross - pureNet).toFixed(3));
    const gold24 = getRateForPurity('24K (999)') || it.rate;
    updateItem(idx, {
      gross_wt: absGross,
      less_wt: lessWt,
      net_wt: pureNet,
      rate: gold24,
      making_charge_type: 'flat',
      making_charge_rate: 0,
      making_charge: 0,
      touch_percent: touchPct,
      manual_amount_override: false,
      amount: Number(Math.abs(pureNet * gold24).toFixed(2)),
    });
  };

  // Apply 1-tap preset chip (supports both Sale (+) and Old Return (-) mode!)
  const applyPresetChip = (preset: (typeof QUICK_ITEM_PRESETS)[number], forceReturn = false) => {
    const asReturn = forceReturn || returnPresetMode || preset.metal === 'old';
    const rate =
      preset.metal === 'old'
        ? getRateForPurity('24K (999)')
        : preset.metal === 'silver'
        ? getRateForPurity(preset.purity)
        : asReturn
        ? getRateForPurity('24K (999)')
        : preset.metal === '24k'
        ? getRateForPurity('24K (999)')
        : preset.metal === '18k'
        ? getRateForPurity('18K (750)')
        : preset.metal === '14k'
        ? getRateForPurity('14K (585)')
        : preset.purity === 'Service'
        ? 0
        : getRateForPurity('22K (916)');

    const desc =
      asReturn && preset.metal !== 'old'
        ? `Old ${preset.description} Return`
        : preset.description;
    const purity = asReturn ? 'Old Metal' : preset.purity;
    const makingType = asReturn ? 'percent' : preset.defaultMakingType;

    // If last row has empty description, populate it instead of appending extra empty row
    const emptyIdx = items.findIndex((it) => !it.description.trim() && it.gross_wt === 0 && it.net_wt === 0);
    if (emptyIdx >= 0) {
      updateItem(emptyIdx, {
        description: desc,
        purity,
        rate,
        making_charge_type: makingType,
        making_charge_rate: 0,
        show_advanced: asReturn,
      });
    } else {
      const nextSr = items.length + 1;
      const newItem = createEmptyItem(nextSr, rate);
      newItem.description = desc;
      newItem.purity = purity;
      newItem.making_charge_type = makingType;
      newItem.making_charge_rate = 0;
      newItem.show_advanced = asReturn;
      setItems(syncReturnRowSigns([...items, newItem]));
    }
  };

  const addEmptyRow = () => {
    const g22 = getRateForPurity('22K (916)');
    setItems([...items, createEmptyItem(items.length + 1, g22)]);
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) {
      const g22 = getRateForPurity('22K (916)');
      setItems([createEmptyItem(1, g22)]);
      return;
    }
    const filtered = items
      .filter((_, i) => i !== index)
      .map((it, idx) => ({ ...it, sr_no: idx + 1 }));
    setItems(syncReturnRowSigns(filtered));
  };

  // Budget-to-Weight reverse math (Silver = ₹/g per gram, Gold = % out of rate)
  const budgetIsSilver = isSilverItem(budgetPurity);
  const budgetRate = getRateForPurity(budgetPurity) || 1;
  const effectivePerGramCost = budgetIsSilver
    ? budgetRate + Number(budgetMakingVal || 0)
    : budgetRate * (1 + Number(budgetMakingVal || 0) / 100);
  const computedBudgetGrams =
    effectivePerGramCost > 0 ? Number((Number(budgetRs || 0) / effectivePerGramCost).toFixed(3)) : 0;

  const addBudgetItemToBill = () => {
    if (computedBudgetGrams <= 0) return;
    const rate = getRateForPurity(budgetPurity);
    const mRate = Number(budgetMakingVal || 0);
    const mCharge = budgetIsSilver
      ? Number((computedBudgetGrams * mRate).toFixed(2))
      : Number((computedBudgetGrams * rate * (mRate / 100)).toFixed(2));
    const amt = Number((computedBudgetGrams * rate + mCharge).toFixed(2));

    const emptyIdx = items.findIndex((it) => !it.description.trim() && it.gross_wt === 0 && it.net_wt === 0);
    const patch: Partial<BuilderItem> = {
      description: `${budgetPurity.split(' ')[0]} Jewellery`,
      purity: budgetPurity,
      pcs: 1,
      gross_wt: computedBudgetGrams,
      less_wt: 0,
      net_wt: computedBudgetGrams,
      rate,
      making_charge_type: budgetIsSilver ? 'per_gram' : 'percent',
      making_charge_rate: mRate,
      making_charge: mCharge,
      amount: amt,
    };

    if (emptyIdx >= 0) {
      updateItem(emptyIdx, patch);
    } else {
      const row = createEmptyItem(items.length + 1, rate);
      setItems(syncReturnRowSigns([...items, { ...row, ...patch }]));
    }
    setShowBudgetCalc(false);
  };

  // Clear form
  const handleClearForm = () => {
    clearCustomerSelection();
    const g22 = getRateForPurity('22K (916)');
    setItems([createEmptyItem(1, g22)]);
    setDiscountAmount(0);
    setApplyGst(false);
    setManualRoundOff(false);
    setCustomRoundOff(0);
    setAmountReceived(0);
    setManualDuesOverride(false);
    setCustomFinalDues(0);
    setNotes('');
    setSaveSuccess(null);
    setLastSaved(null);
    setBillDate(new Date().toISOString().split('T')[0]);
    setBillTime(formatTimeHHMMSS(new Date()));

    fetch('/api/receipts?nextNumber=1', { cache: 'no-store' })
      .then((res) => res.json())
      .then((d) => {
        if (d?.nextNumber) setBillNumber(String(d.nextNumber));
      })
      .catch(() => {});
  };

  // Live Aggregate Calculations (Case A: subtract returns from new items; Case B: positive Return-Only)
  const billTotals = calculateBillTotals({
    items,
    discountAmount: Number(discountAmount || 0),
    applyGst,
    requestedRoundOff: manualRoundOff ? Number(customRoundOff || 0) : undefined,
    oldDues: Number(oldDues || 0),
    amountReceived: Number(amountReceived || 0),
    manualDuesOverride,
    requestedFinalDues: manualDuesOverride ? Number(customFinalDues || 0) : undefined,
  });

  const {
    newItemsSubtotal,
    returnValue,
    isReturnOnly,
    isNetReturnPayout,
    hasRemainingCustomerDue,
    totalGrossWt,
    totalNetWt,
    itemsSubtotal,
    gstAmount,
    autoRoundOff,
    roundOff: effectiveRoundOff,
    currentBillTotal,
    combinedTotal,
    autoFinalDues,
    finalDues,
    amountInWords,
  } = billTotals;

  const autoRo = { roundOff: autoRoundOff, roundedTotal: currentBillTotal };
  const numReceived = Math.max(0, Number(amountReceived || 0));
  const changeReturn = numReceived > combinedTotal ? Number((numReceived - combinedTotal).toFixed(2)) : 0;
  const isManualDuesDivergent = manualDuesOverride && Math.abs(finalDues - autoFinalDues) > 0.01;
  const effectiveLdt = numReceived > 0 ? billDate : priorLdt;

  const livePreviewReceipt = {
    memo_type: memoType,
    receipt_number: billNumber || '1',
    issued_date: billDate,
    issued_time: billTime,
    customer_name: customerName,
    customer_code: customerCode ? Number(customerCode) : null,
    customer_phone: customerPhone,
    customer_email: customerEmail,
    customer_address: customerAddress,
    total_gross_wt: totalGrossWt,
    total_net_wt: totalNetWt,
    new_items_subtotal: newItemsSubtotal,
    return_value: returnValue,
    is_return_only: isReturnOnly,
    is_net_return_payout: isNetReturnPayout,
    has_remaining_customer_due: hasRemainingCustomerDue,
    items_subtotal: itemsSubtotal,
    discount_amount: discountAmount,
    round_off: effectiveRoundOff,
    apply_gst: applyGst,
    gst_amount: gstAmount,
    current_bill_total: currentBillTotal,
    old_dues: oldDues,
    combined_total: combinedTotal,
    amount_received: Math.min(combinedTotal, numReceived) || numReceived,
    last_deposit_date: effectiveLdt,
    final_dues: finalDues,
    manual_dues_override: manualDuesOverride,
    amount_in_words: amountInWords,
    payment_mode: paymentMode,
    notes,
  };

  const currentFormSnapshot = JSON.stringify({
    customerId,
    customerName,
    customerPhone,
    customerAddress,
    items,
    discountAmount,
    applyGst,
    manualRoundOff,
    customRoundOff,
    oldDues,
    amountReceived,
    manualDuesOverride,
    customFinalDues,
    paymentMode,
    notes,
  });

  const isDirtySinceSave = Boolean(lastSaved) && currentFormSnapshot !== savedSnapshot;

  const saveBillToDatabase = async () => {
    const finalName = customerName.trim() || 'Walk-in Cash Customer';
    const validItems = items
      .filter(
        (it) =>
          it.description.trim().length > 0 ||
          it.gross_wt !== 0 ||
          it.net_wt !== 0 ||
          it.making_charge !== 0 ||
          it.amount !== 0
      )
      .map((it) => ({
        ...it,
        description:
          it.description.trim() ||
          (it.purity && it.purity !== 'Service'
            ? `${it.purity.split(' ')[0]} Jewellery`
            : 'Jewellery Ornament'),
      }));
    if (validItems.length === 0) {
      alert('कृपया कम से कम एक आभूषण विवरण दर्ज करें (Enter or tap a quick ornament item)');
      return null;
    }

    const payload = {
      customer_id: customerId,
      customer_code: customerCode ? Number(customerCode) : undefined,
      customer_name: finalName,
      customer_phone: customerPhone.trim() || '9999999999',
      customer_email: customerEmail.trim() || null,
      customer_address: customerAddress.trim() || 'Naubatpur',
      memo_type: memoType,
      receipt_number: billNumber.trim() || undefined,
      issued_date: billDate,
      issued_time: billTime,
      items: validItems,
      discount_amount: Number(discountAmount || 0),
      round_off: effectiveRoundOff,
      apply_gst: applyGst,
      old_dues: Number(oldDues || 0),
      amount_received: numReceived > combinedTotal && !manualDuesOverride ? combinedTotal : numReceived,
      final_dues: finalDues,
      manual_dues_override: manualDuesOverride,
      payment_mode: paymentMode,
      notes: notes.trim() || null,
    };

    // If already saved once and edited, update the existing receipt instead of creating a duplicate
    const isUpdatingExisting = Boolean(lastSaved?.id);
    const res = await fetch(isUpdatingExisting ? `/api/receipts/${lastSaved.id}` : '/api/receipts', {
      method: isUpdatingExisting ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save receipt');
    }

    const json = await res.json();
    const saved = json.receipt || json;
    setLastSaved(saved);
    setSavedSnapshot(currentFormSnapshot);
    setBillNumber(saved.receipt_number);
    if (saved.customer_code) setCustomerCode(String(saved.customer_code));
    if (saved.customer_id) setCustomerId(saved.customer_id);
    setSaveSuccess(
      isUpdatingExisting
        ? `CASH MEMO #${saved.receipt_number} अपडेट हो गया!`
        : `CASH MEMO #${saved.receipt_number} सुरक्षित सहेजा गया!`
    );
    return saved;
  };

  const ensureSyncedSave = async () => {
    if (lastSaved && !isDirtySinceSave) return lastSaved;
    return await saveBillToDatabase();
  };

  const handleSaveOnly = async () => {
    setSaving(true);
    try {
      await saveBillToDatabase();
    } catch (err: any) {
      alert(err.message || 'सहेजने में त्रुटि हुई');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = async () => {
    setSaving(true);
    try {
      const saved = await ensureSyncedSave();
      if (!saved) return;
      const filename = `${saved.receipt_number}_${saved.customer_name || 'Customer'}`;
      await exportElementToPdf('jewelleryMemo', filename);
    } catch (err: any) {
      alert(err.message || 'PDF बनाने में त्रुटि हुई');
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = async () => {
    setSaving(true);
    try {
      const saved = await ensureSyncedSave();
      if (!saved) return;
      setTimeout(() => window.print(), 120);
    } catch (err: any) {
      alert(err.message || 'प्रिंट करने में त्रुटि हुई');
    } finally {
      setSaving(false);
    }
  };

  const handleWhatsApp = async () => {
    setSaving(true);
    try {
      const saved = await ensureSyncedSave();
      if (!saved) return;
      const shareItems = Array.isArray(saved.items) && saved.items.length > 0 ? saved.items : items;
      await shareBillOnWhatsApp({
        receipt: saved,
        items: shareItems,
        shop,
        elementId: 'jewelleryMemo',
        overridePhone: customerPhone,
        onToast: (msg) => alert(msg),
      });
    } catch (err: any) {
      alert(err.message || 'WhatsApp शेयर त्रुटि');
    } finally {
      setSaving(false);
    }
  };

  const handleEmail = async () => {
    setSaving(true);
    try {
      const saved = await ensureSyncedSave();
      if (!saved) return;
      const emailToUse =
        customerEmail.trim() ||
        prompt('ग्राहक का ईमेल पता दर्ज करें (Enter customer email):', '') ||
        '';
      const shareItems = Array.isArray(saved.items) && saved.items.length > 0 ? saved.items : items;
      await shareBillViaEmail({
        receipt: saved,
        items: shareItems,
        shop,
        elementId: 'jewelleryMemo',
        recipientEmail: emailToUse,
        onToast: (msg) => alert(msg),
      });
    } catch (err: any) {
      alert(err.message || 'Email शेयर त्रुटि');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col w-full pb-20">
      {/* Inline Live Bullion Rate Bar (Always Visible & Editable) */}
      <div className="no-print -mx-space-md">
        <RateTicker rates={rates} onRatesUpdated={fetchRates} />
      </div>

      {/* Top Action Bar */}
      <div className="py-space-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-2 border-b border-surface-container-low mb-space-md no-print">
        <div>
          <h1 className="font-headline-md text-headline-md font-bold text-on-surface flex items-center gap-2">
            <span>तुरंत बिल बनाएं • Smart Cash Memo</span>
            <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary text-xs font-mono">
              Sr. #{billNumber || '1'}
            </span>
          </h1>
          <p className="font-label-sm text-label-sm text-on-surface-variant">
            1-tap presets, live rates, auto math — no external calculator needed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleClearForm}
            className="px-2.5 py-1.5 rounded-lg bg-surface-container text-on-surface hover:bg-surface-container-high font-label-sm font-semibold flex items-center gap-1 text-xs"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            <span>नया बिल</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveOnly}
            className="px-3 py-1.5 rounded-lg bg-tertiary-fixed text-on-tertiary-fixed hover:opacity-90 font-label-sm font-bold flex items-center gap-1 text-xs shadow-sm"
          >
            <span className="material-symbols-outlined text-[16px]">save</span>
            <span>{saving ? 'सहेज रहे...' : 'सहेजें (Save)'}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleWhatsApp}
            className="px-2.5 py-1.5 rounded-lg bg-[#166534] text-white hover:bg-[#14532d] font-label-sm font-semibold text-xs"
          >
            WhatsApp
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleEmail}
            className="px-2.5 py-1.5 rounded-lg bg-surface-container text-on-surface hover:bg-surface-container-high font-label-sm font-semibold flex items-center gap-1 text-xs border border-outline-variant/40"
          >
            <span className="material-symbols-outlined text-[15px] text-secondary">mail</span>
            <span>Email</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleExportPdf}
            className="px-3 py-1.5 rounded-lg bg-secondary text-on-secondary hover:bg-secondary/90 font-label-sm font-semibold flex items-center gap-1 text-xs shadow-sm"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>PDF</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handlePrint}
            className="px-3 py-1.5 rounded-lg bg-primary text-on-primary hover:bg-primary/90 font-label-sm font-semibold flex items-center gap-1 text-xs"
          >
            <span className="material-symbols-outlined text-[16px]">print</span>
            <span>प्रिंट</span>
          </button>
        </div>
      </div>

      {/* Save Confirmation Banner */}
      {saveSuccess && lastSaved && (
        <div className="mb-space-md p-3 rounded-xl bg-tertiary-fixed text-on-tertiary-fixed font-label-md flex flex-wrap items-center justify-between gap-2 no-print shadow-sm">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">check_circle</span>
            <span className="font-bold">{saveSuccess}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}/r/${lastSaved.public_token}`;
                navigator.clipboard.writeText(url);
                alert(`ग्राहक का सुरक्षित लिंक कॉपी हुआ:\n${url}`);
              }}
              className="px-2.5 py-1 rounded-lg bg-surface-container-lowest text-on-surface text-xs font-semibold flex items-center gap-1 shadow-sm"
            >
              <span className="material-symbols-outlined text-[15px] text-secondary">link</span>
              <span>Copy /r/[token]</span>
            </button>
            <Link href={`/receipts/${lastSaved.id}`} className="underline font-bold text-xs">
              रसीद खोलें &gt;
            </Link>
          </div>
        </div>
      )}

      {/* 2-Column Workspace: Fast Builder Left | Live Cash Memo Right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN */}
        <div className="xl:col-span-6 space-y-3.5 no-print">
          {/* 1. Customer & Walk-in Card (Minimal Necessary Fields Front & Center) */}
          <div className="rounded-xl bg-surface-container-lowest p-3.5 shadow-sm border border-surface-container-low space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-container-low pb-2">
              <span className="font-title-sm font-semibold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-secondary">person_search</span>
                ग्राहक (Customer)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fillWalkInCustomer}
                  className="px-2 py-0.5 rounded bg-secondary-container/50 text-on-secondary-fixed-variant text-[11px] font-bold hover:bg-secondary-container transition-all"
                >
                  ⚡ नकद ग्राहक (Walk-in)
                </button>
                <button
                  type="button"
                  onClick={() => setShowMoreHeader(!showMoreHeader)}
                  className="text-[11px] font-semibold text-secondary hover:underline"
                >
                  {showMoreHeader ? 'कम विकल्प' : '+ Sr/Date/Email'}
                </button>
              </div>
            </div>

            {/* Search Existing Customer */}
            <div className="relative">
              <span className="material-symbols-outlined absolute left-2.5 top-2 text-[17px] text-outline">search</span>
              <input
                type="text"
                value={customerSearch}
                onFocus={() => setShowDropdown(true)}
                onChange={(e) => {
                  setCustomerSearch(e.target.value);
                  setShowDropdown(true);
                }}
                placeholder="पुराने ग्राहक खोजें (नाम, कोड, मोबाइल) — पुराना बकाया अपने आप आएगा..."
                className="w-full pl-8 pr-3 py-1.5 bg-surface-container-low rounded-lg text-xs text-on-surface border border-outline-variant/50 focus:border-secondary focus:outline-none"
              />
              {showDropdown && customerResults.length > 0 && (
                <div className="absolute z-30 left-0 right-0 mt-1 bg-surface-container-lowest rounded-xl shadow-xl border border-surface-container max-h-48 overflow-y-auto divide-y divide-surface-container-low">
                  {customerResults.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => selectExistingCustomer(c)}
                      className="w-full text-left px-3 py-2 hover:bg-surface-container-low flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-on-surface">{c.name}</span>
                        {c.customer_code && (
                          <span className="ml-1 font-mono text-secondary font-bold">[{c.customer_code}]</span>
                        )}
                        <span className="block text-[11px] text-outline">
                          {c.phone} • {c.address || c.village_address}
                        </span>
                      </div>
                      <div className="text-right">
                        <span
                          className={`font-mono font-bold ${
                            Number(c.running_due_balance || 0) > 0 ? 'text-error' : 'text-emerald-700'
                          }`}
                        >
                          Due: ₹{Number(c.running_due_balance || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Core 3 Essential Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-outline mb-0.5">नाम (Name)</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="MANISH JI / Walk-in"
                  className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm font-semibold text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] text-outline mb-0.5">मोबाइल (Phone)</label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="10-digit (Optional)"
                  className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] text-outline mb-0.5">पता (Address)</label>
                <input
                  type="text"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="Naubatpur (Optional)"
                  className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                />
              </div>
            </div>

            {/* Collapsible Secondary Header / Contact Fields */}
            {showMoreHeader && (
              <div className="pt-2 border-t border-surface-container-low grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <label className="block text-[10px] text-outline mb-0.5">Cust. Code</label>
                  <input
                    type="number"
                    value={customerCode}
                    onChange={(e) => setCustomerCode(e.target.value)}
                    placeholder="Auto"
                    className="w-full px-2 py-1 bg-surface-container-low rounded text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-outline mb-0.5">Email</label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-2 py-1 bg-surface-container-low rounded text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-outline mb-0.5">Sr. No.</label>
                  <input
                    type="text"
                    value={billNumber}
                    onChange={(e) => setBillNumber(e.target.value)}
                    className="w-full px-2 py-1 bg-surface-container-low rounded text-xs font-mono font-bold text-secondary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-outline mb-0.5">Date</label>
                  <input
                    type="date"
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                    className="w-full px-2 py-1 bg-surface-container-low rounded text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-outline mb-0.5">Time</label>
                  <input
                    type="text"
                    value={billTime}
                    onChange={(e) => setBillTime(e.target.value)}
                    className="w-full px-2 py-1 bg-surface-container-low rounded text-xs font-mono"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 2. Ornament Items + 1-Tap Chips + Zero-Calculator Budget Tool */}
          <div className="rounded-xl bg-surface-container-lowest p-3.5 shadow-sm border border-surface-container-low space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-container-low pb-2">
              <span className="font-title-sm font-semibold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-secondary">diamond</span>
                आभूषण जोड़ें (Items)
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowBudgetCalc(!showBudgetCalc)}
                  className={`px-2 py-1 rounded text-xs font-bold flex items-center gap-1 transition-all ${
                    showBudgetCalc
                      ? 'bg-secondary text-on-secondary'
                      : 'bg-secondary-container/40 text-on-secondary-fixed-variant hover:bg-secondary-container/70'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]">calculate</span>
                  <span>बजट → वज़न</span>
                </button>
                <button
                  type="button"
                  onClick={addEmptyRow}
                  className="px-2.5 py-1 rounded bg-surface-container text-on-surface text-xs font-bold hover:bg-surface-container-high"
                >
                  + नई पंक्ति (Add Row)
                </button>
              </div>
            </div>

            {/* 1-Tap Quick Ornament Presets + Return Mode Toggle */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
                <span className="font-semibold text-on-surface-variant">
                  {returnPresetMode
                    ? '🔴 वापसी मोड चालू है — नीचे कोई भी आभूषण चुनने पर कुल से घटेगा (-):'
                    : 'आभूषण चुनें (Tap to Add):'}
                </span>
                <button
                  type="button"
                  onClick={() => setReturnPresetMode(!returnPresetMode)}
                  className={`px-2 py-0.5 rounded-full font-bold border transition-all ${
                    returnPresetMode
                      ? 'bg-error text-on-error border-error shadow-sm'
                      : 'bg-error-container/15 text-error border-error/30 hover:bg-error-container/30'
                  }`}
                >
                  {returnPresetMode ? '✓ Old Return (-) Mode ON' : '⇄ Old Return (-) Mode'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ITEM_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPresetChip(preset)}
                    className={`px-2 py-1 rounded-full text-[11px] font-semibold border transition-all ${
                      preset.metal === 'old' || returnPresetMode
                        ? 'bg-error-container/15 text-error border-error/30 hover:bg-error-container/30'
                        : preset.metal === 'silver'
                        ? 'bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200'
                        : 'bg-amber-50 text-[#7c5800] border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    {returnPresetMode && preset.metal !== 'old' ? `− Old ${preset.label}` : `+ ${preset.label}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Built-In Budget-to-Weight Smart Calculator */}
            {showBudgetCalc && (
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-300 space-y-2 animate-fadeIn">
                <div className="flex justify-between items-center text-xs font-bold text-[#7c5800]">
                  <span>💡 स्मार्ट बजट कैलकुलेटर (बिना कैलकुलेटर वज़न निकालें)</span>
                  <button type="button" onClick={() => setShowBudgetCalc(false)} className="text-slate-500">
                    ✕
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-600 mb-0.5">ग्राहक का बजट (₹)</label>
                    <input
                      type="number"
                      value={budgetRs}
                      onChange={(e) => setBudgetRs(Number(e.target.value))}
                      className="w-full px-2 py-1 bg-white rounded border border-amber-300 text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 mb-0.5">शुद्धता (Rate: ₹{budgetRate}/g)</label>
                    <select
                      value={budgetPurity}
                      onChange={(e) => {
                        const nextP = e.target.value;
                        setBudgetPurity(nextP);
                        setBudgetMakingVal(isSilverItem(nextP) ? 15 : 10);
                      }}
                      className="w-full px-2 py-1 bg-white rounded border border-amber-300 text-xs"
                    >
                      <option value="22K (916)">22K (916)</option>
                      <option value="24K (999)">24K (999)</option>
                      <option value="18K (750)">18K (750)</option>
                      <option value="14K (585)">14K (585)</option>
                      <option value="925 Silver">925 Silver</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 mb-0.5">
                      {budgetIsSilver ? 'मज़दूरी (Making ₹/g)' : 'मज़दूरी (Making %)'}
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={budgetMakingVal}
                      onChange={(e) => setBudgetMakingVal(Number(e.target.value))}
                      placeholder={budgetIsSilver ? '₹/g' : '%'}
                      className="w-full px-2 py-1 bg-white rounded border border-amber-300 text-xs font-mono"
                    />
                  </div>
                  <div className="flex flex-col justify-end">
                    <button
                      type="button"
                      onClick={addBudgetItemToBill}
                      className="w-full py-1.5 rounded bg-[#7c5800] text-white text-xs font-bold hover:opacity-90"
                    >
                      + {computedBudgetGrams.toFixed(3)}g जोड़ें
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Item Rows */}
            <div className="space-y-2.5">
              {items.map((item, idx) => {
                const isRowReturn = isReturnItem(item.purity, item.description);
                return (
                <div
                  key={item.id}
                  className={`p-2.5 rounded-xl border space-y-2 ${
                    isRowReturn
                      ? 'bg-error-container/10 border-error/40'
                      : 'bg-surface-container-low border-surface-container'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-xs font-bold ${isRowReturn ? 'text-error' : 'text-secondary'}`}>
                        #{item.sr_no}
                      </span>
                      {isRowReturn && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                            isReturnOnly
                              ? 'bg-amber-600 text-white'
                              : 'bg-error text-on-error'
                          }`}
                        >
                          {isReturnOnly ? 'RETURN VALUE (वापसी राशि)' : 'RETURN (−) कुल से घटेगा'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateItem(idx, { show_advanced: !item.show_advanced })}
                        className="text-[10px] font-semibold text-secondary hover:underline"
                      >
                        {item.show_advanced ? 'कम विकल्प' : 'Touch% / Less Wt / HUID'}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="text-error hover:bg-error-container/20 p-0.5 rounded"
                        title="Remove"
                      >
                        <span className="material-symbols-outlined text-[16px]">delete</span>
                      </button>
                    </div>
                  </div>

                  {/* Description, Purity, Pcs */}
                  <div className="grid grid-cols-12 gap-1.5">
                    <div className="col-span-6">
                      <label className="block text-[10px] text-outline mb-0.5">Description *</label>
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => updateItem(idx, { description: e.target.value })}
                        placeholder="जैसे Gold Ring / Payal"
                        className="w-full px-2 py-1.5 bg-surface-container-lowest rounded text-xs font-medium text-on-surface"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[10px] text-outline mb-0.5">Purity (Auto Rate)</label>
                      <select
                        value={item.purity}
                        onChange={(e) => updateItem(idx, { purity: e.target.value })}
                        className="w-full px-1.5 py-1.5 bg-surface-container-lowest rounded text-xs text-on-surface"
                      >
                        <option value="22K (916)">22K (916)</option>
                        <option value="24K (999)">24K (999)</option>
                        <option value="18K (750)">18K (750)</option>
                        <option value="14K (585)">14K (585)</option>
                        <option value="999 Fine">999 Fine</option>
                        <option value="925 Silver">925 Silver</option>
                        <option value="Old Metal">Old Metal</option>
                        <option value="Service">Repair / Service</option>
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] text-outline mb-0.5">Pcs</label>
                      <input
                        type="number"
                        min={0}
                        value={item.pcs}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => updateItem(idx, { pcs: Number(e.target.value) })}
                        className="w-full px-1.5 py-1.5 bg-surface-container-lowest rounded text-xs font-mono text-center text-on-surface"
                      />
                    </div>
                  </div>

                  {/* Quick Returned Ornament Selector inside any Old Gold / Return row */}
                  {isRowReturn && (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      <span className="text-[9.5px] font-bold text-error mr-0.5">वापस आभूषण चुनें:</span>
                      {QUICK_ITEM_PRESETS.filter((p) => p.metal !== 'old' && p.purity !== 'Service').map((p) => {
                        const targetDesc = `Old ${p.description} Return`;
                        const active = item.description.toLowerCase() === targetDesc.toLowerCase();
                        return (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() =>
                              updateItem(idx, {
                                description: targetDesc,
                                purity: 'Old Metal',
                                rate:
                                  p.metal === 'silver'
                                    ? getRateForPurity(p.purity)
                                    : getRateForPurity('24K (999)'),
                              })
                            }
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold border transition-all ${
                              active
                                ? 'bg-error text-on-error border-error'
                                : 'bg-white text-error border-error/30 hover:bg-error-container/20'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Gross Wt, Net Wt, Rate, Making (3 modes: ₹/g | Flat | %), Amount */}
                  <div className="grid grid-cols-6 sm:grid-cols-[1fr_1fr_1fr_1fr_1.25fr] gap-1.5">
                    <div className="col-span-3 sm:col-span-1">
                      <label className="block text-[10px] text-outline mb-0.5">Gross Wt</label>
                      <input
                        type="number"
                        step="0.001"
                        min={0}
                        value={item.gross_wt === 0 ? '' : item.gross_wt}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          updateItem(idx, {
                            gross_wt: e.target.value === '' ? 0 : Number(e.target.value),
                          })
                        }
                        placeholder="0.000"
                        className="w-full px-1.5 py-1.5 bg-surface-container-lowest rounded text-xs font-mono font-semibold text-on-surface"
                      />
                    </div>
                    <div className="col-span-3 sm:col-span-1">
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-[10px] text-secondary font-semibold">Net Wt</label>
                        {item.less_wt > 0 && (
                          <span className="text-[8.5px] font-mono text-outline">-{item.less_wt}</span>
                        )}
                      </div>
                      <input
                        type="number"
                        step="0.001"
                        min={0}
                        value={item.net_wt === 0 ? '' : item.net_wt}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          updateItem(idx, {
                            net_wt: e.target.value === '' ? 0 : Number(e.target.value),
                          })
                        }
                        placeholder="0.000"
                        className="w-full px-1.5 py-1.5 bg-surface-container-lowest rounded text-xs font-mono font-bold text-secondary"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-[10px] text-outline mb-0.5">Rate ₹/g</label>
                      <input
                        type="number"
                        step="any"
                        value={item.rate === 0 ? '' : item.rate}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          updateItem(idx, {
                            rate: e.target.value === '' ? 0 : Number(e.target.value),
                          })
                        }
                        placeholder="0"
                        className="w-full px-1.5 py-1.5 bg-surface-container-lowest rounded text-xs font-mono font-semibold text-on-surface"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-[10px] text-outline mb-0.5">
                        {isSilverItem(item.purity, item.description) ? 'Making ₹/g' : 'Making %'}
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min={0}
                          value={item.making_charge_rate === 0 ? '' : item.making_charge_rate}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            updateItem(idx, {
                              making_charge_type: isSilverItem(item.purity, item.description)
                                ? 'per_gram'
                                : 'percent',
                              making_charge_rate: e.target.value === '' ? 0 : Number(e.target.value),
                            })
                          }
                          placeholder={isSilverItem(item.purity, item.description) ? '₹/g' : '0%'}
                          className="w-full pl-1.5 pr-6 py-1.5 bg-surface-container-lowest rounded text-xs font-mono text-on-surface"
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-1.5 flex items-center text-[9.5px] font-bold text-secondary">
                          {isSilverItem(item.purity, item.description) ? '₹/g' : '%'}
                        </span>
                      </div>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-[10px] text-outline mb-0.5">
                        Amount ₹
                        {item.manual_amount_override && (
                          <button
                            type="button"
                            onClick={() => updateItem(idx, { manual_amount_override: false })}
                            className="text-[9px] text-amber-700 font-bold ml-1 underline"
                            title="ऑटो-गणना पर वापस लौटें (Reset to auto calculation)"
                          >
                            [M↺]
                          </button>
                        )}
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={item.amount === 0 ? '' : item.amount}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          updateItem(idx, {
                            amount: e.target.value === '' ? 0 : Number(e.target.value),
                            manual_amount_override: true,
                          })
                        }
                        placeholder="0.00"
                        className="w-full px-1.5 py-1.5 bg-surface-container rounded text-xs font-mono font-bold text-right text-on-surface"
                      />
                    </div>
                  </div>

                  {/* Live Math Transparency Strip (Case A = Minus Amount; Case B Return-Only = Positive Return Value) */}
                  {(item.net_wt !== 0 || item.amount !== 0) && (
                    <div className="flex flex-wrap items-center justify-between text-[10px] text-slate-600 bg-white/70 px-2 py-1 rounded border border-surface-container">
                      <span className="font-mono">
                        {isRowReturn && !isReturnOnly ? '(-) ' : ''}
                        {Math.abs(item.net_wt).toFixed(3)}g × ₹{item.rate.toLocaleString('en-IN')}
                        {isRowReturn
                          ? ''
                          : isSilverItem(item.purity, item.description)
                          ? Number(item.making_charge || 0) > 0
                            ? ` + Making ₹${Math.round(item.making_charge).toLocaleString('en-IN')} (₹${item.making_charge_rate}/g)`
                            : ''
                          : Number(item.making_charge_rate || 0) > 0
                          ? ` (+${item.making_charge_rate}% Making)`
                          : ''}
                      </span>
                      <span
                        className={`font-mono font-bold ${
                          isRowReturn && !isReturnOnly
                            ? 'text-error'
                            : isRowReturn
                            ? 'text-amber-700'
                            : 'text-secondary'
                        }`}
                      >
                        {isRowReturn && isReturnOnly
                          ? `= ₹${Math.abs(item.amount).toLocaleString('en-IN')} (वापसी राशि)`
                          : item.amount < 0
                          ? `= -₹${Math.abs(item.amount).toLocaleString('en-IN')}`
                          : `= ₹${item.amount.toLocaleString('en-IN')}`}
                      </span>
                    </div>
                  )}

                  {/* Optional Advanced Row Controls: Less Wt, HUID, Old Gold Touch %, Bhar/mg Helper */}
                  {item.show_advanced && (
                    <div className="pt-2 border-t border-surface-container space-y-2">
                      <div className="grid grid-cols-12 gap-1.5 items-end">
                        <div className="col-span-4">
                          <label className="block text-[9px] text-outline mb-0.5">Less Wt (g)</label>
                          <input
                            type="number"
                            step="0.001"
                            min={0}
                            value={item.less_wt === 0 ? '' : item.less_wt}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              updateItem(idx, {
                                less_wt: e.target.value === '' ? 0 : Number(e.target.value),
                              })
                            }
                            placeholder="0.000"
                            className="w-full px-1.5 py-1 bg-surface-container-lowest rounded text-xs font-mono"
                          />
                        </div>
                        <div className="col-span-4">
                          <label className="block text-[9px] text-outline mb-0.5">HUID</label>
                          <input
                            type="text"
                            value={item.huid}
                            onChange={(e) => updateItem(idx, { huid: e.target.value })}
                            placeholder="HUID"
                            className="w-full px-1.5 py-1 bg-surface-container-lowest rounded text-xs font-mono"
                          />
                        </div>
                        <div className="col-span-4">
                          <div className="flex items-center justify-between mb-0.5">
                            <label className="text-[9px] text-error font-bold">Touch %</label>
                            <button
                              type="button"
                              onClick={() => applyOldGoldTouch(idx, Number(item.touch_percent || 80))}
                              className="text-[9px] font-bold text-error underline"
                            >
                              Apply (-)
                            </button>
                          </div>
                          <input
                            type="number"
                            value={item.touch_percent || ''}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              updateItem(idx, { touch_percent: Number(e.target.value) })
                            }
                            placeholder="80%"
                            className="w-full px-1.5 py-1 bg-error-container/10 border border-error/30 rounded text-xs font-mono text-error"
                          />
                        </div>
                      </div>
                      {/* Tola / Bhar & Milligram Quick Weight Helper */}
                      <div className="flex flex-wrap items-center gap-1 text-[9.5px]">
                        <span className="text-outline font-semibold mr-0.5">Quick Wt:</span>
                        {[
                          { label: '1 Bhar (11.664g)', g: 11.664 },
                          { label: '½ Bhar (5.832g)', g: 5.832 },
                          { label: '¼ Bhar (2.916g)', g: 2.916 },
                          { label: '+500mg', g: Number((Math.abs(item.gross_wt || item.net_wt) + 0.5).toFixed(3)) },
                        ].map((w) => (
                          <button
                            key={w.label}
                            type="button"
                            onClick={() => updateItem(idx, { gross_wt: w.g })}
                            className="px-1.5 py-0.5 rounded bg-surface-container hover:bg-secondary/15 text-on-surface font-mono font-semibold"
                          >
                            {w.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                );
              })}
            </div>
          </div>

          {/* 3. Smart Payment & 4-Metric Khata Settlement */}
          <div className="rounded-xl bg-surface-container-lowest p-3.5 shadow-sm border border-surface-container-low space-y-3">
            <div className="flex items-center justify-between border-b border-surface-container-low pb-2">
              <span className="font-title-sm font-semibold text-on-surface">
                भुगतान व खाता हिसाब (Settlement)
              </span>
              <button
                type="button"
                onClick={() => setShowExtraAdjustments(!showExtraAdjustments)}
                className="text-[11px] font-semibold text-secondary hover:underline"
              >
                {showExtraAdjustments ? 'कम विकल्प' : '+ GST / R.Off / Note'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-outline mb-0.5">Discount (₹)</label>
                <input
                  type="number"
                  step="any"
                  value={discountAmount === 0 ? '' : discountAmount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) =>
                    setDiscountAmount(e.target.value === '' ? 0 : Number(e.target.value))
                  }
                  placeholder="0"
                  className="w-full px-2 py-1.5 bg-surface-container-low rounded-lg text-sm font-mono text-on-surface"
                />
              </div>
              <div>
                <label className="block text-[10px] text-outline mb-0.5">Old Dues (₹)</label>
                <input
                  type="number"
                  step="any"
                  value={oldDues === 0 ? '0' : oldDues}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setOldDues(e.target.value === '' ? 0 : Number(e.target.value))}
                  className="w-full px-2 py-1.5 bg-surface-container-low rounded-lg text-sm font-mono font-bold text-on-surface"
                />
              </div>
              <div>
                <label className="block text-[10px] text-outline mb-0.5">Mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full px-2 py-1.5 bg-surface-container-low rounded-lg text-sm text-on-surface"
                >
                  <option value="CASH">CASH</option>
                  <option value="UPI">UPI / QR</option>
                  <option value="CARD">CARD</option>
                  <option value="BANK">BANK</option>
                  <option value="MIXED">MIXED</option>
                </select>
              </div>
            </div>

            {showExtraAdjustments && (
              <div className="p-2.5 rounded-lg bg-surface-container-low space-y-2">
                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-4">
                    <label className="block text-[10px] text-outline mb-0.5">GST 3%</label>
                    <button
                      type="button"
                      onClick={() => setApplyGst(!applyGst)}
                      className={`w-full py-1 rounded text-xs font-bold ${
                        applyGst
                          ? 'bg-secondary text-on-secondary'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {applyGst ? 'ON (+3%)' : 'OFF (0%)'}
                    </button>
                  </div>
                  <div className="col-span-4">
                    <div className="flex justify-between mb-0.5">
                      <label className="text-[10px] text-outline">R.Off</label>
                      <button
                        type="button"
                        onClick={() => {
                          if (!manualRoundOff) setCustomRoundOff(autoRo.roundOff);
                          setManualRoundOff(!manualRoundOff);
                        }}
                        className="text-[9px] text-secondary font-bold"
                      >
                        {manualRoundOff ? 'Auto' : 'Edit'}
                      </button>
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      readOnly={!manualRoundOff}
                      value={manualRoundOff ? customRoundOff : autoRo.roundOff}
                      onChange={(e) => setCustomRoundOff(Number(e.target.value))}
                      className="w-full px-2 py-1 bg-surface-container-lowest rounded text-xs font-mono"
                    />
                  </div>
                  <div className="col-span-4">
                    <label className="block text-[10px] text-outline mb-0.5">Note</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-2 py-1 bg-surface-container-lowest rounded text-xs"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1 text-[9.5px]">
                  {[
                    'Old Gold Adjusted',
                    'Advance for Custom Order',
                    'Delivery Pending',
                    'BIS 916 Hallmark Verified',
                  ].map((tmpl) => (
                    <button
                      key={tmpl}
                      type="button"
                      onClick={() => setNotes(notes ? `${notes} • ${tmpl}` : tmpl)}
                      className="px-2 py-0.5 rounded-full bg-surface-container hover:bg-secondary/15 text-on-surface font-medium"
                    >
                      + {tmpl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Total Payable / Return Payout Banner + Quick Action Pills */}
            <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-on-surface">
                  {isNetReturnPayout && !hasRemainingCustomerDue
                    ? `वापसी राशि (Return Value / Payout)`
                    : returnValue > 0 && newItemsSubtotal > 0
                    ? `कुल देय (New ₹${newItemsSubtotal.toLocaleString('en-IN')} − Return ₹${returnValue.toLocaleString('en-IN')}${oldDues > 0 ? ` + Old ₹${oldDues.toLocaleString('en-IN')}` : ''})`
                    : `कुल देय (Total = Bill ₹${currentBillTotal.toLocaleString('en-IN')} + Old ₹${oldDues.toLocaleString('en-IN')})`}
                </span>
                <span className="text-lg font-mono font-extrabold text-secondary">
                  ₹{combinedTotal.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAmountReceived(combinedTotal);
                    setManualDuesOverride(false);
                  }}
                  className="px-2.5 py-1 rounded bg-emerald-100 text-emerald-900 text-[11px] font-bold hover:bg-emerald-200"
                >
                  {isNetReturnPayout && !hasRemainingCustomerDue
                    ? '✓ पूरा वापसी भुगतान (Full Payout)'
                    : '✓ पूरा जमा (Full Paid)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAmountReceived(Math.round(combinedTotal / 2));
                    setManualDuesOverride(false);
                  }}
                  className="px-2.5 py-1 rounded bg-surface-container text-on-surface text-[11px] font-bold hover:bg-surface-container-high"
                >
                  {isNetReturnPayout && !hasRemainingCustomerDue ? '50% Payout' : '50% Advance'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAmountReceived(0);
                    setManualDuesOverride(false);
                  }}
                  className="px-2.5 py-1 rounded bg-error-container/20 text-error text-[11px] font-bold hover:bg-error-container/40"
                >
                  {isNetReturnPayout && !hasRemainingCustomerDue
                    ? '₹0 Paid (Payout Pending)'
                    : 'पूरा उधार (₹0 Paid)'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-emerald-800 mb-0.5">
                    {isNetReturnPayout && !hasRemainingCustomerDue
                      ? 'वापसी भुगतान (Payout Paid ₹)'
                      : 'प्राप्त राशि (Received ₹)'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={amountReceived === 0 ? '' : amountReceived}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setAmountReceived(e.target.value === '' ? 0 : Number(e.target.value))
                    }
                    placeholder="0"
                    className="w-full px-2.5 py-2 bg-surface-container-lowest rounded-lg text-base font-mono font-bold text-emerald-800 border border-outline-variant focus:border-secondary focus:outline-none"
                  />
                  {changeReturn > 0 && (
                    <span className="text-[11px] font-bold text-secondary block mt-0.5">
                      वापसी (Change Return): ₹{changeReturn.toLocaleString('en-IN')}
                    </span>
                  )}
                </div>

                <div>
                  <div className="flex justify-between items-center mb-0.5">
                    <label
                      className={`text-[11px] font-bold ${
                        isNetReturnPayout && !hasRemainingCustomerDue ? 'text-amber-700' : 'text-error'
                      }`}
                    >
                      {isNetReturnPayout && !hasRemainingCustomerDue
                        ? 'Return Payout (वापसी राशि ₹)'
                        : 'Final Dues (₹)'}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (!manualDuesOverride) setCustomFinalDues(autoFinalDues);
                        setManualDuesOverride(!manualDuesOverride);
                      }}
                      className="text-[10px] font-bold text-secondary hover:underline"
                    >
                      {manualDuesOverride ? 'Lock Auto' : 'Edit'}
                    </button>
                  </div>
                  <input
                    type="number"
                    step="any"
                    readOnly={!manualDuesOverride}
                    value={manualDuesOverride ? customFinalDues : autoFinalDues}
                    onChange={(e) => setCustomFinalDues(Number(e.target.value))}
                    className={`w-full px-2.5 py-2 rounded-lg text-base font-mono font-bold border ${
                      manualDuesOverride
                        ? 'bg-surface-container-lowest text-error border-error'
                        : 'bg-surface-container text-error/90 border-transparent'
                    }`}
                  />
                  {isManualDuesDivergent && (
                    <span className="text-[10px] text-amber-700 font-bold block mt-0.5">
                      ⚠️ Manual override differs from ₹{autoFinalDues.toLocaleString('en-IN')}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Live Computerized Cash Memo Preview */}
        <div className="xl:col-span-6 w-full print:w-full print:max-w-full">
          <div className="sticky top-20 print:static print:top-0">
            <div className="flex items-center justify-between mb-2 px-1 no-print">
              <span className="font-label-sm font-bold text-secondary uppercase tracking-wider flex items-center gap-1">
                <span className="material-symbols-outlined text-[16px]">visibility</span>
                लाइव कैश मेमो प्रीव्यू
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-outline">पेपर साइज़:</span>
                <div className="flex rounded-md bg-surface-container p-0.5 gap-0.5">
                  {(['A4', 'A5', '80mm'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => handleSelectPrintSize(sz)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        printSize === sz
                          ? 'bg-secondary text-on-secondary shadow-sm'
                          : 'text-on-surface-variant'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <JewelleryMemoVoucher
              id="jewelleryMemo"
              shop={shop}
              receipt={livePreviewReceipt}
              items={items}
              printSize={printSize}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
