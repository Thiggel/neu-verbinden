'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ScenarioTemplate } from '@/lib/types';
import { Explain } from '@/components/Explain';
import { SiteIcon } from '@/components/NetworkMark';

/**
 * The bar above the editor: what the draft starts from, which city it is in,
 * and the two ways into the rest of the site.
 *
 * Everything that acts on the draft itself (undo, saving, sharing) lives in the
 * "Bearbeiten" panel, so that someone who has just arrived sees three choices
 * here rather than ten. A phone has no such panel, so it passes the one action
 * it needs at hand, sharing, as `actions`; the guide, the way to the shared
 * drafts and the colour scheme then move into a menu, so that the bar fits on
 * one line and leaves the screen to the map.
 */
export function ScenarioBar({
  templates,
  templateId,
  onTemplate,
  cities,
  cityId,
  onCity,
  dark,
  onDark,
  onGuide,
  actions,
}: {
  templates: ScenarioTemplate[];
  templateId: string;
  onTemplate: (id: string) => void;
  /** Which cities the manifest offers, and which one is loaded. */
  cities: { id: string; name: string }[];
  cityId: string;
  onCity: (id: string) => void;
  dark: boolean;
  onDark: (v: boolean) => void;
  /** Starts the guided tour. */
  onGuide: () => void;
  /** The draft's own actions, where there is no side panel to hold them. */
  actions?: ReactNode;
}) {
  const current = templates.find((t) => t.id === templateId);
  const cityName = cities.find((c) => c.id === cityId)?.name ?? 'Hamburg';
  const compact = !!actions;
  return (
    // Three columns from `sm` up, so the title sits in the middle of the bar
    // whatever the controls on either side are doing. On a phone a single row
    // in the order city, starting point, actions: a second row for the
    // starting point cost the map forty pixels of a small screen.
    <header className="flex shrink-0 items-center gap-1.5 border-b border-edge bg-paper px-2 py-2 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-2 sm:px-3">
      <div className="order-2 flex min-w-0 flex-1 items-center gap-1 sm:order-none sm:flex-none sm:gap-1.5">
        <label className="sr-only" htmlFor="scenario">
          Ausgangslage
        </label>
        <select
          id="scenario"
          data-tour="scenario"
          value={templateId}
          onChange={(e) => onTemplate(e.target.value)}
          className="select min-w-0 flex-1 sm:max-w-[260px]"
        >
          {templateId === '' && <option value="">Eigener Entwurf</option>}
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
        {current?.summary && (
          <Explain
            info={{ title: current.title, what: current.summary, how: [] }}
            ariaLabel={`Was „${current.title}" enthält`}
          />
        )}
      </div>

      {/* The name of the thing, with the city in it, and the city is the part
          you can change, drawn as the same dropdown as the scenario. */}
      <div className="order-1 flex shrink-0 items-center gap-2 sm:order-none sm:justify-center">
        <SiteIcon size={24} className="hidden h-6 w-6 shrink-0 sm:block" />
        <h1 className="flex items-center gap-1.5 whitespace-nowrap text-[14px] font-semibold">
          {cities.length > 1 ? (
            <span data-tour="city" className="inline-flex">
              <label className="sr-only" htmlFor="city">
                Stadt wechseln
              </label>
              <select
                id="city"
                value={cityId}
                onChange={(e) => onCity(e.target.value)}
                title="Stadt wechseln"
                className="select text-[14px] font-semibold"
              >
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </span>
          ) : (
            <span>{cityName}</span>
          )}
          <span className="hidden font-normal text-muted sm:inline">neu verbinden</span>
        </h1>
      </div>

      <div className="order-3 flex shrink-0 items-center gap-1.5 sm:order-none sm:justify-end">
        {actions}
        {compact ? (
          <MoreMenu dark={dark} onDark={onDark} onGuide={onGuide} />
        ) : (
          <>
            <button
              data-tour="guide"
              className="btn btn-guide"
              onClick={onGuide}
              title="Eine kurze Führung durch den Editor"
            >
              Anleitung
            </button>
            <Link href="/entdecken" data-tour="discover" className="btn btn-discover">
              Entdecken
            </Link>
            <button
              className="btn btn-icon"
              onClick={() => onDark(!dark)}
              aria-label={dark ? 'Helles Design' : 'Dunkles Design'}
              title={dark ? 'Helles Design' : 'Dunkles Design'}
            >
              {dark ? '☀' : '☾'}
            </button>
          </>
        )}
      </div>
    </header>
  );
}

/** What the phone bar keeps out of sight: the guide, the shared drafts, the colour scheme. */
function MoreMenu({ dark, onDark, onGuide }: { dark: boolean; onDark: (v: boolean) => void; onGuide: () => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const item = 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[14px] hover:bg-subtle';
  return (
    <div ref={root} className="relative">
      <button
        className="btn btn-icon"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Mehr"
        title="Mehr"
      >
        ⋯
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-1.5 w-52 rounded-xl border border-line bg-surface p-1 shadow-xl animate-rise">
          <button
            role="menuitem"
            data-tour="guide"
            className={`${item} font-medium text-green-700 dark:text-green-400`}
            onClick={() => {
              setOpen(false);
              onGuide();
            }}
          >
            Anleitung
          </button>
          <Link role="menuitem" href="/entdecken" className={item} onClick={() => setOpen(false)}>
            Entdecken
          </Link>
          <button
            role="menuitem"
            className={item}
            onClick={() => {
              setOpen(false);
              onDark(!dark);
            }}
          >
            {dark ? 'Helles Design' : 'Dunkles Design'}
          </button>
        </div>
      )}
    </div>
  );
}
