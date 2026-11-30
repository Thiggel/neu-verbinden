import type { Metadata } from 'next';

// Profiles stay out of search engines, since a nickname should lead to the
// plans someone shared and not to the person behind it. The plans themselves
// are listed in the sitemap.
export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await params;
  return { title: `Entwürfe von @${handle}`, robots: { index: false, follow: true } };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
