'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { normalizeIndianPhone } from '@/lib/share-bill';
import { formatDateDDMMYYYY } from '@/lib/number-to-words';

export default function DailyRegisterPage() {
  const [period, setPeriod] = useState<'today' | 'yesterday' | '7days' | 'month'>('today');
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = (p = period) => {
    setLoading(true);
    fetch(`/api/dashboard?period=${p}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        setStats(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchStats(period);
  }, [period]);

  const buildReminderUrl = (d: any) => {
    const phone = normalizeIndianPhone(d.phone);
    const code = d.customer_code ? ` [${d.customer_code}]` : '';
    const ldt = d.last_deposit_date ? `\nअंतिम जमा (LDT): ${formatDateDDMMYYYY(d.last_deposit_date)}` : '';
    const text = `Namaste ${d.customer_name}${code} ji,\n\n*ANANYA JEWELLERS* (Naubatpur, Patna)\nआपका कुल खाता बकाया *Rs ${Number(d.due_amount).toLocaleString('en-IN')}* है।${ldt}\nकृपया सुविधानुसार बकाया राशि जमा कराने का कष्ट करें।\n\nधन्यवाद! (+91 7488545091)`;
    return phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const realized = Number(stats?.realized_amount || 0);
  const cashPct = realized > 0 ? Math.round((Number(stats?.cash_amount || 0) / realized) * 100) : 0;
  const upiPct = realized > 0 ? Math.round((Number(stats?.upi_amount || 0) / realized) * 100) : 0;
  const bankPct = Math.max(0, 100 - cashPct - upiPct);

  return (
    <div className="flex flex-col w-full pb-24 space-y-4">
      {/* Header & Period Switcher */}
      <div className="pt-space-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-headline-md font-bold text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-secondary">analytics</span>
            <span>दैनिक काउंटर रजिस्टर (Daily Register)</span>
          </h1>
          <p className="font-label-sm text-on-surface-variant">
            Sales summary, Cash/UPI collections, Metal grams sold &amp; Khata dues
          </p>
        </div>

        <div className="flex rounded-xl bg-surface-container p-1 gap-1 self-start sm:self-auto">
          {[
            { id: 'today', label: 'आज (Today)' },
            { id: 'yesterday', label: 'कल' },
            { id: '7days', label: '7 दिन' },
            { id: 'month', label: 'इस माह' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                period === tab.id
                  ? 'bg-secondary text-on-secondary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-on-surface-variant">हिसाब लोड हो रहा है...</div>
      ) : (
        <>
          {/* 4 Main KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-surface-container-lowest border border-surface-container-low shadow-sm">
              <span className="text-[11px] font-semibold text-outline block">कुल बिक्री (Total Sales)</span>
              <span className="text-xl sm:text-2xl font-mono font-extrabold text-secondary mt-1 block">
                ₹{Number(stats?.today_sales || 0).toLocaleString('en-IN')}
              </span>
              <span className="text-xs text-on-surface-variant mt-1 block">
                {stats?.bills_count || 0} रसीदें (Bills)
              </span>
            </div>

            <div className="p-4 rounded-xl bg-surface-container-lowest border border-surface-container-low shadow-sm">
              <span className="text-[11px] font-semibold text-outline block">कुल वसूली (Collected)</span>
              <span className="text-xl sm:text-2xl font-mono font-extrabold text-emerald-700 mt-1 block">
                ₹{realized.toLocaleString('en-IN')}
              </span>
              <span className="text-xs text-on-surface-variant mt-1 block">
                Cash ₹{Number(stats?.cash_amount || 0).toLocaleString('en-IN')} • UPI ₹{Number(stats?.upi_amount || 0).toLocaleString('en-IN')}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-surface-container-lowest border border-surface-container-low shadow-sm">
              <span className="text-[11px] font-semibold text-outline block">धातु बिक्री (Weight Sold)</span>
              <span className="text-base sm:text-lg font-mono font-extrabold text-on-surface mt-1 block">
                Au: {Number(stats?.gold_sold_grams || 0).toFixed(3)}g
              </span>
              <span className="text-xs font-mono font-semibold text-slate-600 mt-1 block">
                Ag: {Number(stats?.silver_sold_grams || 0).toFixed(3)}g
              </span>
            </div>

            <div className="p-4 rounded-xl bg-error-container/15 border border-error/30 shadow-sm">
              <span className="text-[11px] font-semibold text-error block">कुल बाक़ी खाता (Khata Dues)</span>
              <span className="text-xl sm:text-2xl font-mono font-extrabold text-error mt-1 block">
                ₹{Number(stats?.pending_dues || 0).toLocaleString('en-IN')}
              </span>
              <Link href="/khata" className="text-xs font-bold text-error underline mt-1 inline-block">
                {stats?.active_khata_count || 0} सक्रिय खाते देखें →
              </Link>
            </div>
          </div>

          {/* Payment Mode Distribution Bar */}
          {realized > 0 && (
            <div className="p-4 rounded-xl bg-surface-container-lowest border border-surface-container-low shadow-sm space-y-2">
              <div className="flex justify-between items-center text-xs font-semibold">
                <span>प्राप्त माध्यम विभाजन (Collection Mix)</span>
                <span className="font-mono">₹{realized.toLocaleString('en-IN')}</span>
              </div>
              <div className="h-3 w-full rounded-full overflow-hidden flex bg-surface-container">
                {cashPct > 0 && <div style={{ width: `${cashPct}%` }} className="bg-emerald-600" title={`Cash ${cashPct}%`} />}
                {upiPct > 0 && <div style={{ width: `${upiPct}%` }} className="bg-secondary" title={`UPI ${upiPct}%`} />}
                {bankPct > 0 && <div style={{ width: `${bankPct}%` }} className="bg-slate-600" title={`Card/Bank ${bankPct}%`} />}
              </div>
              <div className="flex flex-wrap gap-4 text-[11px] text-on-surface-variant">
                <span>🟢 Cash: ₹{Number(stats?.cash_amount || 0).toLocaleString('en-IN')} ({cashPct}%)</span>
                <span>🟡 UPI: ₹{Number(stats?.upi_amount || 0).toLocaleString('en-IN')} ({upiPct}%)</span>
                <span>⚫ Bank/Card: ₹{Number(stats?.card_amount || 0).toLocaleString('en-IN')} ({bankPct}%)</span>
              </div>
            </div>
          )}

          {/* 2-Column Details: Urgent Khata Dues + Recent Bills */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Top Pending Khata */}
            <div className="rounded-xl bg-surface-container-lowest p-4 border border-surface-container-low shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-surface-container-low pb-2">
                <h2 className="font-title-sm font-bold text-on-surface">प्रमुख बाक़ी खाता (Top Dues)</h2>
                <Link href="/khata" className="text-xs font-bold text-secondary hover:underline">
                  सभी देखें →
                </Link>
              </div>

              {stats?.urgent_dues?.length > 0 ? (
                <div className="divide-y divide-surface-container-low">
                  {stats.urgent_dues.map((d: any) => (
                    <div key={d.customer_id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold text-on-surface truncate">
                          {d.customer_name}
                          {d.customer_code && (
                            <span className="ml-1 font-mono text-secondary">[{d.customer_code}]</span>
                          )}
                        </div>
                        <div className="text-[11px] text-outline truncate">
                          {d.phone} • {d.village_address}
                          {d.last_deposit_date ? ` • LDT: ${formatDateDDMMYYYY(d.last_deposit_date)}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-error text-sm">
                          ₹{Number(d.due_amount).toLocaleString('en-IN')}
                        </span>
                        <a
                          href={buildReminderUrl(d)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 rounded bg-[#166534] text-white font-semibold text-[10px] hover:bg-[#14532d]"
                          title="WhatsApp बकाया रिमाइंडर भेजें"
                        >
                          तगादा
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-outline">कोई बकाया खाता नहीं है ✓</div>
              )}
            </div>

            {/* Recent Memos */}
            <div className="rounded-xl bg-surface-container-lowest p-4 border border-surface-container-low shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-surface-container-low pb-2">
                <h2 className="font-title-sm font-bold text-on-surface">ताज़ा रसीदें (Recent Memos)</h2>
                <Link href="/receipts" className="text-xs font-bold text-secondary hover:underline">
                  सभी रसीदें →
                </Link>
              </div>

              {stats?.recent_receipts?.length > 0 ? (
                <div className="divide-y divide-surface-container-low">
                  {stats.recent_receipts.map((r: any) => {
                    const total = Number(r.current_bill_total ?? r.grand_total ?? 0);
                    const due = Number(r.final_dues ?? r.due_balance ?? 0);
                    return (
                      <Link
                        key={r.id}
                        href={`/receipts/${r.id}`}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-surface-container-low px-1 rounded transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-on-surface truncate">
                            #{r.receipt_number} • {r.customer_name}
                            {r.customer_code ? ` [${r.customer_code}]` : ''}
                          </div>
                          <div className="text-[11px] text-outline truncate">
                            {r.first_item_name || 'Ornament'} • {r.issued_date ? formatDateDDMMYYYY(r.issued_date) : ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-mono font-bold text-on-surface block">
                            ₹{total.toLocaleString('en-IN')}
                          </span>
                          {due > 0 ? (
                            <span className="text-[10px] text-error font-semibold">Due ₹{due.toLocaleString('en-IN')}</span>
                          ) : (
                            <span className="text-[10px] text-emerald-700 font-semibold">PAID</span>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-outline">कोई रसीद नहीं मिली</div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
