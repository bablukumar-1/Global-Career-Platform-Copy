# Development Roadmap — Phased Execution Plan

Google Antigravity executes **one approved phase at a time**. Work on any subsequent phase MUST NOT begin until the Owner reviews the current phase deliverables and grants explicit approval.

---

## Phase 0: Project Planning & Technical Documentation (COMPLETE)
- **Deliverables:** All 14 planning & architecture documents (`README.md`, `AGENTS.md`, `docs/*.md`).
- **Constraints:** No application code, no dependencies installed, no database connections, ₹0 cost.
- **Gate:** Owner review and explicit approval to begin Phase 1.

---

## Phase 1: Foundation, Auth, RBAC & Global Location Engine (COMPLETE)
- **Scope:**
  - Initialize Express.js (JavaScript + JSDoc + Zod) backend with `/api/v1/` routing, error handling, security headers (`helmet`, CORS, rate limiting), and MongoDB/Mongoose connection.
  - Initialize Angular + Tailwind CSS frontend with separate `.ts`, `.html`, `.css` component files and global layout shell.
  - Implement `Users`, `Roles`, `Settings`, `AuditLogs`, `Locations`, `Categories`, `Skills`.
  - Implement Auth (`register`, `login`, `refresh`, `logout`) + Owner bootstrap script + Owner/Admin RBAC middleware.
  - Implement Configurable Global Location Hierarchy API & Admin Location Manager.
- **Exit Criteria:** Auth & RBAC integration tests pass; Owner can configure country hierarchies and add locations.

## Phase 2: Government Jobs & Information Portal + Job Alert Ticker (COMPLETE)
- **Scope:**
  - Implement `GovernmentPosts`, `Scholarships`, `Admissions`, `JobAlerts`, `Notifications`, `SavedItems`.
  - Build Multi-Country Government Portal UI (`/gov`, `/gov/:country/...`) with official source & verification badges.
  - Build Prominent Top Rotating Job Alert Ticker (zero-duplication references, pinned/priority/expiry) and `/alerts` hub.
  - Build Owner/Admin Government Content & Alert management consoles.
- **Exit Criteria:** Multi-country gov listings, verification workflow, and live rotating alert ticker verified.

## Phase 3: Global Private Jobs Portal & Phase 3 Control Center Completion (COMPLETE)
- **Implemented Scope (Milestones 1–4, 3.5A, 3.5B):**
  - `Employers`, `JobSeekerProfiles`, `Jobs`, `JobApplications` (both `EXTERNAL` click tracking and `INTERNAL` candidate applications), and `EmployerApplicants` review workflow (`/employer/jobs`, `/employer/applicants`).
  - `SavedItems` (`/dashboard/saved-items`) for published Private Jobs and Government Posts.
  - Global Search (`/api/v1/search`, `/search`), Alerts Hub (`/api/v1/alerts/hub`, `/alerts`), and Admin Alerts Console (`/api/v1/alerts/admin*`, `/admin/alerts`) with `alerts:read`, `alerts:write`, and `alerts:pin` RBAC.
  - Owner Control Center: User Management (`/admin/users`), Admin Permission Management (`/admin/admins`), Live Platform Overview (`/api/v1/owner/overview`), and Portal Management (`/admin/portals`).
- **Product Guardrails & Planned Exclusions:**
  - **Minimum Published Listing Requirement:** Government Jobs requires a minimum of **10** genuine, officially verified and published job posts; Private Jobs requires a minimum of **10** genuine, employer-provided, approved and published job posts. Draft, rejected, expired, and unpublished records do not count, and actual counts are shown if fewer than 10 exist.
  - **Rating & Review System:** Planned for a future phase (**not implemented** in Phase 3).
  - **Planned Phase 3 Enhancement (Approved Planning — Not Yet Implemented):** **Owner Activity Alerts & Notification Center** (`OWNER`-only Bell icon + unread badge in desktop/mobile navigation linking directly to `/admin/notifications` with no dropdown/popover; full page with Total/Unread counts, All/Unread views, Admin/Employer + country/portal/date/action filters, Mark as Read / Mark All as Read, safe before/after diffs, and record navigation, reusing immutable `AuditLog` with separate read state per `OD-20`).
- **Exit Criteria:** End-to-end employer posting, applicant review, saved items, global search, alerts hub/console, and Owner governance verified with backend and frontend tests.

## Phase 4: Freelancing Marketplace
- **Milestone 4.1 (COMPLETE — Committed `c6a9bdc`):** Freelancer Profiles & Public Directory (`FreelancerProfile` in `freelancer_profiles`, pre-moderation `OD-22`, HTTPS-only media URLs `OD-23`, contact privacy `OD-18`, `/freelance`, `/freelance/freelancers`, `/freelance/freelancers/:username`, `/freelancer/profile`, `/admin/freelance`).
- **Milestone 4.2 (COMPLETE — Committed `7414230`):** [PHASE_4_MILESTONE_4_2_BLUEPRINT.md](PHASE_4_MILESTONE_4_2_BLUEPRINT.md) — Project Posting, Pre-Moderation (`OD-15`), Lightweight `ClientProfile` (`OD-24`), Public Project Discovery (`OD-25`, `OD-26`), Client Workspace, and Admin/Owner Projects Moderation (`/freelance/projects`, `/freelance/projects/:slug`, `/client/projects*`, `/admin/freelance` Projects tab).
- **Milestone 4.3 (COMPLETE — Committed `c8cc094`):** [PHASE_4_MILESTONE_4_3_BLUEPRINT.md](PHASE_4_MILESTONE_4_3_BLUEPRINT.md) — Proposals, Bidding, 1 Withdrawal-and-Revision Cycle (`OD-16`), Transactional Acceptance (`OD-28`), Currency Precision & Budget Flexibility (`OD-29`), Mandatory Approved Freelancer Profile (`OD-27`), and Contact Reveal (`OD-18`).
- **Milestone 4.4 (COMPLETE — Committed `a3ac3ee`):** [PHASE_4_MILESTONE_4_4_BLUEPRINT.md](PHASE_4_MILESTONE_4_4_BLUEPRINT.md) — Active Project Workspace, Freelancer Completion Request (`OD-30`), Client Confirmation/Rejection (`OD-31`), Mutual Cancellation (`OD-32`), Formal `DISPUTED` Resolution (`OD-33`), Forward Deadline Extensions (`OD-35`), and 90-day TTL In-App Notifications (`OD-19`, `OD-34`).
- **Remaining Milestones (4.5–4.8 COMPLETE — Awaiting Owner Review & Commit):**
  - Milestone 4.5 (**COMPLETE:** [PHASE_4_MILESTONE_4_5_BLUEPRINT.md](PHASE_4_MILESTONE_4_5_BLUEPRINT.md)): Double-Blind Ratings, Reviews & Moderation (`OD-14`, `OD-17` 7-day reveal, `OD-36`, `OD-37`).
  - Milestone 4.6 (**COMPLETE:** [PHASE_4_MILESTONE_4_6_BLUEPRINT.md](PHASE_4_MILESTONE_4_6_BLUEPRINT.md)): Marketplace Discovery Integration — Saved Freelance Projects (`OD-38`), Global Search (`OD-39`), and Freelance Alerts.
  - Milestone 4.7 (**COMPLETE:** [PHASE_4_MILESTONE_4_7_BLUEPRINT.md](PHASE_4_MILESTONE_4_7_BLUEPRINT.md)): Role Dashboards (`/freelancer/dashboard`, `/client/dashboard`, `OD-41`), Public Client Summary (`OD-40`), and Owner Live Overview Freelance Metrics (`OD-12`).
  - Milestone 4.8 (**COMPLETE:** [PHASE_4_MILESTONE_4_8_BLUEPRINT.md](PHASE_4_MILESTONE_4_8_BLUEPRINT.md)): Phase 4 End-to-End Integration, Security/Privacy Audit, Index Audit, and Module Sign-Off.
- **Exit Criteria:** Complete Freelancing Marketplace (profiles, projects, proposals, active lifecycle, double-blind reviews, saved items/search/alerts, role dashboards, Owner overview, and full E2E/security/responsive QA) verified before Phase 5.

## Phase 5: Career Tools & Career Blog Portal (COMPLETE — Awaiting Owner Review & Commit)
- **Blueprint:** [PHASE_5_TOOLS_AND_BLOG_BLUEPRINT.md](PHASE_5_TOOLS_AND_BLOG_BLUEPRINT.md) (`OD-42`–`OD-46` implemented).
- **Milestones (4 Milestones / 24 Tasks):**
  - **Milestone 5.1 (`T5.1-01`–`T5.1-06`):** Career Tools Hub (`/tools`), ATS Keyword Checker (`/tools/ats-checker`), Gov Age/Eligibility Calculator (`/tools/age-eligibility-calculator`), Salary & Freelance Rate Calculator (`/tools/salary-calculator`).
  - **Milestone 5.2 (`T5.2-01`–`T5.2-06`):** Structured `Resume` model (`resumes`), Resume Builder (`/tools/resume-builder`), print-to-PDF (`@media print`), JSON export/import, ATS integration.
  - **Milestone 5.3 (`T5.3-01`–`T5.3-07`):** `BlogPost` model (`blog_posts`), Public Blog (`/blog`, `/blog/category/:categorySlug`, `/blog/:slug` with SEO/JSON-LD & related listings), Admin/Owner Blog CMS (`/admin/blog` with `blog:read`/`write`/`publish`/`delete` + scheduling).
  - **Milestone 5.4 (`T5.4-01`–`T5.4-05`):** Optional `SavedItem` (`BLOG_POST`) & `GlobalSearch` (`BLOG`) integration (`OD-45`), `OwnerOverview` `TOOLS`/`BLOG` metrics, security/XSS/PII/`OD-13` audit, responsive QA, and doc sync.
- **Exit Criteria:** Resume CRUD/export, calculators, blog CMS/scheduling, `OD-13` portal gating, and full regression verified.

## Phase 6: Analytics & Platform Insights (COMPLETE — Awaiting Owner Review & Commit)
- **Blueprint:** [PHASE_6_ANALYTICS_BLUEPRINT.md](PHASE_6_ANALYTICS_BLUEPRINT.md) (`OD-21`, `OD-47`–`OD-50` **APPROVED** & implemented).
- **Milestones (4 Milestones / 23 Tasks):**
  - **Milestone 6.1 (`T6.1-01`–`T6.1-06`):** Privacy-conscious `AnalyticsEvent` (90-day TTL) & `DailyAnalytics` models, bot filtering, `POST /api/v1/analytics/events`, idempotent `$addToSet`/`$size` daily rollup, and SSR-safe `AnalyticsTrackerService`.
  - **Milestone 6.2 (`T6.2-01`–`T6.2-06`):** Scoped Analytics Reporting APIs (`/api/v1/analytics/summary`, `/trends`, `/portals/*`, `/countries`, `/searches`), prior-period comparisons, and formula-injection-safe CSV/JSON export (`/export`).
  - **Milestone 6.3 (`T6.3-01`–`T6.3-06`):** Owner & scoped Admin Analytics Dashboard (`/admin/analytics`) with date presets (`today`, `7d`, `30d`, `90d`, `custom`), lightweight SVG/CSS charts, side-by-side Visitor vs. Registered User country tables, popular/zero-result searches, and portal deep-dives.
  - **Milestone 6.4 (`T6.4-01`–`T6.4-04`):** Index/query-plan audit, privacy/bot/PII/export security audit, responsive (`1440px`/`768px`/`390px`) & theme QA, and documentation sync.
- **Exit Criteria:** Verified that page views never inflate unique visitor counts, visitor vs. registered-user metrics remain strictly separated, `ADMIN` `analytics:read` is strictly scope-bound, and zero raw IPs or PII are stored.

## Phase 7: SEO Hardening, SSR, Security Audit & Zero-Cost Launch Prep (COMPLETE — Awaiting Owner Review & Commit)
- **Blueprint:** [PHASE_7_SEO_SSR_PRODUCTION_BLUEPRINT.md](PHASE_7_SEO_SSR_PRODUCTION_BLUEPRINT.md) (`OD-07`, `OD-09`, `OD-10`, `OD-51`–`OD-53` **APPROVED** & implemented; hosting provider selection remains deferred per `OD-09`).
- **Milestones (4 Milestones / 20 Tasks):**
  - **Milestone 7.1 (`T7.1-01`–`T7.1-05`):** Dynamic XML sitemaps (`/sitemap.xml`, `/sitemaps/*.xml`), `robots.txt`, `PUBLIC_SITE_URL`/`TRUST_PROXY` env config, `410 Gone` vs `200 + noindex` (`OD-07`), `X-Robots-Tag: noindex` on `/api/v1/*`.
  - **Milestone 7.2 (`T7.2-01`–`T7.2-06`):** Angular 19 SSR (`@angular/ssr` Node server + hydration per `OD-51`), upgraded `SeoService` (single canonical domain + genuine-equivalent `hreflang` per `OD-52`, Open Graph, `robots`, deduplicated JSON-LD), and SSR safety/smoke tests.
  - **Milestone 7.3 (`T7.3-01`–`T7.3-04`):** Public read caching (`Cache-Control`/`ETag`), CLS/image optimization, bundle-size check, and MongoDB `explain` query audit.
  - **Milestone 7.4 (`T7.4-01`–`T7.4-05`):** Helmet CSP hardening, `/health/live` & `/health/ready`, draft legal pages requiring review (`OD-10`), automated encrypted `mongodump` + tested restore procedure (`OD-53`), portable zero-cost architecture (`OD-09`), and final launch sign-off.
- **Exit Criteria:** SSR HTML/meta/JSON-LD verified, valid sitemaps & `robots.txt`, CSP/health/backup checks passing, and Owner production readiness sign-off.

## Phase 8: Alert Automation, Employer Trust & Launch Polish (COMPLETE — Awaiting Owner Review & Commit)
- **Blueprint:** [PHASE_8_ALERT_AUTOMATION_TRUST_BLUEPRINT.md](PHASE_8_ALERT_AUTOMATION_TRUST_BLUEPRINT.md) (`OD-02`, `OD-54`–`OD-57` **APPROVED** Option A).
- **Milestones (4 Milestones / 23 Tasks):**
  - **Milestone 8.1 (`T8.1-01`–`T8.1-09`):** Event-driven `alertMatcher` in-app notifications (90d TTL), optional zero-cost SMTP adapter (`OD-02`), scheduled `DAILY`/`WEEKLY` opt-in digests with timezone windows, atomic multi-process locking, duplicate-listing prevention, signed one-click unsubscribe, and strict isolation from password-reset emails.
  - **Milestone 8.2 (`T8.2-01`–`T8.2-06`):** Verified `EmployerReview` (`INTERNAL` `JobApplication` eligibility per `OD-55`), reporting, `OWNER`/`ADMIN` moderation, and Job Application Authentication Gate (guest Apply -> Login/Register with preserved return flow, explicit submit, backend auth/duplicate protection).
  - **Milestone 8.3 (`T8.3-01`–`T8.3-04`):** Dedicated SSR-friendly `/about` and `/contact` pages, rate-limited `SupportInquiry` / source-correction intake (`OD-56`), and `/admin/support` triage.
  - **Milestone 8.4 (`T8.4-01`–`T8.4-04`):** Isolated headless E2E & responsive visual QA (`1440px`/`768px`/`390px`, Light/Dark per `OD-57`), security/privacy audit, full regression, and documentation sync.
- **Exit Criteria:** Automated alert matching & duplicate-safe digests verified, verified Employer reviews & support triage passing, multi-viewport visual QA green, and full Phase 1–8 regression verified.
