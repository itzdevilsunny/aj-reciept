'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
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

    fetch(`/api/public/receipts/${encodeURIComponent(token)}`)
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

  // Loading state
  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center space-y-3">
        <div className="w-10 h-10 border-3 border-secondary border-t-transparent rounded-full animate-spin" />
        <p className="font-semibold text-sm text-on-surface">रसीद लोड हो रही है...</p>
        <p className="text-xs text-outline">Ananya Jewellers Digital Cash Memo</p>
      </div>
    );
  }

  // 404 / Error State (Strict Isolation: cannot find or unauthorized)
  if (error || !data?.receipt) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-surface-container-lowest rounded-2xl shadow-lg border border-surface-container p-6 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-error-container/20 text-error flex items-center justify-center">
            <span className="material-symbols-outlined text-[32px]">receipt_long</span>
          </div>
          <div>
            <h1 className="text-xl font-bold text-on-surface">रसीद उपलब्ध नहीं है</h1>
            <p className="text-sm font-semibold text-secondary mt-0.5">Receipt Not Found</p>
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

  const { receipt, items = [], adjustments = [], shop } = data;
  const exchange = adjustments && adjustments.length > 0 ? adjustments[0] : null;

  const dateFormatted = receipt.created_at
    ? new Date(receipt.created_at).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';

  return (
    <div className="w-full max-w-3xl mx-auto py-2 px-2 sm:px-4 space-y-4 print:p-0 print:m-0 print:space-y-0 print:max-w-full">
      {/* Top Customer Action Bar (Only Download & Print - No Admin Nav) */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 bg-surface-container-lowest rounded-2xl shadow-sm border border-surface-container-low no-print">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-secondary-container/50 border border-secondary/30 flex items-center justify-center text-secondary font-bold text-sm">
            AJ
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-on-surface">डिजिटल पर्चा / Cash Memo</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                receipt.payment_status === 'PAID'
                  ? 'bg-secondary-container/40 text-on-secondary-fixed-variant'
                  : 'bg-error-container/20 text-error'
              }`}>
                {receipt.payment_status === 'PAID' ? '✓ PAID' : 'बाक़ी उधार (DUE)'}
              </span>
            </div>
            <p className="text-xs text-outline font-numeric-table font-semibold">
              रसीद संख्या: {receipt.receipt_number}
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
            <span>प्रिंट (Print)</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading}
            className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-secondary hover:bg-secondary/90 text-on-secondary font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>{downloading ? 'डाउनलोड हो रहा है...' : 'PDF डाउनलोड'}</span>
          </button>
        </div>
      </div>

      {/* Printable Bilingual Cash Memo Voucher */}
      <div
        id="customerVoucher"
        className="bg-surface-container-lowest rounded-2xl shadow-lg border border-surface-container-low overflow-hidden text-on-surface print:shadow-none print:border-none print:rounded-none"
      >
        {/* Top Architectural Decorative Bar */}
        <div className="h-2.5 w-full bg-gradient-to-r from-secondary/80 via-secondary-container to-secondary" />

        {/* Shop Masthead Header */}
        <div className="p-4 sm:p-5 bg-surface-container-low text-center flex flex-col items-center border-b border-surface-container">
          <div className="w-12 h-12 rounded-full bg-secondary text-on-secondary flex items-center justify-center font-bold text-lg mb-1.5 shadow-sm">
            AJ
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-primary tracking-tight">
            {shop?.hindi_name || 'अनन्या ज्वेलर्स'}
          </h2>
          <p className="text-xs sm:text-sm font-bold tracking-widest text-secondary uppercase mt-0.5">
            {shop?.name || 'ANANYA JEWELLERS'}
          </p>
          <p className="text-xs text-on-surface-variant italic mt-0.5">
            Exclusive Gold, Silver &amp; Diamond Jewellery
          </p>

          <div className="mt-2 text-center text-on-surface-variant text-xs space-y-0.5">
            <p className="font-semibold text-on-surface">
              Prop: {shop?.proprietor || 'Arun Kumar (अरुण कुमार)'}
            </p>
            <p>{shop?.address || 'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109'}</p>
            <p className="flex items-center justify-center gap-1.5 pt-0.5">
              <span className="material-symbols-outlined text-[13px] text-secondary">call</span>
              <span className="font-medium text-on-surface">{shop?.phone || '+91 7488545091'}</span>
              <span className="text-outline-variant">•</span>
              <span>GSTIN: <span className="font-mono text-on-surface font-semibold">{shop?.gstin || '10AABCA1234F1Z8'}</span></span>
            </p>
          </div>

          {/* BIS Hallmark Badge */}
          <div className="mt-2.5 inline-block px-3.5 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed shadow-sm">
            <div className="flex items-center justify-center space-x-1.5 whitespace-nowrap">
              <span className="text-secondary font-bold text-xs">★</span>
              <span className="text-[10px] font-bold tracking-normal uppercase whitespace-nowrap">
                GOVT BIS HALLMARK &amp; HUID ACCREDITED RETAILER
              </span>
            </div>
          </div>
        </div>

        {/* Bill Meta Bar */}
        <div className="px-4 py-3 bg-surface-container grid grid-cols-2 gap-y-2 gap-x-4 border-b border-surface-container-high text-xs">
          <div>
            <span className="block text-outline text-[11px]">मेमो संख्या / Cash Memo No:</span>
            <span className="font-numeric-table font-bold text-on-surface text-sm sm:text-base">
              {receipt.receipt_number}
            </span>
          </div>
          <div className="text-right">
            <span className="block text-outline text-[11px]">दिनांक / Date:</span>
            <span className="font-numeric-table font-semibold text-on-surface text-sm">
              {dateFormatted}
            </span>
          </div>
          <div>
            <span className="block text-outline text-[11px]">ग्राहक / Customer Name:</span>
            <span className="font-title-sm font-bold text-on-surface text-sm">
              {receipt.customer_name}
            </span>
          </div>
          <div className="text-right">
            <span className="block text-outline text-[11px]">संपर्क व पता:</span>
            <span className="font-numeric-table font-medium text-on-surface">
              {receipt.customer_phone || '-'}
            </span>
            <span className="block text-outline truncate text-[11px]">
              {receipt.customer_address || 'नौबतपुर'}
            </span>
          </div>
        </div>

        {/* Itemized Table */}
        <div className="p-3 sm:p-4 bg-surface-container-lowest">
          <div className="flex items-center justify-between text-on-surface-variant text-[11px] font-semibold border-b border-surface-container pb-2 mb-1 px-1">
            <span className="w-1/2">विवरण (Description &amp; Purity)</span>
            <span className="w-1/4 text-right">वज़न / दर</span>
            <span className="w-1/4 text-right">दाम (₹)</span>
          </div>

          <div className="divide-y divide-surface-container-low text-xs sm:text-sm">
            {items.map((it: any, idx: number) => (
              <div key={idx} className="py-2.5 px-1 flex items-start justify-between">
                <div className="w-1/2">
                  <div className="font-semibold text-on-surface flex items-center gap-1.5 flex-wrap">
                    <span>{it.name}</span>
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-secondary-container text-on-secondary-container">
                      {it.purity}
                    </span>
                  </div>
                  {it.huid && (
                    <span className="text-[11px] text-outline block mt-0.5">
                      HUID: <span className="font-mono text-on-surface font-semibold">{it.huid}</span>
                    </span>
                  )}
                  {Number(it.making_charge_total || 0) > 0 && (
                    <span className="text-[11px] text-outline block">
                      मज़दूरी: ₹{Number(it.making_charge_total).toLocaleString('en-IN')}
                      {it.making_charge_type === 'per_gram' && ` (₹${it.making_charge_rate}/g)`}
                    </span>
                  )}
                </div>
                <div className="w-1/4 text-right">
                  <span className="font-numeric-table font-semibold block text-on-surface">
                    {it.net_weight} g
                  </span>
                  <span className="font-numeric-table text-xs text-outline">
                    @ ₹{Number(it.metal_rate).toLocaleString('en-IN')}/g
                  </span>
                </div>
                <div className="w-1/4 text-right font-numeric-table font-bold text-on-surface text-sm sm:text-base">
                  ₹{Number(it.total_price).toLocaleString('en-IN')}
                </div>
              </div>
            ))}
          </div>

          {/* Old Gold Return (If any) */}
          {exchange && Number(exchange.credit_amount || 0) > 0 && (
            <div className="mt-2 pt-2 border-t border-surface-container text-xs flex justify-between items-center text-error px-1">
              <div>
                <span className="font-semibold block">{exchange.description || 'पुराना सोना वापसी (Old Gold Return)'}</span>
                <span className="text-[11px]">
                  {exchange.gross_weight}g • {exchange.melting_purity_percent}% @ ₹{exchange.rate_per_gram}/g
                </span>
              </div>
              <span className="font-numeric-table font-bold text-sm">
                -₹{Number(exchange.credit_amount).toLocaleString('en-IN')}
              </span>
            </div>
          )}
        </div>

        {/* Financial Totals Table */}
        <div className="p-4 bg-surface-container-low border-t border-surface-container text-xs sm:text-sm">
          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className="py-1 text-on-surface-variant text-left">कुल धातु मूल्य (Metal Value):</td>
                <td className="py-1 font-numeric-table font-semibold text-right text-on-surface">
                  ₹{Number(receipt.metal_value || 0).toLocaleString('en-IN')}
                </td>
              </tr>
              <tr>
                <td className="py-1 text-on-surface-variant text-left">कुल मज़दूरी (Making Charges):</td>
                <td className="py-1 font-numeric-table font-semibold text-right text-on-surface">
                  ₹{Number(receipt.making_charges || 0).toLocaleString('en-IN')}
                </td>
              </tr>
              {Number(receipt.exchange_deduction || 0) > 0 && (
                <tr className="text-error">
                  <td className="py-1 text-left">पुराना सोना कटौती (Exchange Credit):</td>
                  <td className="py-1 font-numeric-table font-semibold text-right">
                    -₹{Number(receipt.exchange_deduction).toLocaleString('en-IN')}
                  </td>
                </tr>
              )}
              {Number(receipt.discount || 0) > 0 && (
                <tr className="text-outline">
                  <td className="py-1 text-left">विशेष छूट (Special Discount):</td>
                  <td className="py-1 font-numeric-table font-semibold text-right">
                    -₹{Number(receipt.discount).toLocaleString('en-IN')}
                  </td>
                </tr>
              )}
              {Number(receipt.gst_amount || 0) > 0 && (
                <tr>
                  <td className="py-1 text-on-surface-variant text-left">GST @ 3% (1.5% CGST + 1.5% SGST):</td>
                  <td className="py-1 font-numeric-table font-semibold text-right text-on-surface">
                    ₹{Number(receipt.gst_amount).toLocaleString('en-IN')}
                  </td>
                </tr>
              )}
              <tr className="border-t border-surface-container-high font-bold text-base">
                <td className="pt-2 pb-1 text-left text-on-surface">कुल देय राशि (Grand Total):</td>
                <td className="pt-2 pb-1 font-numeric-table text-right text-secondary text-lg">
                  ₹{Number(receipt.grand_total || 0).toLocaleString('en-IN')}
                </td>
              </tr>
              <tr className="font-semibold text-on-tertiary-container">
                <td className="py-1 text-left">प्राप्त राशि (Paid - {receipt.payment_mode}):</td>
                <td className="py-1 font-numeric-table text-right">
                  ₹{Number(receipt.paid_amount || 0).toLocaleString('en-IN')}
                </td>
              </tr>
              {Number(receipt.due_balance || 0) > 0 && (
                <tr className="font-bold text-base text-error">
                  <td className="pt-1.5 pb-1 text-left">बकाया उधार (Balance Due):</td>
                  <td className="pt-1.5 pb-1 font-numeric-table text-right text-lg">
                    ₹{Number(receipt.due_balance).toLocaleString('en-IN')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Terms & Signatures */}
        <div className="p-4 bg-surface-container-lowest border-t border-surface-container text-[11px] text-outline space-y-1">
          <p>1. हॉलमार्क आभूषणों की शुद्धता भारत सरकार के बीआईएस (BIS) मानकों के अनुसार प्रमाणित है।</p>
          <p>2. यह कंप्यूटर जनित अधिकृत डिजिटल टैक्स चालान/पर्चा है।</p>
          <div className="pt-6 pb-2 flex justify-between items-end text-xs">
            <div className="text-center">
              <div className="border-t border-dashed border-outline-variant w-32 mx-auto pt-1 text-outline">
                ग्राहक हस्ताक्षर
              </div>
            </div>
            <div className="text-center">
              <div className="border-t border-dashed border-secondary w-36 mx-auto pt-1 font-semibold text-secondary">
                कृते अनन्या ज्वेलर्स
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Security Footer Note */}
      <div className="text-center text-xs text-outline no-print py-2">
        <span>धन्यवाद! पुनः पधारें • Ananya Jewellers, Naubatpur</span>
      </div>
    </div>
  );
}
