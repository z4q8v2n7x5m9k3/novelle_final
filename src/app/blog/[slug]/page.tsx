import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import ShareButtons from '@/components/blog/ShareButtons';
import RelatedPosts from '@/components/blog/RelatedPosts';
import { getPostBySlug, getPostSummaries, resolveSlugRedirect, type PublicPost } from '@/lib/data/public';
import { getPostPreview } from '@/lib/data/preview';
import { htmlToText, sanitizeHtml } from '@/lib/sanitize';
import { canonicalUrl, postPath, robotsOf, seoDescription, seoTitle, siteUrl } from '@/lib/seo/post';
import { displayDate, orderCategories, primaryCategory } from '@/lib/blog/public-view';
import { SLUG_PATTERN } from '@/lib/validation/common';
import '@/styles/article-content.css';

/**
 * Article page (B-04..B-06, B-13, B-14, S-01, S-02, S-06, S-08). Same layout as before; content
 * from Supabase, sanitised again at render (B-15). Unknown slug -> 301 to the current slug when
 * it was renamed, else 404. Drafts and future posts are 404 unless staff preview is on.
 */
export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

const FALLBACK_COVER = '/uploads/blog-placeholder.svg';
const DEFAULT_OG_IMAGE = '/og-novelle-academy.png';

async function loadPost(slug: string): Promise<{ post: PublicPost; preview: boolean } | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const preview = await getPostPreview(slug);
  if (preview) return { post: preview, preview: true };
  const post = await getPostBySlug(slug);
  return post ? { post, preview: false } : null;
}

export async function generateStaticParams() {
  try {
    return (await getPostSummaries()).map((p) => ({ slug: p.slug }));
  } catch {
    return []; // Database unreachable at build time: pages render on first request instead.
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const found = await loadPost(slug);
  if (!found) return { title: 'Article not found', robots: { index: false, follow: true } };
  const { post, preview } = found;
  const source = { ...post, body_text: htmlToText(post.content_html) };
  const title = seoTitle(source);
  const description = seoDescription(source);
  const canonical = canonicalUrl(source);
  const robots = robotsOf(source);
  const image = post.og_image_url || post.featured_image_url || DEFAULT_OG_IMAGE;
  const imageAlt = post.og_image_url ? title : post.featured_image_alt || title;
  return {
    // blog/layout.tsx sets a plain string title, which stops the root template, so add the brand here.
    title: { absolute: `${title} | Al Novelle` },
    description,
    alternates: { canonical },
    robots: preview ? { index: false, follow: false } : robots,
    openGraph: {
      type: 'article',
      title,
      description,
      url: `${siteUrl()}${postPath(post.slug)}`,
      siteName: 'Al Novelle',
      locale: 'en_AE',
      publishedTime: post.published_at ?? undefined,
      modifiedTime: post.updated_at,
      authors: post.author ? [post.author.name] : undefined,
      tags: post.tags.map((t) => t.name),
      images: [{ url: image, alt: imageAlt }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

/** JSON-LD must never close its own <script>: escape "<". */
function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const found = await loadPost(slug);
  if (!found) {
    const target = SLUG_PATTERN.test(slug) ? await resolveSlugRedirect('post', slug) : null;
    if (target) permanentRedirect(`/blog/${target}`);
    notFound();
  }
  const { post, preview } = found;
  const html = sanitizeHtml(post.content_html);
  const categories = orderCategories(post.categories.map((c) => c.name));
  const authorName = post.author?.name ?? 'Al Novelle';
  const base = siteUrl();
  const url = `${base}${postPath(post.slug)}`;
  const related = (await getPostSummaries())
    .filter((p) => p.slug !== post.slug)
    .slice(0, 2)
    .map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      excerpt: p.excerpt ?? '',
      category: primaryCategory(p.categories),
      coverImage: p.featured_image_url ?? '',
      coverAlt: p.featured_image_alt ?? p.title,
    }));

  const structured = [
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.title,
      description: seoDescription({ ...post, body_text: htmlToText(html) }),
      image: [new URL(post.featured_image_url || DEFAULT_OG_IMAGE, base).toString()],
      datePublished: post.published_at,
      dateModified: post.updated_at,
      author: { '@type': post.author ? 'Person' : 'Organization', name: authorName },
      publisher: { '@type': 'Organization', name: 'Al Novelle', logo: { '@type': 'ImageObject', url: `${base}/icon.png` } },
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl(post) },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${base}/` },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${base}/blog` },
        { '@type': 'ListItem', position: 3, name: post.title, item: url },
      ],
    },
  ];

  return (
    <main style={{ background: 'var(--bg-primary)' }}>
      {!preview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }} />}
      <Navigation />

      {preview && (
        <div className="preview-banner" role="status" data-testid="preview-banner">
          <strong>Preview — not public.</strong> Only signed-in staff can see this version.{' '}
          <a href={`/api/admin/preview/exit?slug=${post.slug}`}>Exit preview</a>
        </div>
      )}

      {/* ── BREADCRUMB & METADATA ── */}
      <section style={{ paddingTop: '160px', paddingBottom: '32px', background: '#FFFFFF' }}>
        <div className="container" style={{ maxWidth: '900px' }}>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '24px' }}>
            <Link href="/" style={{ color: 'var(--text-secondary)', textDecoration: 'none' }}>Home</Link>
            <span>/</span>
            <Link href="/blog" style={{ color: 'var(--text-secondary)', textDecoration: 'none' }}>Blog</Link>
            <span>/</span>
            <span style={{ color: 'var(--deep-gold)', fontWeight: 500 }}>{post.title.slice(0, 30)}...</span>
          </div>

          {/* Inline badges directly in the container, exactly like the pre-CMS single badge. */}
          {categories.map((name, i) => (
            <span
              key={name}
              style={{
                display: 'inline-block',
                background: 'var(--bg-secondary)',
                border: '1px solid rgba(152,106,62,0.3)',
                color: 'var(--deep-gold)',
                fontSize: '11px',
                fontWeight: 700,
                padding: '4px 14px',
                borderRadius: '100px',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                marginBottom: '20px',
                marginRight: i < categories.length - 1 ? '8px' : undefined,
              }}
            >
              {name}
            </span>
          ))}

          <h1 style={{
            fontFamily: "var(--font-heading)",
            fontSize: 'clamp(2rem, 3.5vw, 3rem)',
            fontWeight: 400,
            color: 'var(--charcoal)',
            lineHeight: 1.25,
            marginBottom: '24px'
          }}>
            {post.title}
          </h1>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', borderTop: '1px solid rgba(0,0,0,0.06)', paddingTop: '20px' }}>
            {post.author?.photo_url ? (
              <Image src={post.author.photo_url} alt={post.author.photo_alt ?? authorName} width={48} height={48} style={{ borderRadius: '50%', objectFit: 'cover' }} />
            ) : (
              <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'var(--deep-gold)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', fontWeight: 600, fontSize: '18px' }}>
                {authorName.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <p style={{ margin: 0, fontWeight: 600, color: 'var(--charcoal)', fontSize: '15px' }}>{authorName}</p>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '13px' }}>
                <span>{displayDate(post.published_at)}</span>
                <span style={{ margin: '0 8px' }}>·</span>
                <span>{post.read_time}</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── FEATURED IMAGE ── */}
      <section style={{ padding: '0', background: '#FFFFFF' }}>
        <div className="container" style={{ maxWidth: '1000px' }}>
          <div style={{
            position: 'relative',
            width: '100%',
            height: 'clamp(300px, 45vh, 500px)',
            borderRadius: '24px',
            overflow: 'hidden',
            boxShadow: '0 10px 40px rgba(0,0,0,0.08)'
          }}>
            <Image
              src={post.featured_image_url || FALLBACK_COVER}
              alt={post.featured_image_alt || post.title}
              fill
              priority
              sizes="(max-width: 1048px) 100vw, 952px"
              unoptimized={!post.featured_image_url}
              style={{ objectFit: 'cover' }}
            />
          </div>
        </div>
      </section>

      {/* ── ARTICLE BODY ── */}
      <section style={{ padding: '64px 0 80px', background: '#FFFFFF' }}>
        <div className="container" style={{ maxWidth: '800px' }}>
          <article className="article-body" style={{ fontFamily: "var(--font-body)" }} dangerouslySetInnerHTML={{ __html: html }} />

          {post.tags.length > 0 && (
            <ul aria-label="Tags" className="article-after" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '32px' }}>
              {post.tags.map((t) => (
                <li key={t.id} style={{ background: 'var(--bg-secondary)', color: 'var(--charcoal)', fontSize: '13px', fontWeight: 500, padding: '4px 12px', borderRadius: '100px' }}>
                  #{t.name}
                </li>
              ))}
            </ul>
          )}

          <ShareButtons url={url} title={post.title} />
        </div>
      </section>

      {/* ── RELATED POSTS ── */}
      <RelatedPosts items={related} />

      {/* ── FOOTER CTA ── */}
      <section style={{ background: 'var(--charcoal)', padding: '64px 0', textAlign: 'center' }}>
        <div className="container" style={{ maxWidth: '700px' }}>
          <h2 style={{ fontFamily: "var(--font-heading)", fontWeight: 400, color: '#FFFFFF', fontSize: '28px', marginBottom: '16px' }}>Elevate Your Professional Standard</h2>
          <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '16px', marginBottom: '28px', lineHeight: 1.6 }}>Ready to join Al Novelle Academy? Explore our full vocational training programmes in beauty therapy, laser technology, body contouring, and advanced clinical skin science.</p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
            <Link href="/courses" className="btn-premium">View Course Catalogue</Link>
            <Link href="/contact" className="btn-premium" style={{ background: 'transparent', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.2)' }}>Contact Admissions</Link>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
