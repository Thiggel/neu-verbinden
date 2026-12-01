'use client';

// The plan as a letter to the authority, printed or sent by email.
//
// Everything happens in the browser: the sender's address goes into the PDF
// and nowhere else, so nothing about the person writing is stored or sent.

import { useEffect, useMemo, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { drawShareCard, type CardStats } from '@/lib/sharecard';
import { defaultBody, letterLines, letterPdf, RECIPIENTS, townOf } from '@/lib/letter';
import type { RenderState } from '@/lib/types';
import { toast } from './Dialog';

export interface LetterDialogInput {
  title: string;
  city: string;
  cityId: string;
  url: string;
  dataSource?: string;
  stats: CardStats;
  render: RenderState;
}

/** Open the letter dialog. Resolves when it closes. */
export function openLetterDialog(input: LetterDialogInput): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root: Root = createRoot(host);
  return new Promise((resolve) => {
    const done = () => {
      root.unmount();
      host.remove();
      resolve();
    };
    root.render(<LetterDialog input={input} onClose={done} />);
  });
}

/** The map as a JPEG, drawn the way the share card draws it, on white. */
async function mapJpeg(input: LetterDialogInput): Promise<{ jpeg: Uint8Array; w: number; h: number } | undefined> {
  const canvas = document.createElement('canvas');
  drawShareCard(canvas, { ...input, format: 'landscape', light: true });
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
  if (!blob) return undefined;
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height };
}

const field =
  'w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[13px] outline-none focus:border-ink/40';

function LetterDialog({ input, onClose }: { input: LetterDialogInput; onClose: () => void }) {
  const known = RECIPIENTS[input.cityId];
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [street, setStreet] = useState('');
  const [place, setPlace] = useState('');
  const [email, setEmail] = useState('');
  const [recipient, setRecipient] = useState(known?.address ?? '');
  const [to, setTo] = useState(known?.email ?? '');
  const [subject, setSubject] = useState(`Vorschlag zum Ausbau des Schienennetzes: ${input.title}`);
  const figures = input.stats;
  const [body, setBody] = useState(() =>
    defaultBody({ title: input.title, city: input.city, url: input.url, figures })
  );
  const lines = useMemo(() => letterLines(input.render), [input.render]);

  useEffect(() => {
    setShown(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pdfFile = async (): Promise<File> => {
    const bytes = letterPdf({
      sender: { name: name.trim(), street: street.trim(), place: place.trim(), email: email.trim() },
      recipient: recipient.trim(),
      place: townOf(place),
      date: new Date(),
      subject: subject.trim(),
      body,
      title: input.title,
      city: input.city,
      url: input.url,
      figures,
      lines,
      dataSource: input.dataSource,
      map: await mapJpeg(input),
    });
    return new File([bytes as BlobPart], `brief-${slug(input.title)}.pdf`, { type: 'application/pdf' });
  };

  const save = (file: File) => {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const download = async () => {
    setBusy('pdf');
    try {
      save(await pdfFile());
      toast('Brief gespeichert');
    } catch (e) {
      toast((e as Error).message, 'warn');
    } finally {
      setBusy(null);
    }
  };

  // A mail program cannot be handed an attachment from a web page, so the PDF
  // is saved first and the mail opens with the text and the link.
  const mail = async () => {
    setBusy('mail');
    try {
      save(await pdfFile());
      const text = `${body}\n${name.trim()}`.trim();
      const href = `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject.trim())}&body=${encodeURIComponent(text)}`;
      window.location.href = href;
      toast('Der Brief ist als PDF gespeichert und kann an die E-Mail angehängt werden');
    } catch (e) {
      toast((e as Error).message, 'warn');
    } finally {
      setBusy(null);
    }
  };

  const parliament =
    input.cityId === 'berlin'
      ? 'die Abgeordneten Ihres Wahlkreises im Abgeordnetenhaus'
      : input.cityId === 'hamburg'
        ? 'die Abgeordneten Ihres Wahlkreises in der Bürgerschaft'
        : 'die Abgeordneten Ihres Wahlkreises';

  return (
    <div
      className={`fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto p-0 transition-opacity duration-150 sm:items-center sm:p-4 ${
        shown ? 'opacity-100' : 'opacity-0'
      }`}
      style={{ background: 'rgb(10 14 20 / 45%)' }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Brief an die Politik"
        className={`max-h-[100dvh] w-full max-w-[640px] overflow-y-auto rounded-t-3xl border border-line bg-paper p-4 shadow-2xl transition-all duration-200 sm:max-h-[92vh] sm:rounded-2xl ${
          shown ? 'translate-y-0' : 'translate-y-4'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold">Brief an die Politik</h2>
            <p className="mt-0.5 text-[12.5px] text-muted">
              Der Brief wird im Browser als PDF erzeugt, sodass Ihre Angaben nicht gespeichert und nirgends
              hingeschickt werden. Karte, Kennzahlen und Linien liegen als Anlage bei.
            </p>
          </div>
          <button onClick={onClose} aria-label="Schließen" className="rounded-lg px-2 py-1 text-muted hover:bg-subtle">
            ✕
          </button>
        </div>

        <fieldset className="mt-3">
          <legend className="text-[12px] font-medium text-muted">Absender</legend>
          <div className="mt-1 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            <input className={field} placeholder="Vor- und Nachname" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            <input className={field} placeholder="E-Mail (freiwillig)" autoComplete="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input className={field} placeholder="Straße und Hausnummer" autoComplete="street-address" value={street} onChange={(e) => setStreet(e.target.value)} />
            <input className={field} placeholder="PLZ und Ort" value={place} onChange={(e) => setPlace(e.target.value)} />
          </div>
        </fieldset>

        <fieldset className="mt-3">
          <legend className="text-[12px] font-medium text-muted">Empfänger</legend>
          <textarea
            className={`${field} mt-1 resize-none`}
            rows={4}
            aria-label="Anschrift des Empfängers"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
          />
          <input
            className={`${field} mt-1.5`}
            type="email"
            placeholder="E-Mail-Adresse des Empfängers"
            aria-label="E-Mail-Adresse des Empfängers"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
          <p className="mt-1 text-[11.5px] leading-snug text-muted">
            Voreingestellt ist die zuständige Verwaltung; da Abgeordnete Anliegen aus ihrem Wahlkreis oft
            gezielter weitertragen, lässt sich die Anschrift auch durch {parliament} ersetzen.
          </p>
        </fieldset>

        <label className="mt-3 block">
          <span className="text-[12px] font-medium text-muted">Betreff</span>
          <input className={`${field} mt-1`} value={subject} onChange={(e) => setSubject(e.target.value)} />
        </label>
        <label className="mt-3 block">
          <span className="text-[12px] font-medium text-muted">Text</span>
          <textarea
            className={`${field} mt-1 resize-y leading-snug`}
            rows={10}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>

        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={download} disabled={busy != null}>
            {busy === 'pdf' ? 'Erzeuge …' : 'PDF herunterladen'}
          </button>
          <button className="btn" onClick={mail} disabled={busy != null}>
            {busy === 'mail' ? 'Erzeuge …' : 'Per E-Mail senden'}
          </button>
        </div>
      </div>
    </div>
  );
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'entwurf';
