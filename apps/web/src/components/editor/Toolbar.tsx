'use client';

import { Icon, type IconName } from '@/components/Icon';
import { TOOL_LABEL, type Tool } from '@/lib/store';
import type { Mode } from '@/lib/types';

// Extending a line is reached from the line itself, in its inspector, so it has
// no button here; while it is active, "Zeichnen" stands for it.
const TOOLS: { id: Tool; icon: IconName; key: string; short: string }[] = [
  { id: 'select', icon: 'eye', key: 'V', short: 'Ansehen' },
  { id: 'draw', icon: 'pen', key: 'D', short: 'Zeichnen' },
  { id: 'split', icon: 'stop', key: 'S', short: 'Halt' },
  { id: 'delete', icon: 'trash', key: 'X', short: 'Entfernen' },
];

/** One line under the tools, saying what the active one does. */
const DESCRIPTION: Record<Tool, { mouse: string; touch: string }> = {
  select: {
    mouse: 'Klicke eine Linie oder Station an, um zu sehen, was dahintersteckt.',
    touch: 'Tippe eine Linie oder Station an, um zu sehen, was dahintersteckt.',
  },
  draw: {
    mouse: 'Jeder Klick setzt eine Station, während die App dazwischen weitere ergänzt, bis du mit Enter oder einem Doppelklick abschließt.',
    touch: 'Jedes Tippen setzt eine Station, während die App dazwischen weitere ergänzt, bis du mit „Fertig“ abschließt.',
  },
  extend: {
    mouse: 'Jeder Klick verlängert die gewählte Linie um eine Station.',
    touch: 'Jedes Tippen verlängert die gewählte Linie um eine Station.',
  },
  split: {
    mouse: 'Klicke auf eine Strecke, um dort eine zusätzliche Station einzufügen.',
    touch: 'Tippe auf eine Strecke, um dort eine zusätzliche Station einzufügen.',
  },
  delete: {
    mouse: 'Klicke eine Linie oder Station an, die wieder verschwinden soll.',
    touch: 'Tippe eine Linie oder Station an, die wieder verschwinden soll.',
  },
};

// The regional express runs on main-line track, existing or new, and can pass
// stations at speed.
const MODES: { id: Mode; icon: string; color: string; hint: string }[] = [
  { id: 'ubahn', icon: 'U', color: 'bg-blue-600', hint: 'U-Bahn' },
  { id: 'sbahn', icon: 'S', color: 'bg-green-600', hint: 'S-Bahn' },
  { id: 'tram', icon: 'T', color: 'bg-pink-600', hint: 'Straßenbahn' },
  { id: 'regional', icon: 'RE', color: 'bg-slate-500', hint: 'Regionalexpress auf Fernbahngleisen, der an Stationen vorbeifahren kann' },
];

/** The button that switches the edit mode on, with the same icon everywhere. */
export function EditModeButton({
  onClick,
  className = '',
  label,
}: {
  onClick: () => void;
  className?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Bearbeitungsmodus aktivieren"
      title="Bearbeitungsmodus aktivieren"
      className={`edit-entry ${className}`}
    >
      <Icon name="pen" size={16} />
      {label && <span>{label}</span>}
    </button>
  );
}

/**
 * Everything that changes the map, in one place that is only on screen while
 * the map is being changed: the tools, the kind of line being drawn, and the
 * steps back and forward.
 *
 * `top` is the compact box at the top of a wide map, `bottom` the bar over the
 * lower edge of a phone screen, where the thumb is.
 */
export function EditModeBar({
  tool,
  onTool,
  mode,
  onMode,
  onClose,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  layout,
  extra,
}: {
  tool: Tool;
  onTool: (t: Tool) => void;
  mode: Mode;
  onMode: (m: Mode) => void;
  onClose: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  layout: 'top' | 'bottom';
  /** A further control at the end of the second row, such as "Analyse". */
  extra?: React.ReactNode;
}) {
  const bottom = layout === 'bottom';
  const active = tool === 'extend' ? 'draw' : tool;

  const tools = (
    <div
      role="toolbar"
      aria-label="Werkzeuge"
      data-tour="tools"
      className={`rounded-xl bg-subtle p-0.5 ${bottom ? 'grid grid-cols-4 gap-0.5' : 'flex gap-0.5'}`}
    >
      {TOOLS.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onTool(t.id)}
          aria-pressed={active === t.id}
          aria-label={TOOL_LABEL[t.id]}
          title={`${TOOL_LABEL[t.id]} (Taste ${t.key})`}
          className={`flex items-center justify-center gap-1.5 rounded-lg font-medium transition-all active:scale-95 ${
            bottom ? 'h-11 flex-col gap-0.5 text-[10.5px]' : 'h-8 px-2.5 text-[12.5px]'
          } ${active === t.id ? 'bg-ink text-paper shadow-sm' : 'text-muted hover:bg-surface hover:text-ink'}`}
        >
          <Icon name={t.icon} size={bottom ? 17 : 15} />
          <span aria-hidden={bottom || undefined}>{bottom ? t.short : TOOL_LABEL[t.id]}</span>
        </button>
      ))}
    </div>
  );

  const modes = (
    <div role="radiogroup" aria-label="Verkehrsmittel" data-tour="mode" className="flex gap-1">
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          role="radio"
          aria-checked={mode === m.id}
          aria-label={m.hint}
          title={m.hint}
          onClick={() => onMode(m.id)}
          className={`grid h-8 min-w-8 place-items-center rounded-lg px-1 transition-all active:scale-95 ${
            mode === m.id ? 'bg-subtle ring-2 ring-ink' : 'opacity-50 hover:opacity-100'
          }`}
        >
          <span aria-hidden className={`grid h-5 min-w-5 place-items-center rounded px-0.5 text-[11px] font-bold text-white ${m.color}`}>
            {m.icon}
          </span>
        </button>
      ))}
    </div>
  );

  const history = (
    <div className="flex gap-0.5">
      <button type="button" className="btn btn-icon" onClick={onUndo} disabled={!canUndo} title="Rückgängig (⌘Z)" aria-label="Rückgängig">
        <Icon name="undo" size={15} />
      </button>
      <button type="button" className="btn btn-icon" onClick={onRedo} disabled={!canRedo} title="Wiederholen (⇧⌘Z)" aria-label="Wiederholen">
        <Icon name="redo" size={15} />
      </button>
    </div>
  );

  const description = DESCRIPTION[tool][bottom ? 'touch' : 'mouse'];

  return (
    <section
      aria-label="Bearbeitungsmodus"
      className={`edit-bar pointer-events-auto rounded-2xl bg-surface/95 shadow-lg backdrop-blur animate-rise ${
        bottom ? 'p-2' : 'w-max max-w-full px-3 pb-2 pt-1.5'
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--edit-ink)]">
          Bearbeitungsmodus aktiv
        </span>
        <button
          type="button"
          onClick={onClose}
          className="ml-auto flex items-center gap-0.5 rounded px-1 text-[11px] text-muted hover:text-ink"
          title="Bearbeitungsmodus beenden (Esc)"
        >
          <Icon name="close" size={11} />
          Beenden
        </button>
      </div>
      {bottom ? (
        <>
          <div className="mt-1.5">{tools}</div>
          <div className="mt-1.5 flex items-center gap-2">
            {modes}
            {history}
            {extra && <div className="ml-auto">{extra}</div>}
          </div>
        </>
      ) : (
        <div className="mt-1 flex items-center gap-3">
          {tools}
          <span aria-hidden className="h-6 w-px bg-line" />
          {modes}
          <span aria-hidden className="h-6 w-px bg-line" />
          {history}
        </div>
      )}
      <p className={`mt-1.5 text-[11.5px] leading-snug text-muted ${bottom ? 'line-clamp-2' : 'w-0 min-w-full'}`}>
        {description}
      </p>
    </section>
  );
}
