// The network of a scenario as SVG markup, framed on what it would build. The
// preview image for shared links and the small picture on each card in
// "Entdecken" both draw it, at different sizes and strokes.

import type { ScenarioMeta } from './scenario-data';

// A line colour goes into the SVG markup as is, so only a plain hex value may.
const HEX = /^#[0-9a-fA-F]{6}$/;
const ACCENT = '#57c785';

export interface NetworkStyle {
  /** Colour of the lines already in service. */
  old: string;
  oldOpacity?: number;
  oldWidth: number;
  newWidth: number;
}

/**
 * Returns null when there is no geometry to draw, since a picture without a map
 * is better than a broken one.
 */
export function networkSvg(data: ScenarioMeta | null, w: number, h: number, style: NetworkStyle): string | null {
  const net = data?.document?.network;
  const edgeMap = net?.edges ?? {};
  const edges = Object.values(edgeMap) as {
    geo: { lat: number; lon: number }[] | [number, number][];
    status: string;
  }[];
  if (!edges.length) return null;

  // Each new line in its own colour, the U5 purple, the S4 blue, because a
  // single green thread says nothing about what is being proposed.
  const colourOf = new Map<string, string>();
  for (const line of Object.values(net?.lines ?? {})) {
    if (!line.included) continue;
    for (const e of line.edges) if (!colourOf.has(String(e))) colourOf.set(String(e), HEX.test(line.color) ? line.color : ACCENT);
  }
  const keys = Object.keys(edgeMap);

  const coords = (e: (typeof edges)[number]): [number, number][] =>
    (e.geo as unknown[])
      .map((p) =>
        Array.isArray(p) ? ([p[0], p[1]] as [number, number]) : ([(p as { lon: number }).lon, (p as { lat: number }).lat] as [number, number])
      )
      .filter(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat));

  const isNew = (e: (typeof edges)[number]) => e.status !== 'in_service';
  const all = edges.map(coords).filter((c) => c.length > 1);
  const fresh = edges
    .map((e, i) => ({ set: coords(e), colour: colourOf.get(keys[i]) ?? ACCENT, isNew: isNew(e) }))
    .filter((x) => x.isNew && x.set.length > 1);
  if (!all.length) return null;

  const lat0 = all[0][0][1];
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const bounds = (sets: [number, number][][]) => {
    let a = Infinity;
    let b = Infinity;
    let c = -Infinity;
    let d = -Infinity;
    for (const set of sets)
      for (const [lon, lat] of set) {
        a = Math.min(a, lon * kx);
        c = Math.max(c, lon * kx);
        b = Math.min(b, -lat);
        d = Math.max(d, -lat);
      }
    return [a, b, c, d] as const;
  };
  // Framed on what would be built, but never so tightly that the existing
  // network is cut through mid-stroke at the edges: a line that stops dead at
  // the border reads as a rendering fault rather than as a map. So the frame
  // is widened towards the surrounding network, up to a limit, which gives the
  // new line context without shrinking it into the middle of the picture.
  const [fx0, fy0, fx1, fy1] = bounds(fresh.length ? fresh.map((f) => f.set) : all);
  const [ax0, ay0, ax1, ay1] = bounds(all);
  const grow = 0.28;
  let minX = Math.max(fx0 - (fx1 - fx0) * grow, Math.min(fx0, ax0));
  let maxX = Math.min(fx1 + (fx1 - fx0) * grow, Math.max(fx1, ax1));
  let minY = Math.max(fy0 - (fy1 - fy0) * grow, Math.min(fy0, ay0));
  let maxY = Math.min(fy1 + (fy1 - fy0) * grow, Math.max(fy1, ay1));
  const MIN_SPAN = 0.05;
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  const spanX = Math.max((maxX - minX) * 1.12, MIN_SPAN);
  const spanY = Math.max((maxY - minY) * 1.12, MIN_SPAN);
  minX = midX - spanX / 2;
  maxX = midX + spanX / 2;
  minY = midY - spanY / 2;
  maxY = midY + spanY / 2;

  const s = Math.min(w / (maxX - minX), h / (maxY - minY));
  const ox = (w - (maxX - minX) * s) / 2;
  const oy = (h - (maxY - minY) * s) / 2;
  const path = (set: [number, number][]) =>
    set
      .map(([lon, lat], i) => {
        const x = (ox + (lon * kx - minX) * s).toFixed(1);
        const y = (oy + (-lat - minY) * s).toFixed(1);
        return `${i ? 'L' : 'M'}${x} ${y}`;
      })
      .join('');

  const old = edges
    .map((e, i) => (isNew(e) ? null : all[i]))
    .filter(Boolean) as [number, number][][];
  const oldOpacity = style.oldOpacity === undefined ? '' : ` opacity="${style.oldOpacity}"`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    // Heavy enough to read as a network rather than as stray threads; the new
    // line still stands well clear of it at about twice the width.
    `<g${oldOpacity}>` +
    old.map((set) => `<path d="${path(set)}" stroke="${style.old}" stroke-width="${style.oldWidth}"/>`).join('') +
    `</g>` +
    fresh
      .map((f) => `<path d="${path(f.set)}" stroke="${f.colour}" stroke-width="${style.newWidth}" opacity="0.95"/>`)
      .join('') +
    `</g></svg>`
  );
}
