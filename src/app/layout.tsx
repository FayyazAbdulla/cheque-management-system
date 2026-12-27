import type { Metadata, Viewport } from 'next';
import { Anek_Latin } from 'next/font/google';
import type { ReactNode } from 'react';
import { THEME_KEY } from '@/components/theme';
import '../styles/tokens.css';
import '../styles/app.css';

const anek = Anek_Latin({ subsets: ['latin'], variable: '--font', display: 'swap' });

export const metadata: Metadata = {
  title: 'Cheque diary', robots: { index: false, follow: false }, manifest: '/manifest.webmanifest',
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Cheques', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#FFFFFF' };

/** Runs before the first paint, so a dark diary never flashes white. */
const PAINT = `try{if(localStorage.getItem('${THEME_KEY}')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}`;

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" className={anek.variable} suppressHydrationWarning><body><script dangerouslySetInnerHTML={{ __html: PAINT }} />{children}</body></html>;
}
