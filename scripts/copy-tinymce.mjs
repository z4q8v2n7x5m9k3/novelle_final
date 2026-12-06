// Copies the self-hosted TinyMCE build from node_modules into public/tinymce (B-07), so the
// editor loads from this site's own origin and never from *.tiny.cloud. Runs on postinstall,
// predev and prebuild; public/tinymce is gitignored (DECISIONS #53).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'node_modules', 'tinymce');
const dest = path.join(root, 'public', 'tinymce');

const PLUGINS = ['lists', 'link', 'autolink', 'image', 'media', 'code', 'wordcount', 'autoresize', 'searchreplace', 'fullscreen'];
const ENTRIES = ['tinymce.min.js', 'license.md', 'themes/silver', 'models/dom', 'icons/default', 'skins/ui/oxide', 'skins/content/default', ...PLUGINS.map((p) => `plugins/${p}`)];

if (!fs.existsSync(src)) {
  console.warn('[copy-tinymce] node_modules/tinymce not found; skipping.');
  process.exit(0);
}
fs.rmSync(dest, { recursive: true, force: true });
for (const entry of ENTRIES) {
  const from = path.join(src, entry);
  if (!fs.existsSync(from)) throw new Error(`[copy-tinymce] missing ${entry}`);
  fs.cpSync(from, path.join(dest, entry), { recursive: true });
}
// The editor's content stylesheet is the public article stylesheet (one source of truth).
fs.copyFileSync(path.join(root, 'src', 'styles', 'article-content.css'), path.join(dest, 'article-content.css'));
console.log(`[copy-tinymce] copied TinyMCE to public/tinymce (${ENTRIES.length} entries)`);
