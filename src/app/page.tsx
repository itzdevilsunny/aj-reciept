'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import JewelleryMemoVoucher from '@/components/JewelleryMemoVoucher';
import { MemoType } from '@/lib/types';
import {
  amountInWordsIndian,
  computeAutoRoundOff,
  formatDateDDMMYYYY,
  formatTimeHHMMSS,
} from '@/lib/number-to-words';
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
  making_charge_type: 'per_gram' | 'flat';
  making_charge_rate: number;
  making_charge: number;
  amount: number;
  manual_amount_override: boolean;
}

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
    making_charge_type: 'per_gram',
    making_charge_rate: 0,
    making_charge: 0,
    amount: 0,
    manual_amount_override: false,
  };
}

export default function CashMemoBuilderPage() {
  const [shop, setShop] = useState<any>(null);
  const [rates, setRates] = useState<any>(null);

  // Memo Header & Meta
  const [memoType, setMemoType] = useState<MemoType>('CREDIT MEMO');
  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [billTime, setBillTime] = useState(() => formatTimeHHMMSS(new Date()));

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

  // 8-Column Ornament Items (Zero dummy data)
  const [items, setItems] = useState<BuilderItem[]>([createEmptyItem(1, 0)]);

  // Totals & Adjustments
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [applyGst, setApplyGst] = useState<boolean>(false);
  const [manualRoundOff, setManualRoundOff] = useState<boolean>(false);
  const [customRoundOff, setCustomRoundOff] = useState<number>(0);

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

  // Live clock tick until receipt is saved
  useEffect(() => {
    if (lastSaved) return;
    const timer = setInterval(() => {
      setBillTime(formatTimeHHMMSS(new Date()));
    }, 1000);
    return () => clearInterval(timer);
  }, [lastSaved]);

  // Initial load: shop, bullion rates, next sequential Sr. No.
  useEffect(() => {
    fetch('/api/shop', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => setShop(data))
      .catch((err) => console.error(err));

    fetch('/api/rates', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        setRates(data);
        const live22kPerGram = data?.gold_22k_10g ? Math.round(Number(data.gold_22k_10g) / 10) : 0;
        if (live22kPerGram > 0) {
          setItems((prev) =>
            prev.map((it, i) => (i === 0 && it.rate === 0 && !it.description ? { ...it, rate: live22kPerGram } : it))
          );
        }
      })
      .catch((err) => console.error(err));

    fetch('/api/receipts?nextNumber=1', { cache: 'no-store' })
      .then((res) => res.json())
      .then((d) => {
        if (d?.nextNumber) setBillNumber(String(d.nextNumber));
      })
      .catch(() => setBillNumber('1'));
  }, []);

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
    }, 180);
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

  // Recalculate single 8-column line item
  const updateItem = (index: number, patch: Partial<BuilderItem>) => {
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== index) return it;
        const next: BuilderItem = { ...it, ...patch };

        // Auto-sync net_wt when gross_wt or less_wt changes (unless net_wt explicitly edited)
        if ('gross_wt' in patch || 'less_wt' in patch) {
          next.net_wt = Number((Number(next.gross_wt || 0) - Number(next.less_wt || 0)).toFixed(3));
        }

        // Recalculate making charge unless making_charge directly edited
        if (!('making_charge' in patch)) {
          if (next.making_charge_type === 'per_gram') {
            next.making_charge = Number(
              (Math.abs(Number(next.net_wt || 0)) * Number(next.making_charge_rate || 0)).toFixed(2)
            );
          } else {
            next.making_charge = Number(Number(next.making_charge_rate || 0).toFixed(2));
          }
        } else {
          // Direct flat edit updates making_charge_rate if flat
          if (next.making_charge_type === 'flat') {
            next.making_charge_rate = Number(next.making_charge || 0);
          }
        }

        // Auto-update amount unless manual override is toggled on
        if (!next.manual_amount_override && !('amount' in patch)) {
          const netVal = Number(next.net_wt || 0) * Number(next.rate || 0);
          const signMaking =
            Number(next.net_wt || 0) < 0 ? -Math.abs(Number(next.making_charge || 0)) : Number(next.making_charge || 0);
          next.amount = Number((netVal + signMaking).toFixed(2));
        }

        return next;
      })
    );
  };

  const addItem = (preset: 'gold' | 'silver' | 'deduction') => {
    const g22 = rates?.gold_22k_10g ? Math.round(Number(rates.gold_22k_10g) / 10) : 0;
    const s1g = rates?.silver_1g ? Number(rates.silver_1g) : 0;

    const nextSr = items.length + 1;
    const item = createEmptyItem(nextSr, preset === 'silver' ? s1g : g22);
    if (preset === 'silver') {
      item.purity = '925 Silver';
    } else if (preset === 'deduction') {
      item.description = 'Old Gold / Deduction';
      item.purity = 'Old Metal';
      item.pcs = 1;
      item.gross_wt = 0;
      item.net_wt = 0;
    }
    setItems([...items, item]);
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) {
      alert('कम से कम एक पंक्ति होना आवश्यक है (At least 1 row is required)');
      return;
    }
    const filtered = items
      .filter((_, i) => i !== index)
      .map((it, idx) => ({ ...it, sr_no: idx + 1 }));
    setItems(filtered);
  };

  // Reset form for fresh bill (Zero dummy data)
  const handleClearForm = () => {
    clearCustomerSelection();
    const g22 = rates?.gold_22k_10g ? Math.round(Number(rates.gold_22k_10g) / 10) : 0;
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

  // Live Aggregate Calculations
  const totalGrossWt = Number(items.reduce((s, it) => s + Number(it.gross_wt || 0), 0).toFixed(3));
  const totalNetWt = Number(items.reduce((s, it) => s + Number(it.net_wt || 0), 0).toFixed(3));
  const itemsSubtotal = Number(items.reduce((s, it) => s + Number(it.amount || 0), 0).toFixed(2));

  const afterDiscount = Math.max(0, Number((itemsSubtotal - Number(discountAmount || 0)).toFixed(2)));
  const gstAmount = applyGst ? Number((afterDiscount * 0.03).toFixed(2)) : 0;
  const rawCurrentBill = afterDiscount + gstAmount;

  const autoRo = computeAutoRoundOff(rawCurrentBill);
  const effectiveRoundOff = manualRoundOff ? Number(customRoundOff || 0) : autoRo.roundOff;
  const currentBillTotal = Number((rawCurrentBill + effectiveRoundOff).toFixed(2));

  const combinedTotal = Number((currentBillTotal + Number(oldDues || 0)).toFixed(2));
  const numReceived = Math.max(0, Number(amountReceived || 0));
  const autoFinalDues = Number(Math.max(0, combinedTotal - numReceived).toFixed(2));
  const finalDues = manualDuesOverride ? Number(customFinalDues || 0) : autoFinalDues;
  const isManualDuesDivergent = manualDuesOverride && Math.abs(finalDues - autoFinalDues) > 0.01;
  const effectiveLdt = numReceived > 0 ? billDate : priorLdt;
  const amountInWords = amountInWordsIndian(currentBillTotal);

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
    items_subtotal: itemsSubtotal,
    discount_amount: discountAmount,
    round_off: effectiveRoundOff,
    apply_gst: applyGst,
    gst_amount: gstAmount,
    current_bill_total: currentBillTotal,
    old_dues: oldDues,
    combined_total: combinedTotal,
    amount_received: numReceived,
    last_deposit_date: effectiveLdt,
    final_dues: finalDues,
    manual_dues_override: manualDuesOverride,
    amount_in_words: amountInWords,
    payment_mode: paymentMode,
    notes,
  };

  // Save atomically to Neon/Postgres
  const saveBillToDatabase = async () => {
    if (!customerName.trim()) {
      alert('कृपया ग्राहक का नाम दर्ज करें (Please enter Customer Name)');
      return null;
    }
    const validItems = items.filter((it) => it.description.trim().length > 0);
    if (validItems.length === 0) {
      alert('कृपया कम से कम एक आभूषण विवरण दर्ज करें (Enter at least one ornament description)');
      return null;
    }

    const payload = {
      customer_id: customerId,
      customer_code: customerCode ? Number(customerCode) : undefined,
      customer_name: customerName.trim(),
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
      amount_received: numReceived,
      final_dues: finalDues,
      manual_dues_override: manualDuesOverride,
      payment_mode: paymentMode,
      notes: notes.trim() || null,
    };

    const res = await fetch('/api/receipts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save receipt');
    }

    const saved = await res.json();
    setLastSaved(saved);
    setBillNumber(saved.receipt_number);
    if (saved.customer_code) setCustomerCode(String(saved.customer_code));
    if (saved.customer_id) setCustomerId(saved.customer_id);
    setSaveSuccess(`${saved.memo_type} #${saved.receipt_number} सुरक्षित सहेजा गया!`);
    return saved;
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
      const saved = lastSaved || (await saveBillToDatabase());
      if (!saved) return;
      const filename = `${saved.receipt_number}_${customerName || 'Customer'}`;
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
      const saved = lastSaved || (await saveBillToDatabase());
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
      const saved = lastSaved || (await saveBillToDatabase());
      if (!saved) return;
      await shareBillOnWhatsApp({
        receipt: saved,
        items: saved.items || items,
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
      const saved = lastSaved || (await saveBillToDatabase());
      if (!saved) return;
      const emailToUse =
        customerEmail.trim() ||
        prompt('ग्राहक का ईमेल पता दर्ज करें (Enter customer email):', '') ||
        '';
      await shareBillViaEmail({
        receipt: saved,
        items: saved.items || items,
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
      {/* Top Action Bar */}
      <div className="py-space-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-2 border-b border-surface-container-low mb-space-md no-print">
        <div>
          <h1 className="font-headline-md text-headline-md font-bold text-on-surface">
            कम्प्यूटराइज्ड बिल व खाता • Receipt Builder
          </h1>
          <p className="font-label-sm text-label-sm text-on-surface-variant">
            8-column item entry, auto khata carryover, live preview, PDF &amp; private /r/[token] share.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleClearForm}
            className="px-2.5 py-1.5 rounded-lg bg-surface-container text-on-surface hover:bg-surface-container-high font-label-sm font-semibold flex items-center gap-1 transition-all text-xs"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            <span>नया बिल</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveOnly}
            className="px-3 py-1.5 rounded-lg bg-tertiary-fixed text-on-tertiary-fixed hover:opacity-90 font-label-sm font-bold flex items-center gap-1 transition-all text-xs shadow-sm"
          >
            <span className="material-symbols-outlined text-[16px]">save</span>
            <span>{saving ? 'सहेज रहे...' : 'बिल सहेजें'}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleWhatsApp}
            className="px-2.5 py-1.5 rounded-lg bg-[#166534] text-white hover:bg-[#14532d] font-label-sm font-semibold flex items-center gap-1 transition-all text-xs"
          >
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleEmail}
            className="px-2.5 py-1.5 rounded-lg bg-surface-container text-on-surface hover:bg-surface-container-high font-label-sm font-semibold flex items-center gap-1 transition-all text-xs border border-outline-variant/40"
          >
            <span className="material-symbols-outlined text-[15px] text-secondary">mail</span>
            <span>Email</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleExportPdf}
            className="px-3 py-1.5 rounded-lg bg-secondary text-on-secondary hover:bg-secondary/90 font-label-sm font-semibold flex items-center gap-1 transition-all text-xs shadow-sm"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>PDF</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handlePrint}
            className="px-3 py-1.5 rounded-lg bg-primary text-on-primary hover:bg-primary/90 font-label-sm font-semibold flex items-center gap-1 transition-all text-xs"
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

      {/* 2-Column Workspace: Left Form Builder, Right Live Computerized Voucher */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN */}
        <div className="xl:col-span-6 space-y-4 no-print">
          {/* 1. Document Type, Date, Time & Sr. No. */}
          <div className="rounded-xl bg-surface-container-lowest p-4 shadow-sm border border-surface-container-low space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-container-low pb-2">
              <span className="font-title-sm font-semibold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-secondary">receipt_long</span>
                मेमो प्रकार व विवरण (Memo Header)
              </span>
              <div className="flex rounded-lg bg-surface-container p-0.5 gap-0.5">
                {(['ROUGH ESTIMATE', 'CREDIT MEMO', 'CASH MEMO'] as MemoType[]).map((mt) => (
                  <button
                    key={mt}
                    type="button"
                    onClick={() => setMemoType(mt)}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all ${
                      memoType === mt
                        ? 'bg-secondary text-on-secondary shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {mt}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-outline mb-0.5">Sr. No. / Memo No.</label>
                <input
                  type="text"
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm font-mono font-bold text-secondary border border-surface-container focus:border-secondary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-outline mb-0.5">Date ({formatDateDDMMYYYY(billDate)})</label>
                <input
                  type="date"
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-outline mb-0.5">Time (HH:MM:SS)</label>
                <input
                  type="text"
                  value={billTime}
                  onChange={(e) => setBillTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm font-mono text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* 2. Customer Search & Khata Identifier Block */}
          <div className="rounded-xl bg-surface-container-lowest p-4 shadow-sm border border-surface-container-low space-y-3">
            <div className="flex items-center justify-between border-b border-surface-container-low pb-2">
              <span className="font-title-sm font-semibold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-secondary">person_search</span>
                ग्राहक व खाता पहचान (Customer &amp; Khata)
              </span>
              {customerId && (
                <button
                  type="button"
                  onClick={clearCustomerSelection}
                  className="text-[11px] text-error font-semibold hover:underline"
                >
                  नए ग्राहक चुनें (Clear)
                </button>
              )}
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
                placeholder="पुराने ग्राहक खोजें (नाम, कोड जैसे 1001, मोबाइल)..."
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
                        <span className={`font-mono font-bold ${Number(c.running_due_balance || 0) > 0 ? 'text-error' : 'text-emerald-700'}`}>
                          Due: ₹{Number(c.running_due_balance || 0).toLocaleString('en-IN')}
                        </span>
                        {c.last_deposit_date && (
                          <span className="block text-[10px] text-outline">
                            LDT: {formatDateDDMMYYYY(c.last_deposit_date)}
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-8">
                <label className="block text-[11px] text-outline mb-0.5">ग्राहक नाम (Customer Name) *</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="जैसे MANISH JI"
                  className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm font-semibold text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                />
              </div>
              <div className="col-span-4">
                <label className="block text-[11px] text-outline mb-0.5">Code (Auto/Edit)</label>
                <input
                  type="number"
                  value={customerCode}
                  onChange={(e) => setCustomerCode(e.target.value)}
                  placeholder="Auto"
                  className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm font-mono font-bold text-secondary border border-surface-container focus:border-secondary focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-outline mb-0.5">मोबाइल नंबर (Phone +91)</label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-outline mb-0.5">ईमेल (Optional, PDF Email)</label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="customer@email.com"
                  className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-outline mb-0.5">पता (Village / Town / District)</label>
              <input
                type="text"
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                placeholder="जैसे Naubatpur, Patna, Bihar"
                className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
              />
            </div>
          </div>

          {/* 3. 8-Column Ornament Items Builder */}
          <div className="rounded-xl bg-surface-container-lowest p-4 shadow-sm border border-surface-container-low space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-container-low pb-2">
              <span className="font-title-sm font-semibold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-secondary">diamond</span>
                8-कॉलम आभूषण तालिका (Items)
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => addItem('gold')}
                  className="px-2 py-1 rounded bg-secondary-container/40 text-on-secondary-fixed-variant text-xs font-bold hover:bg-secondary-container/70"
                >
                  + Gold
                </button>
                <button
                  type="button"
                  onClick={() => addItem('silver')}
                  className="px-2 py-1 rounded bg-surface-container text-on-surface text-xs font-bold hover:bg-surface-container-high"
                >
                  + Silver
                </button>
                <button
                  type="button"
                  onClick={() => addItem('deduction')}
                  className="px-2 py-1 rounded bg-error-container/20 text-error text-xs font-bold hover:bg-error-container/30"
                >
                  + Return/Less
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-surface-container-low border border-surface-container space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-secondary">Sr. No. {item.sr_no}</span>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1 text-[10px] text-outline cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.manual_amount_override}
                          onChange={(e) =>
                            updateItem(idx, { manual_amount_override: e.target.checked })
                          }
                        />
                        <span>Manual Amount</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="text-error hover:bg-error-container/20 p-1 rounded"
                        title="Remove row"
                      >
                        <span className="material-symbols-outlined text-[16px]">delete</span>
                      </button>
                    </div>
                  </div>

                  {/* Description, Purity, HUID, Pcs */}
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-5">
                      <label className="block text-[10px] text-outline mb-0.5">Description *</label>
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => updateItem(idx, { description: e.target.value })}
                        placeholder="22K Gold Ring / Payal"
                        className="w-full px-2 py-1.5 bg-surface-container-lowest rounded text-xs text-on-surface"
                      />
                    </div>
                    <div className="col-span-3">
                      <label className="block text-[10px] text-outline mb-0.5">Purity</label>
                      <select
                        value={item.purity}
                        onChange={(e) => updateItem(idx, { purity: e.target.value })}
                        className="w-full px-1.5 py-1.5 bg-surface-container-lowest rounded text-xs text-on-surface"
                      >
                        <option value="22K (916)">22K (916)</option>
                        <option value="24K (999)">24K (999)</option>
                        <option value="18K (750)">18K (750)</option>
                        <option value="999 Fine">999 Fine</option>
                        <option value="925 Silver">925 Silver</option>
                        <option value="Old Metal">Old Metal</option>
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] text-outline mb-0.5">HUID</label>
                      <input
                        type="text"
                        value={item.huid}
                        onChange={(e) => updateItem(idx, { huid: e.target.value })}
                        placeholder="Optional"
                        className="w-full px-1.5 py-1.5 bg-surface-container-lowest rounded text-xs font-mono text-on-surface"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] text-outline mb-0.5">Pcs</label>
                      <input
                        type="number"
                        min={0}
                        value={item.pcs}
                        onChange={(e) => updateItem(idx, { pcs: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 bg-surface-container-lowest rounded text-xs font-mono text-on-surface"
                      />
                    </div>
                  </div>

                  {/* Gross Wt, Less Wt, Net Wt, Rate, Making, Amount */}
                  <div className="grid grid-cols-6 gap-1.5">
                    <div>
                      <label className="block text-[10px] text-outline mb-0.5">Gross Wt</label>
                      <input
                        type="number"
                        step="0.001"
                        value={item.gross_wt === 0 ? '' : item.gross_wt}
                        onChange={(e) =>
                          updateItem(idx, { gross_wt: e.target.value === '' ? 0 : Number(e.target.value) })
                        }
                        placeholder="0.000"
                        className="w-full px-1.5 py-1.5 bg-surface-container-lowest rounded text-xs font-mono font-semibold text-on-surface"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-outline mb-0.5">Less Wt</label>
                      <input
                        type="number"
                        step="0.001"
                        value={item.less_wt === 0 ? '' : item.less_wt}
                        onChange={(e) =>
                          updateItem(idx, { less_wt: e.target.value === '' ? 0 : Number(e.target.value) })
                        }
                        placeholder="0.000"
                        className="w-full px-1.5 py-1.5 bg-surface-container-lowest rounded text-xs font-mono text-on-surface"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-outline mb-0.5">Net Wt</label>
                      <input
                        type="number"
                        step="0.001"
                        value={item.net_wt === 0 ? '' : item.net_wt}
                        onChange={(e) =>
                          updateItem(idx, { net_wt: e.target.value === '' ? 0 : Number(e.target.value) })
                        }
                        placeholder="0.000"
                        className="w-full px-1.5 py-1.5 bg-surface-container-lowest rounded text-xs font-mono font-bold text-secondary"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-outline mb-0.5">Rate ₹/g</label>
                      <input
                        type="number"
                        step="any"
                        value={item.rate === 0 ? '' : item.rate}
                        onChange={(e) =>
                          updateItem(idx, { rate: e.target.value === '' ? 0 : Number(e.target.value) })
                        }
                        placeholder="0"
                        className="w-full px-1.5 py-1.5 bg-surface-container-lowest rounded text-xs font-mono font-semibold text-on-surface"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-[10px] text-outline">Making</label>
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(idx, {
                              making_charge_type:
                                item.making_charge_type === 'flat' ? 'per_gram' : 'flat',
                            })
                          }
                          className="text-[9px] font-bold text-secondary hover:underline"
                        >
                          {item.making_charge_type === 'flat' ? 'Flat' : '₹/g'}
                        </button>
                      </div>
                      <input
                        type="number"
                        step="any"
                        value={item.making_charge_rate === 0 ? '' : item.making_charge_rate}
                        onChange={(e) =>
                          updateItem(idx, {
                            making_charge_rate: e.target.value === '' ? 0 : Number(e.target.value),
                          })
                        }
                        placeholder={item.making_charge_type === 'flat' ? 'Flat ₹' : '₹/g'}
                        className="w-full px-1.5 py-1.5 bg-surface-container-lowest rounded text-xs font-mono text-on-surface"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-outline mb-0.5">Amount ₹</label>
                      <input
                        type="number"
                        step="any"
                        readOnly={!item.manual_amount_override}
                        value={item.amount}
                        onChange={(e) =>
                          updateItem(idx, { amount: e.target.value === '' ? 0 : Number(e.target.value) })
                        }
                        className={`w-full px-1.5 py-1.5 rounded text-xs font-mono font-bold text-right ${
                          item.manual_amount_override
                            ? 'bg-surface-container-lowest border border-secondary text-on-surface'
                            : 'bg-surface-container text-on-surface'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Live Item Weight & Subtotal Strip */}
            <div className="p-2.5 rounded-lg bg-surface-container flex flex-wrap justify-between items-center text-xs font-semibold">
              <span>Total Gross: <strong className="font-mono">{totalGrossWt.toFixed(3)}g</strong></span>
              <span>Total Net: <strong className="font-mono text-secondary">{totalNetWt.toFixed(3)}g</strong></span>
              <span>Items Subtotal: <strong className="font-mono">₹{itemsSubtotal.toLocaleString('en-IN')}</strong></span>
            </div>
          </div>

          {/* 4. Discount, Round-Off, GST & 4-Metric Khata Dues Block */}
          <div className="rounded-xl bg-surface-container-lowest p-4 shadow-sm border border-surface-container-low space-y-3">
            <div className="flex items-center justify-between border-b border-surface-container-low pb-2">
              <span className="font-title-sm font-semibold text-on-surface">
                बिल योग व 4-मीट्रिक खाता बकाया (Bill &amp; Khata Settlement)
              </span>
              <button
                type="button"
                onClick={() => setApplyGst(!applyGst)}
                className={`px-2 py-0.5 rounded text-[11px] font-bold transition-all ${
                  applyGst ? 'bg-secondary text-on-secondary' : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                {applyGst ? 'GST 3% ON' : 'GST 0% (Off)'}
              </button>
            </div>

            {/* Discount, Round-Off & Payment Mode */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-outline mb-0.5">Discount (₹)</label>
                <input
                  type="number"
                  step="any"
                  value={discountAmount === 0 ? '' : discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value === '' ? 0 : Number(e.target.value))}
                  placeholder="0"
                  className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm font-mono text-on-surface"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[11px] text-outline">R.Off (₹)</label>
                  <button
                    type="button"
                    onClick={() => {
                      if (!manualRoundOff) setCustomRoundOff(autoRo.roundOff);
                      setManualRoundOff(!manualRoundOff);
                    }}
                    className="text-[10px] font-bold text-secondary hover:underline"
                  >
                    {manualRoundOff ? 'Auto' : 'Override'}
                  </button>
                </div>
                <input
                  type="number"
                  step="0.01"
                  readOnly={!manualRoundOff}
                  value={manualRoundOff ? customRoundOff : autoRo.roundOff}
                  onChange={(e) => setCustomRoundOff(Number(e.target.value))}
                  className={`w-full px-2.5 py-1.5 rounded-lg text-sm font-mono ${
                    manualRoundOff
                      ? 'bg-surface-container-lowest border border-secondary text-on-surface'
                      : 'bg-surface-container text-on-surface-variant'
                  }`}
                />
              </div>

              <div>
                <label className="block text-[11px] text-outline mb-0.5">Payment Mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm text-on-surface"
                >
                  <option value="CASH">CASH (रोकड़)</option>
                  <option value="UPI">UPI / QR</option>
                  <option value="CARD">CARD</option>
                  <option value="BANK">BANK / RTGS</option>
                  <option value="MIXED">MIXED</option>
                </select>
              </div>
            </div>

            {/* 4-Metric Settlement Block */}
            <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-outline mb-0.5">
                    1. Old Dues (पिछला बकाया ₹)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={oldDues === 0 ? '0' : oldDues}
                    onChange={(e) => setOldDues(e.target.value === '' ? 0 : Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-surface-container-lowest rounded-lg text-sm font-mono font-bold text-on-surface border border-surface-container"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-outline mb-0.5">
                    2. Total (Current Bill + Old Dues)
                  </label>
                  <div className="px-2.5 py-1.5 bg-surface-container rounded-lg text-sm font-mono font-bold text-secondary">
                    ₹{combinedTotal.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <div className="flex justify-between items-center mb-0.5">
                    <label className="text-[11px] font-bold text-emerald-800">
                      3. Amount Received (₹)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setAmountReceived(combinedTotal);
                        setManualDuesOverride(false);
                      }}
                      className="text-[10px] font-bold text-secondary hover:underline"
                    >
                      Full Paid (₹{combinedTotal.toLocaleString('en-IN')})
                    </button>
                  </div>
                  <input
                    type="number"
                    step="any"
                    value={amountReceived === 0 ? '' : amountReceived}
                    onChange={(e) =>
                      setAmountReceived(e.target.value === '' ? 0 : Number(e.target.value))
                    }
                    placeholder="0"
                    className="w-full px-2.5 py-2 bg-surface-container-lowest rounded-lg text-base font-mono font-bold text-emerald-800 border border-outline-variant focus:border-secondary focus:outline-none"
                  />
                  <span className="text-[10px] text-outline block mt-0.5">
                    LDT (Last Deposit Date): {effectiveLdt ? formatDateDDMMYYYY(effectiveLdt) : '-'}
                  </span>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-0.5">
                    <label className="text-[11px] font-bold text-error">
                      4. Final Dues (₹)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (!manualDuesOverride) setCustomFinalDues(autoFinalDues);
                        setManualDuesOverride(!manualDuesOverride);
                      }}
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        manualDuesOverride
                          ? 'bg-error-container/30 text-error'
                          : 'bg-surface-container text-outline'
                      }`}
                    >
                      {manualDuesOverride ? 'Manual Override ON' : 'Unlock Manual'}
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
                        ? 'bg-surface-container-lowest text-error border-error focus:outline-none'
                        : 'bg-surface-container text-error/90 border-transparent cursor-not-allowed'
                    }`}
                  />
                  {isManualDuesDivergent && (
                    <span className="text-[10px] text-amber-700 font-bold block mt-0.5">
                      ⚠️ Manual Final Dues differs from Total - Received (₹{autoFinalDues.toLocaleString('en-IN')})
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-outline mb-0.5">Remarks / Notes (Optional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Special instructions or hallmark note..."
                className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-xs text-on-surface"
              />
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Live 8-Column Computerized Receipt Preview */}
        <div className="xl:col-span-6 w-full print:w-full print:max-w-full">
          <div className="sticky top-20 print:static print:top-0">
            <div className="flex items-center justify-between mb-2 px-1 no-print">
              <span className="font-label-sm font-bold text-secondary uppercase tracking-wider flex items-center gap-1">
                <span className="material-symbols-outlined text-[16px]">visibility</span>
                लाइव कम्प्यूटराइज्ड रसीद प्रीव्यू
              </span>
              <span className="text-xs text-outline">Single-Page A4 Print / PDF Ready</span>
            </div>

            <JewelleryMemoVoucher
              id="jewelleryMemo"
              shop={shop}
              receipt={livePreviewReceipt}
              items={items}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
