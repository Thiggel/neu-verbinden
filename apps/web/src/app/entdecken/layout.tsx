import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata(
  'Entwürfe entdecken',
  'Netzentwürfe für Hamburg und Berlin, die andere geteilt haben, geordnet nach Kosten, Nutzen, Bauzeit und Beliebtheit.',
  '/entdecken'
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
