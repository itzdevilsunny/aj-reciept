'use client';

import React, { useState, useEffect } from 'react';
import RateTicker from '@/components/RateTicker';

export default function SettingsPage() {
  const [shop, setShop] = useState<any>(null);
  const [rates, setRates] = useState<any>(null);
  const [editingShop, setEditingShop] = useState(false);
  const [shopForm, setShopForm] = useState({
    name: '',
    hindi_name: '',
    branch: '',
    proprietor: '',
    address: '',
    phone: '',
    gstin: '',
    pos_id: '',
  });
  const [savingShop, setSavingShop] = useState(false);

  const fetchData = () => {
    fetch('/api/shop', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        setShop(data);
        setShopForm({
          name: data.name || '',
          hindi_name: data.hindi_name || '',
          branch: data.branch || '',
          proprietor: data.proprietor || '',
          address: data.address || '',
          phone: data.phone || '',
          gstin: data.gstin || '',
          pos_id: data.pos_id || '',
        });
      });

    fetch('/api/rates', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => setRates(data));
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingShop(true);
    try {
      const res = await fetch('/api/shop', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(shopForm),
      });
      if (res.ok) {
        setEditingShop(false);
        fetchData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingShop(false);
    }
  };

  return (
    <div className="flex flex-col w-full pb-24 px-space-md">
      <div className="pt-space-md pb-space-sm">
        <h1 className="font-headline-md text-on-surface">दुकान विवरण एवं दरें (Shop & Rates)</h1>
        <p className="font-label-sm text-on-surface-variant">Update jeweller business details, address, phone, GSTIN, and daily rates.</p>
      </div>

      <div className="mt-space-sm">
        <h2 className="font-title-sm font-semibold text-on-surface mb-2">लाइव सराफा भाव (Daily Rates)</h2>
        <RateTicker rates={rates} onRatesUpdated={fetchData} />
      </div>

      <div className="mt-space-md bg-surface-container-lowest rounded-xl p-space-md border border-surface-container-low shadow-sm">
        <div className="flex items-center justify-between mb-3 border-b border-surface-container-low pb-2">
          <h2 className="font-title-sm font-semibold text-on-surface">दुकान प्रोफाइल (Shop Profile)</h2>
          <button
            onClick={() => setEditingShop(!editingShop)}
            className="px-2.5 py-1 rounded-lg bg-surface-container-low text-secondary font-label-sm font-semibold hover:bg-surface-container transition-all flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[16px]">{editingShop ? 'close' : 'edit'}</span>
            <span>{editingShop ? 'रद्द करें' : 'संपादित करें (Edit)'}</span>
          </button>
        </div>

        {editingShop ? (
          <form onSubmit={handleSaveShop} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-label-sm text-outline mb-1">दुकान का नाम (Shop Name)</label>
                <input
                  type="text"
                  value={shopForm.name}
                  onChange={(e) => setShopForm({ ...shopForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-outline mb-1">हिंदी में नाम (Hindi Name)</label>
                <input
                  type="text"
                  value={shopForm.hindi_name}
                  onChange={(e) => setShopForm({ ...shopForm, hindi_name: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-label-sm text-outline mb-1">प्रोपराइटर (Proprietor)</label>
                <input
                  type="text"
                  value={shopForm.proprietor}
                  onChange={(e) => setShopForm({ ...shopForm, proprietor: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface"
                />
              </div>

              <div>
                <label className="block font-label-sm text-outline mb-1">शाखा (Branch)</label>
                <input
                  type="text"
                  value={shopForm.branch}
                  onChange={(e) => setShopForm({ ...shopForm, branch: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-label-sm text-outline mb-1">मोबाइल नंबर (Phone)</label>
                <input
                  type="text"
                  value={shopForm.phone}
                  onChange={(e) => setShopForm({ ...shopForm, phone: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface"
                />
              </div>

              <div>
                <label className="block font-label-sm text-outline mb-1">GSTIN</label>
                <input
                  type="text"
                  value={shopForm.gstin}
                  onChange={(e) => setShopForm({ ...shopForm, gstin: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface font-mono"
                />
              </div>

              <div>
                <label className="block font-label-sm text-outline mb-1">POS काउंटर ID</label>
                <input
                  type="text"
                  value={shopForm.pos_id}
                  onChange={(e) => setShopForm({ ...shopForm, pos_id: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-label-sm text-outline mb-1">दुकान का पूरा पता (Address)</label>
              <textarea
                value={shopForm.address}
                onChange={(e) => setShopForm({ ...shopForm, address: e.target.value })}
                rows={2}
                className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface"
              ></textarea>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingShop(false)}
                className="flex-1 py-2 rounded-lg bg-surface-container text-on-surface font-label-md font-semibold"
              >
                रद्द करें
              </button>
              <button
                type="submit"
                disabled={savingShop}
                className="flex-1 py-2 rounded-lg bg-secondary text-on-secondary font-label-md font-semibold hover:bg-secondary/90 transition-all"
              >
                {savingShop ? 'सहेज रहे हैं...' : 'विवरण सहेजें (Save Changes)'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-2 text-sm text-on-surface-variant">
            <div className="flex justify-between py-1.5 border-b border-surface-container-low">
              <span className="text-outline">नाम (Shop Name):</span>
              <span className="font-semibold text-on-surface">{shop?.name} ({shop?.hindi_name})</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-surface-container-low">
              <span className="text-outline">शाखा (Branch):</span>
              <span className="font-semibold text-on-surface">{shop?.branch}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-surface-container-low">
              <span className="text-outline">प्रोपराइटर (Proprietor):</span>
              <span className="font-semibold text-on-surface">{shop?.proprietor}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-surface-container-low">
              <span className="text-outline">GSTIN:</span>
              <span className="font-mono font-semibold text-on-surface">{shop?.gstin}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-surface-container-low">
              <span className="text-outline">POS काउंटर ID:</span>
              <span className="font-mono font-semibold text-secondary">{shop?.pos_id}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-surface-container-low">
              <span className="text-outline">पता (Address):</span>
              <span className="text-on-surface text-right">{shop?.address}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-outline">मोबाइल:</span>
              <span className="font-semibold text-on-surface">{shop?.phone}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
