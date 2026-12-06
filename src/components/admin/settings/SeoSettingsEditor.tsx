'use client';

import { Card, Input, Switch, Textarea } from '@/components/admin/ui';
import { ImageField } from '@/components/admin/media';
import { ConflictDialog } from '@/components/admin/ConflictDialog';
import { PAGE_SEO_DEFAULTS } from '@/lib/settings/defaults';
import { brandedTitle, canonicalFor } from '@/lib/seo/metadata';
import { lengthStatus } from '@/lib/seo/post';
import { SEO_LIMITS } from '@/lib/validation/common';
import { SEO_PAGES, SEO_PAGE_KEYS, type PageSeo, type SeoPageKey } from '@/lib/validation/settings';
import { useSettingsEditor, type Snapshot } from './useSettingsEditor';
import { SettingsSaveBar } from './SettingsSaveBar';

type SeoKey = 'seo.default_title' | 'seo.default_description' | 'seo.title_template' | 'seo.default_og_image' | `seo.page.${SeoPageKey}`;

/**
 * /admin/seo (S-01..S-03): sitewide defaults and each static page's title, description, social
 * image and index flag, with length counters and a Google preview. Blank page fields fall back
 * to the page's built-in title/description and the default social image.
 */
export function SeoSettingsEditor({ initial, siteUrl, brand }: { initial: Snapshot<SeoKey>; siteUrl: string; brand: string }) {
  const ed = useSettingsEditor<SeoKey>('/api/admin/seo', initial);
  const { values, set, errorFor } = ed;
  const template = values['seo.title_template'];

  return (
    <div className="adm-stack">
      <Card title="Sitewide defaults">
        <div className="adm-stack">
          <Input
            label="Title template"
            value={template}
            maxLength={120}
            error={errorFor('seo.title_template')}
            hint={<>Wraps page titles that do not already name the brand. Must contain %s once, e.g. “%s | {brand}”.</>}
            onChange={(e) => set('seo.title_template', e.target.value)}
            data-testid="seo-title-template"
          />
          <Input
            label="Default title"
            value={values['seo.default_title']}
            maxLength={SEO_LIMITS.title.hardMax}
            error={errorFor('seo.default_title')}
            hint={<Counter text={values['seo.default_title']} kind="title" />}
            onChange={(e) => set('seo.default_title', e.target.value)}
          />
          <Textarea
            label="Default description"
            rows={3}
            value={values['seo.default_description']}
            maxLength={SEO_LIMITS.description.hardMax}
            error={errorFor('seo.default_description')}
            hint={<Counter text={values['seo.default_description']} kind="description" />}
            onChange={(e) => set('seo.default_description', e.target.value)}
          />
          <ImageField
            label="Default social image (1200 × 630)"
            value={values['seo.default_og_image']}
            error={errorFor('seo.default_og_image') ?? errorFor('seo.default_og_image.alt') ?? errorFor('seo.default_og_image.url')}
            removable={false}
            onChange={(v) => v && set('seo.default_og_image', v)}
          />
          <p className="adm-hint">Used when a page, article or course has no social image of its own.</p>
        </div>
      </Card>

      {SEO_PAGE_KEYS.map((page) => (
        <PageSeoCard
          key={page}
          page={page}
          value={values[`seo.page.${page}`]}
          onChange={(v) => set(`seo.page.${page}`, v)}
          errorFor={(f) => errorFor(`seo.page.${page}.${f}`)}
          siteUrl={siteUrl}
          template={template}
          brand={brand}
        />
      ))}

      <SettingsSaveBar dirty={ed.dirty} saving={ed.saving} onSave={ed.save} formError={ed.formError} changed={ed.changedKeys.length} />
      <ConflictDialog open={ed.conflict} subject="settings" onChoose={(c) => void ed.resolveConflict(c)} />
    </div>
  );
}

function PageSeoCard({
  page,
  value,
  onChange,
  errorFor,
  siteUrl,
  template,
  brand,
}: {
  page: SeoPageKey;
  value: PageSeo;
  onChange: (v: PageSeo) => void;
  errorFor: (field: string) => string | null;
  siteUrl: string;
  template: string;
  brand: string;
}) {
  const { path, label } = SEO_PAGES[page];
  const fallback = PAGE_SEO_DEFAULTS[page];
  const title = brandedTitle(value.title || fallback.title, template, brand);
  const description = value.description || fallback.description;
  const canonical = canonicalFor(path, siteUrl);
  const patch = (p: Partial<PageSeo>) => onChange({ ...value, ...p });

  return (
    <Card title={`${label} page (${path})`}>
      <div className="adm-stack" data-testid={`seo-page-${page}`}>
        <Input
          label="SEO title"
          value={value.title}
          maxLength={SEO_LIMITS.title.hardMax}
          placeholder={fallback.title}
          error={errorFor('title')}
          hint={<Counter text={value.title} kind="title" fallback={title} />}
          onChange={(e) => patch({ title: e.target.value })}
        />
        <Textarea
          label="Meta description"
          rows={3}
          value={value.description}
          maxLength={SEO_LIMITS.description.hardMax}
          placeholder={fallback.description}
          error={errorFor('description')}
          hint={<Counter text={value.description} kind="description" fallback={description} />}
          onChange={(e) => patch({ description: e.target.value })}
        />
        <ImageField
          label="Social image (optional, 1200 × 630)"
          value={value.ogImage}
          error={errorFor('ogImage') ?? errorFor('ogImage.alt')}
          onChange={(v) => patch({ ogImage: v })}
        />
        <Switch checked={value.index} onChange={(v) => patch({ index: v })} label="Show in search results (index)" />
        <div className="adm-snippet" aria-label={`Google preview for the ${label} page`} data-testid="seo-snippet">
          <p className="adm-snippet-url">{canonical.replace(/^https?:\/\//, '').replace(/\/$/, '').replace(/\//g, ' › ')}</p>
          <p className="adm-snippet-title">{title}</p>
          <p className="adm-snippet-desc">{description}</p>
          {!value.index && <p className="adm-error-text">Hidden from search results (noindex) and left out of the sitemap.</p>}
        </div>
      </div>
    </Card>
  );
}

function Counter({ text, kind, fallback }: { text: string; kind: 'title' | 'description'; fallback?: string }) {
  const { min, max } = SEO_LIMITS[kind];
  const length = text.trim().length;
  if (length === 0 && fallback !== undefined) {
    return (
      <span>
        Empty: using the built-in {kind} ({fallback.length} characters). Recommended {min}–{max}.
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
