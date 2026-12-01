'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isCustomer = pathname?.startsWith('/r/');
  const isLogin = pathname === '/login';
  const [authReady, setAuthReady] = useState<boolean>(Boolean(isCustomer || isLogin));

  useEffect(() => {
    if (isCustomer || isLogin) {
      setAuthReady(true);
      return;
    }

    let cancelled = false;
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => {
        if (cancelled) return;
        if (res.ok) {
          setAuthReady(true);
        } else {
          window.location.replace('/login');
        }
      })
      .catch(() => {
        if (!cancelled) {
          window.location.replace('/login');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isCustomer, isLogin, pathname]);

  if (!authReady && !isCustomer && !isLogin) {
    return (
      <main className="flex-1 w-full bg-surface flex flex-col items-center justify-center min-h-[60vh] px-space-md pt-20 pb-24">
        <div className="w-8 h-8 border-2 border-secondary border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-semibold text-on-surface-variant">
          सुरक्षा जांच हो रही है... (Verifying Shop Login)
        </p>
      </main>
    );
  }

  return (
    <main
      className={`flex-1 w-full bg-surface flex flex-col max-w-6xl mx-auto px-space-md ${
        isCustomer || isLogin ? 'pt-3 pb-8' : 'pt-16 pb-24'
      }`}
    >
      {children}
    </main>
  );
}
