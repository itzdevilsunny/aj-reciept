'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getWhatsAppShareUrl, shareBillViaEmail } from '@/lib/share-bill';
import { formatDateDDMMYYYY } from '@/lib/number-to-words';
import { formatReceiptItemLabel } from '@/lib/billing-math';

export default function ReceiptsPage() {
  const router = useRouter();
  const [receipts, setReceipts] = useState<any[]>([]);
  const [shop, setShop] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    Promise.all([
      fetch('/api/receipts?limit=100', { cache: 'no-store' }).then((res) => res.json()),
      fetch('/api/shop', { cache: 'no-store' }).then((res) => res.json()),
    ])
      .then(([receiptsData, shopData]) => {
        setReceipts(Array.isArray(receiptsData) ? receiptsData : []);
        setShop(shopData || null);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  const filtered = receipts.filter(
    (r) =>
      String(r.receipt_number || '').toLowerCase().includes(search.toLowerCase()) ||
      String(r.customer_name || '').toLowerCase().includes(search.toLowerCase()) ||
      String(r.customer_phone || '').includes(search) ||
      String(r.customer_code || '').includes(search)
  );

  const handleDeleteFromList = async (e: React.MouseEvent, rec: any) => {
    e.stopPropagation();
    const ok = confirm(
      `⚠️ क्या आप रसीद #${rec.receipt_number} (${rec.customer_name}) को स्थायी रूप से हटाना चाहते हैं?\nयह क्रिया पूर्ववत नहीं की जा सकती।`
    );
    if (!ok) return;

    try {
      const res = await fetch(`/api/receipts/${rec.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'रसीद हटाने में विफल');
      }
      setReceipts(receipts.filter((r) => r.id !== rec.id));
      alert(`रसीद #${rec.receipt_number} हटा दी गई है।`);
    } catch (err: any) {
      alert(err.message || 'त्रुटि हुई');
    }
  };

  return (
    <div className="flex flex-col w-full pb-24 px-space-md">
      <div className="pt-space-md pb-space-sm flex items-center justify-between">
        <div>
          <h1 className="font-headline-md text-on-surface">सहेजी गई रसीदें (Saved Bills)</h1>
          <p className="font-label-sm text-on-surface-variant">
            Search by Sr. No., Customer Code, Name or Phone
          </p>
        </div>
        <Link
          href="/"
          className="px-3 py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm font-semibold flex items-center gap-1 shadow-sm hover:bg-secondary/90 transition-all"
        >
          <span className="material-symbols-outlined text-[16px]">add</span> नया बिल (New Bill)
        </Link>
      </div>

      {/* Search Input */}
      <div className="my-space-sm relative">
        <span className="material-symbols-outlined absolute left-3 top-3 text-[18px] text-outline">search</span>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="खोजें (Sr. No., Customer Code, नाम, मोबाइल)..."
          className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low rounded-lg text-sm text-on-surface border border-outline-variant focus:outline-none focus:ring-1 focus:ring-secondary"
        />
      </div>

      {loading ? (
        <div className="py-8 text-center text-on-surface-variant">रसीदें लोड हो रही हैं...</div>
      ) : filtered.length > 0 ? (
        <div className="space-y-3 mt-2">
          {filtered.map((rec) => {
            const recItems = Array.isArray(rec.items) ? rec.items : [];
            const waUrl = getWhatsAppShareUrl(rec, recItems, shop);
            const currentBill = Number(rec.current_bill_total ?? rec.grand_total ?? 0);
            const finalDues = Number(rec.final_dues ?? rec.due_balance ?? 0);
            const dateStr = rec.issued_date
              ? formatDateDDMMYYYY(rec.issued_date)
              : formatDateDDMMYYYY(rec.created_at);

            return (
              <div
                key={rec.id}
                className="p-space-md rounded-xl bg-surface-container-lowest border border-surface-container-low shadow-sm hover:border-secondary/40 transition-all"
              >
                <div onClick={() => router.push(`/receipts/${rec.id}`)} className="cursor-pointer">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded bg-surface-container text-[10px] font-bold text-secondary">
                          {rec.memo_type || 'CASH MEMO'}
                        </span>
                        <span className="font-numeric-table font-bold text-on-surface text-base">
                          #{rec.receipt_number}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            finalDues <= 0
                              ? 'bg-tertiary-fixed text-on-tertiary-fixed'
                              : 'bg-error-container text-error'
                          }`}
                        >
                          {finalDues <= 0 ? 'PAID' : 'DUE'}
                        </span>
                      </div>
                      <div className="font-title-sm font-semibold text-on-surface mt-1 text-sm">
                        {rec.customer_name}
                        {rec.customer_code && (
                          <span className="ml-1.5 font-mono text-xs text-secondary">
                            [{rec.customer_code}]
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-on-surface-variant mt-0.5">
                        {rec.customer_phone} • {rec.customer_address}
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="font-numeric-table font-bold text-title-sm block text-on-surface text-base">
                        ₹{currentBill.toLocaleString('en-IN')}
                      </span>
                      {finalDues > 0 ? (
                        <span className="text-xs text-error font-semibold block">
                          Final Due: ₹{finalDues.toLocaleString('en-IN')}
                        </span>
                      ) : (
                        <span className="text-xs text-on-tertiary-container font-medium block">पूर्ण जमा</span>
                      )}
                      <span className="text-[11px] text-outline block mt-0.5">
                        {dateStr} {rec.issued_time ? `• ${rec.issued_time}` : ''}
                      </span>
                    </div>
                  </div>

                  {(recItems.length > 0 || rec.first_item_name) && (
                    <div className="mt-2 text-xs text-on-surface-variant flex items-center justify-between gap-2">
                      <span className="font-medium text-on-surface truncate">
                        {recItems.length > 1
                          ? `${recItems.map((it: any) => formatReceiptItemLabel(it).description).filter(Boolean).join(', ')} (${recItems.length} items)`
                          : recItems.length === 1
                          ? (() => {
                              const lbl = formatReceiptItemLabel(recItems[0]);
                              return `${lbl.description}${lbl.purityTag}`;
                            })()
                          : (() => {
                              const lbl = formatReceiptItemLabel({
                                description: rec.first_item_name,
                                purity: rec.first_item_purity,
                              });
                              return `${lbl.description}${lbl.purityTag}`;
                            })()}
                      </span>
                      <span className="text-outline shrink-0">{rec.payment_mode}</span>
                    </div>
                  )}
                </div>

                {/* Action Toolbar */}
                <div className="mt-3 pt-2.5 border-t border-surface-container flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-outline font-medium">Actions:</div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/receipts/${rec.id}`}
                      className="px-3 py-1.5 rounded-lg bg-secondary text-on-secondary hover:bg-secondary/90 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
                    >
                      <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                      <span>पर्चा देखें</span>
                    </Link>

                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
                    >
                      <span>WhatsApp</span>
                    </a>

                    <button
                      type="button"
                      onClick={async () => {
                        const emailToUse =
                          rec.customer_email ||
                          prompt('ग्राहक का ईमेल पता दर्ज करें (Optional):', '') ||
                          '';
                        await shareBillViaEmail({
                          receipt: rec,
                          items: recItems,
                          shop,
                          recipientEmail: emailToUse,
                          onToast: (msg) => alert(msg),
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold flex items-center gap-1.5 border border-outline-variant/50 transition-all"
                    >
                      <span>Email</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const token = rec.public_token || rec.id;
                        const link = `${window.location.origin}/r/${token}`;
                        navigator.clipboard.writeText(link);
                        alert(`ग्राहक का सुरक्षित पर्चा लिंक कॉपी हो गया:\n${link}`);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold flex items-center gap-1 border border-outline-variant/50 transition-all"
                    >
                      <span className="material-symbols-outlined text-[15px] text-secondary">link</span>
                      <span className="hidden sm:inline">ग्राहक लिंक</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleDeleteFromList(e, rec)}
                      className="p-1.5 rounded-lg bg-error-container/20 text-error hover:bg-error-container/40 text-xs font-semibold flex items-center transition-all border border-error/20"
                      title="रसीद स्थायी रूप से हटाएं"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-12 text-center text-on-surface-variant">
          <span className="material-symbols-outlined text-[36px] text-outline mb-1 block">receipt_long</span>
          कोई रसीद उपलब्ध नहीं है
        </div>
      )}
    </div>
  );
}
