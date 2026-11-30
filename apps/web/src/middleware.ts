import { NextResponse, type NextRequest } from 'next/server';

/**
 * Guesses on a first visit which of the two cities someone is in, so that a
 * visitor from Berlin does not land on Hamburg's network first.
 *
 * Vercel resolves the address to a region before the request arrives here, and
 * only that region is read: the address itself is neither looked at nor kept,
 * and what is stored is one of two city names in a cookie, which the page reads
 * only when neither `?stadt=` nor an earlier choice in the browser exists.
 */
export function middleware(req: NextRequest) {
  const res = NextResponse.next();
  if (req.cookies.has('hh-geo-city')) return res;

  const country = req.headers.get('x-vercel-ip-country');
  const region = req.headers.get('x-vercel-ip-country-region');
  // Without the headers (locally, or behind another host) nothing is guessed.
  if (!country) return res;

  const city = country === 'DE' && (region === 'BE' || region === 'BB') ? 'berlin' : 'hamburg';
  // A session cookie, because the page keeps the city in local storage anyway
  // once it has opened, so the guess is needed only until then.
  res.cookies.set('hh-geo-city', city, { path: '/', sameSite: 'lax', secure: true });
  return res;
}

export const config = {
  // Only the editor chooses a city; assets and the API never need the guess.
  matcher: ['/'],
};
