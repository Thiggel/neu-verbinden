import type { Metadata } from 'next';

// A page about one's own account has nothing to offer anybody arriving from a
// search engine.
export const metadata: Metadata = { title: 'Konto', robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
