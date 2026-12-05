# SEO Strategy — Global Career Platform

SEO is built into the platform architecture from Day 1 to drive zero-cost organic growth across all five portals and multiple countries.

## 1. Crawlability & Rendering (Angular SSR)

- **Server-Side Rendering (SSR):** Angular SSR renders full HTML for public routes (`/`, `/gov/...`, `/jobs/...`, `/freelance/...`, `/tools/...`, `/blog/...`) so search engine crawlers receive complete content, meta tags, and structured data on initial HTTP response.
- **No-Index for Private/Utility Routes:** `/dashboard/*`, `/employer/*`, `/admin/*`, `/auth/*`, and parameterized `/search?q=...` pages emit `<meta name="robots" content="noindex, nofollow">` to protect crawl budget.

## 2. Semantic URLs & Canonicalization

- Human-readable, lowercase, hyphenated slugs:
  - `/gov/in/jobs/upsc-civil-services-2026`
  - `/jobs/detail/senior-node-engineer-remote`
  - `/blog/how-to-prepare-for-government-exams`
- Every indexable page emits `<link rel="canonical" href="https://.../exact-canonical-url">` to prevent duplicate content penalties from query parameters (`?utm_source=...`, `?page=1`).

## 3. Structured Data (JSON-LD)

| Content Type | Schema.org Type | Key Properties |
| :--- | :--- | :--- |
| Private Jobs & Gov Jobs | `JobPosting` | `title`, `description`, `datePosted`, `validThrough`, `hiringOrganization`, `jobLocation` / `jobLocationType: TELECOMMUTE` |
| Scholarships & Admissions | `EducationalOccupationalCredential` / `Event` | `name`, `provider`, `applicationDeadline`, `url` |
| Blog Articles | `Article` / `BlogPosting` | `headline`, `datePublished`, `dateModified`, `author` |
| Navigation Hierarchy | `BreadcrumbList` | Portal → Country → Category → Listing |
| Search Box | `WebSite` + `SearchAction` | Enables sitelinks search box |

## 4. International & Multi-Country Targeting

- Country-scoped URLs (`/gov/in/...`, `/gov/us/...`, `/gov/ae/...`, `/gov/ru/...`, `/gov/gb/...`) clearly separate regional government content.
- `hreflang` tags link equivalent country-portal hubs (e.g., `en-IN`, `en-US`, `en-AE`, `en-GB`, `x-default`).

## 5. Dynamic XML Sitemaps & `robots.txt`

- Dynamically generated, paginated XML sitemaps served by Express (or cached):
  - `/sitemap.xml` (Sitemap Index)
  - `/sitemaps/gov-:country.xml`
  - `/sitemaps/jobs.xml`
  - `/sitemaps/freelance.xml`
  - `/sitemaps/blog.xml`
  - `/sitemaps/static.xml`
- Expired or soft-deleted listings are automatically excluded from sitemaps and return `410 Gone` or `404 Not Found` (or clear "Expired" status banner if intentionally kept for archival SEO—see [OPEN_DECISIONS.md](OPEN_DECISIONS.md)).

## 6. Core Web Vitals & Mobile-First UX

- Tailwind CSS mobile-first responsive layouts.
- Explicit `width` and `height` on images (`loading="lazy"` below the fold) to prevent Cumulative Layout Shift (CLS).
- Lightweight top Job Alert ticker using CSS/GPU-friendly transforms so it never triggers layout thrashing.
