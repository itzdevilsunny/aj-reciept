'use client';

import React, { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get('next') || '/';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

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
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'अमान्य क्रेडेंशियल्स (Invalid credentials)');
      }

      // Login success, redirect to nextUrl
      router.push(nextUrl);
      router.refresh();
    } catch (err: any) {
      setError(err.message || 'लॉगिन विफल (Login failed)');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md bg-surface-container-lowest rounded-2xl shadow-xl border border-surface-container-low overflow-hidden">
      {/* Top Gold Decorative Bar */}
      <div className="h-2 w-full bg-gradient-to-r from-secondary/80 via-secondary-container to-secondary" />

      <div className="p-6 sm:p-8 space-y-6">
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
              <span>दुकानदार एडमिन लॉगिन (Shop Owner Portal)</span>
            </div>
          </div>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="p-3 rounded-xl bg-error-container/20 border border-error/30 text-error text-xs flex items-center gap-2 animate-fadeIn">
            <span className="material-symbols-outlined text-[18px] flex-shrink-0">
              error
            </span>
            <span>{error}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-on-surface-variant">
              एडमिन आईडी (Admin Username / ID)
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-outline">
                <span className="material-symbols-outlined text-[18px]">
                  person
                </span>
              </span>
              <input
                type="text"
                required
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="उदा. admin"
                className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low rounded-xl text-sm text-on-surface border border-surface-container focus:border-secondary focus:bg-surface-container-lowest focus:outline-none transition-all"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-on-surface-variant">
              सुरक्षित पासवर्ड (Password)
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-outline">
                <span className="material-symbols-outlined text-[18px]">
                  lock
                </span>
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

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 py-3 px-4 rounded-xl bg-secondary hover:bg-secondary/90 active:scale-[0.99] text-on-secondary font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? (
              <>
                <span className="inline-block w-4 h-4 border-2 border-on-secondary border-t-transparent rounded-full animate-spin" />
                <span>सत्यापित किया जा रहा है...</span>
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[18px]">
                  login
                </span>
                <span>लॉगिन करें (Admin Login)</span>
              </>
            )}
          </button>
        </form>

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
      <Suspense fallback={
        <div className="p-8 text-center text-on-surface font-semibold text-sm">
          लॉगिन फॉर्म लोड हो रहा है...
        </div>
      }>
        <LoginForm />
      </Suspense>
    </div>
  );
}
