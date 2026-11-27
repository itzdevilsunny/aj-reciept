import type { Metadata } from 'next';
import './globals.css';
import NavigationBar from '@/components/NavigationBar';
import Header from '@/components/Header';

export const metadata: Metadata = {
  title: 'Ananya Jewellers • Cash Memo & Receipt Generator',
  description: 'Fast, manual cash memo & PDF receipt generator for Ananya Jewellers, Naubatpur',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="hi" className="h-full">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
          rel="stylesheet"
        />
      </head>
      <body className="bg-surface text-on-surface antialiased flex flex-col min-h-screen">
        <Header />
        <main className="flex-1 w-full pt-16 pb-24 bg-surface flex flex-col max-w-6xl mx-auto px-space-md">
          {children}
        </main>
        <NavigationBar />
      </body>
    </html>
  );
}
