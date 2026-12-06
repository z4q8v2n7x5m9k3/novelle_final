'use client';
import { createContext, useContext } from 'react';
import { DEFAULT_SETTINGS } from '@/lib/settings/defaults';
import { toPublicSettings, type PublicSettings } from '@/lib/settings/format';

/**
 * Contact details, hours and social links from site_settings for client components (P5). The
 * root layout reads the settings on the server and passes this public subset down; nothing
 * secret is in it. Outside the provider (unit tests) the defaults are used.
 */
const SiteSettingsContext = createContext<PublicSettings>(toPublicSettings(DEFAULT_SETTINGS));

export function SiteSettingsProvider({ value, children }: { value: PublicSettings; children: React.ReactNode }) {
  return <SiteSettingsContext.Provider value={value}>{children}</SiteSettingsContext.Provider>;
}

export function useSiteSettings(): PublicSettings {
  return useContext(SiteSettingsContext);
}
