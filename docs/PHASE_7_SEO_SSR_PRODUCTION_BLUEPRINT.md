# Phase 7 — SEO Hardening, Angular SSR, Performance & Production Readiness Blueprint

**Status:** READY FOR IMPLEMENTATION (Decisions `OD-07`, `OD-09`, `OD-10`, `OD-51`, `OD-52`, `OD-53` APPROVED; Awaiting Implementation Authorization)  
**Baseline:** `master` (Phases 1–3 committed; Phases 4, 5, and 6 implemented and preserved uncommitted)  
**Budget Constraint:** ₹0 (Open-source tooling, zero-cost hosting candidates, no paid SEO/CDN/monitoring SaaS)

---

## 1. Objectives & Scope

Phase 7 prepares the Global Career Platform for zero-cost organic search growth, fast Core Web Vitals, hardened production security, and reliable deployment:

1. **Angular 19 SSR & Hydration:** Server-side render public crawlable routes (`/`, `/gov/...`, `/jobs/...`, `/freelance/...`, `/tools/...`, `/blog/...`, `/alerts`), while keeping authenticated/private routes (`/admin/*`, `/dashboard/*`, `/employer/*`, `/freelancer/*`, `/client/*`, `/auth/*`) client-rendered with `noindex, nofollow`.
2. **Technical SEO:** Centralized `SeoService` managing dynamic titles, descriptions, canonicals, `robots` meta, Open Graph / Twitter cards, `hreflang`, and deduplicated JSON-LD (`WebSite`, `JobPosting`, `Article`/`BlogPosting`, `EducationalOccupationalCredential`/`Event`, `BreadcrumbList`), plus dynamic backend XML sitemaps (`/sitemap.xml`, `/sitemaps/*.xml`) and `robots.txt`.
3. **Performance & Core Web Vitals:** `withFetch()` + `TransferState` hydration, image dimensions & `loading="lazy"`, bundle-size audit, HTTP `Cache-Control` / `ETag` headers on public read endpoints, and MongoDB query/index verification.
4. **Security & Production Readiness:** Validated production env config (`TRUST_PROXY`, `PUBLIC_SITE_URL`), Helmet CSP directives, `X-Robots-Tag: noindex` on `/api/v1/*`, `/health/live` & `/health/ready` checks, and `mongodump`/`mongorestore` backup/restore runbook.

---

## 2. Existing Application Audit (SSR & SEO Readiness)

### Already Reusable
- **Modular Monolith & Lazy Loading:** Initial frontend bundle is `468.01 kB` (`120.04 kB` transfer) with 75+ lazy-loaded route chunks.
- **SSR-Safe Auth & Services:** `AuthService` keeps access tokens strictly in memory (never `localStorage`). `ThemeService`, `AnalyticsTrackerService`, and `AdminAnalyticsComponent` already guard browser APIs with `isPlatformBrowser`.
- **Existing `SeoService`:** `frontend/src/app/core/services/seo.service.ts` is already wired across public detail/hub pages (`gov-detail`, `job-detail`, `blog-detail`, `freelancer-public-profile`, `project-public-detail`, `alerts-hub`).
- **Backend Security Baseline:** `helmet`, CORS allowlist, `express-rate-limit`, `sanitizeRequest`, `csrfOrigin`, and `/api/v1/health` (MongoDB connectivity check returning 200/503) are already active.

### SSR Blockers & Technical Gaps Identified
1. **`@angular/ssr` Not Installed:** `frontend/package.json` uses `@angular-devkit/build-angular: ^19.2.27` (`application` builder), which supports Angular 19 SSR, but `@angular/ssr` and server entry files (`main.server.ts`, `app.config.server.ts`, `server.ts`) are not yet added.
2. **Canonical Origin in SSR:** `SeoService.updateMeta()` reads `this.document.location?.origin || ''`, which is empty/unreliable during Node SSR; requires configured `PUBLIC_SITE_URL` fallback.
3. **Direct DOM JSON-LD Injection:** Public detail components manipulate `<script type="application/ld+json">` directly; under SSR + hydration, this must be centralized in `SeoService` with idempotent tag replacement to prevent duplicate JSON-LD blocks.
4. **Missing Technical SEO Endpoints:** No `/sitemap.xml`, `/sitemaps/*.xml`, or `/robots.txt` endpoints exist yet, and `SeoService` does not yet emit `robots`, Open Graph, or `hreflang` tags.
5. **Proxy & CSP Hardening:** `env.js` needs `TRUST_PROXY` and `PUBLIC_SITE_URL`; `helmet()` needs explicit CSP rules compatible with Angular inline styles/scripts and `https:` media.

---

## 3. Proposed Architecture & Dependencies

```
Crawler / User Browser
   ├──► /robots.txt, /sitemap.xml, /sitemaps/*.xml  ──► Express SEO Router (in-memory cached, OD-13 portal-aware)
   ├──► Public SSR Routes (/, /gov/*, /jobs/*, /freelance/*, /tools/*, /blog/*)
   │       └──► Angular 19 SSR Node Server (@angular/ssr + TransferState + withFetch)
   ├──► Private Client Routes (/admin/*, /dashboard/*, /employer/*, /auth/*)
   │       └──► RenderMode.Client + <meta name="robots" content="noindex, nofollow">
   └──► /api/v1/*  ──► Express API (Helmet CSP, X-Robots-Tag: noindex, Rate Limit, MongoDB)
```

### Dependencies & Implementation Order
1. **Milestone 7.1** (Backend Sitemaps, `robots.txt` & SEO Policy) has no frontend SSR dependency and runs first.
2. **Milestone 7.2** (Angular 19 SSR Setup, `SeoService` Hardening & JSON-LD/Open Graph/`hreflang`) depends on `OD-07`, `OD-51`, and `OD-52`.
3. **Milestone 7.3** (Core Web Vitals, Caching & Bundle/Query Optimization) depends on 7.1 and 7.2.
4. **Milestone 7.4** (Security Hardening, Health/Readiness, Backup Runbook & Hosting Prep) depends on `OD-09`, `OD-10`, `OD-53`, and completion of 7.1–7.3.

---

## 4. Milestones & Numbered Tasks (4 Milestones / 20 Tasks)

### Milestone 7.1 — Dynamic XML Sitemaps, `robots.txt` & Crawl Governance (5 Tasks, Complexity: Medium)
- **`T7.1-01`**: Add `PUBLIC_SITE_URL` and `TRUST_PROXY` validation to `backend/src/config/env.js` and configure Express `trust proxy`.
- **`T7.1-02`**: Implement `GET /robots.txt` (allowing public portals, disallowing `/admin/`, `/dashboard/`, `/employer/`, `/freelancer/`, `/client/`, `/auth/`, `/api/`, and parameterized `/search?`).
- **`T7.1-03`**: Implement `backend/src/modules/seo/` (`seo.service.js`, `seo.controller.js`, `seo.routes.js`) serving `/sitemap.xml` (index) and paginated `/sitemaps/static.xml`, `/sitemaps/gov-:country.xml`, `/sitemaps/jobs.xml`, `/sitemaps/freelance.xml`, `/sitemaps/blog.xml` (respecting `OD-13` disabled portals, `isDeleted: false`, and `OD-07` expiry rules, with in-memory TTL cache).
- **`T7.1-04`**: Add `X-Robots-Tag: noindex, nofollow` middleware on `/api/v1/*` responses.
- **`T7.1-05`**: Add backend tests (`phase7.milestone7_1.test.js`) verifying `robots.txt`, sitemap XML validity, exclusion of disabled portals/drafts/soft-deleted records, and `X-Robots-Tag`.

### Milestone 7.2 — Angular 19 SSR, Hydration & Centralized Technical SEO (6 Tasks, Complexity: High)
- **`T7.2-01`**: Add `@angular/ssr` and run Angular 19 SSR using the **Node server architecture with hydration** (`main.server.ts`, `app.config.server.ts`, `server.ts`, `provideClientHydration(withEventReplay())`, `provideHttpClient(withFetch())`) per `OD-51`.
- **`T7.2-02`**: Upgrade `SeoService` to support a **single primary canonical domain (`PUBLIC_SITE_URL`)**, `<meta name="robots">` (`index, follow` vs `noindex, nofollow`), Open Graph & Twitter tags, `hreflang` links **only for genuine equivalent localized pages (no artificial country/language duplicates)** per `OD-52`, and idempotent JSON-LD management.
- **`T7.2-03`**: Migrate all public detail/hub components (`gov-detail`, `job-detail`, `blog-detail`, `freelancer-public-profile`, `project-public-detail`, `alerts-hub`, `home`) to unified `SeoService` structured data (`JobPosting`, `Article`, `EducationalOccupationalCredential`, `BreadcrumbList`, `WebSite`/`SearchAction`).
- **`T7.2-04`**: Enforce `noindex, nofollow` on `/search`, `/auth/*`, `/dashboard/*`, `/employer/*`, `/freelancer/*`, `/client/*`, `/admin/*`, and `/portal-unavailable`.
- **`T7.2-05`**: Audit and fix any remaining unguarded browser API calls across components/services during SSR rendering.
- **`T7.2-06`**: Add SSR smoke tests and frontend `SeoService` unit tests (`phase7.milestone7_2.spec.ts`).

### Milestone 7.3 — Performance, Caching & Core Web Vitals (4 Tasks, Complexity: Medium)
- **`T7.3-01`**: Add `Cache-Control` / `ETag` headers on safe public read-only endpoints (sitemaps, portal statuses, taxonomy, locations, published listings) without caching user-specific/authenticated responses.
- **`T7.3-02`**: Audit public templates for explicit image `width`/`height`, `loading="lazy"` below the fold, and CLS-safe skeleton dimensions.
- **`T7.3-03`**: Run Angular production bundle analyzer check (`source-map` / stats review) and verify initial bundle stays under `500 kB`.
- **`T7.3-04`**: Verify MongoDB `explain('executionStats')` plans for sitemap, listing detail, and search queries.

### Milestone 7.4 — Security Hardening, Legal Pages, Backup Runbook & Hosting Prep (5 Tasks, Complexity: Medium)
- **`T7.4-01`**: Configure `helmet()` Content-Security-Policy (`CSP`) directives compatible with Angular SSR, Tailwind, and `https:` media.
- **`T7.4-02`**: Enhance `/api/v1/health` with `/api/v1/health/live` and `/api/v1/health/ready` (checking MongoDB primary/connectivity) for container/PaaS probes.
- **`T7.4-03`**: Create **draft** `/privacy`, `/terms`, and `/disclaimer` legal pages (with DNT/analytics disclosure) per `OD-10`, clearly marked as requiring legal review before publication and never presented as legally reviewed or approved.
- **`T7.4-04`**: Create zero-cost MongoDB backup & restore scripts/runbook (**automated `mongodump`, encrypted backups, documented retention policy, and tested restore procedure** on an isolated test target, never against dev DB during planning) per `OD-53`.
- **`T7.4-05`**: Complete Phase 7 end-to-end SSR, SEO, security, and regression audit and sync all `docs/*.md`.

---

## 5. Free / ₹0 Hosting & Infrastructure Analysis

| Layer | Candidate (₹0) | Key Free-Tier Limitations & Notes |
| :--- | :--- | :--- |
| **Backend API + Angular SSR** | **Render Free Web Service** | Sleeps after 15 min inactivity (30–50s cold start), 750 free hours/month, 100 GB bandwidth/month, ephemeral disk. |
| **Frontend SSR (Alternative)** | **Vercel Hobby** | Non-commercial hobby use only; 100 GB bandwidth; 10s serverless execution timeout; separate backend API still required. |
| **Self-Hosted VM (Alternative)** | **Oracle Cloud Always Free VM** | Zero sleep limits, full Node + Express + Angular SSR + Caddy/Nginx TLS, requires card verification at signup (still ₹0) and manual OS patching. |
| **Database** | **MongoDB Atlas M0** | 512 MB storage cap (requires Phase 6 90d/730d TTLs), shared RAM, replica-set transactions supported, no automated cloud backups on M0 (needs `OD-53` `mongodump`). |

---

## 6. Testing & Acceptance Criteria

- **SSR Verification:** `curl` / HTTP GET on `/`, `/gov`, `/jobs`, `/freelance`, `/tools`, `/blog` returns complete rendered HTML with `<title>`, `<meta name="description">`, `<link rel="canonical">`, and `<script type="application/ld+json">` without Node runtime errors.
- **Crawl Governance:** `/robots.txt` and `/sitemap.xml` return HTTP 200 valid output; disabled portals (`OD-13`) and drafts/soft-deleted items are excluded; `/admin/*` and `/search` emit `noindex, nofollow`.
- **Security & Regression:** All Phase 1–6 backend and frontend tests pass, CSP headers do not block Angular hydration, and `/api/v1/health/ready` accurately reflects MongoDB state.

---

## 7. Approved Decisions (`OD-07`, `OD-09`, `OD-10`, `OD-51`–`OD-53`)

| ID | Status | Approved Scope |
| :--- | :--- | :--- |
| **OD-07** | **APPROVED (Hybrid)** | Permanently removed listings return **HTTP `410 Gone`**; temporarily closed/expired listings return **HTTP `200` with `noindex`**; preserve lifecycle distinctions and never expose deleted or hidden content. |
| **OD-09** | **APPROVED (Deferred)** | Final hosting and MongoDB deployment provider selection remains **deferred**; maintain **₹0 budget and portable architecture** with **no provider registration, activation, or deployment**. |
| **OD-10** | **APPROVED (Drafts)** | Create **draft** legal pages for Privacy, Terms, and Disclaimer; **require appropriate review before publication** and do not present drafts as legally reviewed or approved. |
| **OD-51** | **APPROVED** | Angular 19 SSR using the **Node server architecture (`@angular/ssr`) with hydration**. |
| **OD-52** | **APPROVED** | Use **one primary canonical domain**; implement `hreflang` **only for genuine equivalent localized pages**; do not create artificial country/language duplicates. |
| **OD-53** | **APPROVED** | Zero-cost MongoDB backup strategy: **automated `mongodump`, encrypted backups, documented retention policy, tested restore procedure, no paid backup service**. |
