import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata(
  'Wunschverbindungen',
  'Wo sich viele eine Verbindung wünschen, die es in Hamburg oder Berlin noch nicht gibt, zusammengetragen aus allen geteilten Entwürfen.',
  '/wuensche'
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
