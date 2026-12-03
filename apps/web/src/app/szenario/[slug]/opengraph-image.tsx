// The picture a shared link unfurls to.
//
// Same idea as the in-app share card, but drawn on the server so a crawler
// gets it without running JavaScript: the network as a poster, the new lines
// bright, and the three figures that decide whether a plan is worth arguing
// about. The network itself is an inline SVG — satori draws that fine, and it
// keeps the whole image under a few kilobytes.

import { ImageResponse } from 'next/og';
import { fetchScenario } from './scenario-data';
import { networkSvg } from './network-svg';

export const runtime = 'nodejs';
export const alt = 'Netzentwurf';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const C = {
  bg: '#0b0e12',
  panel: '#151b24',
  ink: '#f2f5f9',
  muted: '#8f9aab',
  faint: '#3a4655',
  accent: '#57c785',
};

const km = (v: number) => `${v.toFixed(1).replace('.', ',')} km`;
const eur = (v: number) =>
  Math.abs(v) >= 1e9
    ? `${(v / 1e9).toFixed(1).replace('.', ',')} Mrd. €`
    : `${Math.round(v / 1e6).toLocaleString('de-DE')} Mio. €`;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await fetchScenario(slug);
  const mapW = 700;
  const mapH = 470;
  const svg = networkSvg(data, mapW, mapH, { old: C.faint, oldWidth: 4.5, newWidth: 7 });
  const map = svg && `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

  const cells: [string, string, string][] = data
    ? [
        ['INVESTITION', eur(data.investment_eur), 'Modellschätzung'],
        ['NUTZEN', eur(data.annual_benefit_eur), 'pro Jahr'],
        [
          'NUTZEN-KOSTEN',
          data.benefit_cost_ratio > 0 ? data.benefit_cost_ratio.toFixed(2).replace('.', ',') : '–',
          'Modellwert',
        ],
      ]
    : [];

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          background: C.bg,
          color: C.ink,
          fontFamily: 'sans-serif',
          padding: 32,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', width: 726 }}>
          <div style={{ display: 'flex', fontSize: 17, letterSpacing: 4, color: C.muted, marginLeft: 4 }}>
            {(data?.city ?? 'hamburg').toUpperCase()} · NETZENTWURF
          </div>
          <div style={{ display: 'flex', flexGrow: 1, alignItems: 'center' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {map ? <img src={map} width={mapW} height={mapH} alt="" /> : <div />}
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: 410,
            background: C.panel,
            borderRadius: 26,
            padding: 34,
          }}
        >
          <div style={{ display: 'flex', fontSize: 36, fontWeight: 700, lineHeight: 1.12 }}>
            {(data?.title ?? 'Netzentwurf').slice(0, 46)}
          </div>
          <div style={{ display: 'flex', fontSize: 17, color: C.muted, marginTop: 12 }}>
            {data
              ? [
                  `${km(data.new_km)} neu`,
                  `${data.new_stations} Stationen`,
                  data.opening_year ? `ab ${data.opening_year}` : null,
                ]
                  .filter(Boolean)
                  .join('  ·  ')
              : ''}
          </div>
          <div style={{ display: 'flex', fontSize: 17, color: C.muted, marginTop: 4 }}>
            {data?.author_name ? `von ${data.author_name}` : ''}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 16 }}>
            {cells.map(([label, value, note]) => (
              <div key={label} style={{ display: 'flex', flexDirection: 'column', marginTop: 11 }}>
                <div style={{ display: 'flex', fontSize: 15, letterSpacing: 3, color: C.muted }}>
                  {label}
                </div>
                {/* The note goes under the number, not beside it. Beside a
                    wide figure it read as part of the number, and this picture
                    is mostly seen at thumbnail size in a timeline. */}
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <div
                    style={{
                      display: 'flex',
                      fontSize: 34,
                      fontWeight: 700,
                      color:
                        label === 'NUTZEN-KOSTEN' && (data?.benefit_cost_ratio ?? 0) >= 1
                          ? C.accent
                          : C.ink,
                    }}
                  >
                    {value}
                  </div>
                  <div style={{ display: 'flex', fontSize: 15, color: C.muted, marginTop: 2 }}>
                    {note}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', flexGrow: 1 }} />
          <div style={{ display: 'flex', fontSize: 13, color: C.muted, lineHeight: 1.4, marginTop: 14 }}>
            Modellschätzung, keine offizielle Kosten-Nutzen-Untersuchung. Daten: OpenStreetMap.
          </div>
        </div>
      </div>
    ),
    size
  );
}
