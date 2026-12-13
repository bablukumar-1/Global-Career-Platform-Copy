import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { environment } from '../../../environments/environment';

export interface HreflangAlternate {
  hreflang: string;
  path: string;
}

export interface SeoMetaConfig {
  title: string;
  description: string;
  canonicalPath: string;
  noIndex?: boolean;
  ogType?: 'website' | 'article';
  ogImage?: string;
  hreflangAlternates?: HreflangAlternate[];
}

@Injectable({
  providedIn: 'root'
})
export class SeoService {
  private readonly titleService = inject(Title);
  private readonly metaService = inject(Meta);
  private readonly document = inject(DOCUMENT);

  private resolveBaseOrigin(): string {
    const configured = (environment.siteUrl || '').replace(/\/+$/, '');
    if (configured) {
      return configured;
    }
    const docOrigin = this.document.location?.origin;
    if (docOrigin && docOrigin !== 'null') {
      return docOrigin.replace(/\/+$/, '');
    }
    return '';
  }

  private isNoIndexPath(path: string): boolean {
    return /^\/(admin|dashboard|employer|freelancer|client|auth|notifications|portal-unavailable|search|privacy|terms|disclaimer)(\/|$)/.test(
      path
    );
  }

  /**
   * Updates page title, description, robots directive, canonical link, Open Graph,
   * Twitter cards, and optional genuine-equivalent hreflang links (OD-52).
   */
  updateMeta(config: SeoMetaConfig): void {
    const cleanPath = config.canonicalPath.startsWith('/')
      ? config.canonicalPath
      : `/${config.canonicalPath}`;
    const effectiveNoIndex = config.noIndex ?? this.isNoIndexPath(cleanPath);

    this.titleService.setTitle(config.title);
    this.metaService.updateTag({ name: 'description', content: config.description });
    this.metaService.updateTag({
      name: 'robots',
      content: effectiveNoIndex ? 'noindex, nofollow' : 'index, follow'
    });

    const origin = this.resolveBaseOrigin();
    const canonicalUrl = `${origin}${cleanPath}`;

    let linkEl = this.document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!linkEl) {
      linkEl = this.document.createElement('link');
      linkEl.setAttribute('rel', 'canonical');
      this.document.head.appendChild(linkEl);
    }
    linkEl.setAttribute('href', canonicalUrl);

    this.metaService.updateTag({ property: 'og:site_name', content: 'Global Career Platform' });
    this.metaService.updateTag({ property: 'og:title', content: config.title });
    this.metaService.updateTag({ property: 'og:description', content: config.description });
    this.metaService.updateTag({ property: 'og:type', content: config.ogType || 'website' });
    this.metaService.updateTag({ property: 'og:url', content: canonicalUrl });
    if (config.ogImage && config.ogImage.startsWith('https://')) {
      this.metaService.updateTag({ property: 'og:image', content: config.ogImage });
    } else {
      this.metaService.removeTag('property="og:image"');
    }

    this.metaService.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.metaService.updateTag({ name: 'twitter:title', content: config.title });
    this.metaService.updateTag({ name: 'twitter:description', content: config.description });

    this.setHreflangLinks(config.hreflangAlternates || [], origin);
  }

  /**
   * Sets `<meta name="robots">` directly (e.g. `noindex, nofollow` for private/utility routes).
   */
  setRobots(noIndex: boolean): void {
    this.metaService.updateTag({
      name: 'robots',
      content: noIndex ? 'noindex, nofollow' : 'index, follow'
    });
  }

  /**
   * Emits `<link rel="alternate" hreflang="...">` ONLY for genuine equivalent localized pages (OD-52).
   * Removes any stale hreflang tags when empty.
   */
  setHreflangLinks(alternates: HreflangAlternate[], baseOrigin = this.resolveBaseOrigin()): void {
    const existing = this.document.querySelectorAll('link[rel="alternate"][hreflang]');
    existing.forEach((el) => el.remove());

    for (const alt of alternates) {
      if (!alt.hreflang || !alt.path) continue;
      const link = this.document.createElement('link');
      link.setAttribute('rel', 'alternate');
      link.setAttribute('hreflang', alt.hreflang);
      const cleanPath = alt.path.startsWith('/') ? alt.path : `/${alt.path}`;
      link.setAttribute('href', `${baseOrigin}${cleanPath}`);
      this.document.head.appendChild(link);
    }
  }

  /**
   * Idempotently inserts or replaces a JSON-LD `<script type="application/ld+json">` block
   * keyed by `id` so SSR hydration never duplicates structured data.
   */
  setJsonLd(id: string, schema: Record<string, unknown> | null): void {
    const selector = `script[type="application/ld+json"][data-seo-id="${id}"]`;
    const existing = this.document.querySelector<HTMLScriptElement>(selector);

    if (!schema) {
      existing?.remove();
      return;
    }

    const script = existing || this.document.createElement('script');
    script.type = 'application/ld+json';
    script.setAttribute('data-seo-id', id);
    script.textContent = JSON.stringify(schema);
    if (!existing) {
      this.document.head.appendChild(script);
    }
  }
}
