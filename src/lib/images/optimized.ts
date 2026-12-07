import { getImageProps } from 'next/image';

/**
 * Responsive, optimised sources for the site's plain `<img>` elements and CSS backgrounds (P6,
 * D-03; DECISIONS #96).
 *
 * The public pages were built with plain `<img>` tags whose layout lives in inline styles and
 * class names. Swapping them for `<Image>` would change the markup the visual baseline pins, so
 * instead we ask Next for the same optimiser URLs `<Image>` would use (`getImageProps`) and put
 * only `src`, `srcSet` and `sizes` on the existing tags. The browser then downloads a WebP/AVIF
 * resized for the slot (tens of KB) instead of the original 2 MB PNG; the element, its styles and
 * its rendered size are unchanged.
 *
 * Only local raster files are rewritten. SVGs, remote URLs (e.g. Supabase Storage, already WebP
 * from the upload pipeline) and empty values pass through untouched.
 */

const LOCAL_RASTER = /^\/(?!\/)[^?#]*\.(?:png|jpe?g|webp|avif)$/i;

export type ImgSources = { src: string; srcSet?: string; sizes?: string };

/** `sizes` describes the slot's rendered width, e.g. `'(max-width: 768px) 100vw, 50vw'` or `'72px'`. */
export function optimizedImg(src: string | null | undefined, sizes: string): ImgSources {
  if (!src || !LOCAL_RASTER.test(src)) return { src: src ?? '' };
  const { props } = getImageProps({ src, alt: '', fill: true, sizes });
  return { src: props.src, srcSet: props.srcSet, sizes: props.sizes };
}

/**
 * Optimiser URL for a full-width CSS background (served at 1920px wide; the browser cannot pick
 * from a srcset in `background-image`, and these backgrounds sit under a 88–98% opaque wash).
 */
export function optimizedBackground(src: string | null | undefined): string {
  if (!src || !LOCAL_RASTER.test(src)) return src ?? '';
  // 1x/2x descriptors: `src` is the 2x candidate, so 960 → a 1920px-wide image.
  const { props } = getImageProps({ src, alt: '', width: 960, height: 720 });
  return props.src;
}

/** The small gold logomark used in buttons, badges and the loading screen. */
export const LOGOMARK = '/logos/gold-logomark.png';

/**
 * One set of sources for every logomark (largest on screen: 78px in the loading screen). Using a
 * single URL means the copy the server-rendered navigation asks for early is the same file the
 * loading screen shows, so the loader's logo (often the LCP element) is already downloaded.
 */
export const LOGOMARK_IMG: ImgSources = optimizedImg(LOGOMARK, '80px');
