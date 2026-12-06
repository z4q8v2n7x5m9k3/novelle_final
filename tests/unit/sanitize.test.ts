import { describe, expect, it } from 'vitest';
import { countImagesWithoutAlt, htmlToText, listImages, sanitizeHtml, toPrivacyEmbed } from '@/lib/sanitize';
import { legacyMarkdownToHtml } from '../../scripts/lib/legacy-markdown';

describe('sanitizeHtml: allowed content survives (B-07, B-08, B-10)', () => {
  it('keeps headings, paragraphs, inline formatting, lists, blockquote, br, hr', () => {
    const html =
      '<h1>A</h1><h2>B</h2><h3>C</h3><h4>D</h4><p><strong>s</strong> <em>e</em> <u>u</u><br></p>' +
      '<ul><li>1</li></ul><ol><li>2</li></ol><blockquote>q</blockquote><hr>';
    expect(sanitizeHtml(html)).toBe(
      '<h1>A</h1><h2>B</h2><h3>C</h3><h4>D</h4><p><strong>s</strong> <em>e</em> <u>u</u><br /></p>' +
        '<ul><li>1</li></ul><ol><li>2</li></ol><blockquote>q</blockquote><hr />',
    );
  });

  it('keeps nofollow / sponsored on links and is stable on re-sanitising', () => {
    const once = sanitizeHtml('<a href="https://x.com" rel="sponsored nofollow">x</a>');
    expect(once).toBe('<a href="https://x.com" rel="nofollow sponsored">x</a>');
    expect(sanitizeHtml(once)).toBe(once);
  });

  it('forces noopener noreferrer on target=_blank', () => {
    expect(sanitizeHtml('<a href="https://x.com" target="_blank">x</a>')).toBe(
      '<a href="https://x.com" target="_blank" rel="noopener noreferrer">x</a>',
    );
    expect(sanitizeHtml('<a href="https://x.com" target="_blank" rel="nofollow opener">x</a>')).toBe(
      '<a href="https://x.com" target="_blank" rel="nofollow noopener noreferrer">x</a>',
    );
  });

  it('drops targets other than _blank and unknown rel tokens', () => {
    expect(sanitizeHtml('<a href="/a" target="_top" rel="me">a</a>')).toBe('<a href="/a">a</a>');
  });

  it('keeps relative, mailto and tel links', () => {
    expect(sanitizeHtml('<a href="/courses">c</a><a href="mailto:a@b.co">m</a><a href="tel:+971">t</a>')).toBe(
      '<a href="/courses">c</a><a href="mailto:a@b.co">m</a><a href="tel:+971">t</a>',
    );
  });

  it('keeps images with alt, size and alignment class only', () => {
    expect(
      sanitizeHtml('<img src="https://cdn.example.com/a.webp" alt="A" width="10" height="5" class="align-right shadow" style="x" title="t">'),
    ).toBe('<img src="https://cdn.example.com/a.webp" alt="A" width="10" height="5" class="align-right" />');
    expect(sanitizeHtml('<img src="/academy-images/a.png" alt="A">')).toBe('<img src="/academy-images/a.png" alt="A" />');
  });

  it.each([
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=10',
    'https://player.vimeo.com/video/76979871',
  ])('keeps an embed from %s with safe defaults (B-09)', (src) => {
    const out = sanitizeHtml(`<iframe src="${src}" width="560" height="315" allowfullscreen onload="x()"></iframe>`);
    const expected = src.replace('https://www.youtube.com/', 'https://www.youtube-nocookie.com/');
    expect(out).toContain(`src="${expected.replace(/&/g, '&amp;')}"`);
    expect(out.startsWith('<div class="video-embed"><iframe ')).toBe(true);
    expect(out).toContain('loading="lazy"');
    expect(out).not.toContain('onload');
  });
});

describe('sanitizeHtml: dangerous content is stripped (B-15)', () => {
  it.each([
    ['script tag', '<p>a</p><script>alert(1)</script>', '<p>a</p>'],
    ['script with nested markup', '<script><p>x</p></script><p>ok</p>', '<p>ok</p>'],
    ['style tag', '<style>body{display:none}</style><p>ok</p>', '<p>ok</p>'],
    ['inline style attribute', '<p style="background:url(javascript:alert(1))">x</p>', '<p>x</p>'],
    ['onerror', '<img src="https://x.com/a.png" alt="a" onerror="alert(1)">', '<img src="https://x.com/a.png" alt="a" />'],
    ['onclick on link', '<a href="/x" onclick="steal()">x</a>', '<a href="/x">x</a>'],
    ['javascript: href', '<a href="javascript:alert(1)">x</a>', '<a>x</a>'],
    ['javascript: with entities', '<a href="jav&#x09;ascript:alert(1)">x</a>', '<a>x</a>'],
    ['data: image', '<img src="data:image/png;base64,AAAA" alt="a">', ''],
    ['http image (not https)', '<img src="http://x.com/a.png" alt="a">', ''],
    ['protocol-relative image', '<img src="//evil.com/a.png" alt="a">', ''],
    ['svg', '<svg onload="alert(1)"><circle /></svg><p>ok</p>', '<p>ok</p>'],
    ['object/embed', '<object data="x.swf"></object><embed src="x">', ''],
    ['form/input', '<form action="/x"><input name="a"></form>', ''],
    ['meta refresh', '<meta http-equiv="refresh" content="0;url=https://evil">', ''],
    ['base tag', '<base href="https://evil/">', ''],
    ['iframe from another host', '<iframe src="https://evil.com/embed/x"></iframe>', ''],
    ['iframe lookalike host', '<iframe src="https://www.youtube.com.evil.com/embed/x"></iframe>', ''],
    ['youtube non-embed path', '<iframe src="https://www.youtube.com/watch?v=x"></iframe>', ''],
    ['http youtube embed', '<iframe src="http://www.youtube.com/embed/x"></iframe>', ''],
    ['javascript iframe', '<iframe src="javascript:alert(1)"></iframe>', ''],
    ['srcdoc iframe', '<iframe srcdoc="<script>alert(1)</script>"></iframe>', ''],
    ['unknown tags keep text only', '<div><span>text</span></div>', 'text'],
    ['comment', '<!-- <script>x</script> --><p>ok</p>', '<p>ok</p>'],
  ])('%s', (_label, input, expected) => {
    expect(sanitizeHtml(input)).toBe(expected);
  });

  it('returns empty string for null/undefined/empty', () => {
    expect(sanitizeHtml(null)).toBe('');
    expect(sanitizeHtml(undefined)).toBe('');
    expect(sanitizeHtml('')).toBe('');
  });
});

describe('htmlToText', () => {
  it('strips every tag and collapses whitespace', () => {
    expect(htmlToText('<h2>Hi</h2>\n<p>there <strong>you</strong></p><script>x</script>')).toBe('Hi there you');
  });
});

describe('legacyMarkdownToHtml (seed import)', () => {
  it('converts headings, lists, paragraphs and bold, escaping HTML', () => {
    const md = 'Intro <b>x</b> & more\n\n## Heading\n\n### Sub\n\n- **Type I**: fair\n- Type II\n\n1. First\n2. Second';
    expect(legacyMarkdownToHtml(md)).toBe(
      [
        '<p>Intro &lt;b&gt;x&lt;/b&gt; &amp; more</p>',
        '<h2>Heading</h2>',
        '<h3>Sub</h3>',
        '<ul><li><strong>Type I</strong>: fair</li><li>Type II</li></ul>',
        '<ol><li>First</li><li>Second</li></ol>',
      ].join('\n'),
    );
  });

  it('turns *single-asterisk* pairs into <em>, leaving bold, maths, words and URLs alone', () => {
    expect(legacyMarkdownToHtml('The key word here is *selective*. The laser')).toBe('<p>The key word here is <em>selective</em>. The laser</p>');
    expect(legacyMarkdownToHtml('**bold** and *it* and **b2**')).toBe('<p><strong>bold</strong> and <em>it</em> and <strong>b2</strong></p>');
    expect(legacyMarkdownToHtml('(*a few words*)')).toBe('<p>(<em>a few words</em>)</p>');
    expect(legacyMarkdownToHtml('2 * 3 * 4')).toBe('<p>2 * 3 * 4</p>');
    expect(legacyMarkdownToHtml('snake*case*word')).toBe('<p>snake*case*word</p>');
    expect(legacyMarkdownToHtml('see https://x.test/*a*/b')).toBe('<p>see https://x.test/*a*/b</p>');
    expect(legacyMarkdownToHtml('* not a list item*')).toBe('<p>* not a list item*</p>');
    expect(legacyMarkdownToHtml('- *one*\n- two')).toBe('<ul><li><em>one</em></li><li>two</li></ul>');
  });

  it('produces output the sanitizer leaves unchanged', () => {
    const html = legacyMarkdownToHtml('## A\n\n- **b** *c*\n\nc & d');
    expect(sanitizeHtml(html)).toBe(html.replace(/\n/g, '\n'));
  });
});

describe('embeds and images (B-09, B-10)', () => {
  it('rewrites YouTube to youtube-nocookie and wraps every embed once, idempotently', () => {
    const once = sanitizeHtml('<div class="video-embed"><iframe src="https://youtube.com/embed/abc123"></iframe></div><p>x</p>');
    expect(once).toBe(
      '<div class="video-embed"><iframe src="https://www.youtube-nocookie.com/embed/abc123" loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></div><p>x</p>',
    );
    expect(sanitizeHtml(once)).toBe(once);
    expect(toPrivacyEmbed('https://player.vimeo.com/video/1')).toBe('https://player.vimeo.com/video/1');
  });

  it('drops other divs and their classes but keeps the text', () => {
    expect(sanitizeHtml('<div class="evil" onclick="x()">hi</div>')).toBe('hi');
  });

  it('drops non-YouTube/Vimeo iframes entirely (no empty wrapper)', () => {
    expect(sanitizeHtml('<div class="video-embed"><iframe src="https://evil.com/embed/x"></iframe></div>')).toBe('');
  });

  it('finds images without alt text', () => {
    const html = sanitizeHtml('<p><img src="https://x.co/a.webp" alt="Laser"><img src="https://x.co/b.webp"><img src="https://x.co/c.webp" alt="  "></p>');
    expect(listImages(html).map((i) => i.src)).toEqual(['https://x.co/a.webp', 'https://x.co/b.webp', 'https://x.co/c.webp']);
    expect(countImagesWithoutAlt(html)).toBe(2);
    expect(countImagesWithoutAlt('<p>none</p>')).toBe(0);
  });

  it('keeps the three alignment classes and drops others', () => {
    expect(sanitizeHtml('<img src="https://x.co/a.webp" alt="A" class="align-center big">')).toBe(
      '<img src="https://x.co/a.webp" alt="A" class="align-center" />',
    );
  });
});
