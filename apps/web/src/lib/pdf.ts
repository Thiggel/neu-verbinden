// A minimal PDF writer, enough for a letter with one picture.
//
// A general library would bring tens of megabytes and an HTML renderer that a
// letter does not need. A letter needs text in one typeface, a few lines and a
// JPEG, and those are what the format offers without embedding anything: the
// standard Helvetica that every PDF reader carries, in Windows-1252, which
// covers German, and a JPEG passed through unchanged.
//
// Coordinates are millimetres from the top left, as in DIN 5008, and turned
// into PDF points from the bottom left only when the page is written.

// Advance widths in 1/1000 em for Windows-1252 codes 32–255, from Adobe's
// Core 14 metrics (Helvetica.afm and Helvetica-Bold.afm).
const REGULAR = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,0,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500];
const BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,0,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556];

const PT = 72 / 25.4;
export const A4 = { w: 210, h: 297 };

const CP1252_EXTRA: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87,
  0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91,
  0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98,
  0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

/** One character as a Windows-1252 byte; what the encoding lacks is approximated or dropped. */
function cp1252(ch: string): number {
  const u = ch.codePointAt(0) ?? 63;
  if (u >= 32 && u < 127) return u;
  if (u >= 160 && u < 256) return u;
  const extra = CP1252_EXTRA[u];
  if (extra) return extra;
  if (u === 0x2212) return 0x2d; // minus sign
  if (u === 0x202f || u === 0x2009 || u === 0x00a0) return 0xa0;
  if (u === 0x2192) return 0xbb; // → reads as »
  return 63; // ?
}

export function encode(text: string): number[] {
  return Array.from(text, cp1252);
}

/** Width of a string in millimetres. */
export function textWidth(text: string, sizePt: number, bold = false): number {
  const table = bold ? BOLD : REGULAR;
  let w = 0;
  for (const b of encode(text)) w += table[b - 32] || 556;
  return ((w / 1000) * sizePt) / PT;
}

/** Break a paragraph into lines no wider than `maxMm`, at spaces where possible. */
export function wrap(text: string, maxMm: number, sizePt: number, bold = false): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/ +/);
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (!line || textWidth(next, sizePt, bold) <= maxMm) {
        line = next;
        continue;
      }
      out.push(line);
      line = word;
    }
    // A single word wider than the column, such as a long link, is cut by characters.
    while (textWidth(line, sizePt, bold) > maxMm && line.length > 1) {
      let cut = line.length - 1;
      while (cut > 1 && textWidth(line.slice(0, cut), sizePt, bold) > maxMm) cut--;
      out.push(line.slice(0, cut));
      line = line.slice(cut);
    }
    out.push(line);
  }
  return out;
}

const escapeBytes = (bytes: number[]) =>
  bytes
    .map((b) => (b === 0x28 || b === 0x29 || b === 0x5c ? `\\${String.fromCharCode(b)}` : String.fromCharCode(b)))
    .join('');

const n = (v: number) => (Math.round(v * 100) / 100).toString();

interface Img {
  name: string;
  jpeg: Uint8Array;
  w: number;
  h: number;
}

interface Page {
  ops: string[];
  links: { rect: [number, number, number, number]; url: string }[];
}

export class Pdf {
  private pages: Page[] = [];
  private images: Img[] = [];
  private title: string;

  constructor(title = '') {
    this.title = title;
  }

  addPage() {
    this.pages.push({ ops: [], links: [] });
    return this;
  }

  get pageCount() {
    return this.pages.length;
  }

  private get page(): Page {
    if (!this.pages.length) this.addPage();
    return this.pages[this.pages.length - 1];
  }

  /** Text with its baseline at `y`. */
  text(x: number, y: number, s: string, size = 11, opts: { bold?: boolean; gray?: number; page?: number } = {}) {
    const target = opts.page != null ? this.pages[opts.page] : this.page;
    const g = opts.gray ?? 0;
    target.ops.push(
      `BT /${opts.bold ? 'F2' : 'F1'} ${n(size)} Tf ${n(g)} g ${n(x * PT)} ${n((A4.h - y) * PT)} Td (${escapeBytes(encode(s))}) Tj ET`
    );
    return this;
  }

  line(x1: number, y1: number, x2: number, y2: number, widthPt = 0.4, gray = 0) {
    this.page.ops.push(
      `${n(gray)} G ${n(widthPt)} w ${n(x1 * PT)} ${n((A4.h - y1) * PT)} m ${n(x2 * PT)} ${n((A4.h - y2) * PT)} l S`
    );
    return this;
  }

  /** A JPEG at its natural aspect ratio, `w` millimetres wide, top left at (x, y). Returns its height. */
  image(jpeg: Uint8Array, pxW: number, pxH: number, x: number, y: number, w: number): number {
    const name = `Im${this.images.length + 1}`;
    this.images.push({ name, jpeg, w: pxW, h: pxH });
    const h = (w * pxH) / pxW;
    this.page.ops.push(`q ${n(w * PT)} 0 0 ${n(h * PT)} ${n(x * PT)} ${n((A4.h - y - h) * PT)} cm /${name} Do Q`);
    return h;
  }

  /** A clickable area pointing at a web address. */
  link(x: number, y: number, w: number, h: number, url: string) {
    this.page.links.push({ rect: [x * PT, (A4.h - y - h) * PT, (x + w) * PT, (A4.h - y) * PT], url });
    return this;
  }

  /** The finished file. */
  bytes(): Uint8Array {
    const chunks: Uint8Array[] = [];
    const offsets: number[] = [];
    let length = 0;
    const push = (s: string | Uint8Array) => {
      const b = typeof s === 'string' ? latin1(s) : s;
      chunks.push(b);
      length += b.length;
    };
    // Object numbers: 1 catalog, 2 pages, 3 F1, 4 F2, 5 info, then images,
    // then per page its object and its content stream, then its links.
    const imgBase = 6;
    const pageBase = imgBase + this.images.length;
    let next = pageBase + this.pages.length * 2;
    const linkIds = this.pages.map((p) => p.links.map(() => next++));
    const total = next - 1;
    const obj = (id: number, body: string | Uint8Array[]) => {
      offsets[id] = length;
      push(`${id} 0 obj\n`);
      if (typeof body === 'string') push(body);
      else body.forEach(push);
      push('\nendobj\n');
    };

    push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    const kids = this.pages.map((_, i) => `${pageBase + i * 2} 0 R`).join(' ');
    obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${this.pages.length} >>`);
    obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    obj(5, `<< /Title (${escapeBytes(encode(this.title))}) /Producer (neu-verbinden.de) >>`);
    this.images.forEach((im, i) =>
      obj(imgBase + i, [
        latin1(
          `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB ` +
            `/BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>\nstream\n`
        ),
        im.jpeg,
        latin1('\nendstream'),
      ])
    );
    const xobjects = this.images.map((im, i) => `/${im.name} ${imgBase + i} 0 R`).join(' ');
    this.pages.forEach((p, i) => {
      const id = pageBase + i * 2;
      const annots = linkIds[i].length ? ` /Annots [${linkIds[i].map((l) => `${l} 0 R`).join(' ')}]` : '';
      obj(
        id,
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(A4.w * PT)} ${n(A4.h * PT)}] ` +
          `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${xobjects} >> >> /Contents ${id + 1} 0 R${annots} >>`
      );
      const content = p.ops.join('\n');
      obj(id + 1, `<< /Length ${latin1(content).length} >>\nstream\n${content}\nendstream`);
    });
    this.pages.forEach((p, i) =>
      p.links.forEach((l, j) =>
        obj(
          linkIds[i][j],
          `<< /Type /Annot /Subtype /Link /Rect [${l.rect.map(n).join(' ')}] /Border [0 0 0] ` +
            `/A << /S /URI /URI (${escapeBytes(encode(l.url))}) >> >>`
        )
      )
    );

    const xref = length;
    let table = `xref\n0 ${total + 1}\n0000000000 65535 f \n`;
    for (let id = 1; id <= total; id++) table += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
    push(table);
    push(`trailer\n<< /Size ${total + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

    const out = new Uint8Array(length);
    let at = 0;
    for (const c of chunks) {
      out.set(c, at);
      at += c.length;
    }
    return out;
  }
}

/** A string whose characters are already bytes. */
function latin1(s: string): Uint8Array {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff;
  return b;
}
