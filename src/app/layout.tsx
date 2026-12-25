import type { Metadata, Viewport } from 'next';
import { Anek_Latin } from 'next/font/google';
import type { ReactNode } from 'react';
import '../styles/tokens.css';
import '../styles/app.css';

const anek = Anek_Latin({ subsets: ['latin'], variable: '--font', display: 'swap' });

export const metadata: Metadata = {
  title: 'Cheque diary', robots: { index: false, follow: false }, manifest: '/manifest.webmanifest',
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Cheques', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#17181C' };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" className={anek.variable}><body>{children}</body></html>;
}
