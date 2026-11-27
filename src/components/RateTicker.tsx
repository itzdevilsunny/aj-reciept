'use client';

import React, { useState } from 'react';
import { BullionRates } from '@/lib/types';

interface RateTickerProps {
  rates: BullionRates | null;
  onRatesUpdated?: () => void;
}

export default function RateTicker({ rates, onRatesUpdated }: RateTickerProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    gold_24k_10g: rates?.gold_24k_10g || 72450,
    gold_22k_10g: rates?.gold_22k_10g || 66800,
    gold_18k_10g: rates?.gold_18k_10g || 54650,
    silver_1kg: rates?.silver_1kg || 88500,
    silver_1g: rates?.silver_1g || 88.5,
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/rates', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        setIsEditing(false);
        if (onRatesUpdated) onRatesUpdated();
      }
    } catch (err) {
      console.error('Failed to update rates:', err);
    } finally {
      setSaving(false);
    }
  };

  const g24k = rates?.gold_24k_10g || 72450;
  const g22k = rates?.gold_22k_10g || 66800;
  const s1g = rates?.silver_1g || 88.5;

  return (
    <div className="px-space-md my-space-sm">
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
              Live {rates?.updated_at ? new Date(rates.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '10:45 AM'}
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
            <span className="font-label-sm text-label-sm text-outline">चांदी 925</span>
          </div>
        </div>

        {/* Edit Rates Button */}
        <button
          onClick={() => {
            setFormData({
              gold_24k_10g: g24k,
              gold_22k_10g: g22k,
              gold_18k_10g: rates?.gold_18k_10g || 54650,
              silver_1kg: rates?.silver_1kg || 88500,
              silver_1g: s1g,
            });
            setIsEditing(true);
          }}
          className="p-1.5 rounded-lg bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high flex-shrink-0 transition-all text-xs flex items-center gap-1"
          title="आज का भाव बदलें"
        >
          <span className="material-symbols-outlined text-[16px]">edit</span>
          <span className="hidden sm:inline font-label-sm">दर बदलें</span>
        </button>
      </div>

      {/* Edit Rates Modal */}
      {isEditing && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-xl max-w-sm w-full p-5 shadow-xl border border-surface-container">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-title-sm text-title-sm font-semibold text-on-surface">
                आज का सराफा भाव (Daily Rates)
              </h3>
              <button
                onClick={() => setIsEditing(false)}
                className="text-on-surface-variant hover:text-on-surface p-1"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1">
                  सोना 24K (प्रति 10 ग्राम) ₹
                </label>
                <input
                  type="number"
                  value={formData.gold_24k_10g}
                  onChange={(e) => setFormData({ ...formData, gold_24k_10g: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg font-numeric-table text-on-surface border border-outline-variant focus:outline-none focus:ring-1 focus:ring-secondary"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1">
                  सोना 22K 916 (प्रति 10 ग्राम) ₹
                </label>
                <input
                  type="number"
                  value={formData.gold_22k_10g}
                  onChange={(e) => setFormData({ ...formData, gold_22k_10g: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg font-numeric-table text-on-surface border border-outline-variant focus:outline-none focus:ring-1 focus:ring-secondary"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1">
                  चांदी (प्रति ग्राम) ₹
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={formData.silver_1g}
                  onChange={(e) => setFormData({ ...formData, silver_1g: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg font-numeric-table text-on-surface border border-outline-variant focus:outline-none focus:ring-1 focus:ring-secondary"
                  required
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="flex-1 py-2 rounded-lg bg-surface-container text-on-surface font-label-md font-semibold"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2 rounded-lg bg-secondary text-on-secondary font-label-md font-semibold hover:bg-secondary/90 transition-all"
                >
                  {saving ? 'सहेज रहे हैं...' : 'दर अपडेट करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
