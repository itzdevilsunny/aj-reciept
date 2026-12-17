'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import JewelleryMemoVoucher from '@/components/JewelleryMemoVoucher';
import { MemoType } from '@/lib/types';
import { getItemMakingPercent, isReturnItem, isSilverItem } from '@/lib/number-to-words';
import { calculateBillTotals, isRowReturnItem, normalizeItemWeights, normalizePurityValue } from '@/lib/billing-math';
import { exportElementToPdf } from '@/lib/pdf-export';
import { shareBillOnWhatsApp, shareBillViaEmail } from '@/lib/share-bill';

export default function ReceiptDetailPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Settlement modal state
  const [showSettle, setShowSettle] = useState(false);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMode, setSettleMode] = useState('CASH');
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
  const [printSize, setPrintSize] = useState<'A4' | 'A5' | '80mm'>('A4');

  useEffect(() => {
    try {
      const savedSize = localStorage.getItem('aj_print_size');
      if (savedSize === 'A4' || savedSize === 'A5' || savedSize === '80mm') {
        setPrintSize(savedSize);
      }
    } catch { }
  }, []);

  const handleSelectPrintSize = (sz: 'A4' | 'A5' | '80mm') => {
    setPrintSize(sz);
    try {
      localStorage.setItem('aj_print_size', sz);
    } catch { }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 5000);
  };

  const fetchReceipt = () => {
    setLoading(true);
    fetch(`/api/receipts/${params.id}`, { cache: 'no-store' })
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

  const handlePrint = () => window.print();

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
      recipientEmail: customEmail || data.receipt.customer_email || '',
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

  const openEditModal = () => {
    if (!data?.receipt) return;
    const r = data.receipt;
    setEditForm({
      memo_type: 'CASH MEMO' as MemoType,
      customer_name: r.customer_name || '',
      customer_phone: r.customer_phone || '',
      customer_address: r.customer_address || '',
      items: (data.items || []).map((it: any, i: number) => {
        const silver = isSilverItem(it.purity, it.description || it.name);
        const absNet = Math.abs(Number(it.net_wt ?? it.net_weight ?? 0));
        const mkAmt = Number(it.making_charge ?? it.making_charge_total ?? 0);
        return {
          id: it.id,
          sr_no: it.sr_no ?? i + 1,
          description: it.description || it.name || '',
          purity: normalizePurityValue(it.purity || '22K (916)'),
          huid: it.huid || '',
          pcs: Number(it.pcs ?? 1),
          gross_wt: Math.abs(Number(it.gross_wt ?? it.gross_weight ?? 0)),
          less_wt: Math.abs(Number(it.less_wt ?? 0)),
          net_wt: Math.abs(Number(it.net_wt ?? it.net_weight ?? 0)),
          rate: Number(it.rate ?? it.metal_rate ?? 0),
          making_charge_type: silver ? 'per_gram' : 'percent',
          making_charge_rate: silver
            ? it.making_charge_type === 'per_gram'
              ? Number(it.making_charge_rate ?? 0)
              : absNet > 0
                ? Number((mkAmt / absNet).toFixed(2))
                : 0
            : getItemMakingPercent(it),
          making_charge: mkAmt,
          amount: Number(it.amount ?? it.total_price ?? 0),
          manual_amount_override: Boolean(it.manual_amount_override),
        };
      }),
      discount_amount: Number(r.discount_amount ?? r.discount ?? 0),
      apply_gst: Boolean(r.apply_gst) || Number(r.gst_amount || 0) > 0,
      old_dues: Number(r.old_dues ?? 0),
      amount_received: Number(r.amount_received ?? r.paid_amount ?? 0),
      manual_dues_override: false,
      final_dues: Number(r.final_dues ?? r.due_balance ?? 0),
      payment_mode: r.payment_mode || 'CASH',
      notes: r.notes || '',
    });
    setShowEdit(true);
  };

  const syncEditReturnSigns = (list: any[]) => {
    const newSubtotal = list.reduce((sum, it) => {
      if (isRowReturnItem(it)) return sum;
      return sum + Math.abs(Number(it.amount || 0));
    }, 0);
    const returnOnly = newSubtotal === 0;
    return list.map((it) => {
      if (!isRowReturnItem(it)) return it;
      const absAmt = Number(Math.abs(Number(it.amount || 0)).toFixed(2));
      const signedAmt = returnOnly ? absAmt : absAmt > 0 ? -absAmt : 0;
      return signedAmt === it.amount ? it : { ...it, amount: signedAmt };
    });
  };

  const updateEditItem = (idx: number, patch: any) => {
    setEditForm((prev: any) => {
      const updatedItems = prev.items.map((it: any, i: number) => {
        if (i !== idx) return it;
        const next = { ...it, ...patch };
        const syncedWt = normalizeItemWeights(next, {
          gross: 'gross_wt' in patch,
          less: 'less_wt' in patch,
          net: 'net_wt' in patch,
        });
        next.gross_wt = syncedWt.gross_wt;
        next.less_wt = syncedWt.less_wt;
        next.net_wt = syncedWt.net_wt;

        const isReturn = isReturnItem(next.purity, next.description);
        if (
          'gross_wt' in patch ||
          'less_wt' in patch ||
          'net_wt' in patch ||
          'rate' in patch ||
          'making_charge_type' in patch ||
          'making_charge_rate' in patch ||
          'purity' in patch
        ) {
          next.manual_amount_override = false;
        }
        const silver = isSilverItem(next.purity, next.description);
        const rate = Number(next.rate || 0);
        if (isReturn) {
          next.making_charge_type = 'percent';
          next.making_charge_rate = 0;
          next.making_charge = 0;
        } else {
          if (
            'purity' in patch &&
            !('making_charge_rate' in patch) &&
            silver &&
            (!isSilverItem(it.purity, it.description) || Number(it.making_charge_rate || 0) === 0)
          ) {
            next.making_charge_rate = 5;
          } else if (
            'purity' in patch &&
            !('making_charge_rate' in patch) &&
            !silver &&
            isSilverItem(it.purity, it.description)
          ) {
            next.making_charge_rate = 0;
          }
          next.making_charge_type = silver ? 'per_gram' : 'percent';
          const absNet = Math.abs(Number(next.net_wt || 0));
          const mRate = Math.max(0, Number(next.making_charge_rate || 0));
          next.making_charge = silver
            ? Number((absNet * mRate).toFixed(2))
            : Number((absNet * rate * (mRate / 100)).toFixed(2));
        }
        if (!next.manual_amount_override && !('amount' in patch)) {
          const val = Number(next.net_wt || 0) * rate;
          next.amount = isReturn
            ? Number(Math.abs(val).toFixed(2))
            : Number((val + Number(next.making_charge || 0)).toFixed(2));
        }
        if (isReturn && 'amount' in patch) {
          next.amount = Number(Math.abs(Number(next.amount || 0)).toFixed(2));
        }
        return next;
      });
      return { ...prev, items: syncEditReturnSigns(updatedItems) };
    });
  };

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

  const handleDeleteReceipt = async () => {
    if (!data?.receipt) return;
    const ok = confirm(
      `⚠️ सावधानी (Warning):\nक्या आप रसीद #${data.receipt.receipt_number} (${data.receipt.customer_name}) को स्थायी रूप से हटाना चाहते हैं?`
    );
    if (!ok) return;

    setDeleting(true);
    try {
      const res = await fetch(`/api/receipts/${data.receipt.id}`, { method: 'DELETE' });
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
        showToast('बाक़ी भुगतान सफलतापूर्वक दर्ज हुआ!');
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

  const { receipt, items = [], shop } = data;
  const finalDues = Number(receipt.final_dues ?? receipt.due_balance ?? 0);

  // Live recalculation in Edit Modal using unified Case A / Case B helper
  const editTotals = calculateBillTotals({
    items: editForm?.items || [],
    discountAmount: Number(editForm?.discount_amount || 0),
    applyGst: Boolean(editForm?.apply_gst),
    oldDues: Number(editForm?.old_dues || 0),
    amountReceived: Number(editForm?.amount_received || 0),
    manualDuesOverride: Boolean(editForm?.manual_dues_override),
    requestedFinalDues: Number(editForm?.final_dues || 0),
  });
  const editCurrentBill = editTotals.currentBillTotal;
  const editCombined = editTotals.combinedTotal;
  const editAutoFinal = editTotals.autoFinalDues;

  return (
    <div className="flex flex-col w-full pb-32 print:pb-0 print:p-0">
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-inverse-surface text-inverse-on-surface px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2 no-print border border-outline-variant/30 animate-fadeIn">
          <span className="material-symbols-outlined text-[18px] text-tertiary-fixed">info</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Quick Actions Bar */}
      <div className="px-space-md py-space-sm bg-surface-container-low flex items-center justify-between shadow-sm no-print">
        <div className="flex items-center gap-2">
          <Link href="/receipts" className="text-secondary hover:underline text-xs font-bold flex items-center gap-1">
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            <span>रसीदें</span>
          </Link>
          <span className="text-outline-variant">•</span>
          <span className="font-label-md text-label-md text-on-surface font-semibold">
            {receipt.memo_type || 'CASH MEMO'} #{receipt.receipt_number}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-surface-container p-0.5 gap-0.5">
            {(['A4', 'A5', '80mm'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => handleSelectPrintSize(sz)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold ${printSize === sz
                  ? 'bg-secondary text-on-secondary shadow-sm'
                  : 'text-on-surface-variant'
                  }`}
              >
                {sz}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={openEditModal}
            className="px-2.5 py-1 rounded-lg bg-surface-container text-on-surface text-xs font-semibold flex items-center gap-1 hover:bg-surface-container-high transition-all"
          >
            <span className="material-symbols-outlined text-[15px] text-secondary">edit</span>
            <span>सुधारें</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteReceipt}
            disabled={deleting}
            className="px-2.5 py-1 rounded-lg bg-error-container/20 text-error text-xs font-semibold flex items-center gap-1 hover:bg-error-container/40 transition-all border border-error/20"
          >
            <span className="material-symbols-outlined text-[15px]">delete</span>
            <span>{deleting ? 'हटाया जा रहा...' : 'हटाएं'}</span>
          </button>
        </div>
      </div>

      {/* Computerized Jewellery Memo Voucher */}
      <div className="p-space-md max-w-4xl w-full mx-auto print:p-0 print:max-w-full">
        <JewelleryMemoVoucher id="jewelleryMemo" shop={shop} receipt={receipt} items={items} printSize={printSize} />
      </div>

      {/* Floating Bottom Action Strip */}
      <div className="fixed bottom-0 left-0 right-0 p-space-sm sm:p-space-md bg-surface-container-lowest/95 backdrop-blur-md border-t border-surface-container shadow-2xl z-40 max-w-4xl mx-auto flex flex-wrap sm:flex-nowrap gap-1.5 sm:gap-2 no-print">
        <button
          onClick={handlePrint}
          className="flex-1 min-w-[65px] py-2.5 px-2 rounded-xl bg-primary text-on-primary font-semibold flex items-center justify-center gap-1 hover:bg-primary/90 transition-all text-xs"
        >
          <span className="material-symbols-outlined text-[17px]">print</span>
          <span>प्रिंट</span>
        </button>

        <button
          onClick={handleExportPdf}
          className="flex-1 min-w-[65px] py-2.5 px-2 rounded-xl bg-secondary text-on-secondary font-semibold flex items-center justify-center gap-1 hover:bg-secondary/90 transition-all text-xs shadow-sm"
        >
          <span className="material-symbols-outlined text-[17px]">download</span>
          <span>PDF</span>
        </button>

        <button
          onClick={() => {
            setRecipientInput(receipt.customer_phone === '9999999999' ? '' : receipt.customer_phone || '');
            setShareType('whatsapp');
          }}
          className="flex-1 min-w-[80px] py-2.5 px-2 rounded-xl bg-[#166534] text-white font-semibold flex items-center justify-center gap-1 hover:bg-[#14532d] transition-all text-xs shadow-sm"
        >
          <span>WhatsApp</span>
        </button>

        <button
          onClick={() => {
            setRecipientInput(receipt.customer_email || '');
            setShareType('email');
          }}
          className="flex-1 min-w-[65px] py-2.5 px-2 rounded-xl bg-surface-container text-on-surface font-semibold flex items-center justify-center gap-1 hover:bg-surface-container-high transition-all text-xs"
        >
          <span className="material-symbols-outlined text-[16px] text-secondary">mail</span>
          <span>Email</span>
        </button>

        <button
          onClick={handleCopyCustomerLink}
          className="flex-1 min-w-[75px] py-2.5 px-2 rounded-xl bg-surface-container text-on-surface font-semibold flex items-center justify-center gap-1 hover:bg-surface-container-high transition-all text-xs"
        >
          <span className="material-symbols-outlined text-[17px] text-secondary">link</span>
          <span>ग्राहक लिंक</span>
        </button>

        <button
          onClick={openEditModal}
          className="flex-1 min-w-[65px] py-2.5 px-2 rounded-xl bg-secondary-container/60 hover:bg-secondary-container text-on-secondary-fixed-variant font-bold flex items-center justify-center gap-1 transition-all text-xs"
        >
          <span className="material-symbols-outlined text-[17px]">edit_note</span>
          <span>सुधारें</span>
        </button>

        {finalDues > 0 && (
          <button
            onClick={() => {
              setSettleAmount('');
              setShowSettle(true);
            }}
            className="flex-1 min-w-[70px] py-2.5 px-2 rounded-xl bg-error-container text-error font-semibold flex items-center justify-center gap-1 hover:bg-error-container/80 transition-all text-xs"
          >
            <span className="material-symbols-outlined text-[17px]">payments</span>
            <span>बाक़ी जमा</span>
          </button>
        )}
      </div>

      {/* Admin Edit Modal */}
      {showEdit && editForm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 no-print overflow-y-auto">
          <div className="bg-surface-container-lowest rounded-2xl max-w-3xl w-full p-5 shadow-2xl border border-surface-container my-8 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-surface-container">
              <div>
                <h3 className="font-bold text-base text-on-surface">
                  रसीद संशोधन (Edit #{receipt.receipt_number})
                </h3>
                <p className="text-xs text-outline">Admin Only • 8-Column &amp; Khata Update</p>
              </div>
              <button type="button" onClick={() => setShowEdit(false)} className="p-1 text-outline hover:text-on-surface">
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-outline mb-1">Customer Name *</label>
                  <input
                    type="text"
                    required
                    value={editForm.customer_name}
                    onChange={(e) => setEditForm({ ...editForm, customer_name: e.target.value })}
                    className="w-full px-2.5 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-outline mb-1">Phone</label>
                  <input
                    type="text"
                    value={editForm.customer_phone}
                    onChange={(e) => setEditForm({ ...editForm, customer_phone: e.target.value })}
                    className="w-full px-2.5 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-outline mb-1">Address</label>
                  <input
                    type="text"
                    value={editForm.customer_address}
                    onChange={(e) => setEditForm({ ...editForm, customer_address: e.target.value })}
                    className="w-full px-2.5 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-surface-container">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-on-surface">8-Column Line Items</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditForm({
                        ...editForm,
                        items: [
                          ...editForm.items,
                          {
                            id: `item_${Date.now()}`,
                            sr_no: editForm.items.length + 1,
                            description: 'Gold Ornament',
                            purity: '22K (916)',
                            huid: '',
                            pcs: 1,
                            gross_wt: 0,
                            less_wt: 0,
                            net_wt: 0,
                            rate: 6680,
                            making_charge_type: 'percent',
                            making_charge_rate: 0,
                            making_charge: 0,
                            amount: 0,
                            manual_amount_override: false,
                          },
                        ],
                      })
                    }
                    className="text-xs font-bold text-secondary hover:underline"
                  >
                    + Add Row
                  </button>
                </div>

                {editForm.items.map((it: any, idx: number) => (
                  <div key={idx} className="p-2.5 rounded-xl bg-surface-container-low border border-surface-container space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-bold text-secondary">Sr. {idx + 1}</span>
                      {editForm.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const filtered = editForm.items
                              .filter((_: any, i: number) => i !== idx)
                              .map((row: any, i: number) => ({ ...row, sr_no: i + 1 }));
                            setEditForm({ ...editForm, items: syncEditReturnSigns(filtered) });
                          }}
                          className="text-error text-xs"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={it.description}
                        onChange={(e) => updateEditItem(idx, { description: e.target.value })}
                        placeholder="Description"
                        className="col-span-6 px-2 py-1 bg-surface-container-lowest rounded text-xs"
                      />
                      <select
                        value={it.purity}
                        onChange={(e) => updateEditItem(idx, { purity: e.target.value })}
                        className="col-span-4 px-2 py-1 bg-surface-container-lowest rounded text-xs"
                      >
                        <option value="22K (916)">22K (916)</option>
                        <option value="24K (999)">24K (999)</option>
                        <option value="18K (750)">18K (750)</option>
                        <option value="14K (585)">14K (585)</option>
                        <option value="Silver">Silver</option>
                        <option value="Fine Silver">Fine Silver</option>
                        <option value="Old Metal">Old Metal</option>
                        <option value="Service">Repair / Service</option>
                      </select>
                      <input
                        type="number"
                        value={it.pcs}
                        onChange={(e) => updateEditItem(idx, { pcs: Number(e.target.value) })}
                        placeholder="Pcs"
                        className="col-span-2 px-2 py-1 bg-surface-container-lowest rounded text-xs font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      <div>
                        <label className="block text-[9px] text-outline">Gross Wt</label>
                        <input
                          type="number"
                          step="0.001"
                          value={it.gross_wt}
                          onChange={(e) => updateEditItem(idx, { gross_wt: Number(e.target.value) })}
                          className="w-full px-1.5 py-1 bg-surface-container-lowest rounded text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] text-outline">Net Wt</label>
                        <input
                          type="number"
                          step="0.001"
                          value={it.net_wt}
                          onChange={(e) => updateEditItem(idx, { net_wt: Number(e.target.value) })}
                          className="w-full px-1.5 py-1 bg-surface-container-lowest rounded text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] text-outline">Rate ₹/g</label>
                        <input
                          type="number"
                          step="any"
                          value={it.rate}
                          onChange={(e) => updateEditItem(idx, { rate: Number(e.target.value) })}
                          className="w-full px-1.5 py-1 bg-surface-container-lowest rounded text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] text-outline mb-0.5">
                          {isSilverItem(it.purity, it.description) ? 'Making ₹/g' : 'Making %'}
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step="any"
                            min={0}
                            value={it.making_charge_rate}
                            onChange={(e) =>
                              updateEditItem(idx, {
                                making_charge_type: isSilverItem(it.purity, it.description)
                                  ? 'per_gram'
                                  : 'percent',
                                making_charge_rate: Number(e.target.value),
                              })
                            }
                            placeholder={isSilverItem(it.purity, it.description) ? '₹/g' : '0%'}
                            className="w-full pl-1.5 pr-6 py-1 bg-surface-container-lowest rounded text-xs font-mono"
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-1.5 flex items-center text-[9px] font-bold text-secondary">
                            {isSilverItem(it.purity, it.description) ? '₹/g' : '%'}
                          </span>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[9px] text-outline">Amount ₹</label>
                        <input
                          type="number"
                          step="any"
                          value={it.amount}
                          onChange={(e) =>
                            updateEditItem(idx, { amount: Number(e.target.value), manual_amount_override: true })
                          }
                          className="w-full px-1.5 py-1 bg-surface-container-lowest rounded text-xs font-mono font-bold"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-surface-container">
                <div>
                  <label className="block text-[11px] text-outline mb-0.5">Discount ₹</label>
                  <input
                    type="number"
                    value={editForm.discount_amount}
                    onChange={(e) => setEditForm({ ...editForm, discount_amount: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 bg-surface-container-low rounded text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-outline mb-0.5">Old Dues ₹</label>
                  <input
                    type="number"
                    value={editForm.old_dues}
                    onChange={(e) => setEditForm({ ...editForm, old_dues: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 bg-surface-container-low rounded text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-outline mb-0.5">Amount Received ₹</label>
                  <input
                    type="number"
                    value={editForm.amount_received}
                    onChange={(e) => setEditForm({ ...editForm, amount_received: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 bg-surface-container-low rounded text-xs font-mono font-bold text-emerald-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-outline mb-0.5">Mode</label>
                  <select
                    value={editForm.payment_mode}
                    onChange={(e) => setEditForm({ ...editForm, payment_mode: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-surface-container-low rounded text-xs"
                  >
                    <option value="CASH">CASH</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">CARD</option>
                    <option value="BANK">BANK</option>
                  </select>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-surface-container flex flex-wrap justify-between items-center text-xs font-semibold">
                <span>
                  {editTotals.isNetReturnPayout && !editTotals.hasRemainingCustomerDue
                    ? `Return Value: ₹${editCurrentBill.toLocaleString('en-IN')}`
                    : `Current Bill: ₹${editCurrentBill.toLocaleString('en-IN')}`}
                </span>
                <span>
                  {editTotals.isNetReturnPayout && !editTotals.hasRemainingCustomerDue
                    ? `Total Payout: ₹${editCombined.toLocaleString('en-IN')}`
                    : `Combined Total: ₹${editCombined.toLocaleString('en-IN')}`}
                </span>
                <span
                  className={`font-bold ${editTotals.isNetReturnPayout && !editTotals.hasRemainingCustomerDue
                    ? 'text-amber-700'
                    : 'text-error'
                    }`}
                >
                  {editTotals.isNetReturnPayout && !editTotals.hasRemainingCustomerDue
                    ? `Return Payout: ₹${editAutoFinal.toLocaleString('en-IN')}`
                    : `Auto Final Dues: ₹${editAutoFinal.toLocaleString('en-IN')}`}
                </span>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEdit(false)}
                  className="flex-1 py-2.5 rounded-xl bg-surface-container text-on-surface text-xs font-semibold"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 py-2.5 rounded-xl bg-secondary text-on-secondary text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {savingEdit ? 'सहेजा जा रहा है...' : 'सुरक्षित करें (Save)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {shareType && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 no-print">
          <div className="bg-surface-container-lowest rounded-xl max-w-sm w-full p-5 shadow-2xl border border-surface-container">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-title-sm font-semibold text-on-surface">
                {shareType === 'whatsapp' ? 'WhatsApp पर भेजें' : 'Email पर PDF भेजें'}
              </h3>
              <button onClick={() => setShareType(null)} className="p-1 text-on-surface-variant">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (shareType === 'whatsapp') handleWhatsApp(recipientInput);
                else handleEmail(recipientInput);
                setShareType(null);
              }}
              className="space-y-3"
            >
              <input
                type={shareType === 'whatsapp' ? 'tel' : 'email'}
                value={recipientInput}
                onChange={(e) => setRecipientInput(e.target.value)}
                placeholder={shareType === 'whatsapp' ? '10-digit mobile number' : 'customer@example.com'}
                className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface border border-outline-variant focus:outline-none focus:border-secondary"
                autoFocus
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (shareType === 'whatsapp') handleWhatsApp('');
                    else handleEmail('');
                    setShareType(null);
                  }}
                  className="flex-1 py-2 rounded-lg bg-surface-container text-xs text-on-surface"
                >
                  Skip
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-lg bg-secondary text-on-secondary text-xs font-semibold"
                >
                  Send
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Settle Dues Modal */}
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
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-label-sm text-outline">जमा राशि ₹</label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSettleAmount(String(Math.round(finalDues / 2)))}
                      className="px-2 py-0.5 rounded bg-surface-container text-[10px] font-bold text-on-surface"
                    >
                      50%
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettleAmount(String(finalDues))}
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
                  max={finalDues}
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  placeholder={`आंशिक या पूरा (Max ₹${finalDues.toLocaleString('en-IN')})`}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg font-mono text-on-surface"
                  required
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {['CASH', 'UPI', 'BANK'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSettleMode(m)}
                    className={`py-1.5 rounded-lg text-xs font-semibold border ${settleMode === m
                      ? 'bg-secondary text-on-secondary border-secondary'
                      : 'bg-surface-container-low text-on-surface border-outline-variant'
                      }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowSettle(false)} className="flex-1 py-2 rounded-lg bg-surface-container text-xs">
                  रद्द करें
                </button>
                <button type="submit" disabled={settling} className="flex-1 py-2 rounded-lg bg-secondary text-on-secondary text-xs font-semibold">
                  {settling ? 'दर्ज हो रहा...' : 'जमा सहेजें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
