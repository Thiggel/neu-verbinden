'use client';

// Names for the planned projects, drawn beside the map.
//
// A first look at the map has to say three things: what runs today, what is
// planned, and that more can be drawn. The planned lines say the second only
// to someone who knows them, so each one gets a label on a thin leader that
// names it and shows whether it pays off for the city on its own.
//
// The figure is the net present value of the project alone against today's
// network, which is the only comparison that does not depend on which other
// projects happen to be switched on.

import { useEffect, useRef, useState } from 'react';
import type { Map as MlMap } from 'maplibre-gl';
import { eur } from '@/lib/format';
import type { LineGeometry } from '@/lib/types';

export interface Callout {
  id: number;
  /** Net present value of the project alone, against today's network. */
  npv: number;
}

type Dir = 'ne' | 'nw' | 'se' | 'sw';
const DIRS: Dir[] = ['ne', 'nw', 'se', 'sw'];
/** Length of the leader along each axis, so that it runs at 45°. */
const LEADS = [26, 60];
const BOX_H = 38;

/** "U5 Ost: Bramfeld – City Nord" → "U5 Ost"; a name without a prefix stays whole. */
export function shortName(l: Pick<LineGeometry, 'label' | 'name'>): string {
  const [head, ...rest] = l.name.split(':');
  if (!rest.length) return l.name;
  return head.trim() === l.label ? `${l.label} ${rest.join(':').trim()}` : head.trim();
}

/** The point halfway along the line, by distance rather than by vertex count. */
function midpoint(geo: [number, number][]): [number, number] | null {
  if (!geo.length) return null;
  let total = 0;
  const seg: number[] = [];
  for (let i = 1; i < geo.length; i++) {
    const d = Math.hypot(geo[i][0] - geo[i - 1][0], (geo[i][1] - geo[i - 1][1]) * 1.6);
    seg.push(d);
    total += d;
  }
  let left = total / 2;
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] && seg[i] > 0) {
      const t = left / seg[i];
      return [geo[i][0] + (geo[i + 1][0] - geo[i][0]) * t, geo[i][1] + (geo[i + 1][1] - geo[i][1]) * t];
    }
    left -= seg[i];
  }
  return geo[Math.floor(geo.length / 2)];
}

export function PlanCallouts({
  map,
  lines,
  callouts,
  onSelect,
}: {
  map: MlMap;
  lines: LineGeometry[];
  callouts: Callout[];
  onSelect: (id: number) => void;
}) {
  const items = callouts
    .map((c) => {
      const l = lines.find((x) => x.id === c.id);
      const at = l && midpoint(l.geo);
      return l && at ? { ...c, line: l, text: shortName(l), at } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x != null);

  const nodes = useRef(new Map<number, HTMLDivElement>());
  // Which way each label points. Decided when the map settles, so that labels
  // do not flip sides while it moves.
  const [dirs, setDirs] = useState<Record<number, { d: Dir; lead: number } | null>>({});
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    const place = () => {
      const { width, height } = map.getCanvas().getBoundingClientRect();
      const boxes: { x: number; y: number; w: number; h: number }[] = [];
      const next: Record<number, { d: Dir; lead: number } | null> = {};
      const pts = itemsRef.current.map((it) => map.project(it.at));
      // Leaders must not cross the other anchors either.
      pts.forEach((p) => boxes.push({ x: p.x - 4, y: p.y - 4, w: 8, h: 8 }));
      itemsRef.current.forEach((it, i) => {
        const p = pts[i];
        if (p.x < 0 || p.y < 0 || p.x > width || p.y > height) {
          next[it.id] = null;
          return;
        }
        const w = Math.max(it.text.length * 6.8, 90) + 18;
        let chosen: { d: Dir; lead: number } | null = null;
        // A longer leader is tried only once every short one collides, so
        // that crowded labels move out of the way rather than disappear.
        for (const lead of LEADS) for (const d of DIRS) {
          if (chosen) break;
          const sx = d.endsWith('e') ? 1 : -1;
          const sy = d.startsWith('n') ? -1 : 1;
          const ex = p.x + sx * lead;
          const ey = p.y + sy * lead;
          const box = { x: sx > 0 ? ex : ex - w, y: ey - BOX_H / 2, w, h: BOX_H };
          const inside = box.x >= 4 && box.y >= 4 && box.x + w <= width - 4 && box.y + BOX_H <= height - 4;
          const free = !boxes.some(
            (q) => !(box.x + box.w < q.x || q.x + q.w < box.x || box.y + box.h < q.y || q.y + q.h < box.y)
          );
          if (inside && free) {
            chosen = { d, lead };
            boxes.push(box);
          }
        }
        next[it.id] = chosen;
      });
      setDirs((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    const position = () => {
      for (const it of itemsRef.current) {
        const el = nodes.current.get(it.id);
        if (!el) continue;
        const p = map.project(it.at);
        const moving = map.isMoving();
        el.style.transform = `translate3d(${moving ? p.x : Math.round(p.x)}px,${moving ? p.y : Math.round(p.y)}px,0)`;
      }
    };
    map.on('render', position);
    map.on('moveend', place);
    map.on('resize', place);
    place();
    position();
    return () => {
      map.off('render', position);
      map.off('moveend', place);
      map.off('resize', place);
    };
    // The items are read through the ref; a change in which lines are labelled
    // re-runs the layout through the key below.
  }, [map, items.map((i) => i.id).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {items.map((it) => {
        const placed = dirs[it.id];
        if (!placed) return null;
        const { d, lead: LEAD } = placed;
        const sx = d.endsWith('e') ? 1 : -1;
        const sy = d.startsWith('n') ? -1 : 1;
        const up = it.npv >= 0;
        return (
          <div
            key={it.id}
            ref={(el) => {
              if (el) {
                nodes.current.set(it.id, el);
                const p = map.project(it.at);
                el.style.transform = `translate3d(${Math.round(p.x)}px,${Math.round(p.y)}px,0)`;
              } else nodes.current.delete(it.id);
            }}
            className="absolute left-0 top-0 h-0 w-0"
          >
            <svg
              className="absolute overflow-visible text-ink/60"
              width="1"
              height="1"
              style={{ left: 0, top: 0 }}
              aria-hidden
            >
              <circle r="3" fill={it.line.color} stroke="var(--surface)" strokeWidth="1.5" />
              <line x1="0" y1="0" x2={sx * LEAD} y2={sy * LEAD} stroke="currentColor" strokeWidth="1" />
            </svg>
            <button
              type="button"
              onClick={() => onSelect(it.id)}
              title="Barwert des Vorhabens allein, gemessen am heutigen Netz"
              className="pointer-events-auto absolute flex items-center whitespace-nowrap rounded-lg border border-edge bg-surface/95 px-2 py-1 text-left shadow-md backdrop-blur hover:bg-subtle"
              style={{
                left: sx > 0 ? LEAD : undefined,
                right: sx < 0 ? LEAD : undefined,
                top: sy * LEAD,
                transform: 'translateY(-50%)',
                height: BOX_H,
              }}
            >
              <span className="flex flex-col leading-tight">
                <span className="text-[12px] font-semibold text-ink">{it.text}</span>
                <span
                  className={`text-[11px] font-medium ${
                    up ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  <span aria-hidden>{up ? '▲' : '▼'}</span> {eur(it.npv, { sign: true })}
                  <span className="sr-only">{up ? ' Nettonutzen' : ' Nettoverlust'} für die Stadt</span>
                </span>
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
