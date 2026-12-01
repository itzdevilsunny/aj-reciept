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
  const [secInfo, setSecInfo] = useState<any>(null);
  const [secMsg, setSecMsg] = useState<string | null>(null);
  const [secErr, setSecErr] = useState<string | null>(null);
  const [savingSec, setSavingSec] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryPin, setRecoveryPin] = useState('');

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

    fetch('/api/auth/security', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((sec) => {
        if (sec) {
          setSecInfo(sec);
          setRecoveryEmail(sec.recoveryEmail || '');
        }
      })
      .catch(() => {});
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

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecErr(null);
    setSecMsg(null);
    if (newPassword.trim().length < 6) {
      setSecErr('नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए (Min 6 characters).');
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setSecErr('दोनों पासवर्ड मेल नहीं खा रहे (Passwords do not match).');
      return;
    }
    setSavingSec(true);
    try {
      const res = await fetch('/api/auth/security', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'change_password',
          currentPassword,
          newPassword: newPassword.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'पासवर्ड बदलने में त्रुटि');
      setSecMsg(json.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      fetchData();
    } catch (err: any) {
      setSecErr(err.message);
    } finally {
      setSavingSec(false);
    }
  };

  const handleSaveRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecErr(null);
    setSecMsg(null);
    setSavingSec(true);
    try {
      const res = await fetch('/api/auth/security', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_recovery',
          recoveryEmail: recoveryEmail.trim(),
          recoveryPin: recoveryPin.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'रिकवरी सेटिंग सहेजने में त्रुटि');
      setSecMsg(json.message);
      setRecoveryPin('');
      fetchData();
    } catch (err: any) {
      setSecErr(err.message);
    } finally {
      setSavingSec(false);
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

      {/* Admin Security & Password Recovery Setup */}
      <div className="mt-space-md bg-surface-container-lowest rounded-xl p-space-md border border-surface-container-low shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-container-low pb-2">
          <div>
            <h2 className="font-title-sm font-semibold text-on-surface">
              एडमिन सुरक्षा एवं पासवर्ड (Admin Security &amp; Forgot Password Setup)
            </h2>
            <p className="text-[11px] text-outline">
              Username: <span className="font-mono font-bold text-secondary">{secInfo?.username || 'ananya'}</span>
              {' • '}
              Password Mode: <span className="font-semibold">{secInfo?.hasCustomPassword ? 'Custom DB Password' : 'Env Default'}</span>
              {' • '}
              Recovery PIN: <span className="font-semibold">{secInfo?.hasRecoveryPin ? 'Configured ✅' : 'Not Set'}</span>
            </p>
          </div>
        </div>

        {secMsg && (
          <div className="p-2.5 rounded-lg bg-tertiary-fixed/40 border border-secondary/30 text-on-tertiary-fixed text-xs font-semibold">
            {secMsg}
          </div>
        )}
        {secErr && (
          <div className="p-2.5 rounded-lg bg-error-container/20 border border-error/30 text-error text-xs font-semibold">
            {secErr}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Update Recovery Email & Backup PIN */}
          <form onSubmit={handleSaveRecovery} className="space-y-2.5 p-3 rounded-xl bg-surface-container-low/60 border border-surface-container">
            <h3 className="text-xs font-bold text-on-surface">पासवर्ड रिकवरी सेटअप (Forgot Password Setup)</h3>
            <div>
              <label className="block font-label-sm text-outline mb-1">Owner Recovery Email (OTP के लिए)</label>
              <input
                type="email"
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="owner@gmail.com"
                className="w-full px-3 py-2 bg-surface-container-lowest rounded-lg text-sm text-on-surface"
              />
            </div>
            <div>
              <label className="block font-label-sm text-outline mb-1">
                Backup Recovery PIN (कम से कम 4 अंक/अक्षर){secInfo?.hasRecoveryPin ? ' — बदलने हेतु नया भरें' : ''}
              </label>
              <input
                type="password"
                value={recoveryPin}
                onChange={(e) => setRecoveryPin(e.target.value)}
                placeholder="उदा. 801109 या गुप्त PIN"
                className="w-full px-3 py-2 bg-surface-container-lowest rounded-lg text-sm text-on-surface"
              />
            </div>
            <button
              type="submit"
              disabled={savingSec}
              className="w-full py-2 rounded-lg bg-secondary text-on-secondary text-xs font-bold hover:bg-secondary/90 disabled:opacity-50"
            >
              {savingSec ? 'सहेज रहे...' : 'रिकवरी सेटिंग सहेजें (Save Recovery)'}
            </button>
          </form>

          {/* Change Admin Password */}
          <form onSubmit={handleChangePassword} className="space-y-2.5 p-3 rounded-xl bg-surface-container-low/60 border border-surface-container">
            <h3 className="text-xs font-bold text-on-surface">लॉगिन पासवर्ड बदलें (Change Password)</h3>
            <div>
              <label className="block font-label-sm text-outline mb-1">वर्तमान पासवर्ड (Current Password)</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 bg-surface-container-lowest rounded-lg text-sm text-on-surface"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-label-sm text-outline mb-1">नया पासवर्ड (New)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 6 chars"
                  className="w-full px-3 py-2 bg-surface-container-lowest rounded-lg text-sm text-on-surface"
                />
              </div>
              <div>
                <label className="block font-label-sm text-outline mb-1">पुष्टि (Confirm)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm"
                  className="w-full px-3 py-2 bg-surface-container-lowest rounded-lg text-sm text-on-surface"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingSec}
              className="w-full py-2 rounded-lg bg-primary text-on-primary text-xs font-bold hover:opacity-90 disabled:opacity-50"
            >
              {savingSec ? 'अपडेट हो रहा...' : 'पासवर्ड बदलें (Update Password)'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
