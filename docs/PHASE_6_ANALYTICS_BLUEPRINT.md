# Phase 6 — Analytics & Platform Insights Blueprint

**Status:** READY FOR IMPLEMENTATION (Decisions `OD-21`, `OD-47`–`OD-50` APPROVED; Awaiting Implementation Authorization)  
**Baseline:** `master` (Phases 1–3 committed; Phases 4.5–4.8 and 5.1–5.4 implemented and preserved uncommitted)  
**Budget Constraint:** ₹0 (No paid analytics SaaS, no paid GeoIP APIs, no paid chart libraries, no new paid dependencies)  
**Module Conventions:** Node.js ESM `.js` + JSDoc + Zod (`backend/src/modules/analytics/`), MongoDB + Mongoose, Angular 19 + Tailwind CSS 3 (separate `.ts`, `.html`, `.css` files, SSR-safe `isPlatformBrowser` guards)

---

## 1. Existing Foundation & Integration Points

Phase 6 builds directly on existing Phase 1–5 primitives without duplicating data or bypassing governance:

1. **Existing RBAC (`backend/src/modules/rbac/rbac.constants.js` & `rbac.middleware.js`):**
   - `analytics:read` is already registered in `ADMIN_PERMISSIONS`.
   - `delegatedScope` (`portals[]`, `countries[]`) is already enforced via `isAuthorized` / `authorizePermission`.
   - `OD-12` keeps `/api/v1/owner/overview` `OWNER`-only by default; Phase 6 `/api/v1/analytics/*` enables `OWNER` (full access) and optionally `ADMIN` with `analytics:read` strictly restricted by `delegatedScope` (pending `OD-48`).
2. **Existing Country Attribution (`OD-11`):**
   - `User.countryCode` tracks registered-user countries (`IN`, `US`, `AE`, `GB`, `RU`, `Other`, `UNSPECIFIED`).
   - Phase 6 **strictly separates** registered-user counts from website visitor metrics (`AnalyticsEvent` / `DailyAnalytics`). They are never merged or double-counted.
3. **Existing Portal Gating (`OD-13`):**
   - `requirePortalEnabled` / `portalEnabledGuard` govern public portal routes.
   - Public event ingestion ignores/rejects events for disabled portals, whereas historical analytics in `/admin/analytics` remain accessible to `OWNER` (and permitted `ADMIN`s) so historical data is preserved.
4. **Existing Domain Metrics Already Available:**
   - `GovernmentPost` (`postType` x8, `countryCode`, `verificationStatus`, `publishedAt`, `expiresAt`)
   - `Job` (`applyClickCount`, `publicationStatus`, `verificationStatus`, `countryCode`, `employerId`) & `JobApplication` (`applyMode: INTERNAL | EXTERNAL`, `status`)
   - `FreelancerProfile`, `FreelanceProject`, `FreelanceProposal`, `FreelanceReview`
   - `Resume` (Career Tools), `BlogPost` (`viewCount`, `status`, `categoryId`, `countryCode`), `SavedItem` (`JOB`, `GOV_POST`, `FREELANCE_PROJECT`, `BLOG_POST`), `Alert` (`clickCount`, `portalCode`, `countryCode`)

---

## 2. Architecture & Data Model

### 2.1 Core Measurement Rule
> **A page view MUST NEVER be counted as a unique visitor.**

- **`PAGE_VIEW`:** Every client route view (excluding internal `/admin/*` ops or tagged separately).
- **`LISTING_VIEW`:** Detail page view for a `GOV_POST`, `JOB`, `FREELANCE_PROJECT`, `FREELANCER_PROFILE`, or `BLOG_POST`.
- **`SESSION`:** Continuous visit window (30-minute sliding inactivity timeout) identified by `sessionId`.
- **`UNIQUE_VISITOR`:** Distinct anonymized first-party `visitorId` within `(dateKey, portalCode, countryCode)` computed via `$addToSet` + `$size` during rollup.
- **`NEW` vs `RETURNING`:** Determined by `isNewVisitor` flag on the session's first event.
- **`CONVERSIONS`:** `APPLY_CLICK`, `ALERT_CLICK`, `SAVE_ITEM`, `TOOL_USE`, `RESUME_EXPORT`, and `SEARCH` (with `searchResultsCount` to surface zero-result keyword gaps).

### 2.2 New Collections (`backend/src/models/`)

#### A. `AnalyticsEvent` (`analytics_events`) — 90-Day TTL
| Field | Type | Notes |
| :--- | :--- | :--- |
| `eventType` | String (enum) | `PAGE_VIEW`, `LISTING_VIEW`, `APPLY_CLICK`, `ALERT_CLICK`, `SEARCH`, `TOOL_USE`, `RESUME_EXPORT`, `SAVE_ITEM` |
| `portalCode` | String (enum) | `GOV`, `PRIVATE`, `FREELANCE`, `TOOLS`, `BLOG`, `GLOBAL` |
| `countryCode` | String | ISO-2 uppercase (`IN`, `US`, `AE`, `GB`, `RU`, etc.) or `UNKNOWN` |
| `visitorId` | String | Anonymized first-party UUID (never IP, email, or userId) |
| `sessionId` | String | 30-min sliding session UUID |
| `isNewVisitor` | Boolean | Whether `visitorId` was newly created in this session |
| `isAuthenticated` | Boolean | Whether user held an active session (no `userId` PII stored) |
| `routePath` | String | Sanitized path without query tokens/PII (max 200 chars) |
| `targetType` | String | Optional: `GOV_POST`, `JOB`, `FREELANCE_PROJECT`, `FREELANCER_PROFILE`, `BLOG_POST`, `TOOL`, `ALERT` |
| `targetId` | ObjectId | Optional canonical listing reference |
| `searchKeyword` | String | Normalized lowercase trimmed keyword (max 100 chars, PII-scrubbed) |
| `searchResultsCount` | Number | Optional result count for `SEARCH` events |
| `toolSlug` | String | Optional: `ats-checker`, `age-eligibility-calculator`, `salary-calculator`, `resume-builder` |
| `trafficSource` | String | `direct`, `organic_search`, `social`, `referral`, `internal` |
| `referrerDomain` | String | Domain only (e.g., `google.com`), never full URL with query params |
| `utmSource` | String | Optional sanitized `utm_source` (max 50 chars) |
| `dateKey` | String | UTC date string `YYYY-MM-DD` |
| `occurredAt` | Date | Event timestamp (UTC) |
| `expiresAt` | Date | `occurredAt + 90 days` (MongoDB TTL index `{ expiresAt: 1 }, { expireAfterSeconds: 0 }`) |

**Indexes on `analytics_events`:**
1. `{ expiresAt: 1 }` (`expireAfterSeconds: 0` — automatic 90-day TTL purge)
2. `{ dateKey: 1, portalCode: 1, countryCode: 1, eventType: 1 }` (rollup & today-delta queries)
3. `{ dateKey: 1, eventType: 1, searchKeyword: 1 }` (popular & zero-result search aggregation)

#### B. `DailyAnalytics` (`daily_analytics`) — Pre-Aggregated Rollups
| Field | Type | Notes |
| :--- | :--- | :--- |
| `dateKey` | String | `YYYY-MM-DD` (UTC) |
| `date` | Date | UTC midnight `Date` for range queries |
| `portalCode` | String | `GOV`, `PRIVATE`, `FREELANCE`, `TOOLS`, `BLOG`, `GLOBAL` |
| `countryCode` | String | ISO-2 or `UNKNOWN` |
| `pageViews` | Number | Total `PAGE_VIEW` count |
| `listingViews` | Number | Total `LISTING_VIEW` count |
| `uniqueVisitorsCount` | Number | Exact `$size` of distinct `visitorId` set |
| `sessionsCount` | Number | Exact `$size` of distinct `sessionId` set |
| `newVisitorsCount` | Number | Distinct `visitorId` with `isNewVisitor: true` |
| `returningVisitorsCount` | Number | Distinct `visitorId` with `isNewVisitor: false` |
| `authenticatedSessionsCount` | Number | Distinct `sessionId` with `isAuthenticated: true` |
| `applyClicksCount` | Number | Total `APPLY_CLICK` events |
| `alertClicksCount` | Number | Total `ALERT_CLICK` events |
| `saveItemCount` | Number | Total `SAVE_ITEM` events |
| `searchCount` | Number | Total `SEARCH` events |
| `toolUseCount` | Number | Total `TOOL_USE` + `RESUME_EXPORT` events |
| `topSearches` | Array | Top 20 `[{ keyword, count, zeroResultCount }]` |
| `trafficSources` | Object | `{ direct, organic_search, social, referral, internal }` |
| `topTools` | Array | `[{ toolSlug, count }]` |
| `rolledUpAt` | Date | Last rollup timestamp |

**Indexes on `daily_analytics`:**
1. `{ dateKey: 1, portalCode: 1, countryCode: 1 }` (`unique: true` — guarantees idempotent upserts)
2. `{ date: -1, portalCode: 1, countryCode: 1 }` (date-range reporting queries)
3. Optional 730-day TTL or retention policy per `OD-49`.

### 2.3 Privacy, Bot Filtering & Timezone Rules
- **Zero PII Stored:** Never store raw IP addresses, raw `User-Agent` strings, emails, phone numbers, JWTs, or user names in `analytics_events` or `daily_analytics`.
- **Trusted Proxy Country Resolution (`OD-21`):** Read country headers (`CF-IPCountry` / `X-Country-Code`) **only** from a configured trusted reverse proxy (`trust proxy`); otherwise fall back to active site country or `UNKNOWN`. **Never trust direct client-supplied country headers.**
- **Strict `DNT: 1` Compliance (`OD-47`):** When browser Do-Not-Track (`DNT: 1` / `navigator.doNotTrack === '1'`) is enabled, generate/persist **no** `visitorId` or `sessionId` and send **no** tracking events.
- **Bot Filtering:** Drop requests matching known crawler signatures (`Googlebot`, `Bingbot`, `Slurp`, `DuckDuckBot`, `Baiduspider`, `YandexBot`, `SemrushBot`, `AhrefsBot`, `HeadlessChrome` bot UA patterns, empty UA) before DB write.
- **Keyword Scrubbing:** Strip email-like (`@`) and phone-like (`\d{7,}`) tokens from `searchKeyword` before persistence.
- **Retention (`OD-49`):** `analytics_events` expires automatically after **90 days** (`expiresAt` TTL index); `daily_analytics` expires after **730 days** (`expiresAt` TTL index).
- **Atomic Multi-Process Rollup Locking (`OD-50`):** Use a MongoDB atomic lease/lock (e.g., `Setting` / `AnalyticsRollupLock` `findOneAndUpdate` with TTL lease) plus idempotent `bulkWrite` upserts on `{ dateKey, portalCode, countryCode }` so concurrent Node processes never duplicate rollups.
- **Timezone & Date Handling:** Store and roll up in UTC (`YYYY-MM-DD`). APIs accept `preset=today|7d|30d|90d|custom` (`from`, `to` ISO dates, max 365-day span) and compute an equal-length `previousPeriod` comparison window automatically.

---

## 3. API Endpoints (`/api/v1/analytics`)

| Method | Path | Purpose | Auth / RBAC |
| :--- | :--- | :--- | :--- |
| `POST` | `/analytics/events` | Ingest single or batch (max 10) privacy-safe events | Public (bot-filtered, rate-limited, `OD-13` portal-checked) |
| `GET` | `/analytics/summary` | Platform-wide KPIs, prior-period comparison, traffic sources, new vs returning | `OWNER` or scoped `ADMIN` (`analytics:read` per `OD-48`) |
| `GET` | `/analytics/trends` | Daily time-series (page views, sessions, unique visitors, registrations) | `OWNER` or scoped `ADMIN` (`analytics:read`) |
| `GET` | `/analytics/portals/gov` | Gov 8 post types, verification/expiry funnel, views/saves/apply clicks | `OWNER` or `GOV`-scoped `ADMIN` (`analytics:read`) |
| `GET` | `/analytics/portals/private-jobs` | Employer posting activity, views, saves, internal `SUBMITTED` vs external clicks | `OWNER` or `PRIVATE`-scoped `ADMIN` (`analytics:read`) |
| `GET` | `/analytics/portals/freelance` | Projects, proposals, acceptance/completion/dispute rates, reviews | `OWNER` or `FREELANCE`-scoped `ADMIN` (`analytics:read`) |
| `GET` | `/analytics/portals/tools-blog` | Resume counts, tool usage (`TOOL_USE`), Blog `viewCount`, top articles, saves | `OWNER` or `TOOLS`/`BLOG`-scoped `ADMIN` (`analytics:read`) |
| `GET` | `/analytics/countries` | Side-by-side **Visitor Countries** vs **Registered User Countries** | `OWNER` or country-scoped `ADMIN` (`analytics:read`) |
| `GET` | `/analytics/searches` | Top search keywords & zero-result search gaps by portal/country | `OWNER` or scoped `ADMIN` (`analytics:read`) |
| `GET` | `/analytics/export` | Export aggregated CSV (formula-injection safe) or JSON report | `OWNER` only (audited in `AuditLog`, per `OD-49`) |

---

## 4. Milestones & Numbered Tasks (4 Milestones / 22 Tasks)

### Milestone 6.1 — Privacy-Conscious Event Ingestion, Bot Filtering & Daily Rollup (6 Tasks)
- **`T6.1-01`**: Create `AnalyticsEvent` (`analytics_events` with 90-day TTL) and `DailyAnalytics` (`daily_analytics` with unique compound index) Mongoose models.
- **`T6.1-02`**: Implement privacy & bot-filter utility (crawler detection, `OD-21` raw-IP-free country resolution, keyword PII scrubbing, route sanitization, traffic-source classification).
- **`T6.1-03`**: Implement `POST /api/v1/analytics/events` with Zod validation (single/batch max 10), rate limiting, bot drop, and `OD-13` portal gating.
- **`T6.1-04`**: Implement idempotent `analyticsRollup.service.js` (`$group` + `$addToSet` on `visitorId`/`sessionId`, `$size`, `bulkWrite` upsert) + built-in Node periodic/lazy-catchup scheduler (`OD-50`).
- **`T6.1-05`**: Implement SSR-safe Angular `AnalyticsTrackerService` (`visitorId`, 30-min `sessionId`, `NavigationEnd` tracking, `sendBeacon` batching, explicit CTA/search/tool event helpers).
- **`T6.1-06`**: Add backend tests for ingestion validation, bot filtering, unique-visitor deduplication, and idempotent rollups.

### Milestone 6.2 — Scoped Analytics Reporting APIs & Export Engine (6 Tasks)
- **`T6.2-01`**: Implement `analytics.validation.js` & `analyticsScope.js` (`OWNER` full access vs `ADMIN` `analytics:read` restricted to `delegatedScope.portals` & `delegatedScope.countries`, date presets + prior-period window calculation).
- **`T6.2-02`**: Implement `GET /api/v1/analytics/summary` & `GET /api/v1/analytics/trends` (combining `DailyAnalytics` + today's live `AnalyticsEvent` delta, strictly separating visitor counts from `User.countryCode` registrations).
- **`T6.2-03`**: Implement portal deep-dive endpoints (`/portals/gov`, `/portals/private-jobs`, `/portals/freelance`, `/portals/tools-blog`) using bounded `$facet` aggregations.
- **`T6.2-04`**: Implement `GET /api/v1/analytics/countries` & `GET /api/v1/analytics/searches` (top keywords & zero-result searches).
- **`T6.2-05`**: Implement `GET /api/v1/analytics/export` (RFC-4180 CSV with `=`, `+`, `-`, `@` formula-injection escaping & JSON export, zero PII, `AuditLog` `ANALYTICS_EXPORTED`).
- **`T6.2-06`**: Add backend RBAC, scope isolation, date comparison, CSV injection, and zero-PII tests.

### Milestone 6.3 — Owner & Admin Analytics Dashboard UI (`/admin/analytics`) (6 Tasks)
- **`T6.3-01`**: Create `AnalyticsService`, register `/admin/analytics` in `admin.routes.ts`, and add `Analytics` link in `AdminLayoutComponent` sidebar (visible to `OWNER` or `ADMIN` with `analytics:read`).
- **`T6.3-02`**: Build global filter bar (`Today`, `7d`, `30d`, `90d`, `Custom`, Country, Portal constrained by Admin scope) and KPI cards with prior-period delta badges.
- **`T6.3-03`**: Build lightweight, zero-dependency responsive SVG/CSS charts (time-series trends, traffic sources, new vs returning, portal comparison) with accessible labels and empty states.
- **`T6.3-04`**: Build Country-Wise Analytics panel (strictly separating **Website Visitors** vs **Registered Users**) and Popular / Zero-Result Search Keywords tables.
- **`T6.3-05`**: Build Portal Deep-Dive tabs (Gov, Private Jobs, Freelance, Tools & Blog) and Owner-only CSV/JSON Export controls with full dark-mode support.
- **`T6.3-06`**: Add frontend unit tests (`phase6.milestone6_3.spec.ts`) covering permission visibility, scope filtering, empty states, and filter interactions.

### Milestone 6.4 — Performance, Retention, Privacy & Final Phase 6 QA (4 Tasks)
- **`T6.4-01`**: Audit MongoDB indexes and query execution plans (`explain`) on `analytics_events`, `daily_analytics`, and domain aggregations; verify 90-day TTL index.
- **`T6.4-02`**: Conduct privacy & security audit (confirm zero raw IPs, zero PII in payloads/exports, bot filter accuracy, rate limiting, and `OD-13` portal gating).
- **`T6.4-03`**: Conduct responsive & light/dark theme QA (`1440px`, `768px`, `390px`) and full Phase 1–5 regression verification.
- **`T6.4-04`**: Synchronize `DATABASE_DESIGN.md`, `API_SPECIFICATION.md`, `ANALYTICS_AND_JOB_ALERTS.md`, `DEVELOPMENT_ROADMAP.md`, and `OPEN_DECISIONS.md`.

---

## 5. Approved Decisions (`OD-21`, `OD-47`–`OD-50` — Option A)

| ID | Status | Approved Policy & Security Safeguards |
| :--- | :--- | :--- |
| **OD-21** | **APPROVED (Option A)** | Trusted reverse-proxy country headers (`CF-IPCountry` / `X-Country-Code` when behind a trusted proxy) with fallback to active site country or `UNKNOWN`, without storing raw IP addresses. **Never trust direct client-supplied country headers.** |
| **OD-47** | **APPROVED (Option A)** | First-party anonymized UUID in `localStorage` + 30-minute sliding `sessionStorage` window without third-party cookies. **Respect `DNT: 1` by generating/persisting no visitor/session identifiers and sending no tracking events.** |
| **OD-48** | **APPROVED (Option A)** | `ADMIN` with `analytics:read` is restricted server-side to `delegatedScope.portals` and `delegatedScope.countries`. **Aggregated counts only; no user lists or exports.** |
| **OD-49** | **APPROVED (Option A)** | `analytics_events` retention **90 days** (TTL); `daily_analytics` retention **730 days** (TTL). **Exports `OWNER`-only with mandatory `AuditLog`.** |
| **OD-50** | **APPROVED (Option A)** | Built-in Node.js periodic rollup + lazy on-demand catchup (zero new npm dependencies), with **atomic locking/idempotency to prevent duplicate rollups across multiple Node processes**. |

---

## 6. Risks & Safeguards

| Risk | Mitigation / Safeguard |
| :--- | :--- |
| Page views inflating unique visitors | Separate `PAGE_VIEW` sums from `$addToSet` (`visitorId` / `sessionId`) -> `$size` during rollup. |
| Visitor & registered-user country mixing | Keep `AnalyticsEvent.countryCode` / `DailyAnalytics` strictly separate from `User.countryCode` in both API schemas and UI tables. |
| Bot traffic / event flooding | Bot UA filter + Zod batch cap (max 10) + per-IP/session rate limiter on `POST /api/v1/analytics/events`. |
| Admin scope bypass across portals/countries | Server-side `analyticsScope.js` forces intersection with `delegatedScope.portals` & `delegatedScope.countries` on every query. |
| CSV formula injection on export | Prefix cells starting with `=`, `+`, `-`, `@`, `\t`, `\r` with `'` before RFC-4180 quoting. |
| Unbounded storage growth at ₹0 | Mandatory 90-day TTL index on `analytics_events` and compact daily summaries in `daily_analytics`. |
