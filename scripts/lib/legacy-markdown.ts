/**
 * Converts the legacy blog body format in data/blogs.json to HTML. It follows the rules of the
 * old renderer in src/app/blog/[slug]/page.tsx: blocks split on blank lines; "## " -> h2,
 * "### " -> h3, "- " lines -> ul, "1. " lines -> ol, otherwise p. One deliberate change:
 * **bold** becomes <strong> (the old renderer showed the asterisks literally; DECISIONS.md #17),
 * and *italic* becomes <em> (P4 STEP 0). The italic rule only matches a pair of single asterisks
 * that wrap non-space text and stand on word boundaries, so "a*b*c", "2 * 3 * 4" and URLs with
 * asterisks are left alone, and ** pairs are converted first so they never count as italics.
 */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** *text* → <em>text</em>. The opening * may not follow a letter, digit, *, / or : (words, bold, URLs). */
const ITALIC = /(^|[^\w*/:])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\w*])/g;

type Options = { italics?: boolean };

function inline(s: string, { italics = true }: Options = {}): string {
  const bold = escapeHtml(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  return italics ? bold.replace(ITALIC, '$1<em>$2</em>') : bold;
}

/** `italics: false` reproduces the P3 seed output (used to detect rows nobody has edited since). */
export function legacyMarkdownToHtml(text: string, options: Options = {}): string {
  const inl = (t: string) => inline(t, options);
  return text
    .split('\n\n')
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      if (block.startsWith('## ')) return `<h2>${inl(block.slice(3))}</h2>`;
      if (block.startsWith('### ')) return `<h3>${inl(block.slice(4))}</h3>`;
      if (block.startsWith('- ')) {
        const items = block.split('\n').map((l) => `<li>${inl(l.replace(/^- /, '').replace(/^\d+\.\s+/, ''))}</li>`);
        return `<ul>${items.join('')}</ul>`;
      }
      if (/^\d+\.\s+/.test(block)) {
        const items = block.split('\n').map((l) => `<li>${inl(l.replace(/^\d+\.\s+/, ''))}</li>`);
        return `<ol>${items.join('')}</ol>`;
      }
      return `<p>${inl(block)}</p>`;
    })
    .join('\n');
}
