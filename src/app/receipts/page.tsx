'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getWhatsAppShareUrl, getEmailShareUrl } from '@/lib/share-bill';

export default function ReceiptsPage() {
  const router = useRouter();
  const [receipts, setReceipts] = useState<any[]>([]);
  const [shop, setShop] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    Promise.all([
      fetch('/api/receipts?limit=100').then((res) => res.json()),
      fetch('/api/shop').then((res) => res.json()),
    ])
      .then(([receiptsData, shopData]) => {
        setReceipts(receiptsData || []);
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
      r.receipt_number.toLowerCase().includes(search.toLowerCase()) ||
      r.customer_name.toLowerCase().includes(search.toLowerCase()) ||
      r.customer_phone.includes(search)
  );

  const handleDeleteFromList = async (e: React.MouseEvent, rec: any) => {
    e.stopPropagation();
    const ok = confirm(`⚠️ क्या आप रसीद #${rec.receipt_number} (${rec.customer_name}) को स्थायी रूप से हटाना चाहते हैं?\nयह क्रिया पूर्ववत नहीं की जा सकती।`);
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
          <p className="font-label-sm text-on-surface-variant">Quick search, view memo, print, and share bills</p>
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
          placeholder="खोजें (रसीद संख्या, ग्राहक नाम, मोबाइल)..."
          className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low rounded-lg text-sm text-on-surface border border-outline-variant focus:outline-none focus:ring-1 focus:ring-secondary"
        />
      </div>

      {loading ? (
        <div className="py-8 text-center text-on-surface-variant">रसीदें लोड हो रही हैं...</div>
      ) : filtered.length > 0 ? (
        <div className="space-y-3 mt-2">
          {filtered.map((rec) => {
            const waUrl = getWhatsAppShareUrl(rec, [], shop);
            const emailUrl = getEmailShareUrl(rec, [], shop);

            return (
              <div
                key={rec.id}
                className="p-space-md rounded-xl bg-surface-container-lowest border border-surface-container-low shadow-sm hover:border-secondary/40 transition-all"
              >
                {/* Clickable Header & Details */}
                <div
                  onClick={() => router.push(`/receipts/${rec.id}`)}
                  className="cursor-pointer"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-numeric-table font-bold text-on-surface text-base">
                          {rec.receipt_number}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            rec.payment_status === 'PAID'
                              ? 'bg-tertiary-fixed text-on-tertiary-fixed'
                              : rec.payment_status === 'PARTIAL'
                              ? 'bg-secondary-container text-on-secondary-container'
                              : 'bg-error-container text-error'
                          }`}
                        >
                          {rec.payment_status}
                        </span>
                      </div>
                      <div className="font-title-sm font-semibold text-on-surface mt-1 text-sm">
                        {rec.customer_name}
                      </div>
                      <div className="text-xs text-on-surface-variant mt-0.5">
                        {rec.customer_phone} • {rec.customer_address}
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="font-numeric-table font-bold text-title-sm block text-on-surface text-base">
                        ₹{Number(rec.grand_total).toLocaleString('en-IN')}
                      </span>
                      {Number(rec.due_balance) > 0 ? (
                        <span className="text-xs text-error font-medium block">
                          बाक़ी: ₹{Number(rec.due_balance).toLocaleString('en-IN')}
                        </span>
                      ) : (
                        <span className="text-xs text-on-tertiary-container font-medium block">पूर्ण जमा</span>
                      )}
                      <span className="text-[11px] text-outline block mt-0.5">
                        {new Date(rec.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                      </span>
                    </div>
                  </div>

                  {rec.first_item_name && (
                    <div className="mt-2 text-xs text-on-surface-variant flex items-center justify-between">
                      <span className="font-medium text-on-surface">
                        {rec.first_item_name} {rec.first_item_purity ? `(${rec.first_item_purity})` : ''}
                      </span>
                      <span className="text-outline">{rec.payment_mode}</span>
                    </div>
                  )}
                </div>

                {/* Dedicated Action Buttons Toolbar */}
                <div className="mt-3 pt-2.5 border-t border-surface-container flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-outline font-medium">
                    त्वरित कार्य (Actions):
                  </div>

                  <div className="flex items-center gap-2">
                    {/* View Memo Button */}
                    <Link
                      href={`/receipts/${rec.id}`}
                      className="px-3 py-1.5 rounded-lg bg-secondary text-on-secondary hover:bg-secondary/90 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
                    >
                      <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                      <span>पर्चा देखें</span>
                    </Link>

                    {/* WhatsApp Direct Link (Guaranteed unblocked) */}
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
                    >
                      <svg className="w-3.5 h-3.5 fill-white shrink-0" viewBox="0 0 24 24">
                        <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
                      </svg>
                      <span>WhatsApp</span>
                    </a>

                    {/* Email Direct Link */}
                    <a
                      href={emailUrl}
                      className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold flex items-center gap-1.5 border border-outline-variant/50 transition-all"
                    >
                      <svg className="w-3.5 h-3.5 fill-current text-secondary shrink-0" viewBox="0 0 24 24">
                        <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/>
                      </svg>
                      <span>Email</span>
                    </a>

                    {/* Copy Customer Isolated Receipt Link */}
                    <button
                      type="button"
                      onClick={() => {
                        const token = rec.public_token || rec.id;
                        const link = `${window.location.origin}/r/${token}`;
                        navigator.clipboard.writeText(link);
                        alert(`ग्राहक का सुरक्षित पर्चा लिंक कॉपी हो गया:\n${link}`);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold flex items-center gap-1 border border-outline-variant/50 transition-all"
                      title="ग्राहक का सुरक्षित डिजिटल रसीद लिंक कॉपी करें"
                    >
                      <span className="material-symbols-outlined text-[15px] text-secondary">link</span>
                      <span className="hidden sm:inline">ग्राहक लिंक</span>
                    </button>

                    {/* Delete Receipt (Admin Only) */}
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
