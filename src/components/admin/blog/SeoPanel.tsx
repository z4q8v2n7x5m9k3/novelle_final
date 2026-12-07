'use client';

import { Input, Switch, Textarea } from '@/components/admin/ui';
import { ImageField, type ImageValue } from '@/components/admin/media';
import { SEO_LIMITS } from '@/lib/validation/common';
import { canonicalUrl, lengthStatus, seoDescription, seoTitle, type PostSeoSource } from '@/lib/seo/post';

/** S-01 / S-02: SEO title + description with counters, canonical, robots, Google preview. */
export function SeoPanel({
  source,
  siteUrl,
  onChange,
  errors,
  pathPrefix = '/blog/',
  subject = 'article',
}: {
  source: PostSeoSource & { seo_title: string; seo_description: string; canonical_url: string; social: ImageValue; robots_index: boolean; robots_follow: boolean };
  siteUrl: string;
  onChange: (patch: Partial<{ seo_title: string; seo_description: string; canonical_url: string; social: ImageValue; robots_index: boolean; robots_follow: boolean }>) => void;
  errors: Record<string, string>;
  /** Public path before the slug: '/blog/' or '/courses/'. */
  pathPrefix?: string;
  subject?: 'article' | 'course';
}) {
  const title = seoTitle(source);
  const description = seoDescription(source);
  const canonical = pathPrefix === '/blog/' ? canonicalUrl(source, siteUrl) : source.canonical_url.trim() || `${siteUrl}${pathPrefix}${source.slug}`;
  const titleLen = source.seo_title.trim().length;
  const descLen = source.seo_description.trim().length;

  return (
    <div className="adm-stack">
      <Input
        label="SEO title"
        value={source.seo_title}
        maxLength={SEO_LIMITS.title.hardMax}
        placeholder={source.title}
        error={errors.seo_title}
        hint={<Counter length={titleLen} fallbackLength={title.length} kind="title" subject={subject} />}
        onChange={(e) => onChange({ seo_title: e.target.value })}
      />
      <Textarea
        label="SEO description"
        rows={3}
        value={source.seo_description}
        maxLength={SEO_LIMITS.description.hardMax}
        placeholder={description}
        error={errors.seo_description}
        hint={<Counter length={descLen} fallbackLength={description.length} kind="description" subject={subject} />}
        onChange={(e) => onChange({ seo_description: e.target.value })}
      />
      <Input
        label="Canonical URL"
        type="url"
        value={source.canonical_url}
        placeholder={`${siteUrl}${pathPrefix}${source.slug || 'your-slug'}`}
        error={errors.canonical_url}
        hint={`Leave empty to use this ${subject}'s own address.`}
        onChange={(e) => onChange({ canonical_url: e.target.value })}
      />
      <div role="group" aria-label="Social share image" data-testid="social-image">
        <ImageField
          label="Social share image"
          value={source.social}
          error={errors.og_image_alt ?? errors.og_image_url}
          onChange={(social) => onChange({ social })}
        />
        <p className="adm-hint">
          Shown when the page is shared. 1200 × 630 pixels recommended. Leave empty to use the {subject === 'course' ? 'hero' : 'featured'} image, then the site default.
        </p>
      </div>
      <div className="adm-stack-tight">
        <Switch checked={source.robots_index} onChange={(v) => onChange({ robots_index: v })} label="Show in search results (index)" />
        <Switch checked={source.robots_follow} onChange={(v) => onChange({ robots_follow: v })} label="Let search engines follow links (follow)" />
      </div>
      <div className="adm-snippet" aria-label="Google preview" data-testid="seo-snippet">
        <p className="adm-snippet-url">{canonical.replace(/^https?:\/\//, '').replace(/\//g, ' › ')}</p>
        <p className="adm-snippet-title">{title || (subject === 'course' ? 'Course title' : 'Article title')}</p>
        <p className="adm-snippet-desc">{description || (subject === 'course' ? 'The tagline or the start of the overview appears here.' : 'The excerpt or the start of the article appears here.')}</p>
        {!source.robots_index && <p className="adm-error-text">Hidden from search results (noindex).</p>}
      </div>
    </div>
  );
}

function Counter({ length, fallbackLength, kind, subject }: { length: number; fallbackLength: number; kind: 'title' | 'description'; subject: 'article' | 'course' }) {
  const { min, max } = SEO_LIMITS[kind];
  if (length === 0) {
    return (
      <span>
        Empty: using the {kind === 'title' ? `${subject} title` : subject === 'course' ? 'tagline' : 'excerpt'} ({fallbackLength} characters). Recommended {min}–{max}.
      </span>
    );
  }
  const status = lengthStatus(length, kind);
  return (
    <span className={`adm-counter adm-counter--${status}`} data-testid={`counter-${kind}`}>
      {length} characters · recommended {min}–{max}
      {status === 'short' ? ' (short)' : status === 'long' ? ' (long)' : ''}
    </span>
  );
}
