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
  const [generatingCodes, setGeneratingCodes] = useState(false);
  const [generatedCodes, setGeneratedCodes] = useState<string[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [copiedCodes, setCopiedCodes] = useState(false);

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
    if (newPassword.trim().length < 8) {
      setSecErr('नया पासवर्ड कम से कम 8 अक्षरों का होना चाहिए (Min 8 characters).');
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

  const handleGenerateBackupCodes = async () => {
    if (
      secInfo?.unusedCodesCount > 0 &&
      !confirm(
        `अभी ${secInfo.unusedCodesCount} पुराने बैकअप कोड सक्रिय हैं।\nनए 8 कोड बनाने पर पुराने सभी कोड रद्द हो जाएंगे। क्या आप आगे बढ़ना चाहते हैं?`
      )
    ) {
      return;
    }
    setSecErr(null);
    setSecMsg(null);
    setCopiedCodes(false);
    setGeneratingCodes(true);
    try {
      const res = await fetch('/api/auth/recovery-codes/generate', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'बैकअप कोड बनाने में त्रुटि हुई');
      setGeneratedCodes(Array.isArray(json.codes) ? json.codes : []);
      setGeneratedAt(json.generatedAt || new Date().toISOString());
      setSecMsg('8 नए एक-बारगी बैकअप रिकवरी कोड तैयार हो गए हैं! इन्हें अभी कॉपी या प्रिंट करके सुरक्षित रखें।');
      fetchData();
    } catch (err: any) {
      setSecErr(err.message || 'कोड बनाने में विफल');
    } finally {
      setGeneratingCodes(false);
    }
  };

  const handleCopyAllCodes = async () => {
    if (generatedCodes.length === 0) return;
    const text = [
      'ANANYA JEWELLERS - Admin Backup Recovery Codes',
      `Admin ID: ${secInfo?.username || 'ananya'}`,
      `Generated: ${generatedAt ? new Date(generatedAt).toLocaleString('en-IN') : new Date().toLocaleString('en-IN')}`,
      '----------------------------------------',
      ...generatedCodes.map((c, i) => `${i + 1}. ${c}`),
      '----------------------------------------',
      'Keep locked in shop drawer/safe. Each code works once.',
    ].join('\n');
    await navigator.clipboard.writeText(text);
    setCopiedCodes(true);
    setTimeout(() => setCopiedCodes(false), 2500);
  };

  const handlePrintRecoveryCard = () => {
    if (generatedCodes.length === 0) return;
    window.print();
  };

  return (
    <div className="flex flex-col w-full pb-24 px-space-md">
      <div className="pt-space-md pb-space-sm print:hidden">
        <h1 className="font-headline-md text-on-surface">दुकान विवरण एवं दरें (Shop & Rates)</h1>
        <p className="font-label-sm text-on-surface-variant">Update jeweller business details, address, phone, GSTIN, and daily rates.</p>
      </div>

      <div className="mt-space-sm print:hidden">
        <h2 className="font-title-sm font-semibold text-on-surface mb-2">लाइव सराफा भाव (Daily Rates)</h2>
        <RateTicker rates={rates} onRatesUpdated={fetchData} />
      </div>

      <div className="mt-space-md bg-surface-container-lowest rounded-xl p-space-md border border-surface-container-low shadow-sm print:hidden">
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

      {/* Admin Security & Backup Recovery Codes */}
      <div className="mt-space-md bg-surface-container-lowest rounded-xl p-space-md border border-surface-container-low shadow-sm space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-container-low pb-2">
          <div>
            <h2 className="font-title-sm font-semibold text-on-surface">
              एडमिन सुरक्षा एवं बैकअप रिकवरी कोड (Admin Security &amp; Backup Recovery Codes)
            </h2>
            <p className="text-[11px] text-outline">
              Admin ID: <span className="font-mono font-bold text-secondary">{secInfo?.username || 'ananya'}</span>
              {' • '}
              Backup Codes:{' '}
              <span
                className={`font-mono font-bold ${
                  (secInfo?.unusedCodesCount || 0) <= 2 ? 'text-error' : 'text-secondary'
                }`}
              >
                {secInfo ? `${secInfo.unusedCodesCount} of ${secInfo.totalCodesCount} unused` : 'Loading...'}
              </span>
            </p>
          </div>
          {secInfo?.unusedCodesCount <= 2 && secInfo?.totalCodesCount > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-error-container/25 text-error text-[11px] font-bold">
              ⚠️ कम कोड शेष हैं — नया बैच बनाएं
            </span>
          )}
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
          {/* Backup Recovery Codes Generator */}
          <div className="space-y-3 p-3.5 rounded-xl bg-surface-container-low/60 border border-surface-container">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-on-surface">
                  एक-बारगी बैकअप रिकवरी कोड (One-Time Backup Codes)
                </h3>
                <p className="text-[11px] text-outline mt-0.5 leading-relaxed">
                  पासवर्ड भूलने पर ये 8 गुप्त कोड बिना OTP / SMS के नया पासवर्ड सेट करने में काम आते हैं। प्रत्येक कोड केवल एक बार उपयोग होता है।
                </p>
              </div>
              <div className="px-2.5 py-1 rounded-lg bg-secondary/15 text-secondary font-mono font-bold text-xs shrink-0">
                {secInfo ? `${secInfo.unusedCodesCount}/${secInfo.totalCodesCount}` : '0/0'}
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerateBackupCodes}
              disabled={generatingCodes}
              className="w-full py-2.5 px-3 rounded-lg bg-secondary text-on-secondary text-xs font-bold hover:bg-secondary/90 transition-all shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">vpn_key</span>
              <span>
                {generatingCodes
                  ? '8 नए कोड बन रहे हैं...'
                  : 'Generate New Backup Codes (8 Codes)'}
              </span>
            </button>

            {generatedCodes.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-amber-900">
                    ⚠️ इन्हें सुरक्षित रखें — यह केवल एक बार दिखाई देंगे!
                  </span>
                  <button
                    type="button"
                    onClick={() => setGeneratedCodes([])}
                    className="text-[10px] font-semibold text-amber-800 underline"
                  >
                    Hide
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {generatedCodes.map((code, idx) => (
                    <div
                      key={code}
                      className="px-2.5 py-1.5 rounded bg-white border border-amber-200 font-mono text-xs font-bold text-slate-900 flex items-center justify-between"
                    >
                      <span className="text-[10px] text-slate-400">#{idx + 1}</span>
                      <span className="tracking-wider">{code}</span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyAllCodes}
                    className="py-1.5 px-2.5 rounded-lg bg-white border border-amber-300 text-amber-950 text-xs font-bold hover:bg-amber-100 flex items-center justify-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[15px]">content_copy</span>
                    <span>{copiedCodes ? 'Copied ✅' : 'Copy All'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintRecoveryCard}
                    className="py-1.5 px-2.5 rounded-lg bg-[#7c5800] text-white text-xs font-bold hover:opacity-90 flex items-center justify-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[15px]">print</span>
                    <span>Print Recovery Card</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Change Admin Password */}
          <form onSubmit={handleChangePassword} className="space-y-2.5 p-3.5 rounded-xl bg-surface-container-low/60 border border-surface-container">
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
                <label className="block font-label-sm text-outline mb-1">नया पासवर्ड (Min 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 8 chars"
                  className="w-full px-3 py-2 bg-surface-container-lowest rounded-lg text-sm text-on-surface"
                />
              </div>
              <div>
                <label className="block font-label-sm text-outline mb-1">पुष्टि (Confirm)</label>
                <input
                  type="password"
                  required
                  minLength={8}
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

      {/* Print-Only Branded Ananya Jewellers Backup Recovery Card */}
      {generatedCodes.length > 0 && (
        <div
          id="recoveryPrintCard"
          className="hidden print:block p-6 border-2 border-[#7c5800] rounded-xl bg-white text-slate-900 max-w-lg mx-auto"
        >
          <div className="border-b-2 border-[#7c5800] pb-3 mb-4 text-center">
            <h1 className="text-xl font-extrabold tracking-wide text-[#7c5800]">
              अनन्या ज्वेलर्स • ANANYA JEWELLERS
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Ram Charan Chhatni, Naubatpur, Patna • Owner Security Vault Card
            </p>
            <div className="mt-2 inline-block px-3 py-0.5 rounded bg-[#7c5800] text-white text-[11px] font-bold uppercase tracking-wider">
              One-Time Backup Recovery Codes
            </div>
          </div>

          <div className="flex justify-between text-xs mb-3 font-mono bg-slate-50 p-2 rounded border border-slate-200">
            <span>Admin ID: <strong>{secInfo?.username || 'ananya'}</strong></span>
            <span>Generated: {generatedAt ? new Date(generatedAt).toLocaleDateString('en-IN') : ''}</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 my-4">
            {generatedCodes.map((code, idx) => (
              <div
                key={code}
                className="p-2.5 border border-slate-400 rounded font-mono text-sm font-bold flex items-center justify-between"
              >
                <span className="text-xs text-slate-500">[{idx + 1}]</span>
                <span className="tracking-widest">{code}</span>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-300 text-[11px] text-slate-700 space-y-1">
            <p>
              <strong>Important:</strong> Keep this card locked inside the shop cash drawer or safe.
            </p>
            <p>
              Each code can be used <strong>once</strong> on the Admin Login → Forgot Password page to set a new password. Generating a new batch automatically invalidates all prior codes.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
