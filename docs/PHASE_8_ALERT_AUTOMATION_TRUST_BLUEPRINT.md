# Phase 8 — Alert Automation, Employer Trust & Launch Polish Blueprint

**Status:** PLANNING READY (Decisions `OD-02`, `OD-54`–`OD-57` APPROVED; Awaiting Implementation Authorization)  
**Baseline:** `master` @ `ac0a24c` (Phases 0–7 committed and pushed)  
**Budget Constraint:** ₹0 (Optional free SMTP only when configured; zero mandatory paid services or APIs)  
**Total Scope:** 4 Milestones / 23 Numbered Tasks (`T8.1-01` through `T8.4-04`)

---

## 1. Objectives & Scope

Phase 8 closes the remaining post-Phase-7 product and verification gaps across the Global Career Platform:

1. **Event-Driven Personalized Alert Matching & Opt-In Email Digests:** Automatically generate 90-day TTL in-app `Notification` records when new verified listings match `AlertSubscription` preferences, plus a separate, strictly opt-in, duplicate-safe scheduled email digest workflow when optional ₹0 SMTP (`OD-02`) is configured.
2. **Verified Employer Ratings & Reviews (`OD-14` / `OD-55`):** Allow candidates with verified `INTERNAL` `JobApplication` records to rate and review Employers, with reporting and `OWNER`/country-scoped `ADMIN` moderation.
3. **Dedicated `/about`, `/contact` & Official-Source Correction Intake (`OD-56`):** Replace the remaining `loadPortalFoundation` placeholders with SSR-friendly static pages and a rate-limited inquiry/correction workflow for `/admin/support` triage.
4. **Isolated Headless E2E & Responsive Visual QA Suite (`OD-57`):** Resolve the `DevToolsActivePort` visual QA gap via an isolated local Playwright/Puppeteer verification suite across `1440px`, `768px`, `390px`, and Light/Dark themes.

---

## 2. Approved Decisions (`OD-02`, `OD-54`–`OD-57` — Option A)

| ID | Status | Approved Policy & Safeguards |
| :--- | :--- | :--- |
| **OD-02** | **APPROVED (Option A)** | Optional zero-cost SMTP adapter (`SMTP_*` env vars) with safe in-app/console fallback when unconfigured. Zero secrets committed. |
| **OD-54** | **APPROVED (Option A)** | Immediate in-app personalized `Notification` matching on publish + optional opt-in email digest when SMTP is configured. |
| **OD-55** | **APPROVED (Option A)** | Employer reviews restricted strictly to verified `INTERNAL` applicants with eligible `JobApplication` records (`1` review per `(employerId, reviewerId, jobId)`). |
| **OD-56** | **APPROVED (Option A)** | Persist support and official-source correction inquiries in `support_inquiries` for `OWNER`/permitted `ADMIN` triage. |
| **OD-57** | **APPROVED (Option A)** | Isolated local Playwright/Puppeteer headless E2E and responsive visual QA tooling using a temporary profile. |

---

## 3. Milestone 8.1 Digest & Email Separation Architecture

### A. Digest Scheduling & Multi-Process Safety
- **Scheduled Workflow:** Built-in Node.js periodic scheduler (hourly check + lazy startup catchup) checks due digest windows (`DAILY` / `WEEKLY`) in UTC.
- **Process Restarts & Missed Execution:** Store `lastRunAt` / `nextRunAt` in a lightweight `AlertDigestRunLock` / `Setting` document so missed windows after restarts are caught up safely within a bounded lookback (`<= 48h` for daily, `<= 10d` for weekly) without flooding stale digests.
- **Multi-Process Lock:** Atomic MongoDB `findOneAndUpdate` lease lock (`digest_scheduler_lock` with `lockedUntil` TTL index) prevents duplicate digest runs across multiple Node processes.

### B. Frequency, Timezone & Preference Separation
- **Selectable Frequency:** `AlertSubscription.digestFrequency`: `'OFF'` (default until explicit opt-in), `'DAILY'`, or `'WEEKLY'`.
- **Timezone & Delivery Window:** Store optional `digestTimezone` (IANA string, default `'UTC'`) and `digestPreferredHour` (`0–23`, default `8` AM local/UTC) so digests dispatch only when the user's target hour window is reached.
- **Matching Rules:** Respects `portals[]`, `countries[]`, `locationIds[]`, `categoryIds[]`, and `keywords[]`, plus `OD-13` (skip disabled portals) and `OD-18` (never leak private contact details).
- **In-App vs. Email Separation:** Immediate in-app `Notification` generation (`90-day TTL`) runs independently of `digestFrequency` and never waits for or depends on SMTP.

### C. Duplicate Prevention & Retry Safety
- **Idempotency & Delivery Tracking:** Create an `AlertDigestDelivery` record (`alert_digest_deliveries`, 90-day TTL) keyed by unique `digestRunKey` (`userId + frequency + windowKey`) plus `sentListings` (`[{ targetType, targetId }]`) and `lastDigestedAt` watermark on `AlertSubscription`.
- **No Repeat Listings:** Query only verified published listings where `publishedAt > lastDigestedAt` AND `(targetType, targetId)` has not already been sent to that `userId` in prior digests.
- **Safe Retries:** Mark `status: 'SENDING'` atomically before invoking SMTP; on transient failure increment `retryCount` (capped at `3`), while `SENT` deliveries are immutable so retries never send duplicate emails.

### D. Unsubscribe, Consent & Workflow Separation
- **Explicit Opt-In:** `emailDigestConsent: Boolean` defaults to `false`; `emailDigestConsentedAt` is recorded on opt-in. Never send digest emails when `SMTP` is unconfigured or consent is `false`.
- **Secure Unsubscribe:** Every digest email includes a signed HMAC-SHA256 one-click unsubscribe token (`POST` / `GET /api/v1/alerts/digest/unsubscribe?token=...`) that immediately sets `emailDigestConsent = false` and `digestFrequency = 'OFF'` without requiring login.
- **Strict Separation from Password-Reset Emails:** Password-reset emails (`passwordResetDelivery.service.js`) use a completely separate transactional security workflow (no marketing/digest consent check, never affected by digest unsubscribe, separate retry/rate-limit rules). Users can NEVER be unsubscribed from essential account/security notifications.

---

## 4. Milestones & Numbered Tasks (4 Milestones / 23 Tasks)

### Milestone 8.1 — Alert Matching, Optional Free SMTP & Scheduled Digests (9 Tasks, Complexity: High)
- **`T8.1-01`**: Implement `alertMatcher.service.js` to match newly published `GovernmentPost`, `Job`, and `FreelanceProject` records against active `AlertSubscription` rules (`portal`, `countryCode`, `locationId`, `categoryId`, `keywords`, `OD-13` portal gating) and batch-create idempotent 90-day TTL `Notification` records.
- **`T8.1-02`**: Wire non-blocking post-commit `alertMatcher.service.js` hooks into Gov publish, Job publish, and FreelanceProject approval services.
- **`T8.1-03`**: Implement `emailDelivery.service.js` optional zero-cost SMTP adapter (`OD-02`) with safe console/in-app fallback when `SMTP_*` env vars are absent, keeping password-reset transactional delivery strictly isolated from digest workflows.
- **`T8.1-04`**: Extend `AlertSubscription` (`digestFrequency: 'OFF' | 'DAILY' | 'WEEKLY'`, `emailDigestConsent`, `emailDigestConsentedAt`, `digestTimezone`, `digestPreferredHour`, `lastDigestedAt`) and create `AlertDigestDelivery` (`digestRunKey` unique index, `sentListings`, 90-day TTL) + `AlertDigestLock` (`lockedUntil` TTL).
- **`T8.1-05`**: Implement `alertDigest.service.js` with atomic multi-process lock, missed-window catchup, timezone delivery-window evaluation, duplicate-listing exclusion, `SENDING`/`SENT` retry safety, and skip when SMTP is unconfigured or consent is absent.
- **`T8.1-06`**: Implement signed HMAC one-click unsubscribe endpoint (`/api/v1/alerts/digest/unsubscribe`) and extend `/api/v1/alerts/preferences` Zod validation for digest frequency/consent/timezone (never affecting account/security emails).
- **`T8.1-07`**: Wire periodic digest scheduler hook in `backend/src/server.js` (skipped in `test` env).
- **`T8.1-08`**: Update `/dashboard/alerts` UI (`frontend/src/app/features/dashboard/alerts/`) with explicit opt-in checkbox, digest frequency (`OFF`/`DAILY`/`WEEKLY`), timezone/hour selector, immediate unsubscribe toggle, and `/alerts/unsubscribe` confirmation page.
- **`T8.1-09`**: Add `phase8.milestone8_1.test.js` & `phase8.milestone8_1.spec.ts` covering in-app matching, SMTP fallback, digest scheduling/catchup, multi-process lock, duplicate prevention, signed unsubscribe, and password-reset isolation.

### Milestone 8.2 — Verified Employer Ratings, Reviews & Job Application Auth Gate (6 Tasks, Complexity: Medium)
- **`T8.2-01`**: Create `EmployerReview` model (`employer_reviews`, unique `{ employerId, reviewerId, jobId }`, `1–5` rating, sanitized plain text `20–1500` chars, `moderationStatus`, report tracking) and add `ratingAverage`/`ratingCount` fields on `Employer`.
- **`T8.2-02`**: Implement `employerReview.{validation,service,controller,routes}.js` enforcing `INTERNAL` `JobApplication` eligibility (`OD-55`), duplicate prevention, reporting, and `OWNER`/`ADMIN` (`jobs:moderate`, country-scoped) `HIDE`/`RESTORE` with `AuditLog` & `OwnerNotification`.
- **`T8.2-03`**: Display verified Employer ratings & reviews on `/jobs/:slug` and add review submission/reporting UI in `/dashboard/applications`.
- **`T8.2-04`**: Add Employer Reviews moderation view in `/admin/private-jobs`.
- **`T8.2-05`**: Add `phase8.milestone8_2.test.js` & `phase8.milestone8_2.spec.ts` covering `INTERNAL`-only eligibility, duplicate block, XSS safety, and RBAC moderation.
- **`T8.2-06` (Job Application Authentication Gate):** Audit and enforce guest browsing vs. authenticated-only Private Job application submission: redirect unauthenticated guests clicking Apply to Login/Register with validated `returnUrl` + `applyIntent`, resume the same job's application flow after Login or Registration without auto-submitting, preserve backend `authenticate` + `CANDIDATE`/duplicate/privacy protections, and add frontend/backend tests.

### Milestone 8.3 — Dedicated `/about`, `/contact` & Official-Source Correction Intake (4 Tasks, Complexity: Low–Medium)
- **`T8.3-01`**: Create `SupportInquiry` model (`support_inquiries`, 180-day TTL) and rate-limited `POST /api/v1/support/inquiries` (honeypot/anti-spam, plain-text sanitization, optional listing reference) + `OWNER`/permitted `ADMIN` triage APIs (`/api/v1/admin/support`).
- **`T8.3-02`**: Replace `loadPortalFoundation` on `/about` and `/contact` with dedicated SSR-friendly `AboutComponent` and `ContactComponent` (`SeoService` metadata, accessible validation).
- **`T8.3-03`**: Add Support / Source-Correction Triage console at `/admin/support` with status updates (`OPEN` -> `IN_REVIEW` -> `RESOLVED`) and `AuditLog`.
- **`T8.3-04`**: Add `phase8.milestone8_3.test.js` & `phase8.milestone8_3.spec.ts` covering rate limiting, honeypot rejection, RBAC triage, and SSR rendering.

### Milestone 8.4 — Isolated Headless Visual/E2E QA & Launch Polish (4 Tasks, Complexity: Medium)
- **`T8.4-01`**: Set up isolated local Playwright/Puppeteer headless verification script (`OD-57`) checking `1440px`, `768px`, `390px`, Light/Dark mode, horizontal overflow = 0, and console/network errors across key public, dashboard, and `/admin/analytics` routes.
- **`T8.4-02`**: Security & privacy audit across all Phase 8 endpoints (rate limiting, Zod validation, `privateNoStore`, `X-Robots-Tag`, signed unsubscribe verification, zero PII leakage).
- **`T8.4-03`**: Full regression run (backend tests, frontend specs, Browser + SSR `ng build`, `git diff --check`).
- **`T8.4-04`**: Synchronize `API_SPECIFICATION.md`, `DATABASE_DESIGN.md`, `ANALYTICS_AND_JOB_ALERTS.md`, `OWNER_ADMIN_RBAC.md`, `DEVELOPMENT_ROADMAP.md`, and `OPEN_DECISIONS.md`.

---

## 5. Dependencies, Implementation Order & Remaining Unapproved Decisions

- **Order:** `8.1 (Alert Matching, SMTP & Digests)` → `8.2 (Employer Reviews)` → `8.3 (About/Contact & Support)` → `8.4 (Visual/E2E QA & Doc Sync)`.
- **Remaining Unapproved Decisions (Do Not Auto-Approve):**
  - `OD-08` (File storage beyond DB/HTTPS URLs — still unapproved/deferred)
  - `OD-20` (Owner Activity Alerts read-state storage refinement — still unapproved/deferred)
  - `OD-07`/`OD-09`/`OD-10` remain as approved in Phase 7 (hosting provider deferred; legal pages remain drafts until legal review).
