import type { Metadata } from "next";
import { preload } from "react-dom";
import "./globals.css";
import ClientProviders from "@/components/ClientProviders";
import { getSiteSettings } from "@/lib/data/public";
import { toPublicSettings } from "@/lib/settings/format";
import { siteUrl } from "@/lib/seo/post";
import { OG_LOCALE, OG_SIZE } from "@/lib/seo/metadata";
import { serializeJsonLd, siteGraph } from "@/lib/seo/jsonld";
import { LOGOMARK_IMG } from "@/lib/images/optimized";

/**
 * Root layout (S-03, S-09). Sitewide defaults come from site settings: the title template, the
 * default title/description and the default social image (/admin/seo). Pages override them with
 * their own metadata (src/lib/seo/metadata.ts). The Organization + WebSite JSON-LD graph is
 * rendered once here; page-level nodes reference it by @id.
 */
export async function generateMetadata(): Promise<Metadata> {
  const s = await getSiteSettings();
  const base = siteUrl();
  const og = s["seo.default_og_image"];
  const ogImage = { url: new URL(og.url, `${base}/`).toString(), alt: og.alt, ...OG_SIZE };
  return {
    metadataBase: new URL(`${base}/`),
    title: { default: s["seo.default_title"], template: s["seo.title_template"] },
    description: s["seo.default_description"],
    applicationName: s["brand.name"],
    authors: [{ name: s["brand.name"] }],
    creator: s["brand.name"],
    publisher: s["brand.name"],
    openGraph: {
      title: s["seo.default_title"],
      description: s["seo.default_description"],
      siteName: s["brand.name"],
      type: "website",
      locale: OG_LOCALE,
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: s["seo.default_title"],
      description: s["seo.default_description"],
      images: [{ url: ogImage.url, alt: ogImage.alt }],
    },
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "any" },
        { url: "/icon.png", type: "image/png", sizes: "512x512" },
      ],
      apple: [{ url: "/apple-icon.png", type: "image/png", sizes: "180x180" }],
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const settings = await getSiteSettings();
  // Self-hosted brand fonts (DECISIONS #96): preload the two faces used above the fold so text
  // renders in the brand fonts sooner; the 600 weight loads on demand.
  for (const font of ["/fonts/hedvig-letters-serif-400.woff2", "/fonts/general-sans-500.woff2"]) {
    preload(font, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  }
  // The loading screen's logo is the first large paint on a first visit (LCP); fetch it early.
  preload(LOGOMARK_IMG.src, { as: "image", imageSrcSet: LOGOMARK_IMG.srcSet, imageSizes: LOGOMARK_IMG.sizes, fetchPriority: "high" });
  return (
    <html lang="en">
      <body>
        <script
          type="application/ld+json"
          data-testid="site-jsonld"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(siteGraph(settings)) }}
        />
        <ClientProviders settings={toPublicSettings(settings)}>
          {children}
        </ClientProviders>
      </body>
    </html>
  );
}
