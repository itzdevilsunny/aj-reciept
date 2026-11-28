'use client';

import React from 'react';
import { usePathname } from 'next/navigation';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isCustomer = pathname?.startsWith('/r/');
  const isLogin = pathname === '/login';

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
