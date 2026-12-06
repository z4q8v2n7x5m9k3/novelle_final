/**
 * Video embeds (B-09): only YouTube and Vimeo. Turns a pasted page URL into the embed markup the
 * sanitiser keeps: <div class="video-embed"><iframe src="https://www.youtube-nocookie.com/…">.
 */
export type VideoEmbed = { provider: 'youtube' | 'vimeo'; id: string; src: string; title: string };

const YT_ID = /^[A-Za-z0-9_-]{6,20}$/;

export function parseVideoUrl(input: string): VideoEmbed | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.replace(/^www\.|^m\./, '');
  const parts = url.pathname.split('/').filter(Boolean);

  let yt: string | null = null;
  if (host === 'youtu.be') yt = parts[0] ?? null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (parts[0] === 'watch') yt = url.searchParams.get('v');
    else if (['embed', 'shorts', 'live', 'v'].includes(parts[0] ?? '')) yt = parts[1] ?? null;
  }
  if (yt && YT_ID.test(yt)) {
    const start = Number.parseInt(url.searchParams.get('t') ?? url.searchParams.get('start') ?? '', 10);
    const query = Number.isFinite(start) && start > 0 ? `?start=${start}` : '';
    return { provider: 'youtube', id: yt, src: `https://www.youtube-nocookie.com/embed/${yt}${query}`, title: 'YouTube video' };
  }

  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = parts.find((p) => /^\d{5,12}$/.test(p));
    if (id) return { provider: 'vimeo', id, src: `https://player.vimeo.com/video/${id}`, title: 'Vimeo video' };
  }
  return null;
}

export function videoEmbedHtml(embed: VideoEmbed): string {
  return (
    `<div class="video-embed"><iframe src="${embed.src}" title="${embed.title}" ` +
    'allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" ' +
    'allowfullscreen="allowfullscreen" loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>'
  );
}

export const EMBED_REJECTED_MESSAGE = 'Only YouTube and Vimeo links can be embedded.';
