'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { normalizeIndianPhone } from '@/lib/share-bill';
import { formatDateDDMMYYYY } from '@/lib/number-to-words';
import { exportElementToPdf } from '@/lib/pdf-export';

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
    fetch(`/api/khata?pending=${onlyPending}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        setCustomers(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setCustomers([]);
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
      const res = await fetch(`/api/customers/${cust.id}`, { cache: 'no-store' });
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
      String(c.name || '').toLowerCase().includes(search.toLowerCase()) ||
      String(c.phone || '').includes(search) ||
      String(c.customer_code || '').includes(search) ||
      (c.village_address && c.village_address.toLowerCase().includes(search.toLowerCase()))
  );

  const totalDues = customers.reduce((sum, c) => sum + Number(c.running_due_balance ?? c.khata_balance ?? 0), 0);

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
                    <>
                      <a
                        href={(() => {
                          const p = normalizeIndianPhone(cust.phone);
                          const code = cust.customer_code ? ` [${cust.customer_code}]` : '';
                          const ldt = cust.last_deposit_date ? `\nअंतिम जमा (LDT): ${formatDateDDMMYYYY(cust.last_deposit_date)}` : '';
                          const msg = `Namaste ${cust.name}${code} ji,\n\n*ANANYA JEWELLERS* (Naubatpur, Patna)\nआपका खाता बकाया राशि *Rs ${due.toLocaleString('en-IN')}* है।${ldt}\nकृपया सुविधानुसार बकाया जमा कराने का कष्ट करें।\n\nधन्यवाद! (+91 7488545091)`;
                          return p ? `https://wa.me/${p}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
                        })()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-[#166534] text-white font-label-sm font-semibold hover:bg-[#14532d] transition-all shadow-sm text-xs"
                        title="WhatsApp बकाया रिमाइंडर भेजें"
                      >
                        WhatsApp
                      </a>
                      <button
                        onClick={() => {
                          setSelectedCust(cust);
                          setSettleAmount('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm font-semibold hover:bg-secondary/90 transition-all shadow-sm"
                      >
                        जमा लें
                      </button>
                    </>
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
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-label-sm text-outline">जमा राशि (Amount) ₹</label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSettleAmount(String(Math.round(Number(selectedCust.khata_balance || 0) / 2)))}
                      className="px-2 py-0.5 rounded bg-surface-container text-[10px] font-bold text-on-surface"
                    >
                      50%
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettleAmount(String(Number(selectedCust.khata_balance || 0)))}
                      className="px-2 py-0.5 rounded bg-emerald-100 text-[10px] font-bold text-emerald-900"
                    >
                      Full Paid
                    </button>
                  </div>
                </div>
                <input
                  type="number"
                  step="any"
                  min={1}
                  max={Number(selectedCust.khata_balance || 0)}
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  placeholder={`आंशिक या पूरा (Max ₹${Number(selectedCust.khata_balance || 0).toLocaleString('en-IN')})`}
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
          <div className="bg-surface-container-lowest rounded-xl max-w-lg w-full p-5 shadow-2xl border border-surface-container max-h-[88vh] overflow-y-auto space-y-3">
            <div className="flex items-center justify-between border-b border-surface-container pb-2.5">
              <div>
                <h3 className="font-title-sm font-bold text-on-surface">खाता बही (Customer Ledger)</h3>
                <span className="text-xs text-on-surface-variant">
                  {ledgerCust.name} {ledgerCust.customer_code ? `[${ledgerCust.customer_code}]` : ''} • {ledgerCust.phone}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportElementToPdf('khataStatement', `Khata_${ledgerCust.name}`)}
                  className="px-2.5 py-1 rounded-lg bg-secondary text-on-secondary text-xs font-bold flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">download</span>
                  <span>PDF</span>
                </button>
                <button onClick={() => setLedgerCust(null)} className="p-1 text-on-surface-variant">
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
            </div>

            <div id="khataStatement" className="p-3 bg-white text-slate-900 rounded-lg border border-slate-200 space-y-2.5">
              <div className="border-b border-slate-300 pb-2 flex justify-between items-start text-xs">
                <div>
                  <div className="font-bold text-sm text-[#7c5800]">अनन्या ज्वेलर्स / ANANYA JEWELLERS</div>
                  <div className="text-[10px] text-slate-600">Ram Charan Chhatni, Naubatpur, Patna • +91 7488545091</div>
                </div>
                <div className="text-right">
                  <div className="font-bold">Customer: {ledgerCust.name} {ledgerCust.customer_code ? `[${ledgerCust.customer_code}]` : ''}</div>
                  <div className="font-bold text-red-700">
                    Current Due: ₹{Number(ledgerCust.running_due_balance ?? ledgerCust.khata_balance ?? 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {loadingLedger ? (
                <div className="py-8 text-center text-slate-500 text-xs">लेजर लोड हो रहा है...</div>
              ) : ledgerEntries.length > 0 ? (
                <div className="space-y-2 divide-y divide-slate-200">
                  {ledgerEntries.map((ent: any) => (
                    <div key={ent.id} className="pt-2 flex justify-between items-start text-xs">
                      <div>
                        <span className={`font-semibold block ${ent.entry_type === 'DEBIT' ? 'text-red-700' : 'text-emerald-700'}`}>
                          {ent.entry_type === 'DEBIT' ? 'उधार नामे (Bill)' : 'जमा (Payment)'}
                        </span>
                        <span className="text-slate-700">{ent.description}</span>
                        <span className="text-[10px] text-slate-500 block">
                          {formatDateDDMMYYYY(ent.created_at)}
                        </span>
                      </div>

                      <div className="text-right">
                        <span className={`font-mono font-bold text-sm block ${ent.entry_type === 'DEBIT' ? 'text-red-700' : 'text-emerald-700'}`}>
                          {ent.entry_type === 'DEBIT' ? '+' : '-'}₹{Number(ent.amount).toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          बाक़ी: ₹{Number(ent.balance_after).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-6 text-center text-slate-500 text-xs">कोई लेन-देन दर्ज नहीं है</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
