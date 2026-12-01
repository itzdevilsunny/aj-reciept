'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { BullionRates, Customer, ReceiptItemInput, ReceiptExchangeInput } from '@/lib/types';

export default function PosBillingPage() {
  const router = useRouter();

  // Bullion rates
  const [rates, setRates] = useState<BullionRates | null>(null);

  // Customer state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showNewCustModal, setShowNewCustModal] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustHindiName, setNewCustHindiName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustVillage, setNewCustVillage] = useState('Naubatpur');

  // Items state
  const [items, setItems] = useState<ReceiptItemInput[]>([]);
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null);

  const [itemForm, setItemForm] = useState<ReceiptItemInput>({
    item_type: 'gold',
    name: '22K Gold Chain',
    hindi_name: 'स्वर्ण जंजीर',
    purity: '22K (916)',
    huid: '',
    tag_number: '',
    gross_weight: 10,
    net_weight: 10,
    metal_rate: 6680,
    metal_value: 66800,
    making_charge_type: 'per_gram',
    making_charge_rate: 550,
    making_charge_total: 5500,
    total_price: 72300,
  });

  // Old gold exchange state
  const [hasExchange, setHasExchange] = useState(false);
  const [exchange, setExchange] = useState<ReceiptExchangeInput>({
    description: 'Old Gold Coins (पुरानी गिन्नी)',
    gross_weight: 0,
    melting_purity_percent: 88,
    rate_per_gram: 6000,
    credit_amount: 0,
  });

  // Settlement & Discount
  const [discount, setDiscount] = useState(0);
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [paidAmount, setPaidAmount] = useState<number>(0);
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [autoKhata, setAutoKhata] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Load bullion rates
  useEffect(() => {
    fetch('/api/rates')
      .then((res) => res.json())
      .then((data) => {
        setRates(data);
        if (data.gold_22k_10g) {
          setItemForm((prev) => ({
            ...prev,
            metal_rate: Math.round(data.gold_22k_10g / 10),
          }));
        }
      })
      .catch((err) => console.error('Failed to load rates:', err));
  }, []);

  // Search customers
  useEffect(() => {
    if (searchQuery.trim().length > 1) {
      fetch(`/api/customers?q=${encodeURIComponent(searchQuery)}`)
        .then((res) => res.json())
        .then((data) => setSearchResults(data))
        .catch((err) => console.error(err));
    } else {
      setSearchResults([]);
    }
  }, [searchQuery]);

  // Recalculate item form totals whenever weights or rates change
  useEffect(() => {
    const gross = Number(itemForm.gross_weight || 0);
    const net = Number(itemForm.net_weight || gross);
    const rate = Number(itemForm.metal_rate || 0);
    const metalVal = Math.round(net * rate);

    const mRate = Number(itemForm.making_charge_rate || 0);
    const mTotal = itemForm.making_charge_type === 'flat' ? mRate : Math.round(net * mRate);

    setItemForm((prev) => ({
      ...prev,
      metal_value: metalVal,
      making_charge_total: mTotal,
      total_price: metalVal + mTotal,
    }));
  }, [
    itemForm.gross_weight,
    itemForm.net_weight,
    itemForm.metal_rate,
    itemForm.making_charge_type,
    itemForm.making_charge_rate,
  ]);

  // Recalculate exchange credit
  useEffect(() => {
    if (hasExchange) {
      const wt = Number(exchange.gross_weight || 0);
      const purity = Number(exchange.melting_purity_percent || 0) / 100;
      const rate = Number(exchange.rate_per_gram || 0);
      const credit = Math.round(wt * purity * rate);
      setExchange((prev) => ({ ...prev, credit_amount: credit }));
    } else {
      setExchange((prev) => ({ ...prev, credit_amount: 0 }));
    }
  }, [hasExchange, exchange.gross_weight, exchange.melting_purity_percent, exchange.rate_per_gram]);

  // Compute Grand Totals
  const totalMetalValue = items.reduce((sum, it) => sum + Number(it.metal_value || 0), 0);
  const totalMakingCharges = items.reduce((sum, it) => sum + Number(it.making_charge_total || 0), 0);
  const exchangeDeduction = hasExchange ? Number(exchange.credit_amount || 0) : 0;
  const taxableAmount = Math.max(0, totalMetalValue + totalMakingCharges - exchangeDeduction - Number(discount || 0));
  const gstAmount = Math.round(taxableAmount * 0.03); // 3% GST
  const grandTotal = taxableAmount + gstAmount;
  const dueBalance = Math.max(0, grandTotal - Number(paidAmount || 0));

  // Quick select Walk-in customer
  const selectWalkIn = () => {
    setSelectedCustomer({
      id: 'walkin_customer',
      name: 'नकद ग्राहक (Walk-in)',
      phone: '9999999999',
      village_address: 'Naubatpur Counter',
      is_regular: false,
      total_purchases: 0,
      khata_balance: 0,
      created_at: new Date().toISOString(),
    });
    setSearchQuery('');
  };

  // Create new customer
  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName || !newCustPhone) return;

    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCustName,
          hindi_name: newCustHindiName,
          phone: newCustPhone,
          village_address: newCustVillage,
        }),
      });

      if (res.ok) {
        const created = await res.json();
        setSelectedCustomer(created);
        setShowNewCustModal(false);
        setNewCustName('');
        setNewCustPhone('');
      }
    } catch (err) {
      console.error('Failed to create customer:', err);
    }
  };

  // Add/Update item
  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    const gross = Number(itemForm.gross_weight);
    const net = Number(itemForm.net_weight || gross);
    const rate = Number(itemForm.metal_rate);

    if (isNaN(gross) || gross <= 0) {
      alert('सकल वज़न 0 से अधिक होना चाहिए (Gross weight must be > 0)');
      return;
    }
    if (isNaN(net) || net <= 0) {
      alert('शुद्ध वज़न 0 से अधिक होना चाहिए (Net weight must be > 0)');
      return;
    }
    if (net > gross) {
      alert('शुद्ध वज़न सकल वज़न से अधिक नहीं हो सकता (Net weight cannot exceed gross weight)');
      return;
    }
    if (isNaN(rate) || rate <= 0) {
      alert('धातु भाव 0 से अधिक होना चाहिए (Metal rate must be > 0)');
      return;
    }

    if (editingItemIndex !== null) {
      const updated = [...items];
      updated[editingItemIndex] = { ...itemForm, net_weight: net, gross_weight: gross };
      setItems(updated);
      setEditingItemIndex(null);
    } else {
      setItems([...items, { ...itemForm, net_weight: net, gross_weight: gross }]);
    }
    setShowItemModal(false);
  };

  const removeItem = (idx: number) => {
    setItems(items.filter((_, i) => i !== idx));
  };

  const openAddItem = (type: 'gold' | 'silver' | 'diamond' | 'gems') => {
    const rate22k = rates?.gold_22k_10g ? Math.round(rates.gold_22k_10g / 10) : 6680;
    const rateSilver = rates?.silver_1g || 88.5;

    let defaultName = 'Gold Ornament';
    let defaultHindi = 'स्वर्ण आभूषण';
    let defaultRate = rate22k;
    let defaultPurity = '22K (916)';
    let defaultWeight = 10;
    let defaultMaking = 550;

    if (type === 'silver') {
      defaultName = 'Silver Coin (चांदी का सिक्का)';
      defaultHindi = 'चांदी का सिक्का';
      defaultRate = rateSilver;
      defaultPurity = '999 Fine';
      defaultWeight = 50;
      defaultMaking = 150;
    } else if (type === 'diamond') {
      defaultName = '18K Diamond Solitaire Ring';
      defaultHindi = 'हीरा अंगूठी';
      defaultRate = rates?.gold_18k_10g ? Math.round(rates.gold_18k_10g / 10) : 5460;
      defaultPurity = '18K Diamond';
      defaultWeight = 4.5;
      defaultMaking = 2500;
    }

    setItemForm({
      item_type: type,
      name: defaultName,
      hindi_name: defaultHindi,
      purity: defaultPurity,
      huid: '',
      tag_number: '',
      gross_weight: defaultWeight,
      net_weight: defaultWeight,
      metal_rate: defaultRate,
      metal_value: Math.round(defaultWeight * defaultRate),
      making_charge_type: type === 'silver' ? 'flat' : 'per_gram',
      making_charge_rate: defaultMaking,
      making_charge_total: type === 'silver' ? defaultMaking : Math.round(defaultWeight * defaultMaking),
      total_price: Math.round(defaultWeight * defaultRate) + (type === 'silver' ? defaultMaking : Math.round(defaultWeight * defaultMaking)),
    });
    setEditingItemIndex(null);
    setShowItemModal(true);
  };

  // Submit Bill
  const handleIssueBill = async () => {
    if (!selectedCustomer) {
      alert('कृपया ग्राहक चुनें (Please select customer)');
      return;
    }
    if (items.length === 0) {
      alert('कम से कम एक आभूषण जोड़ें (Please add at least one ornament item)');
      return;
    }

    if (hasExchange) {
      const exGross = Number(exchange.gross_weight);
      const exRate = Number(exchange.rate_per_gram);
      const exPurity = Number(exchange.melting_purity_percent);
      if (isNaN(exGross) || exGross <= 0) {
        alert('पुराने सोने का वज़न 0 से अधिक होना चाहिए (Exchange weight must be > 0)');
        return;
      }
      if (isNaN(exPurity) || exPurity < 0 || exPurity > 100) {
        alert('गलाई शुद्धता 0% से 100% के बीच होनी चाहिए (Melting purity must be 0-100%)');
        return;
      }
      if (isNaN(exRate) || exRate <= 0) {
        alert('गलाई भाव 0 से अधिक होना चाहिए (Exchange rate must be > 0)');
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        customer_id: selectedCustomer.id === 'walkin_customer' ? null : selectedCustomer.id,
        customer_name: selectedCustomer.name,
        customer_phone: selectedCustomer.phone,
        customer_address: selectedCustomer.village_address,
        items,
        exchange: hasExchange ? exchange : null,
        discount,
        paid_amount: paidAmount,
        payment_mode: paymentMode,
        due_date: dueBalance > 0 ? dueDate : null,
        notes,
      };

      const res = await fetch('/api/receipts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const saved = await res.json();
        router.push(`/receipts/${saved.id}`);
      } else {
        const errJson = await res.json();
        alert(errJson.error || 'बिल बनाने में त्रुटि हुई');
      }
    } catch (err) {
      console.error('Issue bill error:', err);
      alert('सर्वर त्रुटि: बिल जारी नहीं हो सका');
    } finally {
      setSubmitting(false);
    }
  };

  const g24kRate = rates?.gold_24k_10g ? Math.round(rates.gold_24k_10g / 10) : 7290;
  const g22kRate = rates?.gold_22k_10g ? Math.round(rates.gold_22k_10g / 10) : 6680;

  return (
    <div className="flex flex-col w-full pb-28">
      {/* Dynamic Rate Ticker & Bill Header */}
      <section className="px-space-md pt-2 pb-space-sm bg-surface">
        <div className="flex items-center justify-between bg-surface-container-low px-space-md py-2 rounded-xl">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-secondary animate-pulse"></span>
            <span className="font-label-sm text-label-sm text-on-surface-variant">
              24K Live: <span className="font-numeric-table font-semibold text-on-surface">₹{g24kRate}/g</span>
            </span>
            <span className="text-outline-variant">•</span>
            <span className="font-label-sm text-label-sm text-on-surface-variant">
              22K: <span className="font-numeric-table font-semibold text-secondary">₹{g22kRate}/g</span>
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-on-surface-variant">
            <span className="material-symbols-outlined text-[15px] text-secondary">scale</span>
            <span className="font-label-sm text-label-sm font-medium text-tertiary-container bg-tertiary-fixed px-1.5 py-0.5 rounded">
              वज़न कांटा Ready
            </span>
          </div>
        </div>

        {/* Memo Header Banner */}
        <div className="mt-space-sm flex items-center justify-between bg-primary-container text-on-primary px-space-md py-space-sm rounded-xl shadow-sm">
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-secondary-container">receipt_long</span>
              <span className="font-headline-md text-headline-md text-on-primary">नया बिल • Memo</span>
            </div>
            <span className="font-label-sm text-label-sm text-on-primary-container tracking-wider uppercase">
              Tax Invoice / कच्चा पर्चा
            </span>
          </div>
          <div className="flex flex-col items-end">
            <span className="font-numeric-table text-label-md font-semibold text-secondary-container bg-surface-container-lowest/10 px-2 py-0.5 rounded">
              Counter POS
            </span>
            <span className="font-label-sm text-label-sm text-on-primary-container mt-0.5">
              {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
          </div>
        </div>
      </section>

      {/* 1. Customer Identification / Khata Linkage */}
      <section className="px-space-md pt-space-xs">
        <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-surface-container-low">
          <div className="flex items-center justify-between mb-space-sm">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-secondary">person_search</span>
              <h2 className="font-title-sm text-title-sm text-on-surface">ग्राहक विवरण (Customer)</h2>
            </div>
            <span className="font-label-sm text-label-sm text-on-surface-variant">POS ID: 08-PAT</span>
          </div>

          {/* Customer Search Bar */}
          <div className="relative flex items-center">
            <span className="material-symbols-outlined absolute left-3 text-[18px] text-outline">search</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, mobile or village..."
              className="w-full pl-9 pr-20 py-2.5 bg-surface-container-low rounded-lg font-body-md text-body-md text-on-surface focus:outline-none focus:ring-1 focus:ring-secondary border border-transparent focus:border-secondary"
            />
            {selectedCustomer && (
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="absolute right-1.5 px-2.5 py-1 bg-surface-container rounded font-label-sm text-label-sm text-on-surface font-semibold hover:bg-surface-container-high transition-colors"
              >
                बदलें
              </button>
            )}
          </div>

          {/* Search Results Dropdown */}
          {searchResults.length > 0 && !selectedCustomer && (
            <div className="mt-2 bg-surface-container-lowest border border-surface-container rounded-lg shadow-lg max-h-48 overflow-y-auto divide-y divide-surface-container-low z-20">
              {searchResults.map((cust) => (
                <div
                  key={cust.id}
                  onClick={() => {
                    setSelectedCustomer(cust);
                    setSearchResults([]);
                    setSearchQuery('');
                  }}
                  className="p-2.5 hover:bg-surface-container-low cursor-pointer flex justify-between items-center"
                >
                  <div>
                    <span className="font-title-sm font-semibold text-on-surface">{cust.name}</span>
                    <span className="text-on-surface-variant font-label-sm block">{cust.phone} • {cust.village_address}</span>
                  </div>
                  {Number(cust.khata_balance) > 0 && (
                    <span className="font-numeric-table text-error font-semibold text-xs">
                      बाक़ी: ₹{Number(cust.khata_balance).toLocaleString('en-IN')}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Quick Chips */}
          <div className="flex items-center gap-1.5 mt-space-sm overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={selectWalkIn}
              className={`flex-shrink-0 px-2.5 py-1 rounded-full font-label-sm text-label-sm font-medium transition-colors ${
                selectedCustomer?.id === 'walkin_customer'
                  ? 'bg-secondary text-on-secondary shadow-sm'
                  : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
              }`}
            >
              नकद ग्राहक (Walk-in)
            </button>
            <button
              type="button"
              onClick={() => setShowNewCustModal(true)}
              className="flex-shrink-0 px-2.5 py-1 rounded-full bg-surface-container-high text-on-surface font-label-sm text-label-sm font-semibold flex items-center gap-0.5 hover:bg-surface-container"
            >
              <span className="material-symbols-outlined text-[14px]">add</span> नया ग्राहक
            </button>
          </div>

          {/* Selected Customer Profile Card */}
          {selectedCustomer && (
            <div className="mt-space-sm p-space-sm bg-surface-container-low rounded-lg flex items-center justify-between">
              <div className="flex items-center gap-space-sm min-w-0">
                <div className="w-10 h-10 rounded-full bg-secondary-container/40 flex items-center justify-center text-secondary font-title-sm text-title-sm font-bold flex-shrink-0">
                  {selectedCustomer.name.substring(0, 2).toUpperCase()}
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-title-sm text-title-sm text-on-surface font-semibold truncate">
                      {selectedCustomer.name}
                    </span>
                    {selectedCustomer.is_regular && (
                      <span className="px-1.5 py-0.2 rounded bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-label-sm font-medium">
                        नियमित ग्राहक
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-on-surface-variant font-label-sm text-label-sm">
                    <span>{selectedCustomer.phone}</span>
                    <span>•</span>
                    <span className="truncate">{selectedCustomer.village_address}</span>
                  </div>
                </div>
              </div>
              <div className="text-right flex-shrink-0 pl-2">
                <span className="font-label-sm text-label-sm text-outline block">पिछला खाता</span>
                <span className="font-numeric-table font-semibold text-label-md text-on-surface">
                  ₹{Number(selectedCustomer.khata_balance || 0).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. Jewellery Item Entry Table / Cards */}
      <section className="px-space-md pt-space-md">
        <div className="flex items-center justify-between mb-space-xs">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[20px] text-secondary">diamond</span>
            <h2 className="font-title-sm text-title-sm text-on-surface">आभूषण सूची (Ornament Entries)</h2>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface font-label-sm text-label-sm font-semibold">
            {items.length} आभूषण (Items)
          </span>
        </div>

        {/* Item Cards List */}
        {items.length > 0 ? (
          <div className="space-y-space-sm mb-space-sm">
            {items.map((item, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-surface-container-lowest p-space-md shadow-sm border border-surface-container-low"
              >
                <div className="flex items-start justify-between">
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-title-sm text-title-sm font-semibold text-on-surface">
                        {item.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-secondary-container/40 text-on-secondary-fixed-variant">
                        {item.purity}
                      </span>
                    </div>
                    {item.huid && (
                      <span className="font-label-sm text-label-sm text-on-surface-variant mt-0.5">
                        HUID: <span className="font-mono text-on-surface">{item.huid}</span>
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="font-numeric-table font-bold text-headline-sm text-on-surface">
                      ₹{(item.total_price ?? item.amount ?? 0).toLocaleString('en-IN')}
                    </span>
                    <span className="font-label-sm text-outline block">कुल मूल्य</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-2 pt-2 border-t border-surface-container-low text-xs text-on-surface-variant">
                  <div>
                    <span className="block text-outline font-label-sm">शुद्ध वज़न:</span>
                    <span className="font-numeric-table font-medium text-on-surface">{item.net_weight} g</span>
                  </div>
                  <div>
                    <span className="block text-outline font-label-sm">भाव (Rate):</span>
                    <span className="font-numeric-table font-medium text-on-surface">₹{item.metal_rate}/g</span>
                  </div>
                  <div>
                    <span className="block text-outline font-label-sm">मज़दूरी:</span>
                    <span className="font-numeric-table font-medium text-on-surface">₹{item.making_charge_total}</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 mt-2 pt-2 border-t border-surface-container-low">
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    className="p-1 rounded text-error hover:bg-error-container/20 text-xs flex items-center gap-0.5"
                  >
                    <span className="material-symbols-outlined text-[16px]">delete</span> हटाएं
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-surface-container-lowest border border-dashed border-outline-variant text-center mb-space-sm">
            <span className="font-body-md text-on-surface-variant block">कोई आभूषण अभी नहीं जोड़ा गया है</span>
            <span className="font-label-sm text-outline block">नीचे से आभूषण प्रकार चुनकर जोड़ें</span>
          </div>
        )}

        {/* Add New Ornament Button Group */}
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => openAddItem('gold')}
            className="py-2.5 px-2 rounded-xl bg-surface-container-lowest border border-surface-container-high hover:border-secondary flex flex-col items-center justify-center transition-all shadow-sm"
          >
            <span className="material-symbols-outlined text-[20px] text-secondary">gold</span>
            <span className="font-label-sm font-semibold text-on-surface mt-1">+ सोना (Gold)</span>
          </button>
          <button
            type="button"
            onClick={() => openAddItem('silver')}
            className="py-2.5 px-2 rounded-xl bg-surface-container-lowest border border-surface-container-high hover:border-secondary flex flex-col items-center justify-center transition-all shadow-sm"
          >
            <span className="material-symbols-outlined text-[20px] text-on-surface-variant">toll</span>
            <span className="font-label-sm font-semibold text-on-surface mt-1">+ चांदी (Silver)</span>
          </button>
          <button
            type="button"
            onClick={() => openAddItem('diamond')}
            className="py-2.5 px-2 rounded-xl bg-surface-container-lowest border border-surface-container-high hover:border-secondary flex flex-col items-center justify-center transition-all shadow-sm"
          >
            <span className="material-symbols-outlined text-[20px] text-secondary">diamond</span>
            <span className="font-label-sm font-semibold text-on-surface mt-1">+ हीरा (Dia)</span>
          </button>
          <button
            type="button"
            onClick={() => openAddItem('gems')}
            className="py-2.5 px-2 rounded-xl bg-surface-container-lowest border border-surface-container-high hover:border-secondary flex flex-col items-center justify-center transition-all shadow-sm"
          >
            <span className="material-symbols-outlined text-[20px] text-secondary">flare</span>
            <span className="font-label-sm font-semibold text-on-surface mt-1">+ रत्न (Gems)</span>
          </button>
        </div>
      </section>

      {/* 3. Old Gold Exchange Adjustment */}
      <section className="px-space-md pt-space-md">
        <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-surface-container-low">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-secondary">currency_exchange</span>
              <h2 className="font-title-sm text-title-sm text-on-surface">
                पुराना सोना/चांदी वापसी (Old Gold Exchange)
              </h2>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={hasExchange}
                onChange={(e) => setHasExchange(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-surface-container-high peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-secondary"></div>
            </label>
          </div>

          {hasExchange && (
            <div className="mt-space-sm space-y-3 pt-3 border-t border-surface-container-low">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-label-sm text-outline mb-1">विवरण (Description)</label>
                  <input
                    type="text"
                    value={exchange.description}
                    onChange={(e) => setExchange({ ...exchange, description: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block font-label-sm text-outline mb-1">सकल वज़न (Weight) g</label>
                  <input
                    type="number"
                    step="0.001"
                    value={exchange.gross_weight || ''}
                    onChange={(e) => setExchange({ ...exchange, gross_weight: Number(e.target.value) })}
                    placeholder="2.500"
                    className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-label-sm text-outline mb-1">गलाई शुद्धता (Melting Purity %)</label>
                  <input
                    type="number"
                    value={exchange.melting_purity_percent}
                    onChange={(e) => setExchange({ ...exchange, melting_purity_percent: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block font-label-sm text-outline mb-1">गलाई भाव (Rate/g) ₹</label>
                  <input
                    type="number"
                    value={exchange.rate_per_gram}
                    onChange={(e) => setExchange({ ...exchange, rate_per_gram: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 bg-surface-container-low rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="p-2 rounded-lg bg-error-container/20 flex justify-between items-center text-error">
                <span className="font-label-sm font-semibold">जमा राशि (Credited Deduction):</span>
                <span className="font-numeric-table font-bold text-title-sm">
                  -₹{exchange.credit_amount.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. Invoice Breakdown */}
      <section className="px-space-md pt-space-md">
        <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-surface-container-low">
          <div className="flex items-center justify-between mb-space-sm">
            <h2 className="font-title-sm text-title-sm text-on-surface">बिल गणना (Invoice Breakdown)</h2>
            <span className="font-label-sm text-on-surface-variant font-mono">GSTIN: 10AABCA1234F1Z8</span>
          </div>

          <div className="space-y-1.5 text-sm text-on-surface-variant">
            <div className="flex justify-between">
              <span>कुल धातु मूल्य (Metal Value):</span>
              <span className="font-numeric-table text-on-surface">₹{totalMetalValue.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between">
              <span>कुल मज़दूरी (Making Charges):</span>
              <span className="font-numeric-table text-on-surface">₹{totalMakingCharges.toLocaleString('en-IN')}</span>
            </div>
            {exchangeDeduction > 0 && (
              <div className="flex justify-between text-error">
                <span>पुराना सोना कटौती (Exchange):</span>
                <span className="font-numeric-table">-₹{exchangeDeduction.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between items-center">
              <span>विशेष छूट (Round-off Discount):</span>
              <input
                type="number"
                value={discount || ''}
                onChange={(e) => setDiscount(Number(e.target.value))}
                placeholder="0"
                className="w-24 text-right px-2 py-0.5 bg-surface-container-low rounded text-sm text-on-surface"
              />
            </div>
            <div className="flex justify-between">
              <span>GST @ 3% (CGST 1.5% + SGST 1.5%):</span>
              <span className="font-numeric-table text-on-surface">₹{gstAmount.toLocaleString('en-IN')}</span>
            </div>

            <div className="pt-2 mt-2 border-t border-surface-container flex justify-between items-baseline">
              <span className="font-title-sm font-bold text-on-surface">कुल देय राशि (Grand Total):</span>
              <span className="font-headline-md font-bold text-on-surface">
                ₹{grandTotal.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Payment & Settlement */}
      <section className="px-space-md pt-space-md">
        <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-surface-container-low">
          <div className="flex items-center justify-between mb-space-sm">
            <h2 className="font-title-sm text-title-sm text-on-surface">
              भुगतान व खाता (Payment & Settlement)
            </h2>
            <span className="font-label-sm text-secondary font-semibold">Step 2 of 2</span>
          </div>

          {/* Payment Mode Pills */}
          <div className="grid grid-cols-2 gap-2 mb-3">
            {[
              { id: 'Cash', label: 'नकद (Cash)', icon: 'payments' },
              { id: 'UPI', label: 'UPI / QR कोड', icon: 'qr_code_2' },
              { id: 'Card', label: 'कार्ड (Swipe)', icon: 'credit_card' },
              { id: 'Bank', label: 'बैंक RTGS/NEFT', icon: 'account_balance' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPaymentMode(m.id)}
                className={`py-2 px-3 rounded-lg border font-label-md flex items-center gap-2 justify-center transition-all ${
                  paymentMode === m.id
                    ? 'bg-secondary text-on-secondary border-secondary font-semibold shadow-sm'
                    : 'bg-surface-container-low text-on-surface border-outline-variant hover:bg-surface-container'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">{m.icon}</span>
                <span>{m.label}</span>
              </button>
            ))}
          </div>

          {/* 2-Way Synchronized Payment Inputs: Paid Amount & Due Amount */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            {/* Amount Received Input */}
            <div className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant">
              <div className="flex justify-between items-center mb-1">
                <label className="font-label-sm text-on-surface font-semibold text-xs">
                  प्राप्त राशि (Paid) ₹
                </label>
                <button
                  type="button"
                  onClick={() => setPaidAmount(grandTotal)}
                  className="text-xs text-secondary font-semibold hover:underline"
                >
                  पूरा भुगतान
                </button>
              </div>
              <div className="relative flex items-center">
                <span className="absolute left-3 font-semibold text-on-surface text-sm">₹</span>
                <input
                  type="number"
                  value={paidAmount === 0 ? '0' : paidAmount || ''}
                  onChange={(e) => {
                    const val = e.target.value === '' ? 0 : Number(e.target.value);
                    setPaidAmount(val);
                  }}
                  placeholder="0"
                  className="w-full pl-7 pr-3 py-1.5 bg-surface-container-lowest rounded-lg font-numeric-table text-on-surface font-bold text-base border border-outline-variant focus:outline-none focus:ring-1 focus:ring-secondary"
                />
              </div>
            </div>

            {/* Due Balance Input */}
            <div className="p-2.5 rounded-lg bg-surface-container-low border border-error/30">
              <div className="flex justify-between items-center mb-1">
                <label className="font-label-sm text-error font-semibold text-xs">
                  बकाया उधार (Due) ₹
                </label>
                <button
                  type="button"
                  onClick={() => setPaidAmount(0)}
                  className="text-xs text-error font-semibold hover:underline"
                >
                  पूरा उधार
                </button>
              </div>
              <div className="relative flex items-center">
                <span className="absolute left-3 font-semibold text-error text-sm">₹</span>
                <input
                  type="number"
                  value={dueBalance === 0 ? '0' : dueBalance || ''}
                  onChange={(e) => {
                    const inputDue = e.target.value === '' ? 0 : Number(e.target.value);
                    const calcPaid = Math.max(0, grandTotal - inputDue);
                    setPaidAmount(calcPaid);
                  }}
                  placeholder="0"
                  className="w-full pl-7 pr-3 py-1.5 bg-surface-container-lowest rounded-lg font-numeric-table text-error font-bold text-base border border-error/40 focus:outline-none focus:ring-1 focus:ring-error"
                />
              </div>
            </div>
          </div>

          {/* Due Balance Card */}
          {dueBalance > 0 && (
            <div className="p-3 rounded-lg bg-error-container/20 border border-error-container mb-3 flex items-center justify-between">
              <div>
                <span className="font-label-sm text-error block">बकाया उधार राशि (Due Balance)</span>
                <span className="text-xs text-on-surface-variant">Will be added to customer khata</span>
              </div>
              <span className="font-numeric-table font-bold text-error text-headline-sm">
                ₹{dueBalance.toLocaleString('en-IN')}
              </span>
            </div>
          )}

          {/* Khata Ledger Auto-entry Checkbox */}
          <div className="flex items-center gap-2 mb-3">
            <input
              type="checkbox"
              id="autoKhata"
              checked={autoKhata}
              onChange={(e) => setAutoKhata(e.target.checked)}
              className="w-4 h-4 rounded text-secondary focus:ring-secondary"
            />
            <label htmlFor="autoKhata" className="font-label-sm text-on-surface font-medium cursor-pointer">
              ग्राहक खाता बही (Khata Ledger) में स्वतः दर्ज करें
            </label>
          </div>

          {/* Due Date if balance remains */}
          {dueBalance > 0 && (
            <div>
              <label className="block font-label-sm text-on-surface-variant mb-1">
                उधार चुकता करने की तारीख (Due Settlement Date)
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface"
              />
            </div>
          )}
        </div>
      </section>

      {/* Bottom Floating Issue Bill Action */}
      <div className="fixed bottom-0 left-0 right-0 p-space-md bg-surface-container-lowest/95 backdrop-blur-md border-t border-surface-container shadow-2xl z-40 max-w-3xl mx-auto no-print">
        <button
          type="button"
          disabled={submitting}
          onClick={handleIssueBill}
          className="w-full py-3.5 px-4 rounded-xl bg-secondary text-on-secondary font-title-sm text-title-sm font-semibold flex items-center justify-center gap-2 hover:bg-secondary/90 active:scale-[0.98] transition-all shadow-md"
        >
          <span className="material-symbols-outlined">print</span>
          <span>
            {submitting ? 'रसीद बन रही है...' : `रसीद जारी करें • ₹${grandTotal.toLocaleString('en-IN')}`}
          </span>
        </button>
        <div className="text-center font-label-sm text-outline mt-1.5 flex items-center justify-center gap-2">
          <span>100% BIS Hallmarked</span>
          <span>•</span>
          <span>WhatsApp Bill Enabled</span>
        </div>
      </div>

      {/* Add/Edit Ornament Modal */}
      {showItemModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-xl max-w-md w-full p-5 shadow-2xl border border-surface-container max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-title-sm font-semibold text-on-surface">
                {editingItemIndex !== null ? 'आभूषण सुधारें' : 'नया आभूषण जोड़ें'}
              </h3>
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                className="text-on-surface-variant hover:text-on-surface p-1"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="space-y-3">
              <div>
                <label className="block font-label-sm text-outline mb-1">आभूषण का नाम (Item Description)</label>
                <input
                  type="text"
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                  placeholder="e.g. 22K Hallmarked Gold Chain"
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-label-sm text-outline mb-1">शुद्धता (Purity)</label>
                  <select
                    value={itemForm.purity}
                    onChange={(e) => setItemForm({ ...itemForm, purity: e.target.value })}
                    className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm"
                  >
                    <option value="22K (916)">22K (916 BIS)</option>
                    <option value="24K (999)">24K (999 Fine)</option>
                    <option value="18K (750)">18K (750 Hallmarked)</option>
                    <option value="999 Fine">Silver 999 Fine</option>
                    <option value="925 Silver">Silver 925 Hallmark</option>
                  </select>
                </div>
                <div>
                  <label className="block font-label-sm text-outline mb-1">HUID / Tag</label>
                  <input
                    type="text"
                    value={itemForm.huid || ''}
                    onChange={(e) => setItemForm({ ...itemForm, huid: e.target.value })}
                    placeholder="8K2M9P"
                    className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-label-sm text-outline mb-1">सकल वज़न (Gross Weight) g</label>
                  <input
                    type="number"
                    step="0.001"
                    value={itemForm.gross_weight || ''}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setItemForm({ ...itemForm, gross_weight: val, net_weight: val });
                    }}
                    placeholder="10.000"
                    className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block font-label-sm text-outline mb-1">भाव (Rate per g) ₹</label>
                  <input
                    type="number"
                    value={itemForm.metal_rate || ''}
                    onChange={(e) => setItemForm({ ...itemForm, metal_rate: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-label-sm text-outline mb-1">मज़दूरी प्रकार (Making)</label>
                  <select
                    value={itemForm.making_charge_type}
                    onChange={(e) => setItemForm({ ...itemForm, making_charge_type: e.target.value as any })}
                    className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm"
                  >
                    <option value="per_gram">प्रति ग्राम (Per gram)</option>
                    <option value="flat">एकमुश्त (Flat rate)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-label-sm text-outline mb-1">मज़दूरी दर ₹</label>
                  <input
                    type="number"
                    value={itemForm.making_charge_rate || ''}
                    onChange={(e) => setItemForm({ ...itemForm, making_charge_rate: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-surface-container-low text-sm flex justify-between font-semibold">
                <span>कुल आभूषण दाम:</span>
                <span className="text-secondary font-numeric-table text-base">
                  ₹{(itemForm.total_price ?? itemForm.amount ?? 0).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  className="flex-1 py-2 rounded-lg bg-surface-container text-on-surface font-label-md font-semibold"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-lg bg-secondary text-on-secondary font-label-md font-semibold hover:bg-secondary/90 transition-all"
                >
                  आभूषण जोड़ें
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Customer Modal */}
      {showNewCustModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-xl max-w-sm w-full p-5 shadow-2xl border border-surface-container">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-title-sm font-semibold text-on-surface">नया ग्राहक जोड़ें</h3>
              <button
                type="button"
                onClick={() => setShowNewCustModal(false)}
                className="text-on-surface-variant hover:text-on-surface p-1"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="space-y-3">
              <div>
                <label className="block font-label-sm text-outline mb-1">ग्राहक का नाम *</label>
                <input
                  type="text"
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="Rameshwar Prasad"
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-outline mb-1">हिंदी में नाम</label>
                <input
                  type="text"
                  value={newCustHindiName}
                  onChange={(e) => setNewCustHindiName(e.target.value)}
                  placeholder="रामेश्वर प्रसाद"
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block font-label-sm text-outline mb-1">मोबाइल नंबर *</label>
                <input
                  type="tel"
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  placeholder="9835214789"
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-outline mb-1">गाँव / बाज़ार पता</label>
                <input
                  type="text"
                  value={newCustVillage}
                  onChange={(e) => setNewCustVillage(e.target.value)}
                  placeholder="Naubatpur Bazar"
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewCustModal(false)}
                  className="flex-1 py-2 rounded-lg bg-surface-container text-on-surface font-label-md font-semibold"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-lg bg-secondary text-on-secondary font-label-md font-semibold hover:bg-secondary/90 transition-all"
                >
                  ग्राहक सहेजें
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
