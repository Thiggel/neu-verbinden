// A plan as a letter to the people who decide about it.
//
// The page follows DIN 5008, form B, so that the address sits in the window of
// a DL envelope and the letter can be posted as it is printed. The first page
// is the letter; the attachment carries the map, the figures and the lines, so
// that whoever reads it can check the claim without opening the website.

import { A4, Pdf, textWidth, wrap } from './pdf.ts';
import { eur as euro, km, MODE_LABEL, ratio } from './format.ts';
import type { RenderState } from './types.ts';

/** Written out, as is usual in a letter, and because the euro sign sits unevenly in some viewers' Helvetica. */
const eur = (v: number) => euro(v).replace('€', 'Euro');

export interface LetterRecipient {
  /** The address block, one line per line. */
  address: string;
  email?: string;
}

/**
 * The authority responsible for rapid transit in each city.
 *
 * Addressed to the office, not to a person, because heads of department change
 * with each coalition and a letter to the office still arrives.
 */
export const RECIPIENTS: Record<string, LetterRecipient> = {
  hamburg: {
    address: 'Behörde für Verkehr und Mobilitätswende\nAlter Steinweg 4\n20459 Hamburg',
    email: 'buergerbriefebvm@bvm.hamburg.de',
  },
  berlin: {
    address: 'Senatsverwaltung für Mobilität, Verkehr,\nKlimaschutz und Umwelt\nAm Köllnischen Park 3\n10179 Berlin',
  },
};

export interface LetterFigures {
  newKm: number;
  newStations: number;
  investmentEur: number;
  benefitEur: number;
  bcr: number;
  openingYear: number | null;
}

export interface LetterLine {
  label: string;
  name: string;
  mode: string;
  lengthKm: number;
  stations: string[];
}

export interface LetterInput {
  sender: { name: string; street: string; place: string; email: string };
  recipient: string;
  place: string;
  date: Date;
  subject: string;
  body: string;
  title: string;
  city: string;
  url: string;
  figures: LetterFigures;
  lines: LetterLine[];
  dataSource?: string;
  /** The map as a JPEG, with its size in pixels. */
  map?: { jpeg: Uint8Array; w: number; h: number };
}

/**
 * The lines the plan would have to build, with their stops by name.
 *
 * The same rule as the share card: anything not wholly in service counts, so a
 * planned line the plan relies on is listed alongside the ones drawn by hand.
 */
export function letterLines(render: RenderState): LetterLine[] {
  const names = new Map(render.stations.filter((s) => s.kind === 'station').map((s) => [s.id, s.name]));
  return render.lines
    .filter((l) => l.included && l.segments.some((seg) => seg.status !== 'in_service'))
    .map((l) => {
      const skips = new Set(l.skips ?? []);
      return {
        label: l.label,
        name: l.name,
        mode: MODE_LABEL[l.mode] ?? l.mode,
        lengthKm: l.lengthKm,
        stations: l.stations.filter((id) => !skips.has(id)).map((id) => names.get(id) ?? '').filter(Boolean),
      };
    });
}

/** "20095 Hamburg" → "Hamburg", for the place before the date. */
export const townOf = (place: string) => place.replace(/^\s*\d{4,5}\s+/, '').trim();

const de = (n: number, digits = 1) =>
  n.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** The letter's text before anyone edits it. */
export function defaultBody(p: { title: string; city: string; url: string; figures: LetterFigures }): string {
  const f = p.figures;
  const stations = f.newStations === 1 ? 'einer neuen Station' : `${f.newStations} neuen Stationen`;
  const year = f.openingYear ? `, und die Strecken könnten nach dieser Abschätzung um ${f.openingYear} fertig sein` : '';
  return [
    'Sehr geehrte Damen und Herren,',
    '',
    `mit dem Planungswerkzeug „${p.city} neu verbinden“ habe ich einen Vorschlag für den Ausbau des Schienennetzes ausgearbeitet, den ich Ihnen zur Prüfung übersende. Er umfasst ${km(f.newKm)} neue Strecke mit ${stations}, deren Bau das Modell auf etwa ${eur(f.investmentEur)} schätzt, während es den volkswirtschaftlichen Nutzen mit ${eur(f.benefitEur)} im Jahr beziffert, sodass sich ein Nutzen-Kosten-Verhältnis von ${ratio(f.bcr)} ergibt${year}.`,
    '',
    'Weil diese Zahlen aus einer vereinfachten Abschätzung stammen, ersetzen sie keine Standardisierte Bewertung; sie sollen zeigen, wo aus meiner Sicht Bedarf besteht. Die Karte, die Kennzahlen und die einzelnen Linien liegen diesem Schreiben bei, und unter der folgenden Adresse lässt sich der Vorschlag im Einzelnen nachvollziehen:',
    p.url,
    '',
    'Ich würde mich freuen, wenn Sie den Vorschlag in Ihre weiteren Planungen einbeziehen, und bitte um eine kurze Rückmeldung.',
    '',
    'Mit freundlichen Grüßen',
  ].join('\n');
}

// DIN 5008, form B, in millimetres from the top left.
const LEFT = 25;
const RIGHT = 20;
const WIDTH = A4.w - LEFT - RIGHT;
const BODY_PT = 11;
const LEAD = 5; // 11 pt at roughly 1.3
const BOTTOM = 270;

/** Lay the letter out and return the PDF's bytes. */
export function letterPdf(p: LetterInput): Uint8Array {
  const pdf = new Pdf(p.subject);
  pdf.addPage();
  const s = p.sender;

  // Letterhead: the sender, right-aligned.
  const head = [s.name, s.street, s.place, s.email].filter(Boolean);
  head.forEach((t, i) => pdf.text(A4.w - RIGHT - textWidth(t, 9, i === 0), 15 + i * 4.2, t, 9, { bold: i === 0 }));

  // Return address in the window's top zone, then the recipient.
  const back = [s.name, s.street, s.place].filter(Boolean).join(' · ');
  if (back) pdf.text(LEFT, 59, back, 7, { gray: 0.35 });
  p.recipient
    .split('\n')
    .slice(0, 6)
    .forEach((t, i) => pdf.text(LEFT, 67 + i * 4.6, t, 10.5));

  // Date in the information block.
  const date = p.date.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
  const dated = p.place ? `${p.place}, ${date}` : date;
  pdf.text(A4.w - RIGHT - textWidth(dated, 10.5), 97, dated, 10.5);

  // Fold and punch marks.
  pdf.line(4, 105, 8, 105, 0.3, 0.6);
  pdf.line(4, 148.5, 10, 148.5, 0.3, 0.6);
  pdf.line(4, 210, 8, 210, 0.3, 0.6);

  let y = 106;
  for (const t of wrap(p.subject, WIDTH, BODY_PT, true)) {
    pdf.text(LEFT, y, t, BODY_PT, { bold: true });
    y += LEAD;
  }
  y += LEAD;

  const pageBreak = () => {
    pdf.addPage();
    y = 25;
  };
  for (const t of wrap(p.body, WIDTH, BODY_PT)) {
    if (y > BOTTOM) pageBreak();
    if (t) pdf.text(LEFT, y, t, BODY_PT);
    if (t.trim() === p.url) pdf.link(LEFT, y - 4, textWidth(t, BODY_PT), 5, p.url);
    y += LEAD;
  }
  if (s.name) {
    y += LEAD * 2;
    if (y > BOTTOM) pageBreak();
    pdf.text(LEFT, y, s.name, BODY_PT);
    y += LEAD;
  }
  y += LEAD;
  if (y > BOTTOM) pageBreak();
  pdf.text(LEFT, y, 'Anlage: Karte, Kennzahlen und Linien des Vorschlags', 9.5, { gray: 0.3 });

  attachment(pdf, p);

  const total = pdf.pageCount;
  if (total > 1) {
    for (let i = 0; i < total; i++) {
      const label = `Seite ${i + 1} von ${total}`;
      pdf.text(A4.w - RIGHT - textWidth(label, 8), 287, label, 8, { gray: 0.4, page: i });
    }
  }
  return pdf.bytes();
}

function attachment(pdf: Pdf, p: LetterInput) {
  pdf.addPage();
  let y = 22;
  pdf.text(LEFT, y, 'Anlage', 9, { gray: 0.4 });
  y += 7;
  for (const t of wrap(p.title, WIDTH, 15, true)) {
    pdf.text(LEFT, y, t, 15, { bold: true });
    y += 6.5;
  }
  y += 2;
  if (p.map) {
    y += pdf.image(p.map.jpeg, p.map.w, p.map.h, LEFT, y, WIDTH) + 7;
  }

  const f = p.figures;
  const rows: [string, string][] = [
    ['Neue Strecke', km(f.newKm)],
    ['Neue Stationen', String(f.newStations)],
    ['Investition (Schätzung)', eur(f.investmentEur)],
    ['Nutzen je Jahr', eur(f.benefitEur)],
    ['Nutzen-Kosten-Verhältnis', ratio(f.bcr)],
  ];
  if (f.openingYear) rows.push(['Fertigstellung etwa', String(f.openingYear)]);
  pdf.text(LEFT, y, 'Kennzahlen', 10.5, { bold: true });
  y += 6;
  for (const [k, v] of rows) {
    pdf.text(LEFT, y, k, 10);
    pdf.text(LEFT + 70, y, v, 10, { bold: true });
    y += 5;
  }

  const newPage = () => {
    pdf.addPage();
    y = 25;
  };
  if (p.lines.length) {
    y += 5;
    if (y > BOTTOM - 15) newPage();
    pdf.text(LEFT, y, 'Linien', 10.5, { bold: true });
    y += 6;
    for (const l of p.lines) {
      const headLine = `${l.label} ${l.name}`.trim();
      const meta = `${l.mode} · ${de(l.lengthKm)} km · ${l.stations.length} Halte`;
      const stops = l.stations.length ? l.stations.join(' – ') : '';
      const block = [
        ...wrap(headLine, WIDTH, 10, true).map((t) => ({ t, bold: true, size: 10, gray: 0 })),
        { t: meta, bold: false, size: 9, gray: 0.35 },
        ...wrap(stops, WIDTH, 9).map((t) => ({ t, bold: false, size: 9, gray: 0.2 })),
      ].filter((b) => b.t);
      if (y + block.length * 4.4 > BOTTOM) newPage();
      for (const b of block) {
        pdf.text(LEFT, y, b.t, b.size, { bold: b.bold, gray: b.gray });
        y += 4.4;
      }
      y += 2.5;
    }
  }

  y += 4;
  const note =
    `Die Zahlen stammen aus dem Modell von „${p.city} neu verbinden“, das Kosten, Fahrgäste und Nutzen vereinfacht abschätzt` +
    (p.dataSource ? ` (Bevölkerungsdaten: ${p.dataSource})` : '') +
    `; die Annahmen und Quellen sind auf der Website unter „Quellen und Methodik“ beschrieben. Der Vorschlag selbst: ${p.url}`;
  const noteLines = wrap(note, WIDTH, 8.5);
  if (y + noteLines.length * 4 > BOTTOM + 8) newPage();
  for (const t of noteLines) {
    pdf.text(LEFT, y, t, 8.5, { gray: 0.35 });
    y += 4;
  }
}
