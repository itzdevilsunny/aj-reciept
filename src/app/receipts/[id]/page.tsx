'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { exportElementToPdf } from '@/lib/pdf-export';
import { shareBillOnWhatsApp, shareBillViaEmail, normalizeIndianPhone } from '@/lib/share-bill';

export default function ReceiptDetailPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Settlement modal state
  const [showSettle, setShowSettle] = useState(false);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMode, setSettleMode] = useState('Cash');
  const [settling, setSettling] = useState(false);

  // Share modal state
  const [shareType, setShareType] = useState<'whatsapp' | 'email' | null>(null);
  const [recipientInput, setRecipientInput] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 5000);
  };

  const fetchReceipt = () => {
    setLoading(true);
    fetch(`/api/receipts/${params.id}`)
      .then((res) => {
        if (!res.ok) throw new Error('Receipt not found');
        return res.json();
      })
      .then((resData) => {
        setData(resData);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchReceipt();
  }, [params.id]);

  const handlePrint = () => {
    window.print();
  };

  const handleExportPdf = async () => {
    if (!data?.receipt) return;
    const r = data.receipt;
    const filename = `${r.receipt_number}_${r.customer_name || 'Customer'}`.replace(/\s+/g, '_');
    await exportElementToPdf('jewelleryMemo', filename);
  };

  const handleWhatsApp = async (customPhone?: string) => {
    if (!data?.receipt) return;
    await shareBillOnWhatsApp({
      receipt: data.receipt,
      items: data.items || [],
      shop: data.shop,
      elementId: 'jewelleryMemo',
      overridePhone: customPhone,
      onToast: showToast,
    });
  };

  const handleEmail = async (customEmail?: string) => {
    if (!data?.receipt) return;
    await shareBillViaEmail({
      receipt: data.receipt,
      items: data.items || [],
      shop: data.shop,
      elementId: 'jewelleryMemo',
      recipientEmail: customEmail,
      onToast: showToast,
    });
  };

  const handleCopyCustomerLink = () => {
    if (!data?.receipt) return;
    const token = data.receipt.public_token || data.receipt.id;
    const link = `${window.location.origin}/r/${token}`;
    navigator.clipboard.writeText(link);
    showToast('ग्राहक का निजी लिंक कॉपी हुआ (Customer Link Copied)!');
  };

  const handleSettleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.receipt || !settleAmount || Number(settleAmount) <= 0) return;

    setSettling(true);
    try {
      const res = await fetch('/api/khata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: data.receipt.customer_id,
          amount: Number(settleAmount),
          payment_mode: settleMode,
          receipt_id: data.receipt.id,
          notes: `रसीद #${data.receipt.receipt_number} की बाक़ी जमा (${settleMode})`,
        }),
      });

      if (res.ok) {
        setShowSettle(false);
        fetchReceipt();
      } else {
        const errJson = await res.json();
        alert(errJson.error || 'भुगतान दर्ज करने में त्रुटि');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSettling(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-on-surface-variant font-label-md">
        रसीद लोड हो रही है (Loading receipt)...
      </div>
    );
  }

  if (error || !data?.receipt) {
    return (
      <div className="p-8 text-center">
        <p className="text-error font-title-sm mb-4">रसीद नहीं मिली (Receipt not found)</p>
        <Link href="/receipts" className="px-4 py-2 bg-secondary text-on-secondary rounded-lg">
          सभी रसीदें देखें
        </Link>
      </div>
    );
  }

  const { receipt, items = [], adjustments = [], shop } = data;

  return (
    <div className="flex flex-col w-full pb-28">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-inverse-surface text-inverse-on-surface px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2 no-print border border-outline-variant/30">
          <span className="material-symbols-outlined text-[18px] text-tertiary-fixed">info</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Quick Actions / Status Bar */}
      <div className="px-space-md py-space-sm bg-surface-container-low flex items-center justify-between shadow-sm no-print">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-secondary text-on-secondary">
            <span className="material-symbols-outlined text-[15px]">verified</span>
          </span>
          <span className="font-label-md text-label-md text-on-surface font-semibold">
            BIS Hallmark Certified • वैध रसीद
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-on-tertiary-container animate-pulse"></span>
          <span className="font-label-sm text-label-sm text-on-surface-variant font-medium">
            Synced with Khata
          </span>
        </div>
      </div>

      <div className="p-space-md">
        {/* Physical Stationary Style Cash Memo Voucher */}
        <div className="relative bg-surface-container-lowest rounded-xl shadow-md overflow-hidden border border-surface-container-low" id="jewelleryMemo">
          {/* Top Decorative Gradient Bar */}
          <div className="h-2 w-full bg-gradient-to-r from-secondary/80 via-secondary-container to-secondary"></div>

          {/* Masthead Header */}
          <div className="p-space-lg bg-surface-container-low text-center flex flex-col items-center relative">
            <div className="w-12 h-12 rounded-full bg-secondary text-on-secondary flex items-center justify-center font-bold text-lg mb-2 shadow-sm">
              AJ
            </div>
            <h2 className="font-headline-lg-mobile text-headline-lg-mobile font-semibold text-primary tracking-tight">
              {shop?.hindi_name || 'अनन्या ज्वेलर्स'}
            </h2>
            <p className="font-label-md text-label-md font-bold tracking-widest text-secondary uppercase -mt-0.5">
              {shop?.name || 'ANANYA JEWELLERS'}
            </p>
            <p className="font-body-md text-body-md text-on-surface-variant italic mt-0.5">
              Exclusive Gold, Silver &amp; Diamond Jewellery
            </p>

            {/* Address & Shop Details */}
            <div className="mt-2 text-center text-on-surface-variant font-label-sm text-label-sm space-y-0.5 max-w-xs">
              <p className="font-semibold text-on-surface">Prop: {shop?.proprietor || 'Arun Kumar (अरुण कुमार)'}</p>
              <p>{shop?.address || 'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109'}</p>
              <p className="flex items-center justify-center gap-1">
                <span className="material-symbols-outlined text-[12px] text-secondary">call</span>
                <span className="font-medium">{shop?.phone || '+91 7488545091'}</span>
                <span className="mx-1">•</span>
                <span>GSTIN: <span className="font-mono text-on-surface">{shop?.gstin || '10AABCA1234F1Z8'}</span></span>
              </p>
            </div>

            {/* BIS Hallmark Accreditation - Fixed Spacing & No Clipped Letters */}
            <div className="mt-2.5 inline-block px-3.5 py-1 rounded-full bg-secondary-fixed text-on-secondary-fixed shadow-sm">
              <div className="flex items-center justify-center space-x-1.5 whitespace-nowrap">
                <span className="text-secondary font-bold text-xs">★</span>
                <span className="text-[11px] font-bold tracking-normal uppercase whitespace-nowrap">
                  GOVT BIS HALLMARK &amp; HUID ACCREDITED RETAILER
                </span>
              </div>
            </div>
          </div>

          {/* Bill Meta Ledger Bar */}
          <div className="px-space-lg py-space-md bg-surface-container grid grid-cols-2 gap-y-2 gap-x-4 border-y border-surface-container-high">
            <div>
              <span className="block font-label-sm text-label-sm text-on-surface-variant">मेमो संख्या / Cash Memo</span>
              <span className="font-numeric-table text-numeric-table font-bold text-on-surface tracking-wide">
                {receipt.receipt_number}
              </span>
            </div>
            <div className="text-right">
              <span className="block font-label-sm text-label-sm text-on-surface-variant">दिनांक / Date &amp; Time</span>
              <span className="font-numeric-table text-numeric-table font-medium text-on-surface">
                {new Date(receipt.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
              </span>
            </div>
            <div>
              <span className="block font-label-sm text-label-sm text-on-surface-variant">ग्राहक का नाम / Customer</span>
              <span className="font-title-sm text-title-sm font-semibold text-on-surface">
                {receipt.customer_name}
              </span>
            </div>
            <div className="text-right">
              <span className="block font-label-sm text-label-sm text-on-surface-variant">संपर्क / Phone</span>
              <span className="font-numeric-table text-numeric-table font-semibold text-on-surface">
                {receipt.customer_phone}
              </span>
              <span className="font-label-sm text-label-sm text-on-surface-variant block truncate">
                {receipt.customer_address}
              </span>
            </div>
          </div>

          {/* Itemized Table Header */}
          <div className="px-space-md pt-space-md pb-space-xs bg-surface-container-lowest">
            <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm px-2 pb-2 border-b border-surface-container">
              <span className="w-1/2 font-semibold">विवरण (Description &amp; Purity)</span>
              <span className="w-1/4 text-right font-semibold">वजन / दर</span>
              <span className="w-1/4 text-right font-semibold">दाम (₹)</span>
            </div>

            {/* Line Items */}
            <div className="divide-y divide-surface-container-low">
              {items.map((item: any, idx: number) => (
                <div key={idx} className="p-space-sm flex items-start justify-between">
                  <div className="w-1/2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-title-sm font-semibold text-on-surface">{item.name}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-secondary-container text-on-secondary-container">
                        {item.purity}
                      </span>
                    </div>
                    {item.huid && (
                      <p className="font-label-sm text-label-sm text-on-surface-variant mt-0.5">
                        HUID: <span className="font-mono text-on-surface font-semibold">{item.huid}</span>
                      </p>
                    )}
                    <p className="text-xs text-outline">
                      मज़दूरी: ₹{item.making_charge_total} ({item.making_charge_type === 'flat' ? 'Flat' : `₹${item.making_charge_rate}/g`})
                    </p>
                  </div>
                  <div className="w-1/4 text-right">
                    <span className="font-numeric-table text-xs block text-on-surface">{item.net_weight} g</span>
                    <span className="font-numeric-table text-xs text-outline">@ ₹{item.metal_rate}/g</span>
                  </div>
                  <div className="w-1/4 text-right font-numeric-table font-semibold text-on-surface">
                    ₹{Number(item.total_price).toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>

            {/* Old Gold / Exchange Deductions */}
            {adjustments.length > 0 && (
              <div className="mt-2 pt-2 border-t border-surface-container">
                {adjustments.map((adj: any, idx: number) => (
                  <div key={idx} className="p-space-sm bg-error-container/10 rounded-lg flex justify-between items-center text-error">
                    <div>
                      <span className="font-label-sm font-semibold block">{adj.description}</span>
                      <span className="text-xs">
                        {adj.gross_weight}g • {adj.melting_purity_percent}% @ ₹{adj.rate_per_gram}/g
                      </span>
                    </div>
                    <span className="font-numeric-table font-bold">
                      -₹{Number(adj.credit_amount).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Invoice Summary Breakdown - Fixed Table Layout: All rows strictly aligned horizontally */}
          <div className="p-space-md bg-surface-container-low border-t border-surface-container">
            <table className="w-full max-w-md ml-auto border-collapse text-sm">
              <tbody>
                <tr>
                  <td className="py-1 text-on-surface-variant text-left whitespace-nowrap pr-4">
                    कुल धातु मूल्य (Metal Value):
                  </td>
                  <td className="py-1 font-numeric-table font-semibold text-right text-on-surface whitespace-nowrap">
                    ₹{Number(receipt.metal_value).toLocaleString('en-IN')}
                  </td>
                </tr>

                <tr>
                  <td className="py-1 text-on-surface-variant text-left whitespace-nowrap pr-4">
                    कुल मज़दूरी (Making Charges):
                  </td>
                  <td className="py-1 font-numeric-table font-semibold text-right text-on-surface whitespace-nowrap">
                    ₹{Number(receipt.making_charges).toLocaleString('en-IN')}
                  </td>
                </tr>

                {Number(receipt.exchange_deduction) > 0 && (
                  <tr className="text-error">
                    <td className="py-1 text-left whitespace-nowrap pr-4">
                      पुराना सोना कटौती (Exchange):
                    </td>
                    <td className="py-1 font-numeric-table font-semibold text-right whitespace-nowrap">
                      -₹{Number(receipt.exchange_deduction).toLocaleString('en-IN')}
                    </td>
                  </tr>
                )}

                {Number(receipt.discount) > 0 && (
                  <tr className="text-outline">
                    <td className="py-1 text-left whitespace-nowrap pr-4">
                      विशेष छूट (Discount):
                    </td>
                    <td className="py-1 font-numeric-table font-semibold text-right whitespace-nowrap">
                      -₹{Number(receipt.discount).toLocaleString('en-IN')}
                    </td>
                  </tr>
                )}

                <tr>
                  <td className="py-1 text-on-surface-variant text-left whitespace-nowrap pr-4">
                    GST @ 3% (CGST 1.5% + SGST 1.5%):
                  </td>
                  <td className="py-1 font-numeric-table font-semibold text-right text-on-surface whitespace-nowrap">
                    ₹{Number(receipt.gst_amount).toLocaleString('en-IN')}
                  </td>
                </tr>

                <tr className="border-t border-surface-container font-bold text-base text-on-surface">
                  <td className="pt-2 pb-1 text-left whitespace-nowrap pr-4">
                    कुल योग (Grand Total):
                  </td>
                  <td className="pt-2 pb-1 font-numeric-table text-right text-secondary text-lg whitespace-nowrap">
                    ₹{Number(receipt.grand_total).toLocaleString('en-IN')}
                  </td>
                </tr>

                <tr className="font-semibold text-on-tertiary-container">
                  <td className="py-1 text-left whitespace-nowrap pr-4">
                    प्राप्त राशि ({receipt.payment_mode}):
                  </td>
                  <td className="py-1 font-numeric-table text-right whitespace-nowrap">
                    ₹{Number(receipt.paid_amount).toLocaleString('en-IN')}
                  </td>
                </tr>

                {Number(receipt.due_balance) > 0 && (
                  <tr className="font-bold text-base text-error">
                    <td className="pt-1.5 pb-1 text-left whitespace-nowrap pr-4">
                      बकाया उधार (Balance Due):
                    </td>
                    <td className="pt-1.5 pb-1 font-numeric-table text-right text-lg whitespace-nowrap">
                      ₹{Number(receipt.due_balance).toLocaleString('en-IN')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Terms & Signatures */}
          <div className="p-space-md bg-surface-container-lowest border-t border-surface-container text-xs text-outline">
            <p>1. हॉलमार्क आभूषणों की शुद्धता भारत सरकार के बीआईएस (BIS) मानकों के अनुसार प्रमाणित है।</p>
            <p>2. यह कंप्यूटर जनित अधिकृत टैक्स चालान/पर्चा है।</p>

            <div className="flex justify-between items-end mt-8 pt-4">
              <div className="text-center">
                <div className="w-32 border-b border-outline mb-1"></div>
                <span>ग्राहक हस्ताक्षर</span>
              </div>
              <div className="text-center">
                <div className="w-32 border-b border-outline mb-1"></div>
                <span className="font-semibold text-on-surface">अनन्या ज्वेलर्स (अधिकृत)</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Action Strip */}
      <div className="fixed bottom-0 left-0 right-0 p-space-sm sm:p-space-md bg-surface-container-lowest/95 backdrop-blur-md border-t border-surface-container shadow-2xl z-40 max-w-3xl mx-auto flex flex-wrap sm:flex-nowrap gap-1.5 sm:gap-2 no-print">
        <button
          onClick={handlePrint}
          className="flex-1 min-w-[70px] py-2.5 px-2 rounded-xl bg-primary text-on-primary font-label-md font-semibold flex items-center justify-center gap-1.5 hover:bg-primary/90 transition-all text-xs"
        >
          <span className="material-symbols-outlined text-[17px]">print</span>
          <span>प्रिंट (Print)</span>
        </button>

        <button
          onClick={handleExportPdf}
          className="flex-1 min-w-[70px] py-2.5 px-2 rounded-xl bg-secondary text-on-secondary font-label-md font-semibold flex items-center justify-center gap-1.5 hover:bg-secondary/90 transition-all text-xs shadow-sm"
        >
          <span className="material-symbols-outlined text-[17px]">download</span>
          <span>PDF रसीद</span>
        </button>

        <button
          onClick={() => handleWhatsApp()}
          className="flex-1 min-w-[85px] py-2.5 px-2.5 rounded-xl bg-[#166534] text-white font-label-md font-semibold flex items-center justify-center gap-1.5 hover:bg-[#14532d] transition-all text-xs shadow-sm"
        >
          <svg className="w-4 h-4 fill-white shrink-0" viewBox="0 0 24 24">
            <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
          </svg>
          <span>WhatsApp</span>
        </button>

        <button
          onClick={() => handleEmail()}
          className="flex-1 min-w-[70px] py-2.5 px-2 rounded-xl bg-surface-container text-on-surface font-label-md font-semibold flex items-center justify-center gap-1.5 hover:bg-surface-container-high transition-all text-xs"
        >
          <svg className="w-4 h-4 fill-current text-secondary shrink-0" viewBox="0 0 24 24">
            <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/>
          </svg>
          <span>Email</span>
        </button>

        <button
          onClick={handleCopyCustomerLink}
          className="flex-1 min-w-[75px] py-2.5 px-2 rounded-xl bg-surface-container text-on-surface font-label-md font-semibold flex items-center justify-center gap-1.5 hover:bg-surface-container-high transition-all text-xs"
          title="ग्राहक का सुरक्षित डिजिटल रसीद लिंक कॉपी करें"
        >
          <span className="material-symbols-outlined text-[17px] text-secondary">link</span>
          <span>ग्राहक लिंक</span>
        </button>

        {Number(receipt.due_balance) > 0 && (
          <button
            onClick={() => {
              setSettleAmount(String(receipt.due_balance));
              setShowSettle(true);
            }}
            className="flex-1 min-w-[70px] py-2.5 px-2 rounded-xl bg-error-container text-error font-label-md font-semibold flex items-center justify-center gap-1 hover:bg-error-container/80 transition-all text-xs"
          >
            <span className="material-symbols-outlined text-[17px]">payments</span>
            <span>बाक़ी जमा</span>
          </button>
        )}
      </div>

      {/* Share Prompt Modal */}
      {shareType && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 no-print">
          <div className="bg-surface-container-lowest rounded-xl max-w-sm w-full p-5 shadow-2xl border border-surface-container">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-title-sm font-semibold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-secondary">
                  {shareType === 'whatsapp' ? 'chat' : 'mail'}
                </span>
                <span>{shareType === 'whatsapp' ? 'व्हाट्सएप पर भेजें' : 'ईमेल द्वारा भेजें'}</span>
              </h3>
              <button onClick={() => setShareType(null)} className="p-1 text-on-surface-variant">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <p className="text-xs text-on-surface-variant mb-3">
              {shareType === 'whatsapp'
                ? 'ग्राहक का 10-अंकों का मोबाइल नंबर दर्ज करें (उदा. 9835214789)'
                : 'ग्राहक की ईमेल आईडी दर्ज करें (उदा. customer@gmail.com)'}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (shareType === 'whatsapp') {
                  handleWhatsApp(recipientInput);
                } else {
                  handleEmail(recipientInput);
                }
                setShareType(null);
              }}
              className="space-y-3"
            >
              <div>
                <input
                  type={shareType === 'whatsapp' ? 'tel' : 'email'}
                  value={recipientInput}
                  onChange={(e) => setRecipientInput(e.target.value)}
                  placeholder={shareType === 'whatsapp' ? '10-digit mobile number' : 'customer@example.com'}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface border border-outline-variant focus:outline-none focus:border-secondary"
                  autoFocus
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (shareType === 'whatsapp') handleWhatsApp('');
                    else handleEmail('');
                    setShareType(null);
                  }}
                  className="flex-1 py-2 rounded-lg bg-surface-container font-label-sm text-xs text-on-surface"
                >
                  सीधे खोलें (Skip)
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-lg bg-secondary text-on-secondary font-label-sm text-xs font-semibold hover:bg-secondary/90 transition-all shadow-sm"
                >
                  भेजें (Send)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Settlement Modal */}
      {showSettle && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 no-print">
          <div className="bg-surface-container-lowest rounded-xl max-w-sm w-full p-5 shadow-2xl border border-surface-container">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-title-sm font-semibold text-on-surface">रसीद बाक़ी जमा करें</h3>
              <button onClick={() => setShowSettle(false)} className="p-1 text-on-surface-variant">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSettleSubmit} className="space-y-3">
              <div>
                <label className="block font-label-sm text-outline mb-1">जमा राशि ₹</label>
                <input
                  type="number"
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg font-numeric-table text-on-surface"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-outline mb-1">माध्यम (Mode)</label>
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

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSettle(false)}
                  className="flex-1 py-2 rounded-lg bg-surface-container font-label-md"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  disabled={settling}
                  className="flex-1 py-2 rounded-lg bg-secondary text-on-secondary font-label-md font-semibold"
                >
                  {settling ? 'दर्ज हो रहा है...' : 'जमा सहेजें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
