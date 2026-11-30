// The emblem at the top of the welcome note: two existing lines that run side by
// side through an interchange and leave the picture at its edge, and a third one
// that branches off there and is still being drawn, which is what the page
// invites its visitors to do. The colours are those of U-Bahn, S-Bahn and
// Straßenbahn in the rest of the interface.
//
// The lines bend in one direction only and the new one leaves the bundle to the
// other side, so that the figure has no rotational symmetry. An earlier version
// with three lines bent about a common centre read as a pinwheel.
//
// The new line is drawn by animating its dash offset, and its end station
// appears only once the line has reached it. Visitors who ask for less motion
// get the finished picture, since the global reduced-motion rule shortens
// every animation to nothing and `both` keeps the final frame.

import { useId } from 'react';

const U = '#0075BF';
const S = '#008B3C';
const TRAM = '#DB2777';

export function NetworkMark({ size = 96 }: { size?: number }) {
  // The id is used in `url(#…)`, where the colons React puts into it are not safe.
  const clip = `mark-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" fill="none" aria-hidden className="overflow-visible">
      <defs>
        <clipPath id={clip}>
          <circle cx="48" cy="48" r="46" />
        </clipPath>
      </defs>
      <circle cx="48" cy="48" r="46" className="fill-subtle" />
      <g clipPath={`url(#${clip})`} strokeLinecap="round" strokeLinejoin="round" strokeWidth="6">
        <path d="M-4 40 H34 L56 18 H100" stroke={U} />
        <path d="M-4 52 H39 L61 30 H100" stroke={S} />
        <path
          d="M26 52 V62 L40 76 H68"
          stroke={TRAM}
          pathLength={1}
          strokeDasharray="1"
          style={{ animation: 'mark-draw 900ms 350ms cubic-bezier(0.5, 0, 0.2, 1) both' }}
        />
      </g>
      {/* The interchange the new line starts from. */}
      <rect x="19" y="33" width="14" height="26" rx="7" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3" />
      {/* The end of the new line, with a halo while it is being placed. */}
      <g style={{ transformOrigin: '68px 76px', animation: 'pop-in 300ms 1200ms cubic-bezier(0.2, 0.9, 0.3, 1.4) both' }}>
        <circle
          cx="68"
          cy="76"
          r="9"
          fill={TRAM}
          opacity="0.25"
          style={{ transformOrigin: '68px 76px', animation: 'mark-halo 1800ms 1500ms ease-out 2 both' }}
        />
        <circle cx="68" cy="76" r="4.5" fill="var(--surface)" stroke={TRAM} strokeWidth="3" />
      </g>
    </svg>
  );
}

/**
 * The site's icon in the page headers, drawn inline with the same figure as
 * `app/icon.svg`. An `<img src="/icon.svg">` had no version in its address and
 * is served as immutable for a year, so browsers that had loaded the earlier
 * pinwheel kept showing it after the logo was redrawn.
 */
export function SiteIcon({ size = 24, className }: { size?: number; className?: string }) {
  const clip = `icon-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" fill="none" aria-hidden className={className}>
      <defs>
        <clipPath id={clip}>
          <rect width="96" height="96" rx="22" />
        </clipPath>
      </defs>
      <rect width="96" height="96" rx="22" fill="#14181f" />
      <g clipPath={`url(#${clip})`} strokeLinecap="round" strokeLinejoin="round" strokeWidth="8">
        <path d="M-4 40 H34 L56 18 H100" stroke={U} />
        <path d="M-4 54 H40 L62 32 H100" stroke={S} />
        <path d="M26 54 V62 L40 76 H70" stroke={TRAM} />
      </g>
      <rect x="18" y="31" width="16" height="31" rx="8" fill="#ffffff" stroke="#14181f" strokeWidth="3" />
    </svg>
  );
}
