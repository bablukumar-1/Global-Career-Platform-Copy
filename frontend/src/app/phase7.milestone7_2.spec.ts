import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { SeoService } from './core/services/seo.service';

describe('Phase 7.2: SeoService Canonical, Robots, Hreflang & Idempotent JSON-LD', () => {
  let seoService: SeoService;
  let doc: Document;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    seoService = TestBed.inject(SeoService);
    doc = TestBed.inject(DOCUMENT);
  });

  afterEach(() => {
    seoService.setHreflangLinks([]);
    seoService.setJsonLd('test-schema', null);
  });

  it('should set canonical URL, Open Graph tags, and robots directive', () => {
    seoService.updateMeta({
      title: 'UPSC Notification — Global Career Platform',
      description: 'Official verified government job notification.',
      canonicalPath: '/gov/in/jobs/upsc-2026',
      noIndex: false,
      ogType: 'article'
    });

    const canonical = doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    expect(canonical?.getAttribute('href')).toBe('http://localhost:4200/gov/in/jobs/upsc-2026');

    const robots = doc.querySelector<HTMLMetaElement>('meta[name="robots"]');
    expect(robots?.getAttribute('content')).toBe('index, follow');

    seoService.setRobots(true);
    expect(robots?.getAttribute('content')).toBe('noindex, nofollow');
  });

  it('should emit hreflang links only for provided equivalents and clear stale ones (OD-52)', () => {
    seoService.updateMeta({
      title: 'Gov Hub',
      description: 'Multi-country gov hub',
      canonicalPath: '/gov',
      hreflangAlternates: [
        { hreflang: 'en-IN', path: '/gov/in' },
        { hreflang: 'en-US', path: '/gov/us' }
      ]
    });

    expect(doc.querySelectorAll('link[rel="alternate"][hreflang]').length).toBe(2);

    seoService.updateMeta({
      title: 'Single Page',
      description: 'No alternates',
      canonicalPath: '/blog/article-1'
    });

    expect(doc.querySelectorAll('link[rel="alternate"][hreflang]').length).toBe(0);
  });

  it('should idempotently replace JSON-LD script tags without duplication', () => {
    seoService.setJsonLd('test-schema', { '@context': 'https://schema.org', '@type': 'WebSite', name: 'A' });
    seoService.setJsonLd('test-schema', { '@context': 'https://schema.org', '@type': 'WebSite', name: 'B' });

    const scripts = doc.querySelectorAll('script[type="application/ld+json"][data-seo-id="test-schema"]');
    expect(scripts.length).toBe(1);
    expect(scripts[0].textContent).toContain('"name":"B"');
  });

  it('should enforce noindex, nofollow for /search and private/draft paths even when noIndex is omitted', () => {
    for (const path of ['/search', '/admin/analytics', '/dashboard/saved-items', '/privacy', '/terms', '/disclaimer']) {
      seoService.updateMeta({
        title: 'Protected or Utility Page',
        description: 'Noindex test',
        canonicalPath: path
      });
      const robots = doc.querySelector<HTMLMetaElement>('meta[name="robots"]');
      expect(robots?.getAttribute('content')).toBe('noindex, nofollow');
    }
  });
});
