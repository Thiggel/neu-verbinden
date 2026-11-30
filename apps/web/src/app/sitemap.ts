// The fixed pages and every published plan, so that a plan can be found by its
// title. The list is read from the API once an hour; if the API cannot be
// reached, the fixed pages are listed alone rather than not at all.

import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export const revalidate = 3600;

const API =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:8080";

async function publishedPlans(): Promise<
  { slug: string; created_at: string; published_at: string | null }[]
> {
  const all = [];
  try {
    // The API hands out at most a hundred at a time.
    for (let offset = 0; offset < 5000; offset += 100) {
      const res = await fetch(
        `${API}/api/scenarios?sort=neu&limit=100&offset=${offset}`,
        {
          next: { revalidate },
        },
      );
      if (!res.ok) break;
      const page = await res.json();
      all.push(...page);
      if (page.length < 100) break;
    }
  } catch {
    // Listed without plans, see above.
  }
  return all;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixed: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/entdecken`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/wuensche`, changeFrequency: "daily", priority: 0.6 },
    { url: `${SITE_URL}/vergleich`, changeFrequency: "monthly", priority: 0.4 },
    {
      url: `${SITE_URL}/rechtliches`,
      changeFrequency: "yearly",
      priority: 0.1,
    },
  ];
  const plans = (await publishedPlans()).map((p) => ({
    url: `${SITE_URL}/szenario/${encodeURIComponent(p.slug)}`,
    lastModified: p.published_at ?? p.created_at,
    changeFrequency: "weekly" as const,
    priority: 0.6,
  }));
  return [...fixed, ...plans];
}
