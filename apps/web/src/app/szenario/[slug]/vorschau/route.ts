// The small picture of a scenario's network on its card in "Entdecken".
//
// The existing network is drawn in a mid grey at low opacity, so that the same
// picture reads on the light and on the dark card without a second request.

import { fetchScenario } from '../scenario-data';
import { networkSvg } from '../network-svg';

export const runtime = 'nodejs';

const EMPTY = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>';

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await fetchScenario(slug);
  const svg = networkSvg(data, 480, 200, { old: '#8a96a8', oldOpacity: 0.45, oldWidth: 2.4, newWidth: 4.5 }) ?? EMPTY;
  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      // A plan changes rarely once published; ten minutes in the browser and
      // an hour at the edge keep a list of cards from hitting the API each time.
      'Cache-Control': 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
