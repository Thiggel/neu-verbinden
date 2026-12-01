// Where people live and where they work, as a shaded layer under the network.
//
// The figures are the model's own rasters, the same cells the catchments and
// the demand are computed from, so the layer shows what the calculation sees
// and not a separate map that might disagree with it.

import type { Map as MlMap, ExpressionSpecification } from 'maplibre-gl';
import type { WasmEngine } from './engine';

export type DensityKind = 'none' | 'residents' | 'jobs';

interface RasterLayer {
  cellM: number;
  /** `[west, south, east, north, residents, jobs]` per non-empty cell. */
  cells: [number, number, number, number, number, number][];
}

/** Steps per km², with the colour from each step upwards. */
export const DENSITY_STEPS: Record<Exclude<DensityKind, 'none'>, { from: number; color: string }[]> = {
  residents: [
    { from: 500, color: '#fde7c4' },
    { from: 2000, color: '#fbbf7a' },
    { from: 5000, color: '#f58c4b' },
    { from: 10000, color: '#e0512f' },
    { from: 20000, color: '#a92020' },
  ],
  jobs: [
    { from: 500, color: '#d6e6f7' },
    { from: 2000, color: '#a3c6ea' },
    { from: 5000, color: '#6a9fd8' },
    { from: 15000, color: '#3a73bd' },
    { from: 40000, color: '#1c4588' },
  ],
};

const cache = new WeakMap<WasmEngine, { fc: GeoJSON.FeatureCollection; cellM: number }>();

/** The rasters as squares with their density per km², built once per engine. */
export function densityFeatures(engine: WasmEngine): { fc: GeoJSON.FeatureCollection; cellM: number } {
  const hit = cache.get(engine);
  if (hit) return hit;
  const layers = engine.densityGrid() as RasterLayer[];
  const features: GeoJSON.Feature[] = [];
  for (const layer of layers) {
    const perKm2 = 1e6 / (layer.cellM * layer.cellM);
    for (const [w, s, e, n, r, j] of layer.cells) {
      features.push({
        type: 'Feature',
        properties: { r: r * perKm2, j: j * perKm2 },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [w, s],
              [e, s],
              [e, n],
              [w, n],
              [w, s],
            ],
          ],
        },
      });
    }
  }
  const out = { fc: { type: 'FeatureCollection' as const, features }, cellM: layers[0]?.cellM ?? 200 };
  cache.set(engine, out);
  return out;
}

function colorExpression(kind: Exclude<DensityKind, 'none'>): ExpressionSpecification {
  const steps = DENSITY_STEPS[kind];
  const expr: unknown[] = ['step', ['get', kind === 'residents' ? 'r' : 'j'], 'rgba(0,0,0,0)'];
  for (const s of steps) expr.push(s.from, s.color);
  return expr as ExpressionSpecification;
}

/**
 * Show one density layer, or none.
 *
 * Applied again on every `styledata`, because switching between light and dark
 * rebuilds the style and with it the empty source. Returns a function that
 * detaches the listener.
 */
export function showDensity(map: MlMap, engine: WasmEngine, kind: DensityKind): () => void {
  const apply = () => {
    if (!map.getLayer('density')) return;
    if (kind === 'none') {
      map.setLayoutProperty('density', 'visibility', 'none');
      return;
    }
    const src = map.getSource('density') as { setData?: (d: unknown) => void } | undefined;
    // Set once per style: the source keeps its data until the style is rebuilt.
    if (src && !(src as { _densitySet?: boolean })._densitySet) {
      src.setData?.(densityFeatures(engine).fc);
      (src as { _densitySet?: boolean })._densitySet = true;
    }
    map.setPaintProperty('density', 'fill-color', colorExpression(kind));
    map.setLayoutProperty('density', 'visibility', 'visible');
  };
  apply();
  map.on('styledata', apply);
  return () => {
    map.off('styledata', apply);
  };
}
