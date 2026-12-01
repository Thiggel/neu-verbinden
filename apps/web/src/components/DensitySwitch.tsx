'use client';

import { DENSITY_STEPS, type DensityKind } from '@/lib/density';

const OPTIONS: { kind: DensityKind; label: string }[] = [
  { kind: 'none', label: 'Standard' },
  { kind: 'residents', label: 'Einwohner' },
  { kind: 'jobs', label: 'Arbeitsplätze' },
];

/** Where each figure comes from, per city, as it is described in docs/daten.md. */
function sourceNote(kind: Exclude<DensityKind, 'none'>, cityId: string | undefined): string {
  if (kind === 'jobs') {
    return 'Modelliert: Erwerbstätige am Arbeitsort (Arbeitskreis Erwerbstätigenrechnung), nach Nichtwohnfläche verteilt, also keine amtliche Zahl je Fläche.';
  }
  if (cityId === 'berlin') {
    return 'Einwohnerregister, Amt für Statistik Berlin-Brandenburg, verteilt nach Wohnfläche; im Umland Ortsgrößen aus OpenStreetMap.';
  }
  return 'Einwohner je Stadtteil, Statistikamt Nord, verteilt nach Wohnfläche; im Umland Ortsgrößen aus OpenStreetMap.';
}

const fmt = (n: number) => (n >= 1000 ? `${n / 1000}k` : String(n));

export function DensitySwitch({
  value,
  onChange,
  cityId,
  compact = false,
}: {
  value: DensityKind;
  onChange: (k: DensityKind) => void;
  cityId?: string;
  compact?: boolean;
}) {
  return (
    <div className="pointer-events-auto w-max max-w-[min(18rem,calc(100vw-1.5rem))] rounded-xl border border-edge bg-surface/95 p-1.5 text-[12px] shadow-sm backdrop-blur">
      <div role="radiogroup" aria-label="Kartenebene" className="flex gap-0.5">
        {OPTIONS.map((o) => (
          <button
            key={o.kind}
            role="radio"
            aria-checked={value === o.kind}
            onClick={() => onChange(o.kind)}
            className={`rounded-lg px-2 py-1 font-medium transition-colors ${
              value === o.kind ? 'bg-ink text-paper' : 'text-muted hover:bg-ink/5'
            }`}
          >
            {compact && o.kind === 'jobs' ? 'Arbeit' : o.label}
          </button>
        ))}
      </div>
      {value !== 'none' && (
        <div className="mt-1.5 px-1 pb-0.5">
          <div className="flex items-end gap-0.5">
            {DENSITY_STEPS[value].map((s) => (
              <div key={s.from} className="flex-1">
                <div className="h-2 rounded-sm" style={{ background: s.color }} />
                <div className="mt-0.5 text-[10px] tabular-nums text-muted">{fmt(s.from)}</div>
              </div>
            ))}
          </div>
          <p className="mt-1 text-[10.5px] leading-snug text-muted">
            {value === 'residents' ? 'Einwohner' : 'Arbeitsplätze'} je km². {sourceNote(value, cityId)}
          </p>
        </div>
      )}
    </div>
  );
}
