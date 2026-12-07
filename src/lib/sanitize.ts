import sanitize from 'sanitize-html';

/**
 * Single HTML allowlist for every stored and rendered rich-text field (B-15).
 * Used server-side before storage and again before render. Anything not listed is removed;
 * <script>/<style>/<textarea>/<noscript> are dropped together with their contents.
 */

export const EMBED_SRC_PATTERN =
  /^https:\/\/(?:www\.youtube\.com\/embed\/|www\.youtube-nocookie\.com\/embed\/|youtube\.com\/embed\/|player\.vimeo\.com\/video\/)[A-Za-z0-9_-]+(?:[?#][^\s"'<>]*)?$/;

const ALLOWED_REL = new Set(['nofollow', 'sponsored', 'ugc', 'noopener', 'noreferrer']);
const IMAGE_ALIGN_CLASSES = ['align-left', 'align-center', 'align-right'];

function cleanRel(rel: string | undefined, forceBlankSafety: boolean): string | undefined {
  const tokens = new Set(
    (rel ?? '')
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => ALLOWED_REL.has(t)),
  );
  if (forceBlankSafety) {
    tokens.add('noopener');
    tokens.add('noreferrer');
  }
  return tokens.size ? Array.from(tokens).sort().join(' ') : undefined;
}

const OPTIONS: sanitize.IOptions = {
  allowedTags: [
    'h1', 'h2', 'h3', 'h4', 'p', 'br', 'hr',
    'strong', 'em', 'u', 'ul', 'ol', 'li', 'blockquote',
    'a', 'img', 'iframe',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height', 'class'],
    iframe: ['src', 'width', 'height', 'title', 'allow', 'allowfullscreen', 'loading', 'referrerpolicy'],
  },
  allowedClasses: { img: IMAGE_ALIGN_CLASSES },
  allowedSchemes: ['https', 'http', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['https'], iframe: ['https'] },
  allowedSchemesAppliedToAttributes: ['href', 'src'],
  allowProtocolRelative: false,
  allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'],
  allowIframeRelativeUrls: false,
  disallowedTagsMode: 'discard',
  enforceHtmlBoundary: false,
  parseStyleAttributes: false,
  transformTags: {
    a: (tagName, attribs) => {
      const target = attribs.target === '_blank' ? '_blank' : undefined;
      const rel = cleanRel(attribs.rel, target === '_blank');
      const out: Record<string, string> = {};
      if (attribs.href) out.href = attribs.href;
      if (target) out.target = target;
      if (rel) out.rel = rel;
      return { tagName, attribs: out };
    },
    iframe: (tagName, attribs) => ({
      tagName,
      attribs: {
        ...attribs,
        ...(attribs.src ? { src: toPrivacyEmbed(attribs.src) } : {}),
        loading: 'lazy',
        referrerpolicy: 'strict-origin-when-cross-origin',
        ...(attribs.allowfullscreen !== undefined ? { allowfullscreen: '' } : {}),
      },
    }),
  },
  // Drop iframes whose src is not an exact YouTube/Vimeo embed URL, and images without a src.
  exclusiveFilter: (frame) =>
    (frame.tag === 'iframe' && !EMBED_SRC_PATTERN.test(frame.attribs.src ?? '')) ||
    (frame.tag === 'img' && !frame.attribs.src),
};

/** YouTube embeds always use the no-cookie host (B-09). Other URLs are returned unchanged. */
export function toPrivacyEmbed(src: string): string {
  return src.replace(/^https:\/\/(?:www\.)?youtube\.com\/embed\//, 'https://www.youtube-nocookie.com/embed/');
}

/**
 * Every surviving iframe is wrapped in <div class="video-embed"> (responsive 16:9, B-09).
 * <div> itself is not allowlisted, so any wrapper in the input is discarded first and re-added
 * here: the output is the same however often it is sanitised.
 */
function wrapEmbeds(html: string): string {
  return html.replace(/<iframe\b[^>]*><\/iframe>/g, (frame) => `<div class="video-embed">${frame}</div>`);
}

export function sanitizeHtml(dirty: string | null | undefined): string {
  if (!dirty) return '';
  return wrapEmbeds(sanitize(dirty, OPTIONS).trim());
}

/**
 * For public pages: sanitised, with Heading 1 shown as Heading 2, because the page title is the
 * only H1 (S-05). Storage and the editor keep the heading the author chose.
 */
export function renderHtml(dirty: string | null | undefined): string {
  return sanitizeHtml(dirty).replace(/<(\/?)h1>/g, '<$1h2>');
}

/** <img> tags in (sanitised) HTML with their src and alt. */
export function listImages(html: string): { src: string; alt: string }[] {
  const out: { src: string; alt: string }[] = [];
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    const tag = m[0];
    out.push({
      src: /\ssrc="([^"]*)"/.exec(tag)?.[1] ?? '',
      alt: (/\salt="([^"]*)"/.exec(tag)?.[1] ?? '').trim(),
    });
  }
  return out;
}

/** Number of inline images that have no (or only blank) alt text (B-10). */
export function countImagesWithoutAlt(html: string): number {
  return listImages(html).filter((img) => !img.alt).length;
}

/** Plain text (for excerpts, meta descriptions, JSON-LD). */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return '';
  return sanitize(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim();
}
