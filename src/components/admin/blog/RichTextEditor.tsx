'use client';

import { Editor } from '@tinymce/tinymce-react';
import { useEffect, useRef, useState } from 'react';
import type { Editor as TinyEditor } from 'tinymce';
import { MediaPicker } from '@/components/admin/media';
import { uploadImage } from '@/lib/media/client-upload';
import { EMBED_REJECTED_MESSAGE, parseVideoUrl, videoEmbedHtml } from '@/lib/blog/embed';

/**
 * Self-hosted TinyMCE (B-07..B-10). Loaded from /tinymce on this origin with license_key 'gpl';
 * no Tiny Cloud requests. The element allowlist mirrors src/lib/sanitize.ts so pasted content is
 * cleaned while editing; the server sanitises again on save and on render.
 */

const TOOLBAR =
  'undo redo | blocks | bold italic underline | bullist numlist | blockquote | link | image media | alignleft aligncenter alignright | removeformat | code fullscreen';

const LIGHT_TOOLBAR = 'bold italic underline | bullist numlist | link | removeformat';

const VALID_ELEMENTS = [
  'p',
  'br',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'strong/b',
  'em/i',
  'u',
  'ul',
  'ol',
  'li',
  'blockquote',
  'a[href|target|rel]',
  'img[src|alt|class|width|height]',
  'div[class]',
  'iframe[src|title|allow|allowfullscreen|loading|referrerpolicy|width|height]',
].join(',');

/** Variables and fonts the public site defines in globals.css, for the editor iframe. */
const CONTENT_STYLE = `
@font-face { font-family: "Hedvig Letters Serif"; src: url("https://fonts.gstatic.com/s/hedviglettersserif/v4/OD5puN2I2mekHmyoU1Kj2AXOd5_7v7gIDlX8quj7viQ_N1HixEAZerfcvSGpZg.woff2"); font-weight: 400; font-display: swap; }
@font-face { font-family: "General Sans"; src: url("https://framerusercontent.com/third-party-assets/fontshare/wf/3RZHWSNONLLWJK3RLPEKUZOMM56GO4LJ/BPDRY7AHVI3MCDXXVXTQQ76H3UXA63S3/SB2OEB6IKZPRR6JT4GFJ2TFT6HBB6AZN.woff2"); font-weight: 500; font-display: swap; }
@font-face { font-family: "General Sans"; src: url("https://framerusercontent.com/third-party-assets/fontshare/wf/K46YRH762FH3QJ25IQM3VAXAKCHEXXW4/ISLWQPUZHZF33LRIOTBMFOJL57GBGQ4B/3ZLMEXZEQPLTEPMHTQDAUXP5ZZXCZAEN.woff2"); font-weight: 600; font-display: swap; }
:root { --deep-gold: #986a3e; --charcoal: #633b2c; --text-secondary: #7a685d; --font-heading: "Hedvig Letters Serif", Georgia, serif; --font-body: "General Sans", "Inter", sans-serif; }
body.article-body { margin: 24px 28px; max-width: 800px; background: #fff; }
.article-body img[data-mce-selected] { outline: 3px solid #d3a13f; }
`;

type PickerCallback = (value: string, meta?: Record<string, string>) => void;

export function RichTextEditor({
  id,
  value,
  onChange,
  onReady,
  onSaveShortcut,
  invalid,
  describedBy,
  variant = 'full',
  label,
}: {
  id: string;
  value: string;
  onChange: (html: string) => void;
  /** Called once with the editor's normalised HTML, so callers can compare without false "dirty". */
  onReady?: (normalizedHtml: string) => void;
  onSaveShortcut?: () => void;
  invalid?: boolean;
  describedBy?: string;
  /** 'light': short text (curriculum items, FAQ answers): basic formatting and links, no media. */
  variant?: 'full' | 'light';
  /** Accessible name for the editing area when there is no visible label tied to it. */
  label?: string;
}) {
  const light = variant === 'light';
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerCallback = useRef<PickerCallback | null>(null);
  const saveRef = useRef(onSaveShortcut);
  useEffect(() => {
    saveRef.current = onSaveShortcut;
  }, [onSaveShortcut]);

  return (
    <div className={`adm-editor${invalid ? ' adm-editor--invalid' : ''}`} data-testid="rich-text-editor">
      <Editor
        id={id}
        tinymceScriptSrc="/tinymce/tinymce.min.js"
        licenseKey="gpl"
        value={value}
        onEditorChange={(html) => onChange(html)}
        onInit={(_evt, editor) => {
          const area = editor.getContainer().querySelector('iframe');
          if (area && describedBy) area.setAttribute('aria-describedby', describedBy);
          if (area && label) area.setAttribute('title', label);
          onReady?.(editor.getContent());
        }}
        init={{
          promotion: false,
          branding: false,
          menubar: false,
          plugins: light ? 'lists link autolink autoresize' : 'lists link autolink image media code wordcount autoresize searchreplace fullscreen',
          toolbar: light ? LIGHT_TOOLBAR : TOOLBAR,
          toolbar_mode: 'wrap',
          block_formats: 'Paragraph=p; Heading 1=h1; Heading 2=h2; Heading 3=h3; Heading 4=h4',
          skin_url: '/tinymce/skins/ui/oxide',
          content_css: '/tinymce/article-content.css',
          content_style: CONTENT_STYLE,
          body_class: 'article-body',
          min_height: light ? 140 : 520,
          autoresize_bottom_margin: 40,
          statusbar: !light,
          elementpath: false,
          convert_urls: false,
          relative_urls: false,
          entity_encoding: 'raw',
          valid_elements: VALID_ELEMENTS,
          valid_styles: {},
          valid_classes: { img: 'align-left align-center align-right', div: 'video-embed' },
          paste_data_images: true,
          paste_block_drop: false,
          // Links (B-08)
          link_default_target: '',
          link_assume_external_targets: 'https',
          link_target_list: [
            { title: 'Same tab', value: '' },
            { title: 'New tab', value: '_blank' },
          ],
          link_rel_list: [
            { title: 'None', value: '' },
            { title: 'nofollow', value: 'nofollow' },
            { title: 'sponsored', value: 'sponsored' },
            { title: 'nofollow sponsored', value: 'nofollow sponsored' },
          ],
          link_title: false,
          allow_unsafe_link_target: false, // _blank links get rel="noopener"; the server adds noreferrer too
          // Images (B-10): uploads go through /api/admin/media; alt is the "Alternative description".
          image_description: true,
          image_title: false,
          image_dimensions: false,
          image_caption: false,
          image_advtab: false,
          a11y_advanced_options: false,
          automatic_uploads: true,
          images_file_types: 'jpg,jpeg,png,webp',
          images_reuse_filename: true,
          images_upload_handler: async (blobInfo, progress) => {
            const blob = blobInfo.blob();
            const file = new File([blob], blobInfo.filename() || 'image', { type: blob.type });
            const media = await uploadImage(file, { onProgress: (p) => progress(Math.round(p * 100)) });
            return media.url;
          },
          file_picker_types: 'image',
          file_picker_callback: (callback) => {
            pickerCallback.current = callback as PickerCallback;
            setPickerOpen(true);
          },
          formats: {
            alignleft: { selector: 'img', classes: 'align-left' },
            aligncenter: { selector: 'img', classes: 'align-center' },
            alignright: { selector: 'img', classes: 'align-right' },
          },
          // Video (B-09): YouTube/Vimeo only, youtube-nocookie, responsive 16:9 wrapper.
          media_alt_source: false,
          media_poster: false,
          media_dimensions: false,
          media_live_embeds: true,
          media_url_resolver: (data: { url: string }) => {
            const embed = parseVideoUrl(data.url);
            return embed ? Promise.resolve({ html: videoEmbedHtml(embed) }) : Promise.reject({ msg: EMBED_REJECTED_MESSAGE });
          },
          setup: (editor: TinyEditor) => {
            editor.addShortcut('meta+s', 'Save', () => saveRef.current?.());
          },
        }}
      />
      <MediaPicker
        open={pickerOpen}
        title="Insert image"
        onClose={() => {
          setPickerOpen(false);
          pickerCallback.current = null;
        }}
        onSelect={(img) => {
          pickerCallback.current?.(img.url, { alt: img.alt });
          pickerCallback.current = null;
        }}
      />
    </div>
  );
}
