import type { Metadata } from 'next';
import './globals.css';
import { SiteHeader, SiteFooter, BrowserMonitor } from '@/components/site';

export const metadata: Metadata = {
  title: 'ToyLoop — Play more. Own less.',
  description: 'A premium toy rental library for curious kids and growing families.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><BrowserMonitor/><SiteHeader/>{children}<SiteFooter/></body></html>;
}
