'use client';

import { useRef } from 'react';
import { HistoryButton, type HistoryState } from '@/components/editor/History';
import { Icon } from '@/components/Icon';

/**
 * What one does to the draft as a whole: step back and forward, keep it as a
 * file, open one, and show it to others.
 *
 * `layout="panel"` is the block at the top of the "Entwurf" panel;
 * `layout="bar"` is what a phone shows in the header instead: sharing alone.
 * Saving to a file is left out there, because there is no room and little use
 * for it, and the steps back and forward sit on the map, next to what they
 * change (`layout="map"`).
 */
export function DraftActions({
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  history,
  onUndoSteps,
  onRedoSteps,
  onSave,
  onLoad,
  onPublish,
  onLetter,
  layout = 'panel',
}: {
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  history?: HistoryState;
  onUndoSteps: (n: number) => void;
  onRedoSteps: (n: number) => void;
  onSave: () => void;
  onLoad: (json: string) => void;
  onPublish: () => void;
  /** Publish, then write the plan up as a letter; left out where there is no room. */
  onLetter?: () => void;
  layout?: 'panel' | 'bar' | 'map';
}) {
  const file = useRef<HTMLInputElement>(null);

  const undoRedo = (
    <>
      <button className="btn btn-icon" onClick={onUndo} disabled={!canUndo} title="Rückgängig (⌘Z)" aria-label="Rückgängig">
        <Icon name="undo" size={15} />
      </button>
      <button className="btn btn-icon" onClick={onRedo} disabled={!canRedo} title="Wiederholen (⇧⌘Z)" aria-label="Wiederholen">
        <Icon name="redo" size={15} />
      </button>
    </>
  );
  const share = (
    <button
      data-tour="share"
      className={`btn btn-primary ${layout === 'panel' ? 'flex-1' : ''}`}
      onClick={onPublish}
      title="Deinen Entwurf für andere sichtbar machen"
    >
      Teilen
    </button>
  );

  if (layout === 'bar') return share;
  if (layout === 'map') {
    // Only once there is something to step through, so that a first visit
    // does not open on two greyed-out arrows.
    if (!canUndo && !canRedo) return null;
    return <div className="flex gap-1 [&_.btn]:bg-surface/90 [&_.btn]:backdrop-blur">{undoRedo}</div>;
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5">
        <span className="eyebrow mr-auto">Entwurf</span>
        {undoRedo}
        <HistoryButton history={history} onUndoSteps={onUndoSteps} onRedoSteps={onRedoSteps} />
      </div>
      <div className="flex gap-1.5">
        <button className="btn flex-1" onClick={onSave} title="Als Datei speichern">
          Speichern
        </button>
        <button className="btn flex-1" onClick={() => file.current?.click()} title="Eine gespeicherte Datei öffnen">
          Öffnen
        </button>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) onLoad(await f.text());
            e.target.value = '';
          }}
        />
        {share}
      </div>
      {onLetter && (
        <button
          className="btn w-full"
          onClick={onLetter}
          title="Den Entwurf veröffentlichen und als Brief mit Karte und Kennzahlen an die zuständige Verwaltung schicken"
        >
          <Icon name="mail" size={15} />
          Brief an die Politik
        </button>
      )}
    </div>
  );
}
