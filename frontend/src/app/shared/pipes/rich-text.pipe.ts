import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'a'
]);

/**
 * Safely renders stored HTML or plain-text job descriptions without exposing raw tags or XSS.
 * - Unescapes double-escaped structural tags (e.g., `&lt;ul&gt;&lt;li&gt;`) when present.
 * - Strips `<script>`, `<iframe>`, event handlers (`on*`), and `javascript:` URLs.
 * - Preserves line breaks for plain-text records.
 */
@Pipe({
  name: 'richText',
  standalone: true
})
export class RichTextPipe implements PipeTransform {
  private readonly sanitizer = inject(DomSanitizer);

  transform(value: string | null | undefined): SafeHtml {
    if (!value || !value.trim()) {
      return '';
    }

    let html = value.trim();

    // Unescape double-escaped HTML tags if legacy content was HTML-encoded
    if (/&lt;\/?(?:p|ul|ol|li|h[1-6]|strong|em|b|i|br)\b/i.test(html)) {
      html = html
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");
    }

    // Remove script/style/iframe/object/embed tags and their contents
    html = html.replace(/<\s*(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '');
    html = html.replace(/<\s*(script|style|iframe|object|embed)\b[^>]*\/?>/gi, '');

    // Strip disallowed tags while keeping inner text, and strip dangerous attributes on allowed tags
    html = html.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (full, rawTag: string, rawAttrs: string) => {
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) {
        return '';
      }
      const isClosing = full.startsWith('</');
      if (isClosing) {
        return `</${tag}>`;
      }
      if (tag === 'a') {
        const hrefMatch = rawAttrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
        const href = (hrefMatch?.[1] || hrefMatch?.[2] || hrefMatch?.[3] || '').trim();
        if (/^https?:\/\//i.test(href)) {
          const safeHref = href.replace(/"/g, '&quot;');
          return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">`;
        }
        return '<a>';
      }
      return tag === 'br' ? '<br>' : `<${tag}>`;
    });

    // If plain text (no block/break HTML tags), convert newlines into <br>
    if (!/<(?:p|ul|ol|li|h[1-4]|br|blockquote)\b/i.test(html)) {
      html = html.replace(/\r?\n/g, '<br>');
    }

    return this.sanitizer.bypassSecurityTrustHtml(html);
  }
}
