import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata(
  'Statistik',
  'Wie viele Konten, veröffentlichte Entwürfe, Stimmen und Kommentare die Seite zählt, insgesamt und Woche für Woche.',
  '/statistik'
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
