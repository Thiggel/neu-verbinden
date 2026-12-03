'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Map as MlMap } from 'maplibre-gl';
import { DensitySwitch } from '@/components/DensitySwitch';
import { MapCanvas } from '@/components/MapCanvas';
import { Analysis } from '@/components/editor/Analysis';
import { Layers } from '@/components/editor/Layers';
import { LineInspector, StationInspector } from '@/components/editor/Inspector';
import { EditModeBar, EditModeButton } from '@/components/editor/Toolbar';
import { BottomSheet } from '@/components/BottomSheet';
import { ScenarioBar } from '@/components/editor/ScenarioBar';
import { DraftActions } from '@/components/editor/DraftActions';
import { LoadingScreen } from '@/components/LoadingScreen';
import { Welcome } from '@/components/Welcome';
import { Tour } from '@/components/Tour';
import { MapHint, mapHintPending } from '@/components/MapHint';
import { cityFiguresFrom, cmd, loadEngine, type WasmEngine } from '@/lib/engine';
import { existingSwitchedOff, ownWorkOnly, scopeOf } from '@/lib/publish-scope';
import type { DrawEstimate, EditorController } from '@/lib/controller';
import { ask, askText } from '@/components/Dialog';
import { api, session } from '@/lib/api';
import { ensureSession } from '@/lib/account';
import { useUi, type UiState } from '@/lib/store';
import type { BaseMap, Diff, LineDetail, StationDetail } from '@/lib/types';
import { count, eur, eurRange, eurRangeShort, km } from '@/lib/format';
import { useMediaQuery } from '@/hooks/useMediaQuery';

import { CITY_KEY, DRAFT_KEY, DRAFT_TEMPLATE_KEY } from '@/lib/drafts';

const EDIT_NOTE_KEY = 'hh-edit-note-closed';

/**
 * Which city to open.
 *
 * `?stadt=berlin` wins, so a link can point at one; otherwise the last one
 * used; otherwise the one nearest the visitor; otherwise whatever the
 * manifest calls default. Each city has its own
 * saved draft, because a Hamburg network makes no sense on a Berlin map.
 */
function initialCity(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const asked = new URLSearchParams(window.location.search).get('stadt');
  if (asked) return asked.toLowerCase();
  try {
    const stored = localStorage.getItem(CITY_KEY);
    if (stored) return stored;
  } catch {}
  // On a first visit, the city the visitor is probably in. The guess is made
  // by the server from the region its host derives from the address
  // (see `middleware.ts`); no address is stored and no other service asked.
  const guess = document.cookie.match(/(?:^|; )hh-geo-city=([a-z]+)/)?.[1];
  return guess ?? undefined;
}

/**
 * Switch every existing line back on.
 *
 * The existing network is always part of the scenario, since no plan is going
 * to close it, and a draft or document saved while the editor still allowed
 * that would otherwise appraise a city without trains.
 */
function includeExisting(engine: WasmEngine) {
  for (const l of engine.renderState().lines) {
    if (l.source === 'existing' && !l.included) engine.setLineIncluded(l.id, true);
  }
}

export default function EditorPage() {
  const ui = useUi();
  const engineRef = useRef<WasmEngine | null>(null);
  const controllerRef = useRef<EditorController | null>(null);
  const mapRef = useRef<MlMap | null>(null);
  const [basemap, setBasemap] = useState<BaseMap | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'warn' } | null>(null);
  const [hoverLine, setHoverLine] = useState<number | null>(null);
  const [dark, setDark] = useState(false);
  const [sidebar, setSidebar] = useState<'layers' | 'analysis'>('analysis');
  const [drawing, setDrawing] = useState(0);
  const [tour, setTour] = useState(false);
  // Both side panels start as narrow rails, so that a first visit shows the
  // map and three choices rather than every control at once.
  const [leftOpen, setLeftOpenNow] = useState(false);
  const [rightOpen, setRightOpenNow] = useState(false);
  // A panel being folded stays mounted until its closing motion has run, and
  // any call that sets a panel's state ends that motion at once.
  const [closing, setClosing] = useState<{ left: boolean; right: boolean }>({ left: false, right: false });
  const setLeftOpen = useCallback((v: boolean) => {
    setClosing((c) => (c.left ? { ...c, left: false } : c));
    setLeftOpenNow(v);
  }, []);
  const setRightOpen = useCallback((v: boolean) => {
    setClosing((c) => (c.right ? { ...c, right: false } : c));
    setRightOpenNow(v);
  }, []);
  const fold = (side: 'left' | 'right') => setClosing((c) => ({ ...c, [side]: true }));
  const folded = (side: 'left' | 'right') => (e: React.AnimationEvent) => {
    if (e.target !== e.currentTarget || !closing[side]) return;
    if (side === 'left') setLeftOpen(false);
    else setRightOpen(false);
  };
  const beforeTour = useRef<{ left: boolean; right: boolean; editing: boolean } | null>(null);
  const [estimate, setEstimate] = useState<DrawEstimate | null>(null);
  const [lastDiff, setLastDiff] = useState<Diff | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const simTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const isTablet = useMediaQuery('(min-width: 700px)');

  // ------------------------------------------------------------ bootstrap --

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'));
    const wanted = initialCity();
    loadEngine(
      (p) => ui.set({ loadingStage: p.stage, loadingFraction: p.fraction, city: p.city ?? useUi.getState().city }),
      wanted
    )
      .then(({ engine, basemap, manifest, city }) => {
        engineRef.current = engine;
        try {
          localStorage.setItem(CITY_KEY, city.id);
        } catch {}
        if (process.env.NODE_ENV !== 'production') {
          (window as unknown as { __engine?: WasmEngine }).__engine = engine;
        }
        setBasemap(basemap);
        // Pick up an unfinished draft from a previous visit.
        let restored: string | null = null;
        let staleModel: string | null = null;
        let brokenDraft = false;
        // A first visit opens on what the city has decided to build, so that
        // the map shows the plans next to the network they extend. A city
        // without any plans has only the existing network to offer.
        const firstTemplate = engine.templates().some((t: { id: string }) => t.id === 'beschlossen')
          ? 'beschlossen'
          : 'bestand';
        let templateId = firstTemplate;
        const draftKey = `${DRAFT_KEY}-${city.id}`;
        try {
          const saved = localStorage.getItem(draftKey);
          // A draft that is today's network and nothing else is what any
          // change saved while the map still opened on that network alone.
          // Restoring it would hide the plans from exactly those who came
          // back, so it gives way to the first view. Only an exact match
          // counts, since a moved station is work worth keeping.
          const network = () => {
            includeExisting(engine);
            return JSON.stringify(JSON.parse(engine.toDocument('')).network);
          };
          let plain = '';
          if (saved) {
            engine.loadTemplate('bestand');
            plain = network();
          }
          const info = saved ? engine.loadDocument(saved) : null;
          if (info && network() !== plain) {
            restored = info.title;
            // A saved document carries the parameters it was computed with, so
            // that a published record stays reproducible. An unfinished draft
            // is not a record: left on an old model it would show figures that
            // change the moment it is published, which is the worst possible
            // moment to find out. Bring it forward and say so.
            if (!info.current) {
              engine.recalculateWithCurrentModel();
              staleModel = info.calculationVersion;
            }
            templateId = localStorage.getItem(`${DRAFT_TEMPLATE_KEY}-${city.id}`) ?? '';
          }
        } catch {
          restored = null;
          // A draft that no longer loads would be overwritten by the next
          // autosave. It is put aside instead, so that the work is not lost
          // without a word and can still be recovered from the browser.
          try {
            const bad = localStorage.getItem(draftKey);
            if (bad) {
              localStorage.setItem(`${draftKey}-broken`, bad);
              localStorage.removeItem(draftKey);
              brokenDraft = true;
            }
          } catch {}
        }
        // A template id saved for another city will not exist here. An *empty*
        // one is different: it means a document was loaded rather than a
        // template picked, and the header says "Eigener Entwurf" for it.
        // Treating that as unknown too made the header claim "Bestand 2026"
        // over a network that was nothing of the sort.
        const known =
            templateId === '' || engine.templates().some((t: { id: string }) => t.id === templateId);
        if (!known) templateId = firstTemplate;
        if (!restored) engine.loadTemplate(templateId);
        // The figures the "i" explanations quote describe the *city*, so they
        // come from `cityParams()` rather than `params()`. The two differ the
        // moment a document is loaded: restoring the draft above replaces the
        // engine's working parameters with the ones that draft was computed
        // with. Reading those here would have made the explanations describe a city
        // nobody had opened.
        ui.set({
          ready: true,
          city,
          cityFigures: cityFiguresFrom({ engine, basemap, manifest, city }),
          cities: Object.values(manifest.cities ?? {}),
          templates: engine.templates(),
          templateId,
          scenarioTitle: restored ?? 'Mein Entwurf',
          render: engine.renderState(),
          quick: engine.quickEstimate(),
          history: engine.history(),
        });
        // A draft that simply comes back is not announced: it is saved on
        // every change, so the notice appeared on every visit and covered the
        // welcome hint, while the map and the header already show the draft.
        // Only what the visitor could not expect is said.
        if (restored && staleModel) {
          showToast(`„${restored}" mit dem aktuellen Modell neu gerechnet (vorher ${staleModel})`);
        } else if (brokenDraft) {
          showToast(
            'Der zuletzt gespeicherte Entwurf ließ sich nicht öffnen und wurde im Browser beiseitegelegt.',
            'warn'
          );
        }
        scheduleSimulation();
      })
      .catch((e) => ui.set({ error: String(e?.message ?? e) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Declared before `scheduleSimulation`, which calls it. The order matters:
  // a dependency array is evaluated while the component renders, so naming a
  // callback that is defined further down would read it in its temporal dead
  // zone and throw. It worked only because the dependency was left out.
  const showToast = useCallback((text: string, tone: 'info' | 'warn' = 'info') => {
    setToast({ text, tone });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const scheduleSimulation = useCallback(() => {
    if (simTimer.current) clearTimeout(simTimer.current);
    useUi.setState({ simulating: true });
    // The full analysis is ~20 ms; debouncing keeps it off the drawing path.
    simTimer.current = setTimeout(() => {
      const engine = engineRef.current;
      if (!engine) return;
      try {
        useUi.setState({ result: engine.simulate(), simulating: false });
      } catch (e) {
        useUi.setState({ simulating: false });
        showToast(String((e as Error).message ?? e), 'warn');
      }
    }, 140);
  }, [showToast]);

  /** Keep the working draft in the browser so a reload never loses it. */
  const autosave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const engine = engineRef.current;
      if (!engine) return;
      try {
        const id = useUi.getState().city?.id ?? 'hamburg';
        localStorage.setItem(`${DRAFT_KEY}-${id}`, engine.toDocument(useUi.getState().scenarioTitle));
        localStorage.setItem(`${DRAFT_TEMPLATE_KEY}-${id}`, useUi.getState().templateId);
      } catch {
        // A full or disabled storage is not worth interrupting the user over.
      }
    }, 600);
  }, []);

  const refresh = useCallback(
    (_diff: Diff | null) => {
      const engine = engineRef.current;
      if (!engine) return;
      ui.set({
        render: engine.renderState(),
        quick: engine.quickEstimate(),
        history: engine.history(),
      });
      scheduleSimulation();
      autosave();
      // Keep the open inspector in sync with the change that just landed.
      const sel = useUi.getState().selection;
      if (sel) refreshSelection(sel.kind, sel.id);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scheduleSimulation, autosave]
  );

  const refreshSelection = useCallback((kind: 'station' | 'line' | 'edge', id: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    try {
      if (kind === 'station') {
        useUi.setState({ stationDetail: engine.stationDetail(id) as StationDetail, lineDetail: null });
      } else if (kind === 'line') {
        useUi.setState({ lineDetail: engine.lineDetail(id) as LineDetail, stationDetail: null });
      }
    } catch {
      useUi.setState({ selection: null, stationDetail: null, lineDetail: null, sheet: 'closed' });
    }
  }, []);

  const handlePick = useCallback(
    (kind: 'station' | 'line' | 'edge', id: number) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (id < 0) {
        useUi.setState({ selection: null, stationDetail: null, lineDetail: null, sheet: 'closed' });
        return;
      }
      if (kind === 'edge') {
        // Selecting a segment selects the line that runs over it.
        const render = useUi.getState().render;
        const line = render?.lines.find((l) => l.segments.some((s) => s.id === id));
        if (line) {
          useUi.setState({ selection: { kind: 'line', id: line.id }, sheet: 'half' });
          refreshSelection('line', line.id);
        }
        return;
      }
      useUi.setState({ selection: { kind, id }, sheet: 'half' });
      refreshSelection(kind, id);
    },
    [refreshSelection]
  );

  // ------------------------------------------------------------- shortcuts --

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const c = controllerRef.current;
      if (!c) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? c.redo() : c.undo();
        return;
      }
      switch (e.key.toLowerCase()) {
        case 'd': setTool('draw'); break;
        case 's': setTool('split'); break;
        case 'x': setTool('delete'); break;
        case 'enter': c.commitDraft(); break;
        case 'escape':
          // A line half drawn is dropped first, and only then the mode left.
          if (c.hasDraft) { c.clearDraft(); setDrawing(0); }
          else if (useUi.getState().editing) setEditing(false);
          break;
        case 'backspace': if (c.hasDraft) { e.preventDefault(); c.undoDraftPoint(); } break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The parameter type comes from the store, not from the `ui` snapshot: a
  // type-level mention of a value still counts as a dependency to the hooks
  // lint, and there is nothing there that can go stale.
  const setTool = useCallback((t: Parameters<UiState['setTool']>[0]) => {
    useUi.getState().setTool(t);
    controllerRef.current?.setTool(t);
    // Any tool that changes the map belongs to the edit mode, so choosing one,
    // by key or from a line's inspector, switches the mode on.
    if (t !== 'select' && !useUi.getState().editing) useUi.setState({ editing: true });
  }, []);

  // Switching the mode on starts with the pen, since drawing is what most
  // people come for; switching it off drops a half-drawn line and leaves the
  // map to be looked at.
  const setEditing = useCallback(
    (on: boolean) => {
      if (on) {
        setTool('draw');
        return;
      }
      controllerRef.current?.clearDraft();
      setDrawing(0);
      setEstimate(null);
      useUi.getState().setTool('select');
      controllerRef.current?.setTool('select');
      useUi.setState({ editing: false });
    },
    [setTool]
  );

  // The note beside the edit button shows whenever the mode is off, until it
  // is closed, since the button alone does not say what it is for.
  const [editNoteClosed, setEditNoteClosed] = useState(true);
  useEffect(() => {
    try {
      setEditNoteClosed(localStorage.getItem(EDIT_NOTE_KEY) === '1');
    } catch {
      setEditNoteClosed(false);
    }
  }, []);
  const closeEditNote = () => {
    setEditNoteClosed(true);
    try {
      localStorage.setItem(EDIT_NOTE_KEY, '1');
    } catch {}
  };
  const setMode = (m: UiState['mode']) => {
    useUi.setState({ mode: m });
    controllerRef.current?.setMode(m);
  };
  const editBar = (layout: 'top' | 'bottom', extra?: React.ReactNode) => (
    <EditModeBar
      tool={ui.tool}
      onTool={setTool}
      mode={ui.mode}
      onMode={setMode}
      onClose={() => setEditing(false)}
      onUndo={() => controllerRef.current?.undo()}
      onRedo={() => controllerRef.current?.redo()}
      canUndo={engineRef.current?.canUndo() ?? false}
      canRedo={engineRef.current?.canRedo() ?? false}
      layout={layout}
      extra={extra}
      extension={ui.extension}
      asNew={ui.extendAsNew}
      onAsNew={(on) => useUi.setState({ extendAsNew: on })}
    />
  );

  // --------------------------------------------------------------- actions --

  const toggleLine = useCallback(
    (id: number, included: boolean) => {
      const engine = engineRef.current;
      if (!engine) return;
      // The existing network always counts, so its box only decides how
      // strongly the line is drawn and leaves the scenario as it is.
      const line = useUi.getState().render?.lines.find((l) => l.id === id);
      if (line?.source === 'existing') {
        const bright = useUi.getState().brightLines.filter((b) => b !== id);
        useUi.setState({ brightLines: included ? [...bright, id] : bright });
        return;
      }
      try {
        engine.setLineIncluded(id, included);
        refresh(null);
      } catch (e) {
        showToast(String((e as Error).message), 'warn');
      }
    },
    [refresh, showToast]
  );

  const loadTemplate = useCallback(
    (id: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      const t = engine.loadTemplate(id);
      useUi.setState({ templateId: id, scenarioTitle: t.title, selection: null, stationDetail: null, lineDetail: null, sheet: 'closed' });
      refresh(null);
      showToast(`Szenario „${t.title}" geladen`);
    },
    [refresh, showToast]
  );

  const focusStation = useCallback((id: number) => {
    const engine = engineRef.current;
    const map = mapRef.current;
    if (!engine || !map) return;
    const d = engine.stationDetail(id);
    map.easeTo({ center: [d.lon, d.lat], zoom: Math.max(map.getZoom(), 13.4), duration: 600 });
    handlePick('station', id);
  }, [handlePick]);

  // ------------------------------------------------------------------ view --

  const quick = ui.quick;
  // The running total speaks of what one has done oneself, not of what a
  // chosen starting point already contains.
  const ownWork = ui.history.done.length > 0;
  const sel = ui.selection;

  // Switching parts of the existing network off is a legitimate thing to try,
  // and it turns every headline figure negative. The analysis panel says so
  // rather than leaving the reader to conclude the model is broken.
  // Picking a line or station on the map shows its details on the right, so
  // that panel has to be open for the pick to have any visible effect.
  useEffect(() => {
    if (sel) setRightOpen(true);
  }, [sel, setRightOpen]);

  const bright = useMemo(() => new Set(ui.brightLines), [ui.brightLines]);

  // What each planned project is worth on its own, against today's network.
  //
  // Computed once per city, one project at a time and off the first frame, so
  // that the map is usable while the eight or so appraisals run. Each one is
  // simulated with only that project and the existing network switched on;
  // the scenario itself is not touched.
  const [planValues, setPlanValues] = useState<Record<number, number>>({});
  const cityId = ui.city?.id;
  useEffect(() => {
    const engine = engineRef.current;
    if (!ui.ready || !engine) return;
    setPlanValues({});
    let doc: { network: { lines: Record<string, { source: string; included: boolean }> } };
    try {
      doc = JSON.parse(engine.toDocument('Einzelbewertung'));
    } catch {
      return;
    }
    const ids = Object.keys(doc.network.lines).filter((k) => doc.network.lines[k].source === 'planned');
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const step = (i: number) => {
      if (cancelled || i >= ids.length) return;
      const id = ids[i];
      for (const [k, l] of Object.entries(doc.network.lines)) l.included = l.source === 'existing' || k === id;
      try {
        const npv = engine.simulateDocument(JSON.stringify(doc)).appraisal.npvEur;
        if (Number.isFinite(npv)) setPlanValues((v) => ({ ...v, [Number(id)]: npv }));
      } catch {}
      timer = setTimeout(() => step(i + 1), 30);
    };
    timer = setTimeout(() => step(0), 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ui.ready, cityId]);

  // The planned projects in the scenario are named on the map while nothing
  // else is going on, since while drawing the labels would only be in the way.
  const callouts = useMemo(() => {
    if (ui.tool !== 'select' || !ui.render) return null;
    return ui.render.lines
      .filter((l) => l.source === 'planned' && l.included && planValues[l.id] != null)
      .map((l) => ({ id: l.id, npv: planValues[l.id] }));
  }, [ui.tool, ui.render, planValues]);

  const inspector = useMemo(() => {
    const engine = engineRef.current;
    if (!engine || !sel) return null;
    if (sel.kind === 'station' && ui.stationDetail) {
      return (
        <StationInspector
          detail={ui.stationDetail}
          onFocus={() => focusStation(ui.stationDetail!.id)}
          onRename={(name) => controllerRef.current?.run(cmd.renameNode(ui.stationDetail!.id, name))}
          onRemove={() => controllerRef.current?.run(cmd.removeStation(ui.stationDetail!.id))}
        />
      );
    }
    if (sel.kind === 'line' && ui.lineDetail) {
      const d = ui.lineDetail;
      return (
        <LineInspector
          detail={d}
          infrastructures={engine.allowedInfrastructure(d.mode)}
          onExtend={(end) => {
            setTool('draw');
            controllerRef.current?.startFrom(d.id, end);
            showToast('Zeichne von der Endhaltestelle aus weiter, denn die Linie wird beim Abschließen verlängert.');
          }}
          onShorten={(end) => controllerRef.current?.run(cmd.shortenLine(d.id, end, 1))}
          onDelete={() => {
            controllerRef.current?.run(cmd.deleteLine(d.id));
            useUi.setState({ selection: null, lineDetail: null, sheet: 'closed' });
          }}
          onRegenerate={() => controllerRef.current?.run(cmd.regenerateStations(d.id))}
          onToggle={(included) => toggleLine(d.id, included)}
          bright={bright.has(d.id)}
          onFocusStation={focusStation}
          onSetColor={(color) => controllerRef.current?.run(cmd.setLineStyle(d.id, { color }))}
          onSetStop={(node, stops) => controllerRef.current?.run(cmd.setLineStop(d.id, node, stops))}
        />
      );
    }
    return null;
  }, [sel, ui.stationDetail, ui.lineDetail, focusStation, setTool, showToast, toggleLine, bright]);

  if (ui.error) {
    return (
      <main className="grid h-full grid-cols-1 place-items-center p-8 text-center">
        <div>
          <h1 className="text-lg font-semibold">Das Modell konnte nicht geladen werden</h1>
          <p className="mt-2 max-w-md text-sm text-muted">{ui.error}</p>
        </div>
      </main>
    );
  }

  if (!ui.ready || !basemap || !engineRef.current) {
    return <LoadingScreen stage={ui.loadingStage} fraction={ui.loadingFraction} city={ui.city} />;
  }

  const sheetTitle = sel
    ? sel.kind === 'station'
      ? ui.stationDetail?.name ?? ''
      : ui.lineDetail?.name ?? ''
    : 'Analyse';
  const sheetSubtitle = sel
    ? sel.kind === 'station'
      ? ui.stationDetail?.lines.map((l) => l[0]).join(' · ')
      : `${ui.lineDetail ? km(ui.lineDetail.lengthKm) : ''}`
    : quick
      ? `${km(quick.newKm)} neu · ${quick.investmentEur > 0 ? eur(quick.investmentEur) : 'nichts zu bauen'}`
      : '';

  const saveDraft = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    const title = await askText('Entwurf speichern', 'Titel', useUi.getState().scenarioTitle, {
      hint: 'Die Datei landet in deinem Download-Ordner und lässt sich später wieder öffnen.',
    });
    if (!title) return;
    const json = engine.toDocument(title);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^\w\d-]+/g, '-').toLowerCase()}.hhnetz.json`;
    a.click();
    URL.revokeObjectURL(url);
    useUi.setState({ scenarioTitle: title });
    showToast('Entwurf gespeichert');
  };

  const loadDraft = (json: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    try {
      const info = engine.loadDocument(json);
      // Same reasoning as the restored draft: the editor is where you
      // work on a plan, not where an old result is preserved. Opening a
      // file to keep editing it and being shown figures from a
      // superseded model helps nobody — least of all when publishing
      // would quietly produce different ones.
      if (!info.current) engine.recalculateWithCurrentModel();
      includeExisting(engine);
      useUi.setState({ scenarioTitle: info.title, templateId: '' });
      refresh(null);
      const loaded = info.current
        ? `„${info.title}" geladen`
        : `„${info.title}" geladen und mit dem aktuellen Modell neu gerechnet (vorher ${info.calculationVersion})`;
      showToast(
        info.olderData
          ? `${loaded}; weil er auf dem Datenstand ${info.dataVersion} gezeichnet wurde, kann das heutige Netz von ihm abweichen.`
          : loaded,
        info.olderData ? 'warn' : undefined
      );
    } catch (e) {
      showToast(String((e as Error).message), 'warn');
    }
  };

  const draftActions = {
    onUndo: () => controllerRef.current?.undo(),
    onRedo: () => controllerRef.current?.redo(),
    canUndo: engineRef.current.canUndo(),
    canRedo: engineRef.current.canRedo(),
    history: ui.history,
    onUndoSteps: (n: number) => {
      for (let i = 0; i < n; i++) controllerRef.current?.undo();
    },
    onRedoSteps: (n: number) => {
      for (let i = 0; i < n; i++) controllerRef.current?.redo();
    },
    onSave: saveDraft,
    onLoad: loadDraft,
    onPublish: () => publishScenario(engineRef.current!, showToast),
    onLetter: () => publishScenario(engineRef.current!, showToast, 'letter'),
  };

  // The tour points at controls inside the panels, so it opens the panel a
  // step needs and, once it ends, puts both back as the visitor had them.
  const tourStep = (target: string) => {
    // The vehicles and the tools live in the edit box, which is only there
    // while the edit mode is on.
    if (['mode', 'tools'].includes(target) && !useUi.getState().editing) setEditing(true);
    if (!isDesktop) return;
    if (['lines', 'share'].includes(target)) setLeftOpen(true);
    if (target === 'analysis') setRightOpen(true);
  };
  const startTour = () => {
    beforeTour.current = { left: leftOpen, right: rightOpen, editing: ui.editing };
    setTour(true);
  };
  const endTour = () => {
    setTour(false);
    if (beforeTour.current) {
      setLeftOpen(beforeTour.current.left);
      setRightOpen(beforeTour.current.right);
      if (!beforeTour.current.editing) setEditing(false);
      beforeTour.current = null;
    }
  };

  return (
    <main className="flex h-full flex-col overflow-hidden bg-paper">
      {/* Reaching the map or the analysis by tabbing means passing sixty line
          checkboxes. These land you there in one keystroke, and stay out of
          the way until they are focused. */}
      <nav aria-label="Direkt zu" className="sr-only focus-within:not-sr-only">
        <div className="absolute left-2 top-2 z-50 flex gap-2">
          <button
            className="btn btn-primary"
            onClick={() => {
              // The canvas, not its container. MapLibre gives the canvas
              // tabindex="0" and leaves the wrapper unfocusable, so calling
              // focus() on the wrapper did nothing at all: the link looked
              // right, read right, and moved nobody anywhere.
              const el = document.querySelector<HTMLElement>('canvas.maplibregl-canvas');
              el?.focus();
            }}
          >
            Zur Karte
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              setRightOpen(true);
              requestAnimationFrame(() => document.getElementById('analyse-panel')?.focus());
            }}
          >
            Zur Analyse
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              setLeftOpen(true);
              requestAnimationFrame(() => document.getElementById('linien-panel')?.focus());
            }}
          >
            Zu den Linien
          </button>
        </div>
      </nav>
      <ScenarioBar
        templates={ui.templates}
        templateId={ui.templateId}
        onTemplate={loadTemplate}
        cities={ui.cities}
        cityId={ui.city?.id ?? ''}
        onCity={(id) => {
          // A different city is a different engine and a different map, and
          // the draft belongs to the city it was drawn in. Reloading with the
          // city in the address is simpler than tearing down the map, and it
          // makes the choice linkable.
          try {
            localStorage.setItem('hh-city', id);
          } catch {}
          window.location.href = `/?stadt=${encodeURIComponent(id)}`;
        }}
        dark={dark}
        onDark={(v) => {
          setDark(v);
          document.documentElement.classList.toggle('dark', v);
          try { localStorage.setItem('hh-theme', v ? 'dark' : 'light'); } catch {}
        }}
        onGuide={startTour}
        actions={isDesktop ? undefined : <DraftActions {...draftActions} layout="bar" />}
      />

      <div className="relative flex min-h-0 flex-1">
        {/* Desktop: tools on the left, analysis on the right (plan §19). */}
        {isDesktop && !leftOpen && (
          // The edit button sits on the folded panel, so that changing the map
          // is one click away and the strip says that it can be changed.
          <div className="flex shrink-0 flex-col border-r border-edge bg-paper">
            <EditModeButton
              className={`rail-pen ${ui.editing ? 'invisible' : ''}`}
              onClick={() => setEditing(true)}
            />
            <button
              className="rail rail-left flex-1"
              onClick={() => setLeftOpen(true)}
              aria-expanded={false}
              aria-controls="linien-panel"
              title="Den Entwurf speichern, teilen oder als Brief schicken und Linien ein- und ausschalten"
            >
              <span aria-hidden>›</span>
              <span className="rail-label">Entwurf</span>
            </button>
          </div>
        )}
        {isDesktop && leftOpen && (
          <aside
            id="linien-panel"
            tabIndex={-1}
            aria-label="Entwurf"
            className={`pane flex w-[336px] shrink-0 flex-col border-r border-edge bg-paper ${
              closing.left ? 'pane-closing' : 'pane-open'
            }`}
            onAnimationEnd={folded('left')}
          >
            <div className="flex h-full w-[336px] shrink-0 flex-col">
            {ui.editing ? (
              <PanelHead title="Entwurf" side="left" onClose={() => fold('left')} />
            ) : (
              // The pen stays where it stood on the folded rail and stretches
              // into the labelled button, so that the eye can follow it.
              <div className="flex items-center gap-1.5 border-b border-line py-2 pl-1.5 pr-1.5">
                <EditModeButton className="pen-grow flex-1 px-2" label="Bearbeitungsmodus" onClick={() => setEditing(true)} />
                <button className="btn btn-icon" onClick={() => fold('left')} aria-label="Entwurf einklappen" title="Einklappen">
                  ‹
                </button>
              </div>
            )}
            <div className="stagger contents">
            <div className="border-b border-line p-3">
              <DraftActions {...draftActions} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto" data-tour="lines">
              <Layers
                lines={ui.render?.lines ?? []}
                onToggle={toggleLine}
                bright={bright}
                onSelect={(id) => handlePick('line', id)}
                onHover={setHoverLine}
                selectedLine={sel?.kind === 'line' ? sel.id : null}
              />
            </div>
            </div>
            </div>
          </aside>
        )}

        <div className="relative min-w-0 flex-1" data-tour="map">
          <MapCanvas
            engine={engineRef.current}
            basemap={basemap}
            render={ui.render}
            dark={dark}
            initialCenter={ui.city ? [ui.city.center.lon, ui.city.center.lat] : undefined}
            city={ui.city}
            tool={ui.tool}
            schematic={ui.schematic}
            density={ui.density}
            highlightLine={hoverLine ?? (sel?.kind === 'line' ? sel.id : null)}
            bright={bright}
            // The note on a wide screen is about 240 pixels tall and covered
            // the northern projects, U5 Ost in Hamburg and the U8 to the
            // Märkisches Viertel in Berlin, which are the ones it talks about.
            topInset={isDesktop && mapHintPending() ? 240 : 0}
            callouts={callouts}
            onCallout={(id) => handlePick('line', id)}
            onReady={(c, m) => {
              controllerRef.current = c;
              mapRef.current = m;
              c.setTool(useUi.getState().tool);
              c.setMode(useUi.getState().mode);
              if (useUi.getState().render) c.syncRender(useUi.getState().render!, { bright: new Set(useUi.getState().brightLines) });
            }}
            onChange={(d) => {
              setDrawing(0);
              setEstimate(null);
              setLastDiff(d);
              refresh(d);
            }}
            onPick={handlePick}
            onMessage={showToast}
            onDraft={setDrawing}
            onEstimate={setEstimate}
            selectedStation={sel?.kind === 'station' ? sel.id : null}
            lastDiff={lastDiff}
          />

          {/* The edit mode: a green rim around the map, and on a wide screen
              the tools in one box at the top. */}
          {ui.editing && <div aria-hidden className="edit-glow" />}
          {ui.editing && isDesktop && (
            <div className="pointer-events-none absolute inset-x-3 top-3 z-30 flex justify-center">
              {editBar('top')}
            </div>
          )}
          {isDesktop && !leftOpen && !ui.editing && !editNoteClosed && !tour && (
            <div className="edit-callout left-3 top-3" role="note">
              <button type="button" className="edit-callout-open" onClick={() => setEditing(true)}>
                Eigene Linien zeichnen
              </button>
              <button
                type="button"
                className="edit-callout-close"
                onClick={closeEditNote}
                aria-label="Hinweis schließen"
                title="Hinweis schließen"
              >
                ×
              </button>
            </div>
          )}

          {/* What the line being drawn would add, while it is being drawn. */}
          {/* Finishing a line, on a desktop.
              These three controls existed only in the phone layout. On a wide
              screen the line being drawn followed the pointer with nothing on
              screen to say how to end it: the ways out were a double-click, or
              Enter, or Escape, and the interface named none of them. Someone
              who did not already know was left dragging a rubber band around. */}
          {/* The readout and the buttons share one column, so the readout
              stands above the buttons instead of being hidden beneath them. */}
          {isDesktop && (estimate || drawing > 0) && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2">
              {estimate && <DrawFeedback estimate={estimate} />}
            {drawing > 0 && (
              <div className="pointer-events-auto flex gap-2 rounded-xl border border-edge bg-surface/95 p-2 shadow-lg backdrop-blur">
                <button
                  className="btn"
                  onClick={() => controllerRef.current?.undoDraftPoint()}
                  title="Letzten Punkt zurücknehmen (Rücktaste)"
                >
                  Punkt zurück
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    controllerRef.current?.clearDraft();
                    setDrawing(0);
                  }}
                  title="Verwerfen (Esc)"
                >
                  Abbrechen
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    controllerRef.current?.commitDraft();
                    setDrawing(0);
                  }}
                  title="Linie abschließen (Enter oder Doppelklick)"
                >
                  Fertig ({drawing})
                </button>
              </div>
            )}
            </div>
          )}

          {/* Live readout while drawing — the cost counter the plan asks for. */}
          {quick && quick.newKm > 0 && ownWork && isDesktop && (
            <div className={`pointer-events-none absolute left-3 z-20 ${ui.editing ? 'top-32' : 'top-3'} rounded-xl border border-edge bg-surface/90 px-3 py-2 shadow-sm backdrop-blur`}>
              <div className="text-[11px] uppercase tracking-wide text-muted">
                Das würde gebaut
              </div>
              <div className="text-[15px] font-semibold tabular-nums">
                {km(quick.newKm)} · {quick.newStations} Stationen
              </div>
              <div className="text-[13px] tabular-nums">
                {quick.investmentEur > 0 ? eurRange(quick.investmentLowEur, quick.investmentHighEur) : 'keine Investition'}
              </div>
              {quick.openingYear ? (
                <div className="text-[12px] text-muted">fertig etwa {quick.openingYear}</div>
              ) : (
                <div className="text-[12px] text-muted">Zeichne eine Linie, um zu sehen, was sie kosten würde</div>
              )}
            </div>
          )}
          {/* On a phone the same figures as one line, which opens the analysis.
              The four-line card covered a quarter of the map that was left. It
              gives way to the readout of the line being drawn, which says the
              more pressing thing at that moment. */}
          {quick && quick.newKm > 0 && ownWork && !isDesktop && !estimate && (
            <button
              className="absolute left-3 top-3 z-20 max-w-[calc(100%-11rem)] truncate rounded-lg border border-edge bg-surface/90 px-2.5 py-1.5 text-left text-[12px] font-medium tabular-nums shadow-sm backdrop-blur"
              onClick={() => useUi.setState({ sheet: 'half', selection: null })}
              title="Kosten und Nutzen ansehen"
            >
              {km(quick.newKm)} neu ·{' '}
              {quick.investmentEur > 0 ? eurRangeShort(quick.investmentLowEur, quick.investmentHighEur) : 'keine Investition'}
            </button>
          )}

          {/* Where people live and work, under the network. */}
          {isDesktop && (
            <div className="absolute bottom-4 left-3 z-10">
              <DensitySwitch value={ui.density} onChange={(density) => useUi.setState({ density })} cityId={ui.city?.id} />
            </div>
          )}

          <MapHint desktop={isDesktop} hidden={tour || ui.editing} onTour={startTour} />

          {/* Mobile / tablet floating controls (plan §21). */}
          {!isDesktop && (
            <>
              <div className="pointer-events-auto absolute inset-x-2 bottom-2 z-20 flex flex-col gap-2">
                {estimate && <DrawFeedback estimate={estimate} inline />}
                {drawing > 0 && (
                  <div className="flex gap-2 rounded-xl border border-edge bg-surface/95 p-2 shadow-lg backdrop-blur">
                    <button className="btn flex-1" onClick={() => controllerRef.current?.undoDraftPoint()}>
                      Punkt zurück
                    </button>
                    <button className="btn flex-1" onClick={() => { controllerRef.current?.clearDraft(); setDrawing(0); }}>
                      Abbrechen
                    </button>
                    <button className="btn btn-primary flex-1" onClick={() => { controllerRef.current?.commitDraft(); setDrawing(0); }}>
                      Fertig ({drawing})
                    </button>
                  </div>
                )}
                {/* While a line is being drawn the three buttons above are all
                    one needs, and the tools would only hide more of the map. */}
                {ui.editing ? (
                  <div className={drawing > 0 ? 'hidden' : ''}>
                    {editBar(
                      'bottom',
                      <button
                      data-tour="analysis"
                      className="btn shrink-0"
                      onClick={() => useUi.setState({ sheet: ui.sheet === 'closed' ? 'half' : 'closed', selection: null })}
                    >
                      Analyse
                    </button>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-2xl border border-edge bg-surface/95 p-2 shadow-lg backdrop-blur">
                    <EditModeButton className="h-10 flex-1" label="Bearbeiten" onClick={() => setEditing(true)} />
                    <button
                    data-tour="analysis"
                    className="btn h-10 shrink-0"
                    onClick={() => useUi.setState({ sheet: ui.sheet === 'closed' ? 'half' : 'closed', selection: null })}
                  >
                    Analyse
                  </button>
                  </div>
                )}
              </div>
              <div className="absolute right-3 top-3 z-20 flex gap-1">
                {!ui.editing && <DraftActions {...draftActions} layout="map" />}
                <button
                  onClick={() => setSidebar(sidebar === 'layers' ? 'analysis' : 'layers')}
                  data-tour="lines"
                  className="btn bg-surface/90 backdrop-blur"
                >
                  Linien
                </button>
              </div>
              {sidebar === 'layers' && (
                <div className="absolute inset-y-0 right-0 z-30 w-[min(340px,88vw)] overflow-y-auto border-l border-edge bg-paper shadow-xl animate-rise">
                  <div className="flex items-center justify-between border-b border-line px-3 py-2">
                    <span className="text-[13px] font-semibold">Linien</span>
                    <button className="btn" onClick={() => setSidebar('analysis')}>
                      Schließen
                    </button>
                  </div>
                  <div className="border-b border-line px-3 py-2">
                    <DensitySwitch
                      value={ui.density}
                      onChange={(density) => useUi.setState({ density })}
                      cityId={ui.city?.id}
                      compact
                    />
                  </div>
                  <Layers
                    lines={ui.render?.lines ?? []}
                    onToggle={toggleLine}
                    bright={bright}
                    onSelect={(id) => handlePick('line', id)}
                    onHover={setHoverLine}
                    selectedLine={sel?.kind === 'line' ? sel.id : null}
                  />
                </div>
              )}
            </>
          )}

          {toast && (
            <div
              role="status"
              className={`absolute left-1/2 z-40 -translate-x-1/2 ${ui.editing && isDesktop ? 'top-32' : 'top-3'} rounded-lg px-3 py-2 text-[13px] shadow-lg animate-rise ${
                toast.tone === 'warn' ? 'bg-rose-600 text-white' : 'bg-ink text-paper'
              }`}
            >
              {toast.text}
            </div>
          )}

          {!isDesktop && (
            <BottomSheet
              state={ui.sheet}
              onState={(s) => useUi.setState({ sheet: s })}
              title={sheetTitle}
              subtitle={sheetSubtitle}
              onClose={() => useUi.setState({ sheet: 'closed', selection: null, stationDetail: null, lineDetail: null })}
            >
              {inspector ?? <Analysis
                  result={ui.result}
                  compact={!isTablet}
                />}
            </BottomSheet>
          )}
        </div>

        {isDesktop && !rightOpen && (
          <button
            className="rail border-l border-edge"
            onClick={() => setRightOpen(true)}
            aria-expanded={false}
            aria-controls="analyse-panel"
            title="Was der Entwurf kostet und wem er nützt"
          >
            <span aria-hidden>‹</span>
            <span className="rail-label">Hier Kosten und Nutzen ansehen</span>
          </button>
        )}
        {isDesktop && rightOpen && (
          <aside
            id="analyse-panel"
            data-tour="analysis"
            tabIndex={-1}
            aria-label="Analyse"
            className={`pane flex w-[360px] shrink-0 justify-end border-l border-edge bg-paper ${
              closing.right ? 'pane-closing' : 'pane-open'
            }`}
            onAnimationEnd={folded('right')}
          >
            <div className="stagger flex h-full w-[360px] shrink-0 flex-col">
            {!inspector && (
              <PanelHead title="Kosten und Nutzen" side="right" onClose={() => fold('right')} />
            )}
            {inspector ? (
              <>
                <div className="flex items-center justify-between border-b border-line px-3 py-2">
                  <span className="text-[13px] font-semibold">Auswahl</span>
                  <button
                    className="btn"
                    onClick={() => useUi.setState({ selection: null, stationDetail: null, lineDetail: null })}
                  >
                    Zurück zur Analyse
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto">{inspector}</div>
              </>
            ) : (
              <Analysis
                result={ui.result}
              />
            )}
            </div>
          </aside>
        )}
      </div>

      {/* Outside the map, so that the note covers the whole page and not just
          the map between the two panels. */}
      <Welcome
        templates={ui.templates}
        onPick={loadTemplate}
        onTour={startTour}
      />
      <Tour open={tour} onClose={endTour} onStep={tourStep} desktop={isDesktop} />
    </main>
  );
}

/**
 * The live readout while a line is being drawn.
 *
 * Drawing without feedback is guesswork; this turns every extra click into a
 * visible consequence.
 */
function DrawFeedback({ estimate, inline = false }: { estimate: DrawEstimate; inline?: boolean }) {
  // On a phone the card sits in the bottom stack, above the buttons. Floating
  // it over them at a fixed offset does not survive the draw controls
  // appearing, and it ended up hidden underneath them. It is also shorter
  // there: two lines of figures, and the warnings folded behind their count,
  // since listed in full they took more of the screen than the map.
  const [showWarnings, setShowWarnings] = useState(false);
  if (inline) {
    const n = estimate.warnings.length;
    return (
      <div className="animate-rise rounded-xl border border-edge bg-surface/95 px-3 py-2 shadow-lg backdrop-blur">
        <div className="flex items-baseline gap-2 text-[13px] tabular-nums">
          <span className="text-[15px] font-semibold">{km(estimate.km)}</span>
          <span className="text-muted">{estimate.stations} Stationen</span>
          <span className="ml-auto font-medium">{eurRange(estimate.investmentLowEur, estimate.investmentHighEur)}</span>
        </div>
        <div className="flex items-baseline gap-2 text-[12px] text-muted">
          <span className="truncate">
            {estimate.openingYear ? `fertig etwa ${estimate.openingYear}` : ''}
            {estimate.openingYear && estimate.populationReached > 0 ? ' · ' : ''}
            {estimate.populationReached > 0 ? `${count(estimate.populationReached)} erreicht` : ''}
          </span>
          {n > 0 && (
            <button
              className="ml-auto shrink-0 text-amber-700 dark:text-amber-400"
              onClick={() => setShowWarnings((v) => !v)}
              aria-expanded={showWarnings}
            >
              ⚠ {n} {n === 1 ? 'Hinweis' : 'Hinweise'}
            </button>
          )}
        </div>
        {showWarnings && n > 0 && (
          <ul className="mt-1.5 space-y-0.5 border-t border-line pt-1.5">
            {estimate.warnings.map((w) => (
              <li key={w} className="text-[11px] leading-snug text-amber-700 dark:text-amber-400">
                {w}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }
  return (
    <div className="animate-rise pointer-events-none w-[min(23rem,calc(100vw-1.5rem))] rounded-2xl border border-edge bg-surface/95 p-3 shadow-xl backdrop-blur">
      <div className="flex items-baseline gap-2">
        <span className="text-[17px] font-semibold tabular-nums">{km(estimate.km)}</span>
        <span className="text-[13px] text-muted">
          {estimate.stations} Stationen
          {estimate.interchanges > 0 && ` · ${estimate.interchanges} Umstiege`}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[13px]">
        <span className="font-medium tabular-nums">
          {eurRange(estimate.investmentLowEur, estimate.investmentHighEur)}
        </span>
        {estimate.openingYear && <span className="text-muted">fertig etwa {estimate.openingYear}</span>}
        {estimate.populationReached > 0 && (
          <span className="text-muted">{count(estimate.populationReached)} Menschen erreicht</span>
        )}
      </div>
      {estimate.warnings.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 border-t border-line pt-1.5">
          {estimate.warnings.map((w) => (
            <li key={w} className="text-[11px] leading-snug text-amber-700 dark:text-amber-400">
              ⚠ {w}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function publishScenario(
  engine: WasmEngine,
  toast: (t: string, tone?: 'info' | 'warn') => void,
  then: 'share' | 'letter' = 'share'
) {
  // What is switched on before we ask anything, so the question can be specific
  // — and so it is not asked at all when there is nothing to decide.
  const draft = engine.toDocument(useUi.getState().scenarioTitle);
  const scope = scopeOf(draft);
  // Publishing with parts of the existing network switched off is allowed, and
  // it is a real proposal to make. But it makes every figure on the plan's page
  // negative, and a reader who arrives later has no way to know that was on
  // purpose. Say so while it can still be undone.
  const off = existingSwitchedOff(draft);
  const answers = await ask({
    title: 'Entwurf veröffentlichen',
    intro:
      off > 0
        ? `Weil ${off === 1 ? 'eine Bestandslinie abgeschaltet ist' : `${off} Bestandslinien abgeschaltet sind`} und dein Entwurf mit dem vollständigen heutigen Netz verglichen wird, fällt der Nutzen negativ aus. Falls das nicht gewollt ist, brich ab und schalte den Bestand wieder ein.`
        : then === 'letter'
          ? 'Weil der Brief auf eine Seite verweist, auf der sich der Vorschlag nachprüfen lässt, wird dein Netz zuerst veröffentlicht; danach öffnet sich der Brief.'
          : 'Dein Netz bekommt eine eigene Seite, auf der andere es ansehen, bewerten und weiterbauen können.',
    fields: [
      { name: 'title', label: 'Titel', value: useUi.getState().scenarioTitle },
      {
        name: 'description',
        label: 'Worum geht es?',
        multiline: true,
        optional: true,
        placeholder: 'Was ist die Idee hinter diesem Netz?',
      },
      ...(scope.own > 0 && scope.others > 0
        ? [
            {
              name: 'includeOthers',
              label: 'Was soll dazugehören?',
              choices: [
                {
                  value: 'own',
                  label: `Nur was du gezeichnet hast (${scope.own} ${scope.own === 1 ? 'Linie' : 'Linien'})`,
                  hint: 'Kosten und Nutzen beschreiben dann deinen Entwurf.',
                },
                {
                  value: 'all',
                  label: `Auch die eingeschalteten Vorhaben anderer (${scope.others})`,
                  hint: 'Deren Kosten zählen dann zu deinem Entwurf.',
                },
              ],
              value: 'own',
            },
          ]
        : []),
    ],
    confirm: 'Veröffentlichen',
  });
  if (!answers) return;
  const { title, description } = answers;
  try {
    const token = await ensureSession();
    if (!token) return;
    const full = engine.toDocument(title);
    const doc = answers.includeOthers === 'all' ? full : ownWorkOnly(full);
    // Recomputed from what is actually being published, not from what is on
    // screen: the server recomputes anyway and the two must not disagree.
    const result = doc === full ? engine.simulate() : engine.simulateDocument(doc);
    const { slug } = await api.create(
      { title, description, document: doc, result: result.headline, visibility: 'public' },
      token
    );
    toast('Veröffentlicht');
    const city = useUi.getState().city;
    const share = {
      title,
      city: city?.name ?? 'Hamburg',
      cityId: city?.id,
      dataSource: city?.statistics?.label,
      url: `${window.location.origin}/szenario/${slug}`,
      summary: description || undefined,
      render: engine.renderState(),
      stats: {
        newKm: result.headline.newKm,
        newStations: result.headline.newStations,
        investmentEur: result.headline.investmentEur,
        benefitEur: result.headline.annualBenefitEur,
        bcr: result.headline.benefitCostRatio,
        openingYear: result.headline.openingYear ?? null,
      },
    };
    if (then === 'letter') {
      const { openLetterDialog } = await import('@/components/LetterDialog');
      await openLetterDialog({ ...share, cityId: share.cityId ?? 'hamburg' });
      return;
    }
    // The moment right after publishing is the moment someone wants to post
    // it, so the picture and the links are offered straight away.
    const { openShareSheet } = await import('@/components/ShareSheet');
    await openShareSheet(share);
  } catch (e) {
    toast(`Das Veröffentlichen ist fehlgeschlagen: ${(e as Error).message}`, 'warn');
  }
}

/** The title row of a side panel, with the button that folds it back into its rail. */
function PanelHead({ title, side, onClose }: { title: string; side: 'left' | 'right'; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between border-b border-line py-1.5 pl-3 pr-1.5">
      <span className="text-[13px] font-semibold">{title}</span>
      <button className="btn btn-icon" onClick={onClose} aria-label={`${title} einklappen`} title="Einklappen">
        {side === 'left' ? '‹' : '›'}
      </button>
    </div>
  );
}
