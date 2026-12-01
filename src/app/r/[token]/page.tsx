'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import JewelleryMemoVoucher from '@/components/JewelleryMemoVoucher';
import { exportElementToPdf } from '@/lib/pdf-export';

export default function CustomerReceiptViewPage() {
  const params = useParams();
  const token = params?.token as string;

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('अमान्य रसीद लिंक (Invalid link)');
      setLoading(false);
      return;
    }

    fetch(`/api/public/receipts/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'रसीद नहीं मिली (Receipt not found)');
        }
        return res.json();
      })
      .then((json) => {
        setData(json);
      })
      .catch((err) => {
        setError(err.message || 'रसीद लोड करने में असमर्थ');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [token]);

  const handleDownloadPdf = async () => {
    if (!data?.receipt) return;
    setDownloading(true);
    try {
      const filename = `${data.receipt.receipt_number}_${data.receipt.customer_name || 'Receipt'}`;
      await exportElementToPdf('customerVoucher', filename);
    } catch (e: any) {
      alert(e.message || 'PDF डाउनलोड करने में त्रुटि हुई');
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center space-y-3">
        <div className="w-10 h-10 border-3 border-secondary border-t-transparent rounded-full animate-spin" />
        <p className="font-semibold text-sm text-on-surface">रसीद लोड हो रही है...</p>
        <p className="text-xs text-outline">Ananya Jewellers Digital Cash Memo</p>
      </div>
    );
  }

  // Strict 404 Isolation State
  if (error || !data?.receipt) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-surface-container-lowest rounded-2xl shadow-lg border border-surface-container p-6 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-error-container/20 text-error flex items-center justify-center">
            <span className="material-symbols-outlined text-[32px]">receipt_long</span>
          </div>
          <div>
            <h1 className="text-xl font-bold text-on-surface">रसीद उपलब्ध नहीं है</h1>
            <p className="text-sm font-semibold text-secondary mt-0.5">404 • Receipt Not Found</p>
            <p className="text-xs text-outline mt-2 leading-relaxed">
              यह रसीद लिंक अमान्य है अथवा इसे हटा दिया गया है। कृपया अपने बिल या WhatsApp संदेश में दिए गए सही लिंक की जांच करें।
            </p>
          </div>
          <div className="pt-3 border-t border-surface-container text-xs text-on-surface-variant space-y-1">
            <p className="font-semibold">अनन्या ज्वेलर्स • नौबतपुर, पटना</p>
            <p>संपर्क: +91 7488545091</p>
          </div>
        </div>
      </div>
    );
  }

  const { receipt, items = [], shop } = data;
  const finalDues = Number(receipt.final_dues ?? receipt.due_balance ?? 0);

  return (
    <div className="w-full max-w-4xl mx-auto py-2 px-2 sm:px-4 space-y-4 print:p-0 print:m-0 print:space-y-0 print:max-w-full">
      {/* Top Customer Action Bar (ONLY Download PDF & Print Receipt - Strict Read-Only Isolation) */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 bg-surface-container-lowest rounded-2xl shadow-sm border border-surface-container-low no-print">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-secondary-container/50 border border-secondary/30 flex items-center justify-center text-secondary font-bold text-sm">
            AJ
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-on-surface">
                {receipt.memo_type || 'CASH MEMO'} #{receipt.receipt_number}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  finalDues <= 0
                    ? 'bg-secondary-container/40 text-on-secondary-fixed-variant'
                    : 'bg-error-container/20 text-error'
                }`}
              >
                {finalDues <= 0 ? '✓ PAID' : `बाक़ी: ₹${finalDues.toLocaleString('en-IN')}`}
              </span>
            </div>
            <p className="text-xs text-outline">
              अनन्या ज्वेलर्स • अधिकृत डिजिटल रसीद (Read-Only Customer Copy)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm"
          >
            <span className="material-symbols-outlined text-[18px]">print</span>
            <span>प्रिंट (Print Receipt)</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading}
            className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-secondary hover:bg-secondary/90 text-on-secondary font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>{downloading ? 'डाउनलोड हो रहा है...' : 'Download PDF'}</span>
          </button>
        </div>
      </div>

      {/* Computerized Jewellery Cash Memo Voucher */}
      <JewelleryMemoVoucher id="customerVoucher" shop={shop} receipt={receipt} items={items} />

      <div className="text-center text-xs text-outline no-print py-2">
        <span>धन्यवाद! पुनः पधारें • Ananya Jewellers, Naubatpur, Patna</span>
      </div>
    </div>
  );
}
