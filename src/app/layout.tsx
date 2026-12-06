import type { Metadata } from "next";
import "./globals.css";
import ClientProviders from "@/components/ClientProviders";
import { getSiteSettings } from "@/lib/data/public";
import { toPublicSettings } from "@/lib/settings/format";
import { siteUrl } from "@/lib/seo/post";
import { OG_LOCALE, OG_SIZE } from "@/lib/seo/metadata";
import { serializeJsonLd, siteGraph } from "@/lib/seo/jsonld";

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
