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

  // Edit modal state (Admin only)
  const [showEdit, setShowEdit] = useState(false);
  const [editForm, setEditForm] = useState<any>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);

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

  // Open Edit Modal
  const openEditModal = () => {
    if (!data?.receipt) return;
    const r = data.receipt;
    setEditForm({
      customer_name: r.customer_name || '',
      customer_phone: r.customer_phone || '',
      customer_address: r.customer_address || '',
      items: (data.items || []).map((it: any) => ({
        id: it.id,
        name: it.name,
        purity: it.purity,
        huid: it.huid || '',
        gross_weight: it.gross_weight,
        net_weight: it.net_weight,
        metal_rate: it.metal_rate,
        making_charge_type: it.making_charge_type || 'per_gram',
        making_charge_rate: it.making_charge_rate || 0,
      })),
      discount: r.discount || 0,
      paid_amount: r.paid_amount || 0,
      payment_mode: r.payment_mode || 'Cash',
      apply_gst: Number(r.gst_amount || 0) > 0,
      notes: r.notes || '',
    });
    setShowEdit(true);
  };

  // Save Edit
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm || !data?.receipt) return;

    if (!editForm.customer_name?.trim()) {
      alert('कृपया ग्राहक का नाम भरें');
      return;
    }

    setSavingEdit(true);
    try {
      const res = await fetch(`/api/receipts/${data.receipt.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'संशोधन विफल');

      showToast('रसीद सफलतापूर्वक संशोधित हुई!');
      setShowEdit(false);
      fetchReceipt();
    } catch (err: any) {
      alert(err.message || 'त्रुटि हुई');
    } finally {
      setSavingEdit(false);
    }
  };

  // Delete Receipt (Admin Only)
  const handleDeleteReceipt = async () => {
    if (!data?.receipt) return;
    const ok = confirm(
      `⚠️ सावधानी (Warning):\nक्या आप रसीद #${data.receipt.receipt_number} (${data.receipt.customer_name}) को स्थायी रूप से हटाना चाहते हैं?\nयह क्रिया पूर्ववत नहीं की जा सकती।`
    );
    if (!ok) return;

    setDeleting(true);
    try {
      const res = await fetch(`/api/receipts/${data.receipt.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'हटाने में विफल');

      alert(`रसीद #${data.receipt.receipt_number} हटा दी गई है।`);
      router.push('/receipts');
    } catch (err: any) {
      alert(err.message || 'रसीद हटाने में त्रुटि हुई');
      setDeleting(false);
    }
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
        <Link href="/receipts" className="text-secondary font-bold hover:underline">
          ← सभी रसीदें देखें
        </Link>
      </div>
    );
  }

  const { receipt, items = [], adjustments = [], shop } = data;
  const exchange = adjustments && adjustments.length > 0 ? adjustments[0] : null;

  // Edit form live calculations
  let editMetalTotal = 0;
  let editMakingTotal = 0;
  if (editForm?.items) {
    editForm.items.forEach((it: any) => {
      const wt = Number(it.net_weight || it.gross_weight || 0);
      const rate = Number(it.metal_rate || 0);
      editMetalTotal += Math.round(wt * rate);
      const mRate = Number(it.making_charge_rate || 0);
      if (it.making_charge_type === 'flat') {
        editMakingTotal += mRate;
      } else {
        editMakingTotal += Math.round(wt * mRate);
      }
    });
  }
  const editSubtotal = Math.max(0, editMetalTotal + editMakingTotal - Number(editForm?.discount || 0));
  const editGst = editForm?.apply_gst ? Math.round(editSubtotal * 0.03) : 0;
  const editGrandTotal = editSubtotal + editGst;
  const editDue = Math.max(0, editGrandTotal - Number(editForm?.paid_amount || 0));

  return (
    <div className="flex flex-col w-full pb-32 print:pb-0 print:p-0">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-inverse-surface text-inverse-on-surface px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2 no-print border border-outline-variant/30 animate-fadeIn">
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
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openEditModal}
            className="px-2.5 py-1 rounded-lg bg-surface-container text-on-surface text-xs font-semibold flex items-center gap-1 hover:bg-surface-container-high transition-all"
            title="रसीद संपादित करें"
          >
            <span className="material-symbols-outlined text-[15px] text-secondary">edit</span>
            <span>सुधारें</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteReceipt}
            disabled={deleting}
            className="px-2.5 py-1 rounded-lg bg-error-container/20 text-error text-xs font-semibold flex items-center gap-1 hover:bg-error-container/40 transition-all border border-error/20"
            title="रसीद हटाएं"
          >
            <span className="material-symbols-outlined text-[15px]">delete</span>
            <span>{deleting ? 'हटाया जा रहा है...' : 'हटाएं'}</span>
          </button>
        </div>
      </div>

      <div className="p-space-md print:p-0">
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

            {/* BIS Hallmark Accreditation */}
            <div className="mt-3 inline-block px-4 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-label-sm text-label-sm font-semibold tracking-wider uppercase">
              ★ Govt BIS Hallmark &amp; HUID Accredited Retailer
            </div>
          </div>

          {/* Metadata Ledger Bar */}
          <div className="px-space-md py-space-sm bg-surface-container grid grid-cols-2 gap-y-2 gap-x-4 border-b border-surface-container-high text-xs">
            <div>
              <span className="block text-outline text-[11px]">मेमो संख्या / Cash Memo:</span>
              <span className="font-numeric-table font-bold text-on-surface text-sm sm:text-base">{receipt.receipt_number}</span>
            </div>
            <div className="text-right">
              <span className="block text-outline text-[11px]">दिनांक / Date:</span>
              <span className="font-numeric-table font-semibold text-on-surface">
                {new Date(receipt.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
              </span>
            </div>
            <div>
              <span className="block text-outline text-[11px]">ग्राहक / Customer Name:</span>
              <span className="font-title-sm font-bold text-on-surface">{receipt.customer_name}</span>
            </div>
            <div className="text-right">
              <span className="block text-outline text-[11px]">संपर्क व पता:</span>
              <span className="font-numeric-table font-medium text-on-surface">{receipt.customer_phone || '-'}</span>
              <span className="block text-outline truncate text-[11px]">{receipt.customer_address || 'नौबतपुर'}</span>
            </div>
          </div>

          {/* Itemized Table */}
          <div className="p-space-md bg-surface-container-lowest">
            <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm border-b border-surface-container pb-2 mb-2 font-semibold">
              <span className="w-1/2">विवरण (Description &amp; Purity)</span>
              <span className="w-1/4 text-right">वज़न / दर</span>
              <span className="w-1/4 text-right">दाम (₹)</span>
            </div>

            <div className="divide-y divide-surface-container-low text-xs sm:text-sm">
              {items.map((it: any, i: number) => (
                <div key={i} className="py-2.5 flex items-start justify-between">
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
                        {it.making_charge_type === 'per_gram' ? ` (₹${it.making_charge_rate}/g)` : ' (एकमुश्त)'}
                      </span>
                    )}
                  </div>
                  <div className="w-1/4 text-right">
                    <span className="font-numeric-table font-semibold block text-on-surface">{it.net_weight} g</span>
                    <span className="font-numeric-table text-xs text-outline">@ ₹{Number(it.metal_rate).toLocaleString('en-IN')}/g</span>
                  </div>
                  <div className="w-1/4 text-right font-numeric-table font-bold text-on-surface text-sm sm:text-base">
                    ₹{Number(it.total_price).toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>

            {/* Old Gold Return Adjustment */}
            {exchange && Number(exchange.credit_amount || 0) > 0 && (
              <div className="mt-2 pt-2 border-t border-surface-container text-xs flex justify-between items-center text-error">
                <div>
                  <span className="font-semibold block">{exchange.description || 'Old Gold Return'}</span>
                  <span className="text-[11px]">{exchange.gross_weight}g • {exchange.melting_purity_percent}% @ ₹{exchange.rate_per_gram}/g</span>
                </div>
                <span className="font-numeric-table font-bold text-sm">-₹{Number(exchange.credit_amount).toLocaleString('en-IN')}</span>
              </div>
            )}
          </div>

          {/* Financial Breakdown Table */}
          <div className="p-space-md bg-surface-container-low border-t border-surface-container text-xs sm:text-sm">
            <table className="w-full border-collapse">
              <tbody>
                <tr>
                  <td className="py-1 text-on-surface-variant text-left">कुल धातु मूल्य:</td>
                  <td className="py-1 font-numeric-table font-semibold text-right text-on-surface">
                    ₹{Number(receipt.metal_value || 0).toLocaleString('en-IN')}
                  </td>
                </tr>
                <tr>
                  <td className="py-1 text-on-surface-variant text-left">कुल मज़दूरी:</td>
                  <td className="py-1 font-numeric-table font-semibold text-right text-on-surface">
                    ₹{Number(receipt.making_charges || 0).toLocaleString('en-IN')}
                  </td>
                </tr>
                {Number(receipt.exchange_deduction || 0) > 0 && (
                  <tr className="text-error">
                    <td className="py-1 text-left">पुराना सोना कटौती:</td>
                    <td className="py-1 font-numeric-table font-semibold text-right">
                      -₹{Number(receipt.exchange_deduction).toLocaleString('en-IN')}
                    </td>
                  </tr>
                )}
                {Number(receipt.discount || 0) > 0 && (
                  <tr className="text-outline">
                    <td className="py-1 text-left">विशेष छूट:</td>
                    <td className="py-1 font-numeric-table font-semibold text-right">
                      -₹{Number(receipt.discount).toLocaleString('en-IN')}
                    </td>
                  </tr>
                )}
                {Number(receipt.gst_amount || 0) > 0 && (
                  <tr>
                    <td className="py-1 text-on-surface-variant text-left">GST @ 3%:</td>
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
                  <td className="py-1 text-left">प्राप्त राशि ({receipt.payment_mode}):</td>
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
      <div className="fixed bottom-0 left-0 right-0 p-space-sm sm:p-space-md bg-surface-container-lowest/95 backdrop-blur-md border-t border-surface-container shadow-2xl z-40 max-w-4xl mx-auto flex flex-wrap sm:flex-nowrap gap-1.5 sm:gap-2 no-print">
        <button
          onClick={handlePrint}
          className="flex-1 min-w-[70px] py-2.5 px-2 rounded-xl bg-primary text-on-primary font-semibold flex items-center justify-center gap-1.5 hover:bg-primary/90 transition-all text-xs"
        >
          <span className="material-symbols-outlined text-[17px]">print</span>
          <span>प्रिंट</span>
        </button>

        <button
          onClick={handleExportPdf}
          className="flex-1 min-w-[70px] py-2.5 px-2 rounded-xl bg-secondary text-on-secondary font-semibold flex items-center justify-center gap-1.5 hover:bg-secondary/90 transition-all text-xs shadow-sm"
        >
          <span className="material-symbols-outlined text-[17px]">download</span>
          <span>PDF</span>
        </button>

        <button
          onClick={() => handleWhatsApp()}
          className="flex-1 min-w-[85px] py-2.5 px-2.5 rounded-xl bg-[#166534] text-white font-semibold flex items-center justify-center gap-1.5 hover:bg-[#14532d] transition-all text-xs shadow-sm"
        >
          <svg className="w-4 h-4 fill-white shrink-0" viewBox="0 0 24 24">
            <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
          </svg>
          <span>WhatsApp</span>
        </button>

        <button
          onClick={() => handleEmail()}
          className="flex-1 min-w-[70px] py-2.5 px-2 rounded-xl bg-surface-container text-on-surface font-semibold flex items-center justify-center gap-1.5 hover:bg-surface-container-high transition-all text-xs"
        >
          <svg className="w-4 h-4 fill-current text-secondary shrink-0" viewBox="0 0 24 24">
            <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/>
          </svg>
          <span>Email</span>
        </button>

        <button
          onClick={handleCopyCustomerLink}
          className="flex-1 min-w-[75px] py-2.5 px-2 rounded-xl bg-surface-container text-on-surface font-semibold flex items-center justify-center gap-1.5 hover:bg-surface-container-high transition-all text-xs"
          title="ग्राहक का सुरक्षित डिजिटल रसीद लिंक कॉपी करें"
        >
          <span className="material-symbols-outlined text-[17px] text-secondary">link</span>
          <span>ग्राहक लिंक</span>
        </button>

        <button
          onClick={openEditModal}
          className="flex-1 min-w-[70px] py-2.5 px-2 rounded-xl bg-secondary-container/60 hover:bg-secondary-container text-on-secondary-fixed-variant font-bold flex items-center justify-center gap-1 transition-all text-xs"
          title="रसीद विवरण संशोधित करें"
        >
          <span className="material-symbols-outlined text-[17px]">edit_note</span>
          <span>सुधारें</span>
        </button>

        {Number(receipt.due_balance) > 0 && (
          <button
            onClick={() => {
              setSettleAmount(String(receipt.due_balance));
              setShowSettle(true);
            }}
            className="flex-1 min-w-[70px] py-2.5 px-2 rounded-xl bg-error-container text-error font-semibold flex items-center justify-center gap-1 hover:bg-error-container/80 transition-all text-xs"
          >
            <span className="material-symbols-outlined text-[17px]">payments</span>
            <span>बाक़ी जमा</span>
          </button>
        )}

        <button
          onClick={handleDeleteReceipt}
          disabled={deleting}
          className="py-2.5 px-2.5 rounded-xl bg-error/10 hover:bg-error/20 text-error font-semibold flex items-center justify-center transition-all text-xs"
          title="रसीद स्थायी रूप से हटाएं"
        >
          <span className="material-symbols-outlined text-[17px]">delete</span>
        </button>
      </div>

      {/* Admin Edit Receipt Modal */}
      {showEdit && editForm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 no-print overflow-y-auto animate-fadeIn">
          <div className="bg-surface-container-lowest rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-surface-container my-8 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-surface-container">
              <div>
                <h3 className="font-bold text-base text-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-secondary text-[20px]">edit_document</span>
                  <span>रसीद संशोधन (Edit Cash Memo #{receipt.receipt_number})</span>
                </h3>
                <p className="text-xs text-outline mt-0.5">केवल व्यवस्थापक (Shop Owner Only)</p>
              </div>
              <button
                type="button"
                onClick={() => setShowEdit(false)}
                className="p-1 rounded-lg text-outline hover:text-on-surface hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              {/* Customer Info */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-outline mb-1">ग्राहक नाम *</label>
                  <input
                    type="text"
                    required
                    value={editForm.customer_name}
                    onChange={(e) => setEditForm({ ...editForm, customer_name: e.target.value })}
                    className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-outline mb-1">मोबाइल नंबर</label>
                  <input
                    type="text"
                    value={editForm.customer_phone}
                    onChange={(e) => setEditForm({ ...editForm, customer_phone: e.target.value })}
                    className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-outline mb-1">पता / गाँव</label>
                  <input
                    type="text"
                    value={editForm.customer_address}
                    onChange={(e) => setEditForm({ ...editForm, customer_address: e.target.value })}
                    className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                  />
                </div>
              </div>

              {/* Items List */}
              <div className="space-y-3 pt-2 border-t border-surface-container">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-on-surface">आभूषण सूची (Items)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditForm({
                        ...editForm,
                        items: [
                          ...editForm.items,
                          {
                            id: `item_${Date.now()}`,
                            name: 'Gold Ornament (स्वर्ण आभूषण)',
                            purity: '22K (916)',
                            gross_weight: 8,
                            net_weight: 8,
                            metal_rate: 6680,
                            making_charge_type: 'per_gram',
                            making_charge_rate: 500,
                          },
                        ],
                      });
                    }}
                    className="text-xs font-bold text-secondary flex items-center gap-0.5 hover:underline"
                  >
                    <span className="material-symbols-outlined text-[14px]">add</span>
                    <span>+ आभूषण जोड़ें</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {editForm.items.map((item: any, idx: number) => (
                    <div key={idx} className="p-3 rounded-xl bg-surface-container-low border border-surface-container space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-secondary">आभूषण #{idx + 1}</span>
                        {editForm.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const newItems = editForm.items.filter((_: any, i: number) => i !== idx);
                              setEditForm({ ...editForm, items: newItems });
                            }}
                            className="text-error p-1 rounded hover:bg-error-container/20 text-xs"
                            title="हटाएं"
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-12 gap-2">
                        <div className="col-span-7">
                          <label className="block text-[11px] text-outline mb-0.5">विवरण (Name)</label>
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => {
                              const updated = [...editForm.items];
                              updated[idx].name = e.target.value;
                              setEditForm({ ...editForm, items: updated });
                            }}
                            className="w-full px-2 py-1.5 bg-surface-container-lowest rounded text-sm text-on-surface"
                          />
                        </div>
                        <div className="col-span-5">
                          <label className="block text-[11px] text-outline mb-0.5">शुद्धता</label>
                          <select
                            value={item.purity}
                            onChange={(e) => {
                              const updated = [...editForm.items];
                              updated[idx].purity = e.target.value;
                              setEditForm({ ...editForm, items: updated });
                            }}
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

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[11px] text-outline mb-0.5">वज़न (g)</label>
                          <input
                            type="number"
                            step="0.001"
                            value={item.net_weight || ''}
                            onChange={(e) => {
                              const updated = [...editForm.items];
                              const val = Number(e.target.value);
                              updated[idx].net_weight = val;
                              updated[idx].gross_weight = val;
                              setEditForm({ ...editForm, items: updated });
                            }}
                            className="w-full px-2 py-1.5 bg-surface-container-lowest rounded text-sm font-numeric-table font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-outline mb-0.5">भाव (₹/g)</label>
                          <input
                            type="number"
                            value={item.metal_rate || ''}
                            onChange={(e) => {
                              const updated = [...editForm.items];
                              updated[idx].metal_rate = Number(e.target.value);
                              setEditForm({ ...editForm, items: updated });
                            }}
                            className="w-full px-2 py-1.5 bg-surface-container-lowest rounded text-sm font-numeric-table font-semibold"
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-0.5">
                            <label className="text-[11px] text-outline">मज़दूरी</label>
                            <button
                              type="button"
                              onClick={() => {
                                const updated = [...editForm.items];
                                updated[idx].making_charge_type =
                                  item.making_charge_type === 'flat' ? 'per_gram' : 'flat';
                                setEditForm({ ...editForm, items: updated });
                              }}
                              className="text-[10px] text-secondary font-bold hover:underline"
                            >
                              {item.making_charge_type === 'flat' ? 'एकमुश्त' : '₹/g'}
                            </button>
                          </div>
                          <input
                            type="number"
                            value={item.making_charge_rate || ''}
                            onChange={(e) => {
                              const updated = [...editForm.items];
                              updated[idx].making_charge_rate = Number(e.target.value);
                              setEditForm({ ...editForm, items: updated });
                            }}
                            className="w-full px-2 py-1.5 bg-surface-container-lowest rounded text-sm font-numeric-table"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment & Adjustments */}
              <div className="pt-2 border-t border-surface-container space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-outline mb-1">विशेष छूट (₹)</label>
                    <input
                      type="number"
                      value={editForm.discount || ''}
                      onChange={(e) => setEditForm({ ...editForm, discount: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-surface-container-low rounded-lg text-sm text-on-surface"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-outline mb-1">भुगतान माध्यम</label>
                    <select
                      value={editForm.payment_mode}
                      onChange={(e) => setEditForm({ ...editForm, payment_mode: e.target.value })}
                      className="w-full px-3 py-1.5 bg-surface-container-low rounded-lg text-sm text-on-surface"
                    >
                      <option value="Cash">रोकड़ (Cash)</option>
                      <option value="UPI">UPI / QR कोड</option>
                      <option value="Card">कार्ड (Card)</option>
                      <option value="Bank">बैंक RTGS/NEFT</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-outline mb-1">GST 3%</label>
                    <button
                      type="button"
                      onClick={() => setEditForm({ ...editForm, apply_gst: !editForm.apply_gst })}
                      className={`w-full py-1.5 rounded-lg text-xs font-bold transition-all ${
                        editForm.apply_gst
                          ? 'bg-secondary text-on-secondary'
                          : 'bg-surface-container-low text-on-surface-variant'
                      }`}
                    >
                      {editForm.apply_gst ? 'लागू (+3% GST)' : 'शामिल (0% GST)'}
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-xs font-bold text-on-surface">प्राप्त राशि (Paid) ₹</label>
                      <button
                        type="button"
                        onClick={() => setEditForm({ ...editForm, paid_amount: editGrandTotal })}
                        className="text-[11px] text-secondary font-bold hover:underline"
                      >
                        पूरा भुगतान
                      </button>
                    </div>
                    <input
                      type="number"
                      value={editForm.paid_amount === 0 ? '0' : editForm.paid_amount || ''}
                      onChange={(e) => setEditForm({ ...editForm, paid_amount: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 bg-surface-container-lowest rounded-lg font-numeric-table font-bold text-sm text-on-surface"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-xs font-bold text-error">बकाया उधार (Due) ₹</label>
                      <button
                        type="button"
                        onClick={() => setEditForm({ ...editForm, paid_amount: 0 })}
                        className="text-[11px] text-error font-bold hover:underline"
                      >
                        पूरा उधार
                      </button>
                    </div>
                    <input
                      type="number"
                      value={editDue === 0 ? '0' : editDue || ''}
                      onChange={(e) => {
                        const due = Number(e.target.value);
                        setEditForm({ ...editForm, paid_amount: Math.max(0, editGrandTotal - due) });
                      }}
                      className="w-full px-3 py-1.5 bg-surface-container-lowest rounded-lg font-numeric-table font-bold text-sm text-error border border-error/40"
                    />
                  </div>
                </div>

                {/* Recalculated Summary */}
                <div className="p-3 bg-surface-container rounded-xl flex justify-between items-center text-xs font-semibold">
                  <span>संशोधित कुल योग:</span>
                  <span className="text-sm font-bold text-secondary font-numeric-table">
                    ₹{editGrandTotal.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* Form Buttons */}
              <div className="flex gap-2 pt-3 border-t border-surface-container">
                <button
                  type="button"
                  onClick={() => setShowEdit(false)}
                  className="flex-1 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold"
                >
                  रद्द करें (Cancel)
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 py-2.5 rounded-xl bg-secondary hover:bg-secondary/90 text-on-secondary text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {savingEdit ? 'सहेजा जा रहा है...' : 'सुरक्षित करें (Save Changes)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Share Prompt Modal */}
      {shareType && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 no-print">
          <div className="bg-surface-container-lowest rounded-xl max-w-sm w-full p-5 shadow-2xl border border-surface-container">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-title-sm font-semibold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-secondary">
                  {shareType === 'whatsapp' ? 'send' : 'mail'}
                </span>
                <span>{shareType === 'whatsapp' ? 'WhatsApp पर भेजें' : 'Email पर भेजें'}</span>
              </h3>
              <button onClick={() => setShareType(null)} className="p-1 text-on-surface-variant">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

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
