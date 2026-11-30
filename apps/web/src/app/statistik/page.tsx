'use client';

// How much the site is used, for anyone to see.
//
// Only counts are shown, which the server derives from what it stores anyway,
// so that nothing here could point to a single person. How many people merely
// visit is not counted on this server at all; see the note at the bottom.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { api, ApiUnavailable } from '@/lib/api';
import { count } from '@/lib/format';

type Stats = Awaited<ReturnType<typeof api.stats>>;

const CITY_NAMES: Record<string, string> = { hamburg: 'Hamburg', berlin: 'Berlin' };

export default function StatsPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .stats()
      .then(setStats)
      .catch((e) =>
        setError(e instanceof ApiUnavailable ? 'Der Server ist gerade nicht erreichbar.' : (e as Error).message)
      );
  }, []);

  const tiles: [string, number | undefined, string | undefined][] = [
    ['Konten', stats?.accounts, stats ? `${count(stats.accounts30d)} in den letzten 30 Tagen` : undefined],
    ['Veröffentlichte Entwürfe', stats?.published, stats ? `${count(stats.published30d)} in den letzten 30 Tagen` : undefined],
    ['Stimmen', stats?.votes, undefined],
    ['Kommentare', stats?.comments, undefined],
    ['Weiterentwickelte Entwürfe', stats?.forks, 'auf einem anderen Entwurf aufgebaut'],
  ];
  const peak = Math.max(1, ...(stats?.weeks ?? []).flatMap((w) => [w.accounts, w.published]));

  return (
    <div className="flex h-full flex-col bg-paper">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[960px] flex-1 px-4 py-5">
        <h1 className="text-[22px] font-semibold">Statistik</h1>
        <p className="mt-1 max-w-2xl text-[14px] leading-relaxed text-muted">
          Hier steht, wie viele Konten, Entwürfe, Stimmen und Kommentare die Seite zählt. Weil nur
          Summen gezeigt werden, lässt sich aus ihnen auf keine einzelne Person schließen.
        </p>

        {error && <p className="mt-4 text-[13px] text-muted">{error}</p>}

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {tiles.map(([label, value, note]) => (
            <section key={label} className="rounded-2xl border border-line bg-surface p-4">
              <p className="eyebrow">{label}</p>
              <p className="mt-1 text-[24px] font-semibold tabular-nums">
                {value === undefined ? '–' : count(value)}
              </p>
              {note && <p className="mt-0.5 text-[12px] text-muted">{note}</p>}
            </section>
          ))}
          <section className="rounded-2xl border border-line bg-surface p-4">
            <p className="eyebrow">Entwürfe je Stadt</p>
            <ul className="mt-2 space-y-1 text-[13px]">
              {(stats?.byCity ?? []).map((c) => (
                <li key={c.city} className="flex justify-between gap-2">
                  <span>{CITY_NAMES[c.city] ?? c.city}</span>
                  <span className="tabular-nums">{count(c.published)}</span>
                </li>
              ))}
              {stats && stats.byCity.length === 0 && <li className="text-muted">Noch keine.</li>}
            </ul>
          </section>
        </div>

        <section className="mt-5 rounded-2xl border border-line bg-surface p-4">
          <p className="eyebrow">Die letzten zwölf Wochen</p>
          <table className="mt-2 w-full text-[13px]">
            <thead>
              <tr className="text-left text-[12px] text-muted">
                <th className="py-1 font-normal">Woche ab</th>
                <th className="py-1 font-normal">Neue Konten</th>
                <th className="py-1 font-normal">Veröffentlicht</th>
              </tr>
            </thead>
            <tbody>
              {(stats?.weeks ?? []).map((w) => (
                <tr key={w.week} className="border-t border-line">
                  <td className="py-1.5 tabular-nums">
                    {new Date(`${w.week}T00:00:00`).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                  </td>
                  {[w.accounts, w.published].map((n, i) => (
                    <td key={i} className="py-1.5">
                      <span className="flex items-center gap-2">
                        <span className="w-8 tabular-nums">{count(n)}</span>
                        <span
                          aria-hidden
                          className="h-2 rounded-full bg-ink/70"
                          style={{ width: `${(n / peak) * 100}%`, maxWidth: '8rem' }}
                        />
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <p className="mt-5 max-w-2xl text-[12.5px] leading-relaxed text-muted">
          Wie viele Menschen die Seite aufrufen, wird ohne Cookies und ohne gespeicherte
          IP-Adressen über die Web-Analyse des Hosters gezählt, die im Abschnitt{' '}
          <Link className="underline hover:text-ink" href="/rechtliches#datenschutz">
            Datenschutz
          </Link>{' '}
          beschrieben ist. Die Zahlen auf dieser Seite werden alle fünf Minuten neu berechnet
          {stats && `, zuletzt am ${new Date(stats.generatedAt).toLocaleString('de-DE')}`}.
        </p>
      </main>
    </div>
  );
}
