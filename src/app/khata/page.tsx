'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';

export default function KhataPage() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [onlyPending, setOnlyPending] = useState(true);

  // Settle modal state
  const [selectedCust, setSelectedCust] = useState<any>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMode, setSettleMode] = useState('Cash');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Customer ledger drawer
  const [ledgerCust, setLedgerCust] = useState<any>(null);
  const [ledgerEntries, setLedgerEntries] = useState<any[]>([]);
  const [loadingLedger, setLoadingLedger] = useState(false);

  const fetchKhata = () => {
    setLoading(true);
    fetch(`/api/khata?pending=${onlyPending}`)
      .then((res) => res.json())
      .then((data) => {
        setCustomers(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchKhata();
  }, [onlyPending]);

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCust || !settleAmount || Number(settleAmount) <= 0) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/khata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: selectedCust.id,
          amount: Number(settleAmount),
          payment_mode: settleMode,
          notes: notes || `खाता जमा (${settleMode})`,
        }),
      });

      if (res.ok) {
        setSelectedCust(null);
        setSettleAmount('');
        fetchKhata();
      } else {
        const errJson = await res.json();
        alert(errJson.error || 'त्रुटि हुई');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const openLedger = async (cust: any) => {
    setLedgerCust(cust);
    setLoadingLedger(true);
    try {
      const res = await fetch(`/api/customers/${cust.id}`);
      const data = await res.json();
      setLedgerEntries(data.ledger || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingLedger(false);
    }
  };

  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search) ||
      (c.village_address && c.village_address.toLowerCase().includes(search.toLowerCase()))
  );

  const totalDues = customers.reduce((sum, c) => sum + Number(c.khata_balance || 0), 0);

  return (
    <div className="flex flex-col w-full pb-24 px-space-md">
      <div className="pt-space-md pb-space-sm flex items-start justify-between">
        <div>
          <h1 className="font-headline-md text-on-surface">ग्राहक खाता बही (Khata Ledger)</h1>
          <p className="font-label-sm text-on-surface-variant">Outstanding Customer Balances & Ledger History</p>
        </div>
        <button
          onClick={() => setOnlyPending(!onlyPending)}
          className={`px-3 py-1.5 rounded-lg font-label-sm font-semibold transition-all ${
            onlyPending ? 'bg-error-container text-error' : 'bg-surface-container text-on-surface'
          }`}
        >
          {onlyPending ? 'केवल बाक़ी (Pending)' : 'सभी ग्राहक (All)'}
        </button>
      </div>

      {/* Summary KPI Banner */}
      <div className="my-space-sm p-4 rounded-xl bg-error-container/20 border border-error-container flex items-center justify-between">
        <div>
          <span className="font-label-sm text-error block">कुल बकाया उधार (Total Outstanding Dues)</span>
          <span className="font-headline-lg font-bold text-error">
            ₹{totalDues.toLocaleString('en-IN')}
          </span>
        </div>
        <span className="font-label-md px-3 py-1 rounded-full bg-surface-container-lowest text-on-surface font-semibold shadow-sm">
          {customers.filter((c) => Number(c.khata_balance) > 0).length} सक्रिय खाते
        </span>
      </div>

      {/* Search Input */}
      <div className="mb-space-sm relative">
        <span className="material-symbols-outlined absolute left-3 top-3 text-[18px] text-outline">search</span>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ग्राहक खोजें (नाम, मोबाइल, गाँव)..."
          className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low rounded-lg text-sm text-on-surface border border-outline-variant focus:outline-none focus:ring-1 focus:ring-secondary"
        />
      </div>

      {loading ? (
        <div className="py-8 text-center text-on-surface-variant">खाता लोड हो रहा है...</div>
      ) : filtered.length > 0 ? (
        <div className="space-y-2">
          {filtered.map((cust) => {
            const due = Number(cust.khata_balance || 0);
            return (
              <div
                key={cust.id}
                className="p-space-md rounded-xl bg-surface-container-lowest border border-surface-container-low shadow-sm flex items-center justify-between"
              >
                <div className="flex items-center gap-space-sm min-w-0">
                  <div className="w-10 h-10 rounded-full bg-secondary-container/40 text-secondary flex items-center justify-center font-bold text-sm flex-shrink-0">
                    {cust.name.substring(0, 2).toUpperCase()}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-title-sm font-semibold text-on-surface truncate">
                      {cust.name}
                      {cust.customer_code && (
                        <span className="ml-1.5 font-mono text-xs text-secondary">[{cust.customer_code}]</span>
                      )}
                    </span>
                    <span className="text-xs text-on-surface-variant truncate">
                      {cust.phone} • {cust.address || cust.village_address}
                      {cust.last_deposit_date ? ` • LDT: ${cust.last_deposit_date}` : ''}
                    </span>
                    <button
                      onClick={() => openLedger(cust)}
                      className="text-xs text-secondary font-medium hover:underline text-left mt-0.5 flex items-center gap-0.5"
                    >
                      <span className="material-symbols-outlined text-[13px]">history</span> बही खाता देखें
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <div className="text-right">
                    <span className={`font-numeric-table font-bold text-title-sm ${due > 0 ? 'text-error' : 'text-on-surface'}`}>
                      ₹{due.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[10px] text-outline block">बाक़ी</span>
                  </div>

                  {due > 0 && (
                    <button
                      onClick={() => {
                        setSelectedCust(cust);
                        setSettleAmount(String(due));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm font-semibold hover:bg-secondary/90 transition-all shadow-sm"
                    >
                      जमा लें
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-12 text-center text-on-surface-variant">
          कोई बाक़ी खाता नहीं मिला
        </div>
      )}

      {/* Settle Payment Modal */}
      {selectedCust && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-xl max-w-sm w-full p-5 shadow-2xl border border-surface-container">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-title-sm font-semibold text-on-surface">खाता जमा (Collect Payment)</h3>
              <button onClick={() => setSelectedCust(null)} className="p-1 text-on-surface-variant">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-3 rounded-lg bg-surface-container-low mb-3">
              <div className="font-title-sm font-semibold text-on-surface">{selectedCust.name}</div>
              <div className="text-xs text-on-surface-variant">{selectedCust.phone} • {selectedCust.village_address}</div>
              <div className="font-numeric-table text-error font-bold mt-1">
                वर्तमान बाक़ी: ₹{Number(selectedCust.khata_balance).toLocaleString('en-IN')}
              </div>
            </div>

            <form onSubmit={handleSettle} className="space-y-3">
              <div>
                <label className="block font-label-sm text-outline mb-1">जमा राशि (Amount) ₹</label>
                <input
                  type="number"
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg font-numeric-table text-on-surface"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-outline mb-1">माध्यम (Payment Mode)</label>
                <div className="grid grid-cols-3 gap-2">
                  {['Cash', 'UPI', 'Bank'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSettleMode(m)}
                      className={`py-1.5 rounded-lg font-label-sm font-semibold border ${
                        settleMode === m
                          ? 'bg-secondary text-on-secondary border-secondary'
                          : 'bg-surface-container-low text-on-surface border-outline-variant'
                      }`}
                    >
                      {m === 'Cash' ? 'रोकड़' : m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-label-sm text-outline mb-1">नोट / विवरण</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="उदा. नकद काउंटर पर प्राप्त"
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedCust(null)}
                  className="flex-1 py-2 rounded-lg bg-surface-container font-label-md"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2 rounded-lg bg-secondary text-on-secondary font-label-md font-semibold"
                >
                  {submitting ? 'सहेज रहे हैं...' : 'जमा दर्ज करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Ledger History Drawer / Modal */}
      {ledgerCust && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-xl max-w-md w-full p-5 shadow-2xl border border-surface-container max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="font-title-sm font-semibold text-on-surface">खाता बही (Customer Ledger)</h3>
                <span className="text-xs text-on-surface-variant">{ledgerCust.name} • {ledgerCust.phone}</span>
              </div>
              <button onClick={() => setLedgerCust(null)} className="p-1 text-on-surface-variant">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {loadingLedger ? (
              <div className="py-8 text-center text-on-surface-variant">लेजर लोड हो रहा है...</div>
            ) : ledgerEntries.length > 0 ? (
              <div className="space-y-2 divide-y divide-surface-container-low">
                {ledgerEntries.map((ent: any) => (
                  <div key={ent.id} className="pt-2 flex justify-between items-start text-xs">
                    <div>
                      <span className={`font-semibold block ${ent.entry_type === 'DEBIT' ? 'text-error' : 'text-on-tertiary-container'}`}>
                        {ent.entry_type === 'DEBIT' ? 'उधार नामे (Bill Issued)' : 'जमा (Payment Received)'}
                      </span>
                      <span className="text-on-surface-variant">{ent.description}</span>
                      <span className="text-[10px] text-outline block">
                        {new Date(ent.created_at).toLocaleDateString('en-GB')}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className={`font-numeric-table font-bold text-sm block ${ent.entry_type === 'DEBIT' ? 'text-error' : 'text-on-tertiary-container'}`}>
                        {ent.entry_type === 'DEBIT' ? '+' : '-'}₹{Number(ent.amount).toLocaleString('en-IN')}
                      </span>
                      <span className="text-[10px] text-outline">
                        बाक़ी: ₹{Number(ent.balance_after).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-6 text-center text-outline text-xs">कोई लेन-देन दर्ज नहीं है</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
