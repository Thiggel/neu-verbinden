'use client';

// A short note on top of the map that says where things are, shown on every
// visit until it is turned off.
//
// The welcome note explains why the site exists, but once it is closed the
// editor starts with both side panels folded away, and a map with nothing
// around it does not say that it can be changed. This note points at the
// controls instead of explaining them, and it offers the guided tour to those
// who want more. It stays out of the way of anyone who has turned it off, and
// the box to do so starts unticked, so that a visitor who simply closes it
// sees it again next time.

import { useEffect, useState } from 'react';

const KEY = 'hh-map-hint-off';

export function MapHint({
  desktop,
  hidden,
  onTour,
}: {
  desktop: boolean;
  /**
   * Whether the visitor has moved on, by starting the tour or picking a tool. The note
   * then closes for this visit, since coming back after the line is finished
   * would interrupt the one who has already found the controls.
   */
  hidden: boolean;
  onTour: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [never, setNever] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY)) setOpen(true);
    } catch {
      setOpen(true);
    }
  }, []);

  useEffect(() => {
    if (hidden) setOpen(false);
  }, [hidden]);

  if (!open || hidden) return null;

  const close = () => {
    setOpen(false);
    if (never) {
      try {
        localStorage.setItem(KEY, '1');
      } catch {}
    }
  };

  return (
    <div
      role="status"
      className="pointer-events-auto absolute left-1/2 z-20 w-[min(420px,calc(100%-24px))] -translate-x-1/2 animate-rise rounded-2xl border border-edge bg-surface/95 p-4 text-[13.5px] leading-relaxed shadow-xl backdrop-blur max-lg:top-16 lg:top-3"
    >
      <p className="font-semibold">Willkommen! Hier siehst du alle bestehenden Linien.</p>
      {desktop ? (
        <>
          <p className="mt-2">
            Links kannst du das Menü zum Bearbeiten öffnen und rechts ein Menü, in dem du Kosten und Nutzen
            vergleichst.
          </p>
          <p className="mt-2">
            Ganz oben links wählst du zwischen dem Bestand, den geplanten Vorhaben und einer ganz leeren Karte.
          </p>
        </>
      ) : (
        <>
          <p className="mt-2">
            Unten wählst du das Verkehrsmittel und das Werkzeug zum Bearbeiten, während du über „Analyse“ Kosten
            und Nutzen vergleichst.
          </p>
          <p className="mt-2">
            Ganz oben wählst du zwischen dem Bestand, den geplanten Vorhaben und einer ganz leeren Karte.
          </p>
        </>
      )}
      <div className="mt-3 flex items-start justify-end gap-2">
        <button
          className="btn btn-guide"
          onClick={() => {
            close();
            onTour();
          }}
        >
          Anleitung
        </button>
        {/* The button stretches to the label's width, so that the two share
            their edges and the label is centred under it rather than reaching
            out to one side and pushing "Anleitung" away. */}
        <div className="flex flex-col gap-2">
          <button className="btn btn-primary" onClick={close}>
            Verstanden
          </button>
          <label className="flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap text-[11.5px] leading-none text-muted">
            <input
              type="checkbox"
              checked={never}
              onChange={(e) => setNever(e.target.checked)}
              className="m-0 h-3 w-3 shrink-0 accent-slate-900 dark:accent-slate-100"
            />
            nicht mehr anzeigen
          </label>
        </div>
      </div>
    </div>
  );
}
