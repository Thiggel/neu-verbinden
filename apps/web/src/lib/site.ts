// What search engines and link previews are told about the site.
//
// The address is needed wherever a link has to be absolute, which is the case
// for canonical links, the sitemap and preview images. It can be set at build
// time, so that a later domain of its own needs no change to the code.

import type { Metadata } from "next";

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://neu-verbinden.vercel.app"
).replace(/\/$/, "");
export const SITE_NAME = "neu verbinden";
export const SITE_TITLE =
  "Neu verbinden – Nahverkehr für Hamburg und Berlin selbst planen";
export const SITE_DESCRIPTION =
  "Zeichne U-Bahn-, S-Bahn- und Straßenbahnlinien für Hamburg oder Berlin und sieh sofort, was sie kosten würden, wann sie fertig wären und wem sie nützen.";

/** Title, description and canonical address of one page, also for previews. */
export function pageMetadata(
  title: string,
  description: string,
  path: string,
): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      siteName: SITE_NAME,
      locale: "de_DE",
      type: "website",
    },
    twitter: { card: "summary_large_image", title, description },
  };
}
