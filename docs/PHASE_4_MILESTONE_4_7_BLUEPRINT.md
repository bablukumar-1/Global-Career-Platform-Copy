# Global Career Platform — Phase 4.7 Implementation Blueprint
## Role Dashboards, Public Client Summary & Owner Live Overview Integration

**Project:** Global Career Platform (`GLJobFinder`)
**Branch / Baseline:** `master` @ `a3ac3ee` (Phase 4.1–4.4 committed)
**Document Status:** APPROVED FOR PLANNING — `OD-40`, `OD-41` Approved (Awaiting Implementation Authorization)
**Budget Constraint:** ₹0 (Pure MongoDB `$facet` aggregations & existing Angular/Tailwind UI)
**Stack:** Angular 19 + Tailwind CSS v3 | Node.js + Express.js (JavaScript ESM + JSDoc + Zod) | MongoDB + Mongoose

---

## 1. Scope & Strict Boundaries

### In Scope (Milestone 4.7)
1. **Freelancer & Client Overview Dashboards (`/freelancer/dashboard`, `/client/dashboard`):**
   - **Freelancer Dashboard:** Profile moderation & completeness banner (`OD-27`), proposal stats (`SUBMITTED`, `SHORTLISTED`, `ACCEPTED`, `WITHDRAWN`), active `IN_PROGRESS` workspaces, pending completion/review actions, `completedProjectsCount`, and `ratingAverage`/`ratingCount` (from 4.5).
   - **Client Dashboard:** Lightweight `ClientProfile` inline editor (`OD-24`), project stats (`PENDING_REVIEW`, `OPEN`, `IN_PROGRESS`, `COMPLETED`, `DISPUTED`), unread proposal inbox count, pending completion confirmations, and `ratingAverage`/`ratingCount`.
   - Update navigation links in Header / Dashboard quick-links while preserving `OD-13` portal visibility.
2. **Public Client Summary on Project Detail & Client View (`OD-18`, `OD-25`):**
   - Display non-contact Client credibility summary (organization/display name, country, `completedProjectsCount`, `ratingAverage`, `ratingCount`, and published Client reviews from 4.5) on `/freelance/projects/:slug` without exposing `email` or `phone` (`OD-18`).
3. **Owner Control Center Live Overview Integration (`OD-12`):**
   - Extend `GET /api/v1/owner/overview` (`backend/src/modules/owner/ownerOverview.service.js`) and `AdminOverviewComponent` with real-time MongoDB `$facet` metrics for the `FREELANCE` portal:
     - `FreelancerProfile` counts by `moderationStatus` (`PENDING_REVIEW`, `APPROVED`, `REJECTED`, `HIDDEN`)
     - `FreelanceProject` counts by `moderationStatus` and `projectStatus` (`OPEN`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`, `DISPUTED`)
     - `FreelanceProposal` counts (`SUBMITTED`, `SHORTLISTED`, `ACCEPTED`)
     - `FreelanceReview` counts (`BLIND_PENDING`, `PUBLISHED`, `HIDDEN`, flagged)
   - Strictly `OWNER`-only (`authenticate + requireOwner()`), respecting soft deletion (`isDeleted: false`).
4. **Freelance SEO & Sitemap Integration:**
   - Dynamic page `<title>` and meta description tags on `/freelance`, `/freelance/freelancers`, `/freelance/freelancers/:username`, `/freelance/projects`, `/freelance/projects/:slug` (no private contact data).

### Out of Scope
- Full SSR / XML sitemap generation (deferred to **Phase 7**).
- Visitor GeoIP analytics (`DailyAnalytics` — deferred to **Phase 6**).

---

## 2. Approved Decisions (`OD-40`, `OD-41`)

- **`OD-40` (APPROVED):** Show non-contact `ClientProfile` credibility summary (display name, org label if set, country, `completedProjectsCount`, `ratingAverage`, `ratingCount`, published reviews) on `/freelance/projects/:slug` while keeping `email` and `phone` hidden until `ACCEPTED` (`OD-18`).
- **`OD-41` (APPROVED):** Add `/freelancer/dashboard` and `/client/dashboard` overview hubs while preserving all existing direct routes and functionality.

---

## 3. Implementation Tasks (`T4.7-01` – `T4.7-06`)

| Task ID | Description | Dependencies | Acceptance Criteria |
|---|---|---|---|
| **T4.7-01** | Backend Freelancer & Client Dashboard Summary APIs (`GET /api/v1/freelance/freelancer/overview`, `GET /api/v1/freelance/client/overview`) using MongoDB `$facet` aggregations on owned records only. | Milestones 4.5, 4.6, `OD-41` | Zero cross-user data leakage; empty states return zeroed counts cleanly. |
| **T4.7-02** | Extend `ownerOverview.service.js` (`GET /api/v1/owner/overview`) with `freelance` live metrics (`profiles`, `projects`, `disputed`, `proposals`, `reviews`) respecting `isDeleted: false` and `OWNER`-only RBAC (`OD-12`). | Milestone 4.5 | `ADMIN` and standard users still receive `403`; `OWNER` receives accurate live counts. |
| **T4.7-03** | Extend public project detail DTO (`freelanceProject.service.js`) with safe `ClientProfile` credibility summary (`completedProjectsCount`, `ratingAverage`, `ratingCount`) per `OD-40` and `OD-18`. | Milestone 4.5, `OD-40` | Public responses never expose `email`, `phone`, or direct contact fields. |
| **T4.7-04** | Frontend `FreelancerDashboardComponent` (`/freelancer/dashboard`), `ClientDashboardComponent` (`/client/dashboard`), and `ProjectPublicDetailComponent` Client credibility card + SEO `Title`/`Meta` updates. | `T4.7-01`, `T4.7-03` | Responsive cards, loading/empty/error states, and `OD-13` navigation gating verified. |
| **T4.7-05** | Frontend `AdminOverviewComponent` Freelance live metrics section + quick links to `/admin/freelance` moderation queues. | `T4.7-02` | Displays real-time Freelance metrics with zero hardcoded numbers. |
| **T4.7-06** | Backend (`phase4.milestone4_7.test.js`) & Frontend (`phase4.milestone4_7.spec.ts`) tests, regression, responsive QA, and doc sync. | `T4.7-04`, `T4.7-05` | All unit/integration/build checks pass with 0 failures. |
