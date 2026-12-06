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

export function sanitizeHtml(dirty: string | null | undefined): string {
  if (!dirty) return '';
  return sanitize(dirty, OPTIONS).trim();
}

/** Plain text (for excerpts, meta descriptions, JSON-LD). */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return '';
  return sanitize(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim();
}
