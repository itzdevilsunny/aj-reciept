'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { exportElementToPdf } from '@/lib/pdf-export';
import {
  formatBillShareText,
  shareBillOnWhatsApp,
  shareBillViaEmail,
  getWhatsAppShareUrl,
  getEmailShareUrl,
  normalizeIndianPhone
} from '@/lib/share-bill';

interface MemoItem {
  id: string;
  name: string;
  purity: string;
  huid?: string;
  gross_weight: number;
  net_weight: number;
  metal_rate: number;
  metal_value: number;
  making_charge_type: 'per_gram' | 'flat';
  making_charge_rate: number;
  making_charge_total: number;
  total_price: number;
}

export default function CashMemoBuilderPage() {
  const [shop, setShop] = useState<any>(null);
  const [rates, setRates] = useState<any>(null);

  // Bill Header
  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState(() => new Date().toISOString().split('T')[0]);

  // Customer Details (Fast Manual Entry)
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');

  // Item Rows
  const [items, setItems] = useState<MemoItem[]>([
    {
      id: 'item_1',
      name: '22K Gold Chain (स्वर्ण चेन)',
      purity: '22K (916)',
      huid: '8K2M9P',
      gross_weight: 12.45,
      net_weight: 12.45,
      metal_rate: 6680,
      metal_value: 83166,
      making_charge_type: 'per_gram',
      making_charge_rate: 530,
      making_charge_total: 6599,
      total_price: 89765,
    },
  ]);

  // Old Gold Exchange
  const [hasExchange, setHasExchange] = useState(false);
  const [exchangeDesc, setExchangeDesc] = useState('Old Gold Coins (पुरानी गिन्नी)');
  const [exchangeWeight, setExchangeWeight] = useState(2.5);
  const [exchangePurity, setExchangePurity] = useState(88);
  const [exchangeRate, setExchangeRate] = useState(6000);

  // Financial adjustments & Payment
  const [discount, setDiscount] = useState(0);
  const [applyGst, setApplyGst] = useState(true);
  const [paidAmount, setPaidAmount] = useState<number>(50000);
  const [isDueLocked, setIsDueLocked] = useState(true);
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [notes, setNotes] = useState('');

  // Status
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<any>(null);

  // Load shop & bullion rates & auto sequential bill number
  useEffect(() => {
    fetch('/api/shop', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => setShop(data))
      .catch((err) => console.error(err));

    fetch('/api/rates', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        setRates(data);
      })
      .catch((err) => console.error(err));

    fetch('/api/receipts?limit=1')
      .then((res) => res.json())
      .then((receipts) => {
        const year = new Date().getFullYear();
        const nextNum = (receipts.length > 0 ? receipts.length + 1 : 1).toString().padStart(3, '0');
        setBillNumber(`AJ-${year}-${nextNum}`);
      })
      .catch(() => {
        setBillNumber(`AJ-${new Date().getFullYear()}-001`);
      });
  }, []);

  // Update item calculations
  const updateItem = (index: number, field: keyof MemoItem, value: any) => {
    const updated = [...items];
    const item = { ...updated[index], [field]: value };

    const gross = Number(item.gross_weight || 0);
    const net = Number(item.net_weight || gross);
    const rate = Number(item.metal_rate || 0);
    const makingRate = Number(item.making_charge_rate || 0);

    const metalVal = Math.round(net * rate);
    const makingTotal = item.making_charge_type === 'flat' ? makingRate : Math.round(net * makingRate);

    item.metal_value = metalVal;
    item.making_charge_total = makingTotal;
    item.total_price = metalVal + makingTotal;

    updated[index] = item;
    setItems(updated);
  };

  const addItem = (type: 'gold' | 'silver' = 'gold') => {
    const defaultRate = type === 'silver' ? (rates?.silver_1g || 89) : (rates?.gold_22k_10g ? Math.round(rates.gold_22k_10g / 10) : 6680);
    const defaultMaking = type === 'silver' ? 150 : 500;
    const defaultWeight = type === 'silver' ? 50 : 8;

    const newItem: MemoItem = {
      id: `item_${Date.now()}`,
      name: type === 'silver' ? 'Silver Coin (चांदी का सिक्का)' : 'Gold Ornament (स्वर्ण आभूषण)',
      purity: type === 'silver' ? '999 Fine' : '22K (916)',
      huid: '',
      gross_weight: defaultWeight,
      net_weight: defaultWeight,
      metal_rate: defaultRate,
      metal_value: Math.round(defaultWeight * defaultRate),
      making_charge_type: type === 'silver' ? 'flat' : 'per_gram',
      making_charge_rate: defaultMaking,
      making_charge_total: type === 'silver' ? defaultMaking : Math.round(defaultWeight * defaultMaking),
      total_price: Math.round(defaultWeight * defaultRate) + (type === 'silver' ? defaultMaking : Math.round(defaultWeight * defaultMaking)),
    };
    setItems([...items, newItem]);
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) {
      alert('कम से कम एक आभूषण होना आवश्यक है (At least 1 item is required)');
      return;
    }
    setItems(items.filter((_, i) => i !== index));
  };

  // Clear Form for New Bill
  const handleClearForm = () => {
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setPaidAmount(0);
    setDiscount(0);
    setHasExchange(false);
    setNotes('');
    setSaveSuccess(null);
    setItems([
      {
        id: `item_${Date.now()}`,
        name: '22K Gold Ornament (स्वर्ण आभूषण)',
        purity: '22K (916)',
        huid: '',
        gross_weight: 10,
        net_weight: 10,
        metal_rate: rates?.gold_22k_10g ? Math.round(rates.gold_22k_10g / 10) : 6680,
        metal_value: (rates?.gold_22k_10g ? Math.round(rates.gold_22k_10g / 10) : 6680) * 10,
        making_charge_type: 'per_gram',
        making_charge_rate: 550,
        making_charge_total: 5500,
        total_price: 72300,
      },
    ]);
    const year = new Date().getFullYear();
    setBillNumber(`AJ-${year}-${Math.floor(100 + Math.random() * 900)}`);
  };

  // Calculations
  const totalMetalValue = items.reduce((sum, it) => sum + Math.round(it.net_weight * it.metal_rate), 0);
  const totalMakingCharges = items.reduce((sum, it) => sum + it.making_charge_total, 0);

  const exchangeCredit = hasExchange
    ? Math.round(Number(exchangeWeight || 0) * (Number(exchangePurity || 0) / 100) * Number(exchangeRate || 0))
    : 0;

  const subtotal = Math.max(0, totalMetalValue + totalMakingCharges - exchangeCredit - Number(discount || 0));
  const gstAmount = applyGst ? Math.round(subtotal * 0.03) : 0;
  const grandTotal = subtotal + gstAmount;

  const numPaid = Math.max(0, Number(paidAmount || 0));
  const dueBalance = Math.max(0, grandTotal - numPaid);
  const changeAmount = numPaid > grandTotal ? numPaid - grandTotal : 0;

  // Save to Database Helper
  const saveBillToDatabase = async () => {
    if (!customerName.trim()) {
      alert('कृपया ग्राहक का नाम लिखें (Please enter Customer Name)');
      return null;
    }

    const payload = {
      customer_name: customerName.trim(),
      customer_phone: customerPhone.trim() || '9999999999',
      customer_address: customerAddress.trim() || 'नौबतपुर',
      items: items.map((it) => ({
        ...it,
        metal_value: Math.round(it.net_weight * it.metal_rate),
      })),
      exchange: hasExchange
        ? {
            description: exchangeDesc,
            gross_weight: Number(exchangeWeight),
            melting_purity_percent: Number(exchangePurity),
            rate_per_gram: Number(exchangeRate),
            credit_amount: exchangeCredit,
          }
        : null,
      discount: Number(discount || 0),
      paid_amount: Math.min(grandTotal, numPaid),
      payment_mode: paymentMode,
      notes: notes || undefined,
    };

    const res = await fetch('/api/receipts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to save bill');
    }

    const saved = await res.json();
    setLastSaved(saved);
    setSaveSuccess(`रसीद #${saved.receipt_number} सुरक्षित सहेजी गई!`);
    return saved;
  };

  // Action: Export PDF
  const handleExportPdf = async () => {
    setSaving(true);
    try {
      const saved = await saveBillToDatabase();
      if (!saved) return;
      const filename = `${billNumber || saved.receipt_number}_${customerName || 'Customer'}`;
      await exportElementToPdf('jewelleryMemo', filename);
    } catch (err: any) {
      alert(err.message || 'PDF बनाने में त्रुटि हुई');
    } finally {
      setSaving(false);
    }
  };

  // Action: Print Bill
  const handlePrint = async () => {
    setSaving(true);
    try {
      await saveBillToDatabase();
      window.print();
    } catch (err: any) {
      alert(err.message || 'प्रिंट करने में त्रुटि हुई');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col w-full pb-20">
      {/* Top Banner & Fast Actions */}
      <div className="py-space-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-surface-container-low mb-space-md no-print">
        <div>
          <h1 className="font-headline-md text-headline-md font-bold text-on-surface">
            नया बिल • Cash Memo Builder
          </h1>
          <p className="font-label-sm text-label-sm text-on-surface-variant">
            Type details, inspect live memo preview, and print or export PDF in one click.
          </p>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <button
            type="button"
            onClick={handleClearForm}
            className="px-3 py-1.5 rounded-lg bg-surface-container text-on-surface hover:bg-surface-container-high font-label-sm font-semibold flex items-center gap-1 transition-all"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            <span>नया बिल (Clear)</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                let currentSaved = lastSaved;
                if (!currentSaved) {
                  currentSaved = await saveBillToDatabase();
                }
                if (currentSaved) {
                  await shareBillOnWhatsApp({
                    receipt: currentSaved,
                    items,
                    shop,
                    elementId: 'jewelleryMemo',
                    overridePhone: customerPhone,
                    onToast: (msg) => alert(msg),
                  });
                }
              } catch (err: any) {
                alert(err.message || 'त्रुटि हुई');
              } finally {
                setSaving(false);
              }
            }}
            className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-[#166534]/15 hover:text-[#166534] text-on-surface font-label-sm font-semibold flex items-center gap-1.5 transition-all border border-outline-variant/40"
          >
            <svg className="w-4 h-4 fill-[#166534] shrink-0" viewBox="0 0 24 24">
              <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
            </svg>
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleExportPdf}
            className="px-3 py-1.5 rounded-lg bg-secondary text-on-secondary hover:bg-secondary/90 font-label-sm font-semibold flex items-center gap-1 transition-all shadow-sm"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>{saving ? 'सहेज रहे हैं...' : 'PDF डाउनलोड'}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handlePrint}
            className="px-3 py-1.5 rounded-lg bg-primary text-on-primary hover:bg-primary/90 font-label-sm font-semibold flex items-center gap-1 transition-all"
          >
            <span className="material-symbols-outlined text-[16px]">print</span>
            <span>प्रिंट (Print)</span>
          </button>
        </div>
      </div>

      {saveSuccess && (
        <div className="mb-space-md p-3 rounded-xl bg-tertiary-fixed text-on-tertiary-fixed font-label-md flex flex-wrap items-center justify-between gap-2 no-print shadow-sm">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">check_circle</span>
            <span>{saveSuccess}</span>
          </div>
          <div className="flex items-center gap-2">
            {lastSaved && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    await shareBillOnWhatsApp({
                      receipt: lastSaved,
                      items,
                      shop,
                      elementId: 'jewelleryMemo',
                      overridePhone: customerPhone,
                      onToast: (msg) => alert(msg),
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-surface-container-lowest text-on-surface hover:bg-surface-container-lowest/80 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
                >
                  <svg className="w-3.5 h-3.5 fill-[#166534] shrink-0" viewBox="0 0 24 24">
                    <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
                  </svg>
                  <span>WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await shareBillViaEmail({
                      receipt: lastSaved,
                      items,
                      shop,
                      elementId: 'jewelleryMemo',
                      onToast: (msg) => alert(msg),
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-surface-container-lowest text-on-surface hover:bg-surface-container-lowest/80 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
                >
                  <svg className="w-3.5 h-3.5 fill-current text-secondary shrink-0" viewBox="0 0 24 24">
                    <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/>
                  </svg>
                  <span>Email</span>
                </button>
              </>
            )}
            <Link href="/receipts" className="underline font-bold text-xs ml-1">
              रसीद सूची देखें &gt;
            </Link>
          </div>
        </div>
      )}

      {/* Main 2-Column Responsive Layout: Builder on Left, Live Preview on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
        {/* LEFT COLUMN: Fast Memo Builder Form */}
        <div className="lg:col-span-6 space-y-space-md no-print">
          {/* 1. Header & Customer Card */}
          <div className="rounded-xl bg-surface-container-lowest p-space-md shadow-sm border border-surface-container-low space-y-3">
            <div className="flex items-center justify-between border-b border-surface-container-low pb-2">
              <span className="font-title-sm font-semibold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-secondary">person</span>
                ग्राहक विवरण (Customer Info)
              </span>
              <span className="font-mono text-xs font-bold text-secondary bg-surface-container px-2 py-0.5 rounded">
                {billNumber}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-label-sm text-outline mb-1">ग्राहक का नाम (Customer Name) *</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="उदा. रामेश्वर प्रसाद / Rameshwar Prasad"
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface font-medium border border-transparent focus:border-secondary focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-outline mb-1">मोबाइल नंबर (Phone)</label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="उदा. 9835214789"
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface border border-transparent focus:border-secondary focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-label-sm text-outline mb-1">पता / गाँव (Village/Address)</label>
                <input
                  type="text"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="उदा. नौबतपुर बाज़ार / Naubatpur"
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface border border-transparent focus:border-secondary focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-label-sm text-outline mb-1">रसीद दिनांक (Date)</label>
                <input
                  type="date"
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface border border-transparent focus:border-secondary focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* 2. Item Rows */}
          <div className="rounded-xl bg-surface-container-lowest p-space-md shadow-sm border border-surface-container-low space-y-3">
            <div className="flex items-center justify-between border-b border-surface-container-low pb-2">
              <span className="font-title-sm font-semibold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-secondary">diamond</span>
                आभूषण सूची (Ornament Items)
              </span>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => addItem('gold')}
                  className="px-2.5 py-1 rounded-md bg-secondary-container/40 text-on-secondary-fixed-variant font-label-sm font-semibold hover:bg-secondary-container/60 transition-all text-xs flex items-center gap-0.5"
                >
                  <span className="material-symbols-outlined text-[14px]">add</span> सोना
                </button>
                <button
                  type="button"
                  onClick={() => addItem('silver')}
                  className="px-2.5 py-1 rounded-md bg-surface-container text-on-surface font-label-sm font-semibold hover:bg-surface-container-high transition-all text-xs flex items-center gap-0.5"
                >
                  <span className="material-symbols-outlined text-[14px]">add</span> चांदी
                </button>
              </div>
            </div>

            {/* List of item rows */}
            <div className="space-y-3">
              {items.map((item, idx) => (
                <div key={item.id} className="p-3 rounded-lg bg-surface-container-low border border-surface-container space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label-sm font-bold text-secondary text-xs">आभूषण #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      className="text-error hover:bg-error-container/20 p-1 rounded transition-colors text-xs flex items-center"
                      title="हटाएं"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-7">
                      <label className="block text-[11px] text-outline mb-0.5">विवरण (Description)</label>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => updateItem(idx, 'name', e.target.value)}
                        className="w-full px-2 py-1.5 bg-surface-container-lowest rounded text-sm text-on-surface"
                      />
                    </div>
                    <div className="col-span-5">
                      <label className="block text-[11px] text-outline mb-0.5">शुद्धता (Purity)</label>
                      <select
                        value={item.purity}
                        onChange={(e) => updateItem(idx, 'purity', e.target.value)}
                        className="w-full px-2 py-1.5 bg-surface-container-lowest rounded text-sm text-on-surface"
                      >
                        <option value="22K (916)">22K (916)</option>
                        <option value="24K (999)">24K (999)</option>
                        <option value="18K (750)">18K (750)</option>
                        <option value="999 Fine">999 Fine</option>
                        <option value="925 Silver">925 Silver</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[11px] text-outline mb-0.5">वज़न (g)</label>
                      <input
                        type="number"
                        step="0.001"
                        value={item.gross_weight || ''}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          updateItem(idx, 'gross_weight', val);
                          updateItem(idx, 'net_weight', val);
                        }}
                        className="w-full px-2 py-1.5 bg-surface-container-lowest rounded text-sm font-numeric-table font-semibold text-on-surface"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-outline mb-0.5">भाव (₹/g)</label>
                      <input
                        type="number"
                        value={item.metal_rate || ''}
                        onChange={(e) => updateItem(idx, 'metal_rate', Number(e.target.value))}
                        className="w-full px-2 py-1.5 bg-surface-container-lowest rounded text-sm font-numeric-table font-semibold text-on-surface"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-[11px] text-outline">मज़दूरी</label>
                        <button
                          type="button"
                          onClick={() => updateItem(idx, 'making_charge_type', item.making_charge_type === 'flat' ? 'per_gram' : 'flat')}
                          className="text-[10px] text-secondary font-bold hover:underline"
                          title="मज़दूरी का प्रकार बदलें (प्रति ग्राम या एकमुश्त)"
                        >
                          {item.making_charge_type === 'flat' ? 'एकमुश्त' : '₹/g'}
                        </button>
                      </div>
                      <input
                        type="number"
                        value={item.making_charge_rate || ''}
                        onChange={(e) => updateItem(idx, 'making_charge_rate', Number(e.target.value))}
                        placeholder={item.making_charge_type === 'flat' ? 'कुल ₹' : '₹/g'}
                        className="w-full px-2 py-1.5 bg-surface-container-lowest rounded text-sm font-numeric-table text-on-surface"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-outline mb-0.5">कुल (₹)</label>
                      <div className="px-2 py-1.5 bg-surface-container rounded text-sm font-numeric-table font-bold text-on-surface text-right">
                        ₹{item.total_price.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3. Old Gold Exchange & Adjustments */}
          <div className="rounded-xl bg-surface-container-lowest p-space-md shadow-sm border border-surface-container-low space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-title-sm font-semibold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-secondary">currency_exchange</span>
                पुराना सोना वापसी (Old Gold Return)
              </span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasExchange}
                  onChange={(e) => setHasExchange(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-surface-container-high peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-secondary"></div>
              </label>
            </div>

            {hasExchange && (
              <div className="p-3 bg-error-container/10 border border-error-container/30 rounded-lg space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-outline mb-0.5">वज़न (g)</label>
                    <input
                      type="number"
                      step="0.001"
                      value={exchangeWeight || ''}
                      onChange={(e) => setExchangeWeight(Number(e.target.value))}
                      className="w-full px-2 py-1 bg-surface-container-lowest rounded text-sm text-on-surface"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-outline mb-0.5">शुद्धता (%)</label>
                    <input
                      type="number"
                      value={exchangePurity || ''}
                      onChange={(e) => setExchangePurity(Number(e.target.value))}
                      className="w-full px-2 py-1 bg-surface-container-lowest rounded text-sm text-on-surface"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-outline mb-0.5">भाव (₹/g)</label>
                    <input
                      type="number"
                      value={exchangeRate || ''}
                      onChange={(e) => setExchangeRate(Number(e.target.value))}
                      className="w-full px-2 py-1 bg-surface-container-lowest rounded text-sm text-on-surface"
                    />
                  </div>
                </div>
                <div className="flex justify-between items-center text-error font-semibold text-xs pt-1">
                  <span>कटौती राशि (Credit):</span>
                  <span className="font-numeric-table font-bold text-sm">-₹{exchangeCredit.toLocaleString('en-IN')}</span>
                </div>
              </div>
            )}
          </div>

          {/* 4. Totals, GST, Paid & Balance */}
          <div className="rounded-xl bg-surface-container-lowest p-space-md shadow-sm border border-surface-container-low space-y-3">
            <div className="flex items-center justify-between border-b border-surface-container-low pb-2">
              <span className="font-title-sm font-semibold text-on-surface">भुगतान व बिल योग (Total & Paid)</span>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-outline">GST 3%:</span>
                <button
                  type="button"
                  onClick={() => setApplyGst(!applyGst)}
                  className={`px-2 py-0.5 rounded font-bold text-xs transition-all ${
                    applyGst ? 'bg-secondary text-on-secondary' : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  {applyGst ? 'लागू (+3%)' : 'शामिल (0%)'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs text-outline mb-1">विशेष छूट (Discount ₹)</label>
                <input
                  type="number"
                  value={discount || ''}
                  onChange={(e) => setDiscount(Number(e.target.value))}
                  placeholder="0"
                  className="w-full px-3 py-1.5 bg-surface-container-low rounded-lg text-sm text-on-surface"
                />
              </div>

              <div>
                <label className="block text-xs text-outline mb-1">भुगतान माध्यम (Mode)</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full px-3 py-1.5 bg-surface-container-low rounded-lg text-sm text-on-surface"
                >
                  <option value="Cash">रोकड़ (Cash)</option>
                  <option value="UPI">UPI / QR कोड</option>
                  <option value="Card">कार्ड (Card)</option>
                  <option value="Bank">बैंक RTGS/NEFT</option>
                </select>
              </div>
            </div>

            {/* 2-Way Synchronized Payment Inputs: Paid Amount & Due Amount */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {/* Option A: Fill Paid Amount */}
              <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container">
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-bold text-on-surface flex items-center gap-1">
                    <span className="material-symbols-outlined text-[16px] text-secondary">payments</span>
                    <span>प्राप्त राशि (Paid Amount) ₹</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setPaidAmount(grandTotal)}
                    className="text-[11px] text-secondary font-bold hover:underline"
                  >
                    पूरा भुगतान
                  </button>
                </div>
                <input
                  type="number"
                  value={paidAmount === 0 ? '0' : paidAmount || ''}
                  onChange={(e) => {
                    const val = e.target.value === '' ? 0 : Number(e.target.value);
                    setPaidAmount(val);
                  }}
                  placeholder="0"
                  className="w-full px-3 py-2 bg-surface-container-lowest rounded-lg font-numeric-table text-lg font-bold text-on-surface border border-outline-variant focus:outline-none focus:border-secondary"
                />
                <div className="flex justify-between items-center mt-1 text-[11px] text-outline">
                  <span>नकद/UPI प्राप्त राशि</span>
                  {numPaid > 0 && numPaid >= grandTotal && (
                    <span className="text-on-tertiary-container font-semibold">✓ पूर्ण भुगतान</span>
                  )}
                </div>
              </div>

              {/* Option B: Fill Due Amount (बकाया उधार) with Unlock Toggle */}
              <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container">
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-bold text-error flex items-center gap-1">
                    <span className="material-symbols-outlined text-[16px]">pending_actions</span>
                    <span>बकाया उधार (Due Amount) ₹</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsDueLocked(!isDueLocked)}
                      className={`text-[10px] font-bold flex items-center gap-0.5 px-1.5 py-0.5 rounded transition-all ${
                        isDueLocked
                          ? 'text-outline bg-surface-container hover:text-on-surface'
                          : 'text-error bg-error-container/30'
                      }`}
                      title={isDueLocked ? 'बकाया राशि मैन्युअल बदलने के लिए अनलॉक करें' : 'ऑटो-कैलकुलेशन लॉक करें'}
                    >
                      <span className="material-symbols-outlined text-[12px]">
                        {isDueLocked ? 'lock' : 'lock_open'}
                      </span>
                      <span>{isDueLocked ? 'अनलॉक' : 'लॉक'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaidAmount(0)}
                      className="text-[11px] text-error font-bold hover:underline"
                    >
                      पूरा उधार
                    </button>
                  </div>
                </div>
                <input
                  type="number"
                  readOnly={isDueLocked}
                  value={dueBalance === 0 ? '0' : dueBalance || ''}
                  onChange={(e) => {
                    if (isDueLocked) return;
                    const inputDue = e.target.value === '' ? 0 : Number(e.target.value);
                    const calcPaid = Math.max(0, grandTotal - inputDue);
                    setPaidAmount(calcPaid);
                  }}
                  placeholder="0"
                  className={`w-full px-3 py-2 rounded-lg font-numeric-table text-lg font-bold border transition-all ${
                    isDueLocked
                      ? 'bg-surface-container text-error/80 border-transparent cursor-not-allowed'
                      : 'bg-surface-container-lowest text-error border-error/50 focus:outline-none focus:border-error ring-1 ring-error/20'
                  }`}
                />
                <div className="flex justify-between items-center mt-1 text-[11px] text-outline">
                  <span>{isDueLocked ? 'ऑटो-कैलकुलेटेड (Auto-locked)' : 'मैन्युअल एडिट सक्रिय (Manual override)'}</span>
                  {dueBalance > 0 && (
                    <span className="text-error font-semibold">उधार दर्ज होगा</span>
                  )}
                </div>
              </div>
            </div>

            {/* Grand Total & Dues Summary Block */}
            <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container space-y-1.5">
              <div className="flex justify-between items-center text-sm">
                <span className="text-on-surface-variant">कुल धातु मूल्य:</span>
                <span className="font-numeric-table font-semibold">₹{totalMetalValue.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-on-surface-variant">कुल मज़दूरी:</span>
                <span className="font-numeric-table font-semibold">₹{totalMakingCharges.toLocaleString('en-IN')}</span>
              </div>
              {applyGst && (
                <div className="flex justify-between items-center text-sm">
                  <span className="text-on-surface-variant">GST @ 3%:</span>
                  <span className="font-numeric-table font-semibold">₹{gstAmount.toLocaleString('en-IN')}</span>
                </div>
              )}
              <div className="pt-2 border-t border-surface-container-high flex justify-between items-baseline font-bold">
                <span className="text-base text-on-surface">कुल देय राशि (Grand Total):</span>
                <span className="text-xl text-secondary font-numeric-table">₹{grandTotal.toLocaleString('en-IN')}</span>
              </div>

              {dueBalance > 0 && (
                <div className="flex justify-between items-center text-error font-bold text-sm pt-1">
                  <span>बकाया उधार (Due Balance):</span>
                  <span className="font-numeric-table">₹{dueBalance.toLocaleString('en-IN')}</span>
                </div>
              )}

              {changeAmount > 0 && (
                <div className="flex justify-between items-center text-on-tertiary-container font-bold text-sm pt-1">
                  <span>वापसी (Change to Return):</span>
                  <span className="font-numeric-table">₹{changeAmount.toLocaleString('en-IN')}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Live Stationary Cash Memo Preview */}
        <div className="lg:col-span-6 w-full print:w-full print:max-w-full">
          <div className="sticky top-20 print:static print:top-0">
            <div className="flex items-center justify-between mb-2 px-1 no-print">
              <span className="font-label-sm font-bold text-secondary uppercase tracking-wider flex items-center gap-1">
                <span className="material-symbols-outlined text-[16px]">visibility</span>
                लाइव पर्चा प्रीव्यू (Live Memo Preview)
              </span>
              <span className="text-xs text-outline">A4 / A5 Print Ready</span>
            </div>

            {/* The Pixel-Accurate Jewellery Stationary Voucher */}
            <div
              id="jewelleryMemo"
              className="bg-surface-container-lowest rounded-xl shadow-lg border border-surface-container-low overflow-hidden text-on-surface"
            >
              {/* Top Architectural Decorative Bar */}
              <div className="h-2 w-full bg-gradient-to-r from-secondary/80 via-secondary-container to-secondary"></div>

              {/* Atelier Masthead Header */}
              <div className="p-4 bg-surface-container-low text-center flex flex-col items-center border-b border-surface-container">
                <div className="w-10 h-10 rounded-full bg-secondary text-on-secondary flex items-center justify-center font-bold text-base mb-1 shadow-sm">
                  AJ
                </div>
                <h2 className="font-headline-lg-mobile text-headline-lg-mobile font-bold text-primary tracking-tight">
                  {shop?.hindi_name || 'अनन्या ज्वेलर्स'}
                </h2>
                <p className="font-label-md text-label-md font-bold tracking-widest text-secondary uppercase">
                  {shop?.name || 'ANANYA JEWELLERS'}
                </p>
                <p className="text-xs text-on-surface-variant italic mt-0.5">
                  Exclusive Gold, Silver & Diamond Jewellery
                </p>

                <div className="mt-1.5 text-center text-on-surface-variant text-[11px] space-y-0.5">
                  <p className="font-semibold text-on-surface">Prop: {shop?.proprietor || 'Arun Kumar (अरुण कुमार)'}</p>
                  <p>{shop?.address || 'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109'}</p>
                  <p className="flex items-center justify-center gap-1">
                    <span className="material-symbols-outlined text-[11px] text-secondary">call</span>
                    <span className="font-medium">{shop?.phone || '+91 7488545091'}</span>
                    <span className="mx-1">•</span>
                    <span>GSTIN: <span className="font-mono text-on-surface font-semibold">{shop?.gstin || '10AABCA1234F1Z8'}</span></span>
                  </p>
                </div>

                {/* BIS Hallmark Accreditation - Fixed Spacing & No Clipped Letters */}
                <div className="mt-2 inline-block px-3.5 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed shadow-sm">
                  <div className="flex items-center justify-center space-x-1.5 whitespace-nowrap">
                    <span className="text-secondary font-bold text-xs">★</span>
                    <span className="text-[10px] font-bold tracking-normal uppercase whitespace-nowrap">
                      GOVT BIS HALLMARK &amp; HUID ACCREDITED RETAILER
                    </span>
                  </div>
                </div>
              </div>

              {/* Bill Meta Ledger Bar */}
              <div className="px-4 py-2.5 bg-surface-container grid grid-cols-2 gap-y-1.5 gap-x-4 border-b border-surface-container-high text-xs">
                <div>
                  <span className="block text-outline text-[11px]">मेमो संख्या / Cash Memo:</span>
                  <span className="font-numeric-table font-bold text-on-surface text-sm">{billNumber}</span>
                </div>
                <div className="text-right">
                  <span className="block text-outline text-[11px]">दिनांक / Date:</span>
                  <span className="font-numeric-table font-medium text-on-surface">{billDate}</span>
                </div>
                <div>
                  <span className="block text-outline text-[11px]">ग्राहक / Customer:</span>
                  <span className="font-title-sm font-semibold text-on-surface">
                    {customerName.trim() || 'नकद ग्राहक (Cash Counter)'}
                  </span>
                </div>
                <div className="text-right">
                  <span className="block text-outline text-[11px]">संपर्क व पता:</span>
                  <span className="font-numeric-table font-medium text-on-surface">
                    {customerPhone || '+91 -'}
                  </span>
                  <span className="block text-outline truncate text-[10px]">
                    {customerAddress || 'नौबतपुर'}
                  </span>
                </div>
              </div>

              {/* Itemized Table */}
              <div className="p-3 bg-surface-container-lowest">
                <div className="flex items-center justify-between text-on-surface-variant text-[11px] font-semibold border-b border-surface-container pb-1.5 mb-1 px-1">
                  <span className="w-1/2">विवरण (Description & Purity)</span>
                  <span className="w-1/4 text-right">वज़न / दर</span>
                  <span className="w-1/4 text-right">दाम (₹)</span>
                </div>

                <div className="divide-y divide-surface-container-low text-xs">
                  {items.map((it, i) => (
                    <div key={i} className="py-2 px-1 flex items-start justify-between">
                      <div className="w-1/2">
                        <div className="font-semibold text-on-surface flex items-center gap-1">
                          <span>{it.name}</span>
                          <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-secondary-container text-on-secondary-container">
                            {it.purity}
                          </span>
                        </div>
                        {it.huid && (
                          <span className="text-[10px] text-outline block">
                            HUID: <span className="font-mono text-on-surface font-semibold">{it.huid}</span>
                          </span>
                        )}
                        {it.making_charge_total > 0 && (
                          <span className="text-[10px] text-outline block">
                            मज़दूरी: ₹{it.making_charge_total.toLocaleString('en-IN')}
                            {it.making_charge_type === 'per_gram' ? ` (₹${it.making_charge_rate}/g)` : ' (एकमुश्त)'}
                          </span>
                        )}
                      </div>
                      <div className="w-1/4 text-right">
                        <span className="font-numeric-table block text-on-surface">{it.net_weight} g</span>
                        <span className="font-numeric-table text-[11px] text-outline">@ ₹{it.metal_rate}/g</span>
                      </div>
                      <div className="w-1/4 text-right font-numeric-table font-semibold text-on-surface text-sm">
                        ₹{it.total_price.toLocaleString('en-IN')}
                      </div>
                    </div>
                  ))}
                </div>

                {hasExchange && exchangeCredit > 0 && (
                  <div className="mt-1 pt-1 border-t border-surface-container text-xs flex justify-between items-center text-error px-1">
                    <div>
                      <span className="font-semibold block">{exchangeDesc}</span>
                      <span className="text-[10px]">{exchangeWeight}g • {exchangePurity}% @ ₹{exchangeRate}/g</span>
                    </div>
                    <span className="font-numeric-table font-bold">-₹{exchangeCredit.toLocaleString('en-IN')}</span>
                  </div>
                )}
              </div>

              {/* Financial Totals - Clean Table Row Alignment */}
              <div className="p-3 bg-surface-container-low border-t border-surface-container text-xs">
                <table className="w-full border-collapse">
                  <tbody>
                    <tr>
                      <td className="py-0.5 text-on-surface-variant text-left whitespace-nowrap pr-2">
                        कुल धातु मूल्य:
                      </td>
                      <td className="py-0.5 font-numeric-table font-semibold text-right text-on-surface whitespace-nowrap">
                        ₹{totalMetalValue.toLocaleString('en-IN')}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-0.5 text-on-surface-variant text-left whitespace-nowrap pr-2">
                        कुल मज़दूरी:
                      </td>
                      <td className="py-0.5 font-numeric-table font-semibold text-right text-on-surface whitespace-nowrap">
                        ₹{totalMakingCharges.toLocaleString('en-IN')}
                      </td>
                    </tr>
                    {hasExchange && exchangeCredit > 0 && (
                      <tr className="text-error">
                        <td className="py-0.5 text-left whitespace-nowrap pr-2">
                          पुराना सोना कटौती:
                        </td>
                        <td className="py-0.5 font-numeric-table font-semibold text-right whitespace-nowrap">
                          -₹{exchangeCredit.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    )}
                    {Number(discount || 0) > 0 && (
                      <tr className="text-outline">
                        <td className="py-0.5 text-left whitespace-nowrap pr-2">
                          विशेष छूट:
                        </td>
                        <td className="py-0.5 font-numeric-table font-semibold text-right whitespace-nowrap">
                          -₹{Number(discount).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    )}
                    {applyGst && (
                      <tr>
                        <td className="py-0.5 text-on-surface-variant text-left whitespace-nowrap pr-2">
                          GST @ 3%:
                        </td>
                        <td className="py-0.5 font-numeric-table font-semibold text-right text-on-surface whitespace-nowrap">
                          ₹{gstAmount.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    )}
                    <tr className="border-t border-surface-container-high font-bold text-sm">
                      <td className="pt-1.5 pb-0.5 text-left text-on-surface whitespace-nowrap pr-2">
                        कुल योग (Grand Total):
                      </td>
                      <td className="pt-1.5 pb-0.5 font-numeric-table text-right text-secondary text-base whitespace-nowrap">
                        ₹{grandTotal.toLocaleString('en-IN')}
                      </td>
                    </tr>
                    <tr className="font-semibold text-on-tertiary-container">
                      <td className="py-0.5 text-left whitespace-nowrap pr-2">
                        प्राप्त राशि ({paymentMode}):
                      </td>
                      <td className="py-0.5 font-numeric-table text-right whitespace-nowrap">
                        ₹{numPaid.toLocaleString('en-IN')}
                      </td>
                    </tr>
                    {dueBalance > 0 && (
                      <tr className="font-bold text-sm text-error">
                        <td className="pt-1 pb-0.5 text-left whitespace-nowrap pr-2">
                          बकाया उधार (Balance Due):
                        </td>
                        <td className="pt-1 pb-0.5 font-numeric-table text-right text-base whitespace-nowrap">
                          ₹{dueBalance.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Terms & Signatures */}
              <div className="p-3 bg-surface-container-lowest border-t border-surface-container text-[10px] text-outline">
                <p>1. हॉलमार्क आभूषणों की शुद्धता भारत सरकार के बीआईएस (BIS) मानकों के अनुसार प्रमाणित है।</p>
                <p>2. यह कंप्यूटर जनित अधिकृत टैक्स चालान/पर्चा है।</p>

                <div className="flex justify-between items-end mt-6 pt-2">
                  <div className="text-center">
                    <div className="w-24 border-b border-outline mb-0.5"></div>
                    <span>ग्राहक हस्ताक्षर</span>
                  </div>
                  <div className="text-center">
                    <div className="w-24 border-b border-outline mb-0.5"></div>
                    <span className="font-semibold text-on-surface">अनन्या ज्वेलर्स (अधिकृत)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
