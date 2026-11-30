'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ScenarioTemplate } from '@/lib/types';
import { Explain } from '@/components/Explain';
import { SiteIcon } from '@/components/NetworkMark';

/**
 * The bar above the editor: what the draft starts from, which city it is in,
 * and the two ways into the rest of the site.
 *
 * Everything that acts on the draft itself (undo, saving, sharing) lives in the
 * "Bearbeiten" panel, so that someone who has just arrived sees three choices
 * here rather than ten. A phone has no such panel, so it passes those actions
 * in as `actions` and they sit on the right.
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
  return (
    // Three columns from `sm` up, so the title sits in the middle of the bar
    // whatever the controls on either side are doing; on a phone an ordinary
    // row whose scenario select wraps to a line of its own, because squeezed
    // between the title and the actions it shrank to nothing.
    <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-paper px-2 py-2 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:flex-nowrap sm:px-3">
      <div className="order-last flex min-w-0 basis-full items-center gap-1.5 sm:order-none sm:basis-auto">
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
      <div className="flex min-w-0 items-center gap-2 sm:justify-center">
        <SiteIcon size={24} className="h-6 w-6 shrink-0" />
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

      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:ml-0 sm:justify-end">
        {actions}
        <button
          data-tour="guide"
          className={`btn btn-guide ${actions ? 'btn-icon' : ''}`}
          onClick={onGuide}
          title="Eine kurze Führung durch den Editor"
          aria-label="Anleitung"
        >
          {actions ? '?' : 'Anleitung'}
        </button>
        <Link href="/entdecken" data-tour="discover" className="btn btn-discover hidden lg:inline-flex">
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
      </div>
    </header>
  );
}
