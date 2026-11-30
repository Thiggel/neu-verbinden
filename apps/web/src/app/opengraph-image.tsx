// The picture a link to the site unfurls to, wherever a page has none of its
// own. A shared plan draws its network instead, see `szenario/[slug]`.
//
// The emblem is the one from the welcome note, finished and on a dark ground
// like the tab icon, since a preview is small and has to read at a glance.

import { ImageResponse } from "next/og";

export const alt =
  "neu verbinden: Nahverkehr für Hamburg und Berlin selbst planen";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BG = "#0b0e12";
const INK = "#f2f5f9";
const MUTED = "#8f9aab";

const MARK =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">` +
  `<defs><clipPath id="c"><circle cx="48" cy="48" r="46"/></clipPath></defs>` +
  `<circle cx="48" cy="48" r="46" fill="#151b24"/>` +
  `<g clip-path="url(#c)" stroke-linecap="round" stroke-linejoin="round" stroke-width="6">` +
  `<path d="M-4 40 H34 L56 18 H100" stroke="#0075BF"/>` +
  `<path d="M-4 52 H39 L61 30 H100" stroke="#008B3C"/>` +
  `<path d="M26 52 V62 L40 76 H68" stroke="#DB2777"/>` +
  `</g>` +
  `<rect x="19" y="33" width="14" height="26" rx="7" fill="${BG}" stroke="${INK}" stroke-width="3"/>` +
  `<circle cx="68" cy="76" r="4.5" fill="${BG}" stroke="#DB2777" stroke-width="3"/>` +
  `</svg>`;

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        background: BG,
        color: INK,
        fontFamily: "sans-serif",
        padding: "0 80px",
        gap: 64,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`data:image/svg+xml;base64,${Buffer.from(MARK).toString("base64")}`}
        width={360}
        height={360}
        alt=""
      />
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div
          style={{
            display: "flex",
            fontSize: 22,
            letterSpacing: 5,
            color: MUTED,
          }}
        >
          HAMBURG · BERLIN
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 76,
            fontWeight: 700,
            lineHeight: 1.05,
            marginTop: 18,
          }}
        >
          Wie würdest Du den ÖPNV in deiner Stadt verbessern?
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 28,
            lineHeight: 1.35,
            color: MUTED,
            marginTop: 26,
          }}
        >
          U-Bahn, S-Bahn und Straßenbahn selbst zeichnen und sehen, was sie
          kosten und wem sie nützen.
        </div>
      </div>
    </div>,
    size,
  );
}
