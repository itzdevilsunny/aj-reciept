'use client';

import React, { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get('next') || '/';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Forgot / Restore Password State
  const [viewMode, setViewMode] = useState<'login' | 'forgot'>('login');
  const [resetMethod, setResetMethod] = useState<'recovery_key' | 'email'>('recovery_key');
  const [resetUsername, setResetUsername] = useState('ananya');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSentMsg, setOtpSentMsg] = useState<string | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!username.trim() || !password) {
      setError('कृपया एडमिन आईडी एवं पासवर्ड भरें (Enter Admin ID and Password)');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
          rememberMe,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'अमान्य क्रेडेंशियल्स (Invalid credentials)');
      }

      router.push(nextUrl);
      router.refresh();
    } catch (err: any) {
      setError(err.message || 'लॉगिन विफल (Login failed)');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async () => {
    setError(null);
    setOtpSentMsg(null);
    if (!resetUsername.trim()) {
      setError('कृपया एडमिन आईडी दर्ज करें (Enter Admin ID)');
      return;
    }
    setSendingOtp(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: resetUsername.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'OTP भेजने में विफल');
      }
      setOtpSentMsg(data.message || `OTP ईमेल (${data.maskedEmail}) पर भेजा गया`);
    } catch (err: any) {
      setError(err.message || 'OTP भेजने में त्रुटि हुई');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!resetUsername.trim()) {
      setError('कृपया एडमिन आईडी दर्ज करें (Admin ID required)');
      return;
    }
    if (resetMethod === 'recovery_key' && !recoveryKey.trim()) {
      setError('कृपया Recovery PIN या Master Key दर्ज करें');
      return;
    }
    if (resetMethod === 'email' && !otp.trim()) {
      setError('कृपया ईमेल पर प्राप्त 6-अंकीय OTP दर्ज करें');
      return;
    }
    if (newPassword.trim().length < 6) {
      setError('नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए (Min 6 characters)');
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setError('दोनों पासवर्ड मेल नहीं खा रहे (Passwords do not match)');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: resetUsername.trim(),
          mode: resetMethod,
          otp: otp.trim(),
          recoveryKey: recoveryKey.trim(),
          newPassword: newPassword.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'पासवर्ड रीसेट विफल');
      }

      setNotice(data.message || 'पासवर्ड सफलतापूर्वक बदल दिया गया! कृपया लॉगिन करें।');
      setUsername(resetUsername.trim());
      setPassword('');
      setRecoveryKey('');
      setOtp('');
      setNewPassword('');
      setConfirmPassword('');
      setOtpSentMsg(null);
      setViewMode('login');
    } catch (err: any) {
      setError(err.message || 'पासवर्ड रीसेट त्रुटि');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md bg-surface-container-lowest rounded-2xl shadow-xl border border-surface-container-low overflow-hidden">
      {/* Top Gold Decorative Bar */}
      <div className="h-2 w-full bg-gradient-to-r from-secondary/80 via-secondary-container to-secondary" />

      <div className="p-6 sm:p-8 space-y-5">
        {/* Shop Brand Header */}
        <div className="text-center space-y-2">
          <div className="mx-auto w-14 h-14 rounded-full bg-secondary-container/50 border border-secondary/30 flex items-center justify-center text-secondary font-bold text-xl shadow-sm">
            AJ
          </div>
          <div>
            <h1 className="text-2xl font-bold text-primary tracking-tight">
              अनन्या ज्वेलर्स
            </h1>
            <p className="text-xs font-bold text-secondary uppercase tracking-widest mt-0.5">
              ANANYA JEWELLERS • NAUBATPUR
            </p>
            <div className="mt-1 flex items-center justify-center gap-1.5 text-xs text-on-surface-variant">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-secondary" />
              <span>
                {viewMode === 'login'
                  ? 'दुकानदार एडमिन लॉगिन (Shop Owner Portal)'
                  : 'पासवर्ड रिस्टोर / रीसेट (Restore Login Password)'}
              </span>
            </div>
          </div>
        </div>

        {/* Success Notice Banner */}
        {notice && (
          <div className="p-3 rounded-xl bg-tertiary-fixed/40 border border-secondary/30 text-on-tertiary-fixed text-xs flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] flex-shrink-0 text-secondary">
              check_circle
            </span>
            <span>{notice}</span>
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div className="p-3 rounded-xl bg-error-container/20 border border-error/30 text-error text-xs flex items-center gap-2 animate-fadeIn">
            <span className="material-symbols-outlined text-[18px] flex-shrink-0">
              error
            </span>
            <span>{error}</span>
          </div>
        )}

        {viewMode === 'login' ? (
          /* Sign In Form */
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-on-surface-variant">
                एडमिन आईडी (Admin Username / ID)
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-outline">
                  <span className="material-symbols-outlined text-[18px]">person</span>
                </span>
                <input
                  type="text"
                  required
                  autoFocus
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="उदा. ananya"
                  className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low rounded-xl text-sm text-on-surface border border-surface-container focus:border-secondary focus:bg-surface-container-lowest focus:outline-none transition-all"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-on-surface-variant">
                  सुरक्षित पासवर्ड (Password)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setResetUsername(username.trim() || 'ananya');
                    setViewMode('forgot');
                  }}
                  className="text-[11px] font-semibold text-secondary hover:underline"
                >
                  पासवर्ड भूल गए? (Forgot Password?)
                </button>
              </div>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-outline">
                  <span className="material-symbols-outlined text-[18px]">lock</span>
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-10 py-2.5 bg-surface-container-low rounded-xl text-sm text-on-surface border border-surface-container focus:border-secondary focus:bg-surface-container-lowest focus:outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-outline hover:text-on-surface transition-colors"
                  tabIndex={-1}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {/* Explicit Stay Signed In toggle (unchecked by default for counter security) */}
            <label className="flex items-center gap-2 text-xs text-on-surface-variant cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 accent-secondary rounded"
              />
              <span>इस डिवाइस पर लॉगिन रखें (Keep signed in for 7 days)</span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-1 py-3 px-4 rounded-xl bg-secondary hover:bg-secondary/90 active:scale-[0.99] text-on-secondary font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <span className="inline-block w-4 h-4 border-2 border-on-secondary border-t-transparent rounded-full animate-spin" />
                  <span>सत्यापित किया जा रहा है...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[18px]">login</span>
                  <span>लॉगिन करें (Admin Login)</span>
                </>
              )}
            </button>
          </form>
        ) : (
          /* Restore / Forgot Password Form */
          <form onSubmit={handleResetPassword} className="space-y-3.5">
            <div className="grid grid-cols-2 rounded-xl bg-surface-container p-1 gap-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setResetMethod('recovery_key');
                  setError(null);
                }}
                className={`py-1.5 rounded-lg transition-all ${
                  resetMethod === 'recovery_key'
                    ? 'bg-secondary text-on-secondary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Recovery PIN / Key
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetMethod('email');
                  setError(null);
                }}
                className={`py-1.5 rounded-lg transition-all ${
                  resetMethod === 'email'
                    ? 'bg-secondary text-on-secondary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Email OTP
              </button>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-on-surface-variant">
                एडमिन आईडी (Admin ID)
              </label>
              <input
                type="text"
                required
                value={resetUsername}
                onChange={(e) => setResetUsername(e.target.value)}
                placeholder="ananya"
                className="w-full px-3 py-2 bg-surface-container-low rounded-xl text-sm text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
              />
            </div>

            {resetMethod === 'recovery_key' ? (
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-on-surface-variant">
                  Recovery PIN / Master Key
                </label>
                <input
                  type="password"
                  required
                  value={recoveryKey}
                  onChange={(e) => setRecoveryKey(e.target.value)}
                  placeholder="Settings में सेट किया गया PIN या Master Key"
                  className="w-full px-3 py-2 bg-surface-container-low rounded-xl text-sm text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                />
                <p className="text-[10.5px] text-outline">
                  Settings → Admin Security में सेट किया गया Recovery PIN या Vercel Env की{' '}
                  <code className="font-mono">ADMIN_RECOVERY_KEY</code> दर्ज करें।
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-on-surface-variant">
                    6-अंकीय ईमेल OTP (Verification Code)
                  </label>
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={sendingOtp}
                    className="px-2.5 py-1 rounded-lg bg-secondary/15 text-secondary text-[11px] font-bold hover:bg-secondary/25 disabled:opacity-50"
                  >
                    {sendingOtp ? 'भेज रहे हैं...' : 'Send OTP'}
                  </button>
                </div>
                {otpSentMsg && (
                  <p className="text-[11px] text-secondary font-semibold bg-secondary/10 px-2.5 py-1.5 rounded-lg">
                    {otpSentMsg}
                  </p>
                )}
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="6-digit OTP"
                  className="w-full px-3 py-2 bg-surface-container-low rounded-xl text-sm font-mono text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-on-surface-variant">
                  नया पासवर्ड (New Password)
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 chars"
                    className="w-full px-3 py-2 pr-8 bg-surface-container-low rounded-xl text-sm text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute inset-y-0 right-0 pr-2 flex items-center text-outline"
                    tabIndex={-1}
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {showNewPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-on-surface-variant">
                  पुष्टि करें (Confirm)
                </label>
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3 py-2 bg-surface-container-low rounded-xl text-sm text-on-surface border border-surface-container focus:border-secondary focus:outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setViewMode('login');
                }}
                className="px-4 py-2.5 rounded-xl bg-surface-container text-on-surface font-semibold text-xs hover:bg-surface-container-high"
              >
                ← वापस लॉगिन
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-2.5 px-4 rounded-xl bg-secondary hover:bg-secondary/90 text-on-secondary font-bold text-xs shadow-md transition-all disabled:opacity-50"
              >
                {loading ? 'अपडेट हो रहा है...' : 'पासवर्ड बदलें (Restore Password)'}
              </button>
            </div>
          </form>
        )}

        {/* Security Notice */}
        <div className="pt-4 border-t border-surface-container text-center space-y-1">
          <p className="text-[11px] text-outline">
            🔒 यह पोर्टल केवल दुकान मालिक / व्यवस्थापक के लिए सुरक्षित है।
          </p>
          <p className="text-[10px] text-outline-variant">
            ग्राहक अपनी रसीद देखने हेतु WhatsApp / Email पर प्राप्त सीधे लिंक का उपयोग करें।
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-surface text-on-surface">
      <Suspense
        fallback={
          <div className="p-8 text-center text-on-surface font-semibold text-sm">
            लॉगिन फॉर्म लोड हो रहा है...
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}
