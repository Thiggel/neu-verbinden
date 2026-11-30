import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata(
  'Entwürfe vergleichen',
  'Zwei Netzentwürfe für dieselbe Stadt nebeneinander, mit Kosten, Nutzen, Bauzeit und Fahrgastwirkung im direkten Vergleich.',
  '/vergleich'
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
