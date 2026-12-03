// Planned and drawn lines are known only by their stations, so the engine joins
// them with straight segments, which on the map reads as a kink at every
// station. Real tunnels and tracks run in curves, so this module bends each
// straight segment into a curve that passes through both of its stations and
// leaves each station in the direction that points from the previous station
// to the next one.
//
// The curve is for drawing only. Lengths, costs and travel times stay those of
// the engine, which reckons with the straight segments, so no figure moves.

import type { LineGeometry, RenderState } from './types';

type P = [number, number];

const M_PER_DEG_LAT = 111_320;

/** Point every this many metres along a curve, within the bounds below. */
const STEP_M = 120;
const MIN_STEPS = 4;
const MAX_STEPS = 32;

const same = (a: P, b: P) => a[0] === b[0] && a[1] === b[1];

/**
 * A cubic Hermite curve from `p1` to `p2`, whose tangents are the chords to the
 * neighbours, weighted by the length of this segment, so that a short segment
 * next to a long one does not swing out. A missing neighbour leaves that end
 * pointing straight along the segment.
 */
function bend(p0: P | null, p1: P, p2: P, p3: P | null): P[] {
  const kx = M_PER_DEG_LAT * Math.cos((p1[1] * Math.PI) / 180);
  const ky = M_PER_DEG_LAT;
  const toM = (p: P): P => [p[0] * kx, p[1] * ky];
  const a = toM(p1);
  const b = toM(p2);
  const d12 = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (d12 < 1) return [p1, p2];
  const chord: P = [b[0] - a[0], b[1] - a[1]];
  /** The chord `from` → `to` through `at`, weighted by this segment's share of it. */
  const tangent = (from: P | null, at: P, to: P | null): P => {
    if (!from || !to) return chord;
    const f = toM(from);
    const t = toM(to);
    const span = Math.hypot(at[0] - f[0], at[1] - f[1]) + Math.hypot(t[0] - at[0], t[1] - at[1]);
    const w = span > 0 ? d12 / span : 0;
    return [(t[0] - f[0]) * w, (t[1] - f[1]) * w];
  };
  // Leaving p1 along p0 → p2, arriving at p2 along p1 → p3.
  const m1 = tangent(p0, a, p2);
  const m2 = tangent(p1, b, p3);

  const n = Math.min(MAX_STEPS, Math.max(MIN_STEPS, Math.ceil(d12 / STEP_M)));
  const out: P[] = [p1];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const x = h00 * a[0] + h10 * m1[0] + h01 * b[0] + h11 * m2[0];
    const y = h00 * a[1] + h10 * m1[1] + h01 * b[1] + h11 * m2[1];
    out.push([x / kx, y / ky]);
  }
  out.push(p2);
  return out;
}

type Seg = LineGeometry['segments'][number];

const key = (p: P) => `${p[0]},${p[1]}`;

/** The point next to `at` on a segment that ends there, if it does. */
function beside(at: P, seg: Seg | undefined): P | null {
  if (!seg || seg.geo.length < 2) return null;
  const g = seg.geo as P[];
  if (same(g[g.length - 1], at)) return g[g.length - 2];
  if (same(g[0], at)) return g[1];
  return null;
}

/**
 * Each straight segment of a line bent through its stations; traced ones stay.
 * A line ends where another section of the same route begins, as U5 Ost hands
 * over to the next U5 section, and `joins` holds those sections' points beside
 * each shared end, so that the curve runs through the joint as well.
 */
export function smoothLine(line: LineGeometry, joins?: Map<string, P[]>): LineGeometry {
  const segs = line.segments;
  if (!segs.some((s) => s.geo.length === 2)) return line;
  const across = (at: P): P | null => {
    const others = joins?.get(key(at))?.filter((q) => !segs.some((s) => s.geo.some((g) => same(g as P, q))));
    return others && others.length === 1 ? others[0] : null;
  };
  const segments = segs.map((s, i) => {
    if (s.geo.length !== 2) return s;
    const [p1, p2] = s.geo as [P, P];
    const p0 = beside(p1, segs[i - 1]) ?? beside(p1, segs[i + 1]) ?? across(p1);
    const p3 = beside(p2, segs[i + 1]) ?? beside(p2, segs[i - 1]) ?? across(p2);
    // A neighbour that turns back on itself would bend the curve the wrong way.
    return { ...s, geo: bend(p0 && !same(p0, p2) ? p0 : null, p1, p2, p3 && !same(p3, p1) ? p3 : null) };
  });
  return { ...line, segments };
}

export function smoothRender(render: RenderState): RenderState {
  // For each route, by label and mode, the points beside every segment end.
  const routes = new Map<string, Map<string, P[]>>();
  for (const l of render.lines) {
    if (!l.included) continue;
    const route = `${l.mode}:${l.label}`;
    const joins = routes.get(route) ?? new Map<string, P[]>();
    routes.set(route, joins);
    for (const s of l.segments) {
      const g = s.geo as P[];
      if (g.length < 2) continue;
      for (const [end, next] of [[g[0], g[1]], [g[g.length - 1], g[g.length - 2]]] as [P, P][]) {
        const list = joins.get(key(end)) ?? [];
        if (!list.some((q) => same(q, next))) list.push(next);
        joins.set(key(end), list);
      }
    }
  }
  return {
    ...render,
    lines: render.lines.map((l) => smoothLine(l, routes.get(`${l.mode}:${l.label}`))),
  };
}
