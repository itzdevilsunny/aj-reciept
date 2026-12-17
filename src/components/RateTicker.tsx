'use client';

import React, { useState, useEffect } from 'react';
import { BullionRates } from '@/lib/types';

interface RateTickerProps {
  rates: BullionRates | null;
  onRatesUpdated?: () => void;
}

export default function RateTicker({ rates, onRatesUpdated }: RateTickerProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<any>({
    gold_24k_10g: rates?.gold_24k_10g || 72450,
    gold_22k_10g: rates?.gold_22k_10g || 66800,
    gold_18k_10g: rates?.gold_18k_10g || 54650,
    gold_14k_10g: rates?.gold_14k_10g || 42380,
    silver_1kg: rates?.silver_1kg || 88500,
    silver_1g: rates?.silver_1g || 88.5,
  });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  // Sync formData whenever rates change from parent
  useEffect(() => {
    if (rates && !isEditing) {
      const g24 = Number(rates.gold_24k_10g || 72450);
      setFormData({
        gold_24k_10g: g24,
        gold_22k_10g: rates.gold_22k_10g || 66800,
        gold_18k_10g: rates.gold_18k_10g || 54650,
        gold_14k_10g: rates.gold_14k_10g || Math.round(g24 * 0.585),
        silver_1kg: rates.silver_1kg || 88500,
        silver_1g: rates.silver_1g || 88.5,
      });
    }
  }, [rates, isEditing]);

  const handleOpenEdit = () => {
    setErrorMsg('');
    const g24 = Number(rates?.gold_24k_10g || 72450);
    setFormData({
      gold_24k_10g: g24,
      gold_22k_10g: rates?.gold_22k_10g || 66800,
      gold_18k_10g: rates?.gold_18k_10g || 54650,
      gold_14k_10g: rates?.gold_14k_10g || Math.round(g24 * 0.585),
      silver_1kg: rates?.silver_1kg || 88500,
      silver_1g: rates?.silver_1g || 88.5,
    });
    setIsEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const g24 = Number(formData.gold_24k_10g);
    const g22 = Number(formData.gold_22k_10g);
    const s1 = Number(formData.silver_1g);

    if (isNaN(g24) || g24 <= 0 || isNaN(g22) || g22 <= 0 || isNaN(s1) || s1 <= 0) {
      const err = 'कृपया सभी दरों के लिए मान्य धनात्मक संख्या दर्ज करें (Valid positive numbers required)';
      setErrorMsg(err);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        gold_24k_10g: g24,
        gold_22k_10g: g22,
        gold_18k_10g: Number(formData.gold_18k_10g || Math.round(g24 * 0.75)),
        gold_14k_10g: Number(formData.gold_14k_10g || Math.round(g24 * 0.585)),
        silver_1g: s1,
        silver_1kg: Number(formData.silver_1kg || Math.round(s1 * 1000)),
      };

      const res = await fetch('/api/rates', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const msg = errJson.error || `त्रुटि ${res.status}: दर अपडेट नहीं हो सकी`;
        setErrorMsg(msg);
        alert(msg);
        return;
      }

      setIsEditing(false);
      setToastMessage('सराफा भाव सफलतापूर्वक अपडेट हो गया! (Rates updated successfully)');
      setTimeout(() => setToastMessage(''), 3000);

      if (onRatesUpdated) {
        onRatesUpdated();
      }
    } catch (err: any) {
      console.error('Failed to update rates:', err);
      const msg = err?.message || 'सर्वर से कनेक्ट करने में त्रुटि';
      setErrorMsg(msg);
      alert(msg);
    } finally {
      setSaving(false);
    }
  };

  const g24k = Number(rates?.gold_24k_10g || 72450);
  const g22k = Number(rates?.gold_22k_10g || 66800);
  const g18k = Number(rates?.gold_18k_10g || Math.round(g24k * 0.75));
  const g14k = Number(rates?.gold_14k_10g || Math.round(g24k * 0.585));
  const s1g = Number(rates?.silver_1g || 88.5);

  return (
    <div className="px-space-md my-space-sm relative">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-inverse-surface text-inverse-on-surface px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2 border border-outline-variant/30 animate-fadeIn">
          <span className="material-symbols-outlined text-[18px] text-tertiary-fixed">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="rounded-xl bg-surface-container-low p-space-sm shadow-sm flex items-center justify-between gap-space-sm overflow-x-auto no-scrollbar">
        {/* Branch / Live Indicator */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-secondary"></span>
          </span>
          <div className="flex flex-col">
            <span className="font-label-sm text-label-sm font-bold text-secondary uppercase tracking-wider">
              MCX नौबतपुर
            </span>
            <span className="font-label-sm text-label-sm text-outline">
              Live {rates?.updated_at ? new Date(rates.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Live'}
            </span>
          </div>
        </div>

        <div className="h-6 w-[1px] bg-surface-container-highest flex-shrink-0"></div>

        {/* 24K Gold */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="w-6 h-6 rounded-full bg-secondary-container/40 flex items-center justify-center text-on-secondary-fixed-variant font-label-sm text-label-sm font-bold">
            24K
          </div>
          <div className="flex flex-col">
            <span className="font-numeric-table text-numeric-table font-semibold text-on-surface">
              ₹{g24k.toLocaleString('en-IN')}
              <span className="font-label-sm text-label-sm text-on-surface-variant font-normal">/10g</span>
            </span>
            <span className="font-label-sm text-label-sm text-on-tertiary-container flex items-center gap-0.5">
              <span className="material-symbols-outlined text-[12px]">arrow_drop_up</span>+0.35%
            </span>
          </div>
        </div>

        <div className="h-6 w-[1px] bg-surface-container-highest flex-shrink-0"></div>

        {/* 22K Gold */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="w-6 h-6 rounded-full bg-surface-container-high flex items-center justify-center text-secondary font-label-sm text-label-sm font-bold">
            22K
          </div>
          <div className="flex flex-col">
            <span className="font-numeric-table text-numeric-table font-semibold text-on-surface">
              ₹{g22k.toLocaleString('en-IN')}
              <span className="font-label-sm text-label-sm text-on-surface-variant font-normal">/10g</span>
            </span>
            <span className="font-label-sm text-label-sm text-outline">हॉलमार्क 916</span>
          </div>
        </div>

        <div className="h-6 w-[1px] bg-surface-container-highest flex-shrink-0"></div>

        {/* 14K Gold */}
        <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
          <div className="w-6 h-6 rounded-full bg-surface-container-high flex items-center justify-center text-secondary font-label-sm text-[10px] font-bold">
            14K
          </div>
          <div className="flex flex-col">
            <span className="font-numeric-table text-numeric-table font-semibold text-on-surface">
              ₹{g14k.toLocaleString('en-IN')}
              <span className="font-label-sm text-label-sm text-on-surface-variant font-normal">/10g</span>
            </span>
            <span className="font-label-sm text-label-sm text-outline">हॉलमार्क 585</span>
          </div>
        </div>

        <div className="hidden sm:block h-6 w-[1px] bg-surface-container-highest flex-shrink-0"></div>

        {/* Silver */}
        <div className="flex items-center gap-2 flex-shrink-0 pr-1">
          <div className="w-6 h-6 rounded-full bg-surface-container-highest flex items-center justify-center text-on-surface-variant font-label-sm text-label-sm font-bold">
            Ag
          </div>
          <div className="flex flex-col">
            <span className="font-numeric-table text-numeric-table font-semibold text-on-surface">
              ₹{s1g}
              <span className="font-label-sm text-label-sm text-on-surface-variant font-normal">/g</span>
            </span>
            <span className="font-label-sm text-label-sm text-outline">चांदी (Silver)</span>
          </div>
        </div>

        {/* Edit Rates Button */}
        <button
          type="button"
          onClick={handleOpenEdit}
          className="p-1.5 rounded-lg bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high flex-shrink-0 transition-all text-xs flex items-center gap-1 border border-outline-variant/30"
          title="आज का भाव बदलें"
        >
          <span className="material-symbols-outlined text-[16px] text-secondary">edit</span>
          <span className="hidden sm:inline font-label-sm font-semibold">दर बदलें</span>
        </button>
      </div>

      {/* Edit Rates Modal */}
      {isEditing && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-surface-container animate-scaleIn">
            <div className="flex items-center justify-between mb-4 border-b border-surface-container pb-3">
              <h3 className="font-title-sm text-title-sm font-semibold text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[20px]">currency_rupee</span>
                आज का सराफा भाव (Daily Rates)
              </h3>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-all"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {errorMsg && (
              <div className="mb-3 p-2.5 rounded-xl bg-error-container/30 border border-error/30 text-error text-xs font-semibold flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">
                  सोना 24K (प्रति 10 ग्राम) ₹
                </label>
                <input
                  type="number"
                  step="any"
                  value={formData.gold_24k_10g ?? ''}
                  onChange={(e) => setFormData({ ...formData, gold_24k_10g: e.target.value === '' ? '' : Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg font-numeric-table font-semibold text-on-surface border border-outline-variant focus:outline-none focus:ring-2 focus:ring-secondary/50"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">
                  सोना 22K 916 (प्रति 10 ग्राम) ₹
                </label>
                <input
                  type="number"
                  step="any"
                  value={formData.gold_22k_10g ?? ''}
                  onChange={(e) => setFormData({ ...formData, gold_22k_10g: e.target.value === '' ? '' : Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg font-numeric-table font-semibold text-on-surface border border-outline-variant focus:outline-none focus:ring-2 focus:ring-secondary/50"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">
                    सोना 18K 750 (/10g) ₹
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={formData.gold_18k_10g ?? ''}
                    onChange={(e) =>
                      setFormData({ ...formData, gold_18k_10g: e.target.value === '' ? '' : Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-surface-container-low rounded-lg font-numeric-table font-semibold text-on-surface border border-outline-variant focus:outline-none focus:ring-2 focus:ring-secondary/50"
                  />
                </div>
                <div>
                  <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">
                    सोना 14K 585 (/10g) ₹
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={formData.gold_14k_10g ?? ''}
                    onChange={(e) =>
                      setFormData({ ...formData, gold_14k_10g: e.target.value === '' ? '' : Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-surface-container-low rounded-lg font-numeric-table font-semibold text-on-surface border border-outline-variant focus:outline-none focus:ring-2 focus:ring-secondary/50"
                  />
                </div>
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">
                  चांदी (प्रति ग्राम) ₹
                </label>
                <input
                  type="number"
                  step="any"
                  value={formData.silver_1g ?? ''}
                  onChange={(e) => setFormData({ ...formData, silver_1g: e.target.value === '' ? '' : Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg font-numeric-table font-semibold text-on-surface border border-outline-variant focus:outline-none focus:ring-2 focus:ring-secondary/50"
                  required
                />
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="flex-1 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md font-semibold transition-all"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 rounded-xl bg-secondary text-on-secondary font-label-md font-bold hover:bg-secondary/90 transition-all shadow-md disabled:opacity-60 flex items-center justify-center gap-1.5"
                >
                  {saving ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-on-secondary border-t-transparent rounded-full animate-spin"></span>
                      <span>सहेज रहे हैं...</span>
                    </>
                  ) : (
                    <span>दर अपडेट करें</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
