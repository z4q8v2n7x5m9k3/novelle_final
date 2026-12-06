/**
 * Converts the legacy blog body format in data/blogs.json to HTML. It follows the rules of the
 * old renderer in src/app/blog/[slug]/page.tsx: blocks split on blank lines; "## " -> h2,
 * "### " -> h3, "- " lines -> ul, "1. " lines -> ol, otherwise p. One deliberate change:
 * **bold** becomes <strong> (the old renderer showed the asterisks literally; DECISIONS.md #17).
 */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inline(s: string): string {
  return escapeHtml(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

export function legacyMarkdownToHtml(text: string): string {
  return text
    .split('\n\n')
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      if (block.startsWith('## ')) return `<h2>${inline(block.slice(3))}</h2>`;
      if (block.startsWith('### ')) return `<h3>${inline(block.slice(4))}</h3>`;
      if (block.startsWith('- ')) {
        const items = block.split('\n').map((l) => `<li>${inline(l.replace(/^- /, '').replace(/^\d+\.\s+/, ''))}</li>`);
        return `<ul>${items.join('')}</ul>`;
      }
      if (/^\d+\.\s+/.test(block)) {
        const items = block.split('\n').map((l) => `<li>${inline(l.replace(/^\d+\.\s+/, ''))}</li>`);
        return `<ol>${items.join('')}</ol>`;
      }
      return `<p>${inline(block)}</p>`;
    })
    .join('\n');
}
