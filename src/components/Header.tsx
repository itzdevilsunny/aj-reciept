'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function Header() {
  const pathname = usePathname();
  const [shop, setShop] = useState<any>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  // Hide entire header on customer receipt (/r/*) and login (/login)
  const isCustomerReceipt = pathname?.startsWith('/r/');
  const isLoginPage = pathname === '/login';

  useEffect(() => {
    if (isCustomerReceipt || isLoginPage) return;

    // Verify active session cleanly on mount so stale browser tabs lock immediately if logged out/password changed
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => {
        if (res.status === 401) {
          window.location.replace('/login');
          return null;
        }
        return fetch('/api/shop', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null));
      })
      .then((data) => {
        if (data) setShop(data);
      })
      .catch((err) => console.error('Failed to verify session/shop:', err));
  }, [isCustomerReceipt, isLoginPage]);

  if (isCustomerReceipt || isLoginPage) {
    return null;
  }

  const handleLogout = async () => {
    if (!confirm('क्या आप लॉगआउट / लॉक करना चाहते हैं? (Confirm Counter Lock & Logout?)')) return;
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.replace('/login');
    } catch (e) {
      console.error('Logout error:', e);
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <header className="fixed top-0 w-full z-50 pt-safe bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)] border-b border-surface-container-low no-print">
      <div className="h-16 px-space-md flex items-center justify-between gap-space-sm max-w-5xl mx-auto">
        <Link href="/" className="flex items-center gap-space-sm min-w-0">
          <div className="w-8 h-8 rounded-full bg-secondary-container/50 flex items-center justify-center text-secondary font-bold text-sm ring-1 ring-secondary/30">
            AJ
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-space-xs">
              <span className="font-headline-md text-headline-md tracking-tight text-on-surface truncate">
                {shop?.name || 'Ananya Jewellers'}
              </span>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-secondary-container/40 text-on-secondary-fixed-variant font-label-sm text-label-sm font-semibold">
                CASH MEMO
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-on-surface-variant font-label-sm text-label-sm truncate">
              <span className="text-secondary font-medium">{shop?.hindi_name || 'अनन्या ज्वेलर्स'}</span>
              <span className="text-outline-variant">•</span>
              <span className="truncate">{shop?.branch || 'नौबतपुर'}</span>
              <span className="text-outline-variant">•</span>
              <span className="font-mono text-[11px]">{shop?.pos_id || '08-PAT'}</span>
            </div>
          </div>
        </Link>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          <Link
            href="/register"
            className="px-2.5 py-1.5 rounded-lg bg-surface-container-low text-on-surface font-label-sm text-label-sm font-medium hover:bg-surface-container transition-all flex items-center gap-1"
            title="दैनिक काउंटर रजिस्टर (Daily Register)"
          >
            <span className="material-symbols-outlined text-[16px] text-secondary">analytics</span>
            <span className="hidden sm:inline">हिसाब</span>
          </Link>

          <Link
            href="/receipts"
            className="px-2.5 py-1.5 rounded-lg bg-surface-container-low text-on-surface font-label-sm text-label-sm font-medium hover:bg-surface-container transition-all flex items-center gap-1"
            title="Saved Bills"
          >
            <span className="material-symbols-outlined text-[16px] text-secondary">history</span>
            <span className="hidden sm:inline">पिछली रसीदें</span>
          </Link>

          <Link
            href="/settings"
            aria-label="Rates & Settings"
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-all"
            title="दुकान व दरें"
          >
            <span className="material-symbols-outlined text-[20px]">settings</span>
          </Link>

          {/* Admin Logout Button */}
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-error-container/20 hover:bg-error-container/30 text-error font-label-sm text-label-sm font-semibold transition-all flex items-center gap-1 border border-error/20"
            title="एडमिन लॉगआउट (Logout)"
          >
            <span className="material-symbols-outlined text-[16px]">logout</span>
            <span className="hidden sm:inline">लॉगआउट</span>
          </button>
        </div>
      </div>
    </header>
  );
}
