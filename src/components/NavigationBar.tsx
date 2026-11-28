'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function NavigationBar() {
  const pathname = usePathname();

  // Hide bottom navigation on customer receipt view (/r/*) and login (/login)
  if (pathname?.startsWith('/r/') || pathname === '/login') {
    return null;
  }

  const navItems = [
    { label: 'नया बिल (New Bill)', icon: 'add_circle', href: '/' },
    { label: 'रसीदें (Saved Bills)', icon: 'receipt_long', href: '/receipts' },
    { label: 'दुकान व दरें (Shop & Rates)', icon: 'storefront', href: '/settings' },
  ];

  return (
    <nav className="fixed bottom-0 w-full z-50 pb-safe bg-surface/95 backdrop-blur-xl shadow-[0_-2px_12px_rgba(0,0,0,0.05)] border-t border-surface-container no-print">
      <div className="flex justify-around items-center h-16 px-space-md max-w-2xl mx-auto">
        {navItems.map((item) => {
          const isActive = pathname === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center min-w-[72px] min-h-[48px] py-1 transition-all ${
                isActive
                  ? 'text-secondary font-bold scale-105'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className={`material-symbols-outlined text-[22px] ${isActive ? 'text-secondary' : ''}`}>
                {item.icon}
              </span>
              <span className="font-label-sm text-label-sm mt-0.5 tracking-tight">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
