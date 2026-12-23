import type { Metadata } from 'next';
import './globals.css';
import './kiosk.css';
import '../components/a11y/a11y-modes.css';
import './main-screen.css';
export const metadata: Metadata = { title: 'B03 · Academy wayfinding', description: 'Bilingual building directory and source-based indoor map for B03 Ground Floor.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
