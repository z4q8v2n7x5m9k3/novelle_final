'use client';

import { Card, Input, Switch, Textarea } from '@/components/admin/ui';
import { ImageField } from '@/components/admin/media';
import { ConflictDialog } from '@/components/admin/ConflictDialog';
import { dayLabel } from '@/lib/settings/format';
import type { DayHours, SettingsValues } from '@/lib/validation/settings';
import { useSettingsEditor, type Snapshot } from './useSettingsEditor';
import { SettingsSaveBar } from './SettingsSaveBar';

type SiteKey =
  | 'brand.name'
  | 'contact.phone'
  | 'contact.whatsapp'
  | 'contact.email'
  | 'contact.address'
  | 'contact.map_url'
  | 'contact.map_embed_url'
  | 'contact.hours'
  | 'social.links'
  | 'business.info'
  | 'homepage.content';

const SOCIAL: { key: keyof SettingsValues['social.links']; label: string }[] = [
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'tiktok', label: 'TikTok' },
];

/**
 * /admin/settings (admin only, P5): contact details, opening hours, social links, business
 * information for search engines, and the homepage hero content. Every value shows on the
 * public site (footer, contact page, FAQ, enquiry forms, JSON-LD) on the next page load.
 */
export function SiteSettingsEditor({ initial }: { initial: Snapshot<SiteKey> }) {
  const ed = useSettingsEditor<SiteKey>('/api/admin/settings', initial);
  const { values, set, errorFor } = ed;
  const business = values['business.info'];
  const home = values['homepage.content'];
  const setBusiness = (p: Partial<typeof business>) => set('business.info', { ...business, ...p });
  const setHero = (p: Partial<typeof home.hero>) => set('homepage.content', { ...home, hero: { ...home.hero, ...p } });
  const social = values['social.links'];

  return (
    <div className="adm-stack">
      <Card title="Contact details">
        <div className="adm-grid adm-grid--2">
          <Input label="Phone (as shown on the site)" value={values['contact.phone']} error={errorFor('contact.phone')} onChange={(e) => set('contact.phone', e.target.value)} data-testid="settings-phone" />
          <Input
            label="WhatsApp number"
            inputMode="numeric"
            value={values['contact.whatsapp']}
            error={errorFor('contact.whatsapp')}
            hint="Digits only, with the country code (e.g. 971507629543)."
            onChange={(e) => set('contact.whatsapp', e.target.value)}
          />
          <Input label="Email" type="email" value={values['contact.email']} error={errorFor('contact.email')} onChange={(e) => set('contact.email', e.target.value)} />
          <Input label="Brand name" value={values['brand.name']} error={errorFor('brand.name')} hint="Used in page titles, social previews and search results." onChange={(e) => set('brand.name', e.target.value)} />
        </div>
        <div className="adm-stack" style={{ marginTop: 16 }}>
          <Input
            label="Address"
            value={values['contact.address']}
            error={errorFor('contact.address')}
            hint="Comma separated, e.g. “Unit 1001, LAVG Building, Al Zahiyah (16), Abu Dhabi, UAE”."
            onChange={(e) => set('contact.address', e.target.value)}
          />
          <Input
            label="Map link"
            type="url"
            value={values['contact.map_url'] ?? ''}
            error={errorFor('contact.map_url')}
            hint="Google Maps link for “Open in Google Maps”. Leave empty to search for the address."
            onChange={(e) => set('contact.map_url', e.target.value || null)}
          />
          <Input
            label="Contact page map"
            type="url"
            value={values['contact.map_embed_url'] ?? ''}
            error={errorFor('contact.map_embed_url')}
            hint="In Google Maps choose Share → Embed a map and paste the address inside src=“…”. Leave empty to use the confirmed map position below, or no map."
            onChange={(e) => set('contact.map_embed_url', e.target.value || null)}
          />
        </div>
      </Card>

      <Card title="Opening hours">
        <HoursEditor hours={values['contact.hours']} onChange={(h) => set('contact.hours', h)} errorFor={(p) => errorFor(`contact.hours.${p}`) ?? null} />
        {errorFor('contact.hours') && <p className="adm-error-text">{errorFor('contact.hours')}</p>}
      </Card>

      <Card title="Social links">
        <div className="adm-grid adm-grid--2">
          {SOCIAL.map((s) => (
            <Input
              key={s.key}
              label={s.label}
              type="url"
              placeholder="https://"
              value={social[s.key] ?? ''}
              error={errorFor(`social.links.${s.key}`)}
              onChange={(e) => set('social.links', { ...social, [s.key]: e.target.value || null })}
            />
          ))}
        </div>
        <p className="adm-hint">Shown in the footer and listed for search engines. Leave empty to hide.</p>
      </Card>

      <Card title="Business information (for search engines)">
        <div className="adm-grid adm-grid--2">
          <Input label="Legal name" value={business.legalName} error={errorFor('business.info.legalName')} onChange={(e) => setBusiness({ legalName: e.target.value })} />
          <Input label="Trade licence number" value={business.tradeLicence ?? ''} error={errorFor('business.info.tradeLicence')} onChange={(e) => setBusiness({ tradeLicence: e.target.value || null })} />
          <Input label="Street address" value={business.streetAddress ?? ''} error={errorFor('business.info.streetAddress')} onChange={(e) => setBusiness({ streetAddress: e.target.value || null })} />
          <Input label="City" value={business.addressLocality ?? ''} error={errorFor('business.info.addressLocality')} onChange={(e) => setBusiness({ addressLocality: e.target.value || null })} />
          <Input label="Emirate / region" value={business.addressRegion ?? ''} error={errorFor('business.info.addressRegion')} onChange={(e) => setBusiness({ addressRegion: e.target.value || null })} />
          <Input label="Postal code" value={business.postalCode ?? ''} error={errorFor('business.info.postalCode')} onChange={(e) => setBusiness({ postalCode: e.target.value || null })} />
          <Input label="Country code" maxLength={2} value={business.addressCountry} error={errorFor('business.info.addressCountry')} hint="Two letters, e.g. AE." onChange={(e) => setBusiness({ addressCountry: e.target.value.toUpperCase() })} />
          {/* Coordinates are typed as text; the server schema converts them to numbers (blank = none). */}
          <Input label="Latitude" inputMode="decimal" value={business.latitude ?? ''} error={errorFor('business.info.latitude')} onChange={(e) => setBusiness({ latitude: e.target.value === '' ? null : (e.target.value as unknown as number) })} />
          <Input label="Longitude" inputMode="decimal" value={business.longitude ?? ''} error={errorFor('business.info.longitude')} onChange={(e) => setBusiness({ longitude: e.target.value === '' ? null : (e.target.value as unknown as number) })} />
        </div>
        <div className="adm-stack" style={{ marginTop: 16 }}>
          <ImageField
            label="Logo (for search results)"
            value={{ url: business.logoUrl, alt: `${values['brand.name']} logo` }}
            error={errorFor('business.info.logoUrl')}
            removable={false}
            onChange={(v) => v && setBusiness({ logoUrl: v.url })}
          />
          <Switch
            checked={business.addressConfirmed}
            onChange={(v) => setBusiness({ addressConfirmed: v })}
            label="Address, opening hours and map position are confirmed (publish them to search engines as a local business)"
          />
        </div>
      </Card>

      <Card title="Homepage">
        <div className="adm-stack">
          <Input label="Hero tagline" value={home.hero.tagline} error={errorFor('homepage.content.hero.tagline')} onChange={(e) => setHero({ tagline: e.target.value })} />
          <div className="adm-grid adm-grid--2">
            <Input label="Hero title, line 1" value={home.hero.titleLine1} error={errorFor('homepage.content.hero.titleLine1')} onChange={(e) => setHero({ titleLine1: e.target.value })} />
            <Input label="Hero title, line 2 (gold)" value={home.hero.titleLine2} error={errorFor('homepage.content.hero.titleLine2')} onChange={(e) => setHero({ titleLine2: e.target.value })} />
          </div>
          <Textarea label="Hero description" rows={3} value={home.hero.description} error={errorFor('homepage.content.hero.description')} onChange={(e) => setHero({ description: e.target.value })} />
          <ImageField
            label="Hero background image"
            value={{ url: home.hero.backgroundImage, alt: 'Hero background' }}
            error={errorFor('homepage.content.hero.backgroundImage')}
            removable={false}
            onChange={(v) => v && setHero({ backgroundImage: v.url })}
          />
          <ImageField
            label="Statement section image"
            value={{ url: home.bigStatement.image, alt: 'Statement section image' }}
            error={errorFor('homepage.content.bigStatement.image')}
            removable={false}
            onChange={(v) => v && set('homepage.content', { ...home, bigStatement: { image: v.url } })}
          />
        </div>
      </Card>

      <SettingsSaveBar dirty={ed.dirty} saving={ed.saving} onSave={ed.save} formError={ed.formError} changed={ed.changedKeys.length} />
      <ConflictDialog open={ed.conflict} subject="settings" onChoose={(c) => void ed.resolveConflict(c)} />
    </div>
  );
}

function HoursEditor({ hours, onChange, errorFor }: { hours: DayHours[]; onChange: (h: DayHours[]) => void; errorFor: (path: string) => string | null }) {
  const update = (i: number, p: Partial<DayHours>) => onChange(hours.map((d, j) => (j === i ? { ...d, ...p } : d)));
  return (
    <div className="adm-stack-tight" data-testid="hours-editor">
      {hours.map((d, i) => {
        const err = errorFor(`${i}.opens`) ?? errorFor(`${i}.closes`);
        return (
          <div key={d.day} className="adm-hours-row">
            <span className="adm-hours-day">{dayLabel(d.day)}</span>
            <Switch
              checked={!d.closed}
              onChange={(open) => update(i, open ? { closed: false, opens: d.opens ?? '09:00', closes: d.closes ?? '18:00' } : { closed: true, opens: null, closes: null })}
              label={d.closed ? 'Closed' : 'Open'}
            />
            {!d.closed && (
              <>
                <label className="adm-hours-time">
                  <span className="adm-sr-only">{dayLabel(d.day)} opens</span>
                  <input type="time" className="adm-input" value={d.opens ?? ''} aria-invalid={errorFor(`${i}.opens`) ? true : undefined} onChange={(e) => update(i, { opens: e.target.value || null })} />
                </label>
                <span aria-hidden="true">–</span>
                <label className="adm-hours-time">
                  <span className="adm-sr-only">{dayLabel(d.day)} closes</span>
                  <input type="time" className="adm-input" value={d.closes ?? ''} aria-invalid={errorFor(`${i}.closes`) ? true : undefined} onChange={(e) => update(i, { closes: e.target.value || null })} />
                </label>
              </>
            )}
            {err && <span className="adm-error-text">{err}</span>}
          </div>
        );
      })}
    </div>
  );
}
