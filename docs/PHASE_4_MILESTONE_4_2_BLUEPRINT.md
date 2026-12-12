# Global Career Platform — Phase 4.2 Implementation Blueprint
## Client Project Posting, Pre-Moderation & Public Project Discovery

**Project:** Global Career Platform (`GLJobFinder`)  
**Branch / Baseline:** `master` @ `c6a9bdc` (Phase 4.1 Freelancer Profiles & Directory completed and committed)  
**Document Status:** IMPLEMENTED (Phase 4.2 Complete — `OD-24`, `OD-25`, and `OD-26` implemented; awaiting Owner review & commit approval)  
**Budget Constraint:** ₹0 (Zero paid services, external upload SaaS, paid email/SMS, or paid search APIs)  
**Stack:** Angular 19 + Tailwind CSS v3 (separate `.ts`, `.html`, `.css`) | Node.js + Express.js (JavaScript ESM + JSDoc + Zod) | MongoDB + Mongoose  

---

## 1. Scope & Strict Boundaries

### In Scope (Milestone 4.2 — PLANNED)
1. **Client Project Creation & Editing (`CLIENT`):** Draft creation, editing, submission for moderation, rejection-reason inspection, resubmission, and project withdrawal/closing.
2. **Pre-Moderation Workflow (`OD-15`):** Submitted projects enter `PENDING_REVIEW` and require `OWNER` or authorized `ADMIN` (`freelance:moderate` + `FREELANCE` + country scope) approval before public publication.
3. **Public Project Discovery & Detail Pages:** `/freelance/projects` (search, filters, sorting, pagination) and `/freelance/projects/:slug` (full non-contact project specification, client summary without private contact info per `OD-18`, and Milestone 4.3 proposal-readiness CTA).
4. **Freelance Landing Integration (`/freelance`):** Replace the `"Upcoming Milestone 4.2"` placeholder card in `FreelanceLandingComponent` with live approved open projects preview and link to `/freelance/projects`.
5. **Admin/Owner Moderation Console (`/admin/freelance`):** Extend the existing Phase 4.1 Freelance Moderation Console with a **Projects** tab supporting `freelance:read`, `freelance:moderate`, `freelance:delete`, country/portal scope enforcement, `AuditLog`, and `OwnerNotification` alerts.
6. **Portal Availability (`OD-13`):** Gate public `/api/v1/freelance/projects*` and `/freelance/projects*` behind `FREELANCE` portal status (`503 PORTAL_DISABLED` when disabled; existing client/admin records preserved).

### Out of Scope (Deferred to Milestones 4.3–4.5)
- Freelancer proposal submission, withdrawal, one-time revised proposal (`OD-16`), and transactional acceptance (`OD-18` contact reveal) — **Milestone 4.3**.
- Active project workspace, milestone/progress tracking, completion, and in-app `Notification` inbox (`OD-19`) — **Milestone 4.4**.
- Double-blind `ProjectReview` ratings/reviews (`OD-17`) — **Milestone 4.5**.
- Escrow, invoices, or paid boosts (`OD-06` deferred, ₹0 budget).

---

## 2. Existing Architecture & Reusable Foundations

| Layer | Existing Module / File | Reuse in Phase 4.2 |
|---|---|---|
| **Auth & Roles** | `backend/src/modules/rbac/rbac.constants.js` (`ROLES.CLIENT`, `ROLES.FREELANCER`, `ROLES.ADMIN`, `ROLES.OWNER`) | Enforce `requireRole([ROLES.CLIENT])` for client workspace; `authorizePermission('freelance:*', 'FREELANCE')` for Admin/Owner. |
| **Portal Gating** | `requirePortalEnabled('FREELANCE')` (`portals.service.js`), `portalEnabledGuard('FREELANCE')` | Gate public project listing/detail endpoints and `/freelance/projects*` routes. |
| **Taxonomies & Geography** | `Category` (`portalScope: 'FREELANCE'`), `Skill`, `Location` (`ancestorIds`), `COUNTRY_CODES` | Reference `categoryId`, `skillIds[]`, `locationId`, and `countryCode` via canonical `ObjectId`s and ISO codes. |
| **Sanitization & Validation** | `sanitizeJobHtml`, `validateRequest` (Zod), `AppError`, HTTPS URL validator (`OD-23`) | Sanitize rich/multi-paragraph project descriptions and requirements; validate all params/query/body with Zod. |
| **Audit & Owner Alerts** | `createAuditLog`, `ownerNotifications.service.js` (`ELIGIBLE_OWNER_NOTIFICATION_ACTIONS`) | Record all client submissions/withdrawals and Admin/Owner moderation actions; trigger `OwnerNotification` for Admin moderation/deletion actions. |
| **Frontend Shell & Design** | `FreelanceService`, `HeaderComponent`, `AdminFreelanceManagementComponent`, shared `.surface-card` / `.page-hero` / `PaginationComponent` / `LoadingStateComponent` / `EmptyStateComponent` / `ErrorStateComponent` | Extend `FreelanceService`, `FREELANCE_ROUTES`, and `AdminFreelanceManagementComponent` without duplicating UI primitives. |

---

## 3. Approved Phase 4 Decisions Respected (No Reopening)

- **`OD-15` (Pre-Moderation):** Submitted projects remain `PENDING_REVIEW` until `OWNER` or authorized `ADMIN` approves them. Rejections require a `rejectionReason`; rejected projects can be edited and resubmitted.
- **`OD-16` (Proposal Withdrawal & 1 Revision):** Reserved for Milestone 4.3; `FreelanceProject` schema includes `projectStatus` (`OPEN`, `IN_PROGRESS`, `COMPLETED`, `CLOSED`, `CANCELLED`) and `proposalCount` so Milestone 4.3 attaches cleanly without schema rewrites.
- **`OD-18` (Contact Privacy):** Public project listings and details MUST NEVER expose `User.email`, `User.phone`, WhatsApp, or direct client contact links. Contact reveal happens only after proposal `ACCEPTED` in Milestone 4.3.
- **`OD-19` (In-App Notifications Only):** No paid email, SMS, or external notification APIs. Admin moderation actions emit `AuditLog` + `OwnerNotification` (existing free in-app pipeline).

---

## 4. Functional & Security Design

### 4.1 Project Data & Lifecycle
- **Core Fields:**
  - `title` (10–140 chars), `slug` (unique lowercase URL slug generated from title + short suffix to avoid collisions), `description` (50–8000 chars, sanitized), `requirements` (optional, up to 4000 chars, sanitized), `deliverables` (optional summary, up to 2000 chars).
  - `categoryId` (`ObjectId` ref `Category` scoped to `FREELANCE`), `skillIds[]` (1–15 `ObjectId` refs `Skill`).
  - `pricingType`: `'FIXED' | 'HOURLY'`
  - `budgetMin`, `budgetMax` (numbers `>= 0`, `budgetMax >= budgetMin`), `currency` (`'USD' | 'INR' | 'AED' | 'GBP' | 'RUB' | 'EUR'`).
  - `experienceLevel`: `'ENTRY' | 'INTERMEDIATE' | 'EXPERT'`
  - `estimatedDuration`: `'LESS_THAN_1_MONTH' | '1_TO_3_MONTHS' | '3_TO_6_MONTHS' | 'MORE_THAN_6_MONTHS'`
  - `deadlineAt` (optional future `Date` for proposal/project deadline)
  - `workMode`: `'REMOTE' | 'HYBRID' | 'ONSITE'`
  - `countryCode` (ISO 2-letter uppercase), `locationId` (optional `ObjectId` ref `Location`).
- **Dual Status Model (Clean Separation of Moderation vs. Marketplace Lifecycle):**
  1. `moderationStatus`: `'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'HIDDEN'`
     - `DRAFT`: Editable by Client, not in moderation queue, not public.
     - `PENDING_REVIEW`: Submitted by Client (`submittedAt` set), visible in Admin/Owner moderation queue, not public.
     - `APPROVED`: Approved by `OWNER` or scoped `ADMIN` (`moderatedBy`, `moderatedAt`, `publishedAt` set).
     - `REJECTED`: Rejected with mandatory `rejectionReason`; Client can edit and resubmit (`PENDING_REVIEW`).
     - `HIDDEN`: Hidden by `OWNER`/`ADMIN` (`moderationNote` recorded); excluded from public discovery, restorable to `APPROVED`.
  2. `projectStatus`: `'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CLOSED' | 'CANCELLED'` (defaults to `'OPEN'` upon approval).
     - Client can **withdraw/close** an `'OPEN'` project (`CLOSED` or `CANCELLED`, preventing future proposals) while preserving historical audit/database records.
     - Editing a `REJECTED` or `APPROVED` project's core fields (title/description/budget/skills) resets `moderationStatus` to `PENDING_REVIEW` (or `DRAFT` if saved as draft) per `OD-15` so unmoderated edits cannot bypass pre-moderation.
- **Public Visibility Rule:**
  - A project is publicly visible if and only if:
    - `isDeleted === false`
    - `moderationStatus === 'APPROVED'`
    - `projectStatus === 'OPEN'` (for open discovery; direct detail behavior for closed/expired depends on `OD-26`)
    - Owner `User.status === 'ACTIVE'` and `User.isDeleted === false`
    - `FREELANCE` portal is enabled.

### 4.2 Database Schema & Indexes (`freelance_projects` collection — PLANNED)
- **Optimistic Concurrency & Soft Delete:** `versionKey: '__v'`, `optimisticConcurrency: true`, `timestamps: true`, `isDeleted`, `deletedAt`.
- **Proposed Indexes:**
  1. `{ slug: 1 }` (`unique: true`)
  2. `{ clientId: 1, isDeleted: 1, updatedAt: -1 }` (Client workspace listing)
  3. `{ isDeleted: 1, moderationStatus: 1, projectStatus: 1, countryCode: 1, workMode: 1, publishedAt: -1 }` (Public discovery & country/workMode filters)
  4. `{ categoryId: 1, isDeleted: 1, moderationStatus: 1, projectStatus: 1, publishedAt: -1 }` (Category filter)
  5. `{ skillIds: 1, isDeleted: 1, moderationStatus: 1, projectStatus: 1 }` (Skill filter)
  6. `{ moderationStatus: 1, countryCode: 1, isDeleted: 1, submittedAt: -1 }` (Admin/Owner moderation queue)

### 4.3 Planned API Endpoints (`/api/v1/freelance/...`)
*(All inputs validated with Zod; all responses follow standard `{ success, data, meta }` envelope.)*

| Method | Path | Purpose | Auth / Scope |
|---|---|---|---|
| `GET` | `/freelance/projects` | Public project discovery (search `q`, `countryCode`, `locationId`, `categoryId`, `skillIds`, `pricingType`, `experienceLevel`, `workMode`, `minBudget`, `maxBudget`, `currency`, `sort`, `page`, `limit`) | Public + `requirePortalEnabled('FREELANCE')` |
| `GET` | `/freelance/projects/:slug` | Public project detail (contact-private per `OD-18`) | Public + `requirePortalEnabled('FREELANCE')` |
| `GET` | `/freelance/client/projects` | List authenticated Client's own projects (all statuses) | `authenticate`, `requireRole([ROLES.CLIENT])` |
| `GET` | `/freelance/client/projects/:id` | Get own project detail (including `rejectionReason`) | `authenticate`, `requireRole([ROLES.CLIENT])` + ownership check |
| `POST` | `/freelance/client/projects` | Create project (`DRAFT` or immediate `PENDING_REVIEW` submit) | `authenticate`, `requireRole([ROLES.CLIENT])` |
| `PUT` | `/freelance/client/projects/:id` | Update own project (`__v` OCC; editing `APPROVED` resets to `PENDING_REVIEW` if submitted) | `authenticate`, `requireRole([ROLES.CLIENT])` + ownership check |
| `POST` | `/freelance/client/projects/:id/submit` | Submit `DRAFT` or `REJECTED` project to `PENDING_REVIEW` | `authenticate`, `requireRole([ROLES.CLIENT])` + ownership check |
| `PATCH` | `/freelance/client/projects/:id/close` | Withdraw/close own project (`CLOSED`) | `authenticate`, `requireRole([ROLES.CLIENT])` + ownership check |
| `GET` | `/freelance/admin/projects` | Admin/Owner moderation queue (country-scoped for `ADMIN`) | `authenticate`, `authorizePermission('freelance:read', 'FREELANCE')` |
| `PATCH` | `/freelance/admin/projects/:id/moderate` | `APPROVE`, `REJECT` (reason required), `HIDE`, `RESTORE` | `authenticate`, `authorizePermission('freelance:moderate', 'FREELANCE')` + country scope |
| `DELETE` | `/freelance/admin/projects/:id` | Soft-delete project (`isDeleted: true`) | `authenticate`, `authorizePermission('freelance:delete', 'FREELANCE')` + country scope |

### 4.4 Security, Rate Limits & Abuse Prevention
- **Strict Ownership Isolation:** `CLIENT` endpoints scope queries with `{ _id, clientId: req.user._id, isDeleted: false }`; cross-client access returns `404` or `403`.
- **Admin Scope Enforcement:** Delegated `ADMIN`s can only read/moderate/delete projects whose `countryCode` is in `delegatedScope.countries` (when configured) and require `'FREELANCE'` in `delegatedScope.portals`. `OWNER` bypasses restrictions.
- **No Contact Leakage (`OD-18`):** Public serializers explicitly project safe fields (`title`, `slug`, `description`, `requirements`, `budgetMin`, `budgetMax`, `currency`, `pricingType`, `experienceLevel`, `estimatedDuration`, `workMode`, `countryCode`, `location`, `category`, `skills`, `clientSummary: { displayName, countryCode }`) and omit `email`, `phone`, `userId.email`, etc.
- **Abuse & Spam Controls:** Express rate-limiting on project creation/submission endpoints, Zod string length bounds, HTML sanitization via `sanitizeJobHtml`, and `OD-15` pre-moderation gate.

### 4.5 Frontend Page & Component Structure (Angular 19 + Tailwind CSS v3, Separate `.ts/.html/.css`)
1. **Public Discovery (`/freelance/projects`):** `ProjectDirectoryComponent` — search bar, multi-filter sidebar/drawer (country, location, category, skills, pricingType, workMode, experienceLevel, budget range), sort (`newest`, `budget_desc`, `budget_asc`, `deadline_asc`), pagination, loading/empty/error states.
2. **Public Project Detail (`/freelance/projects/:slug`):** `ProjectPublicDetailComponent` — full specification, budget/duration/workMode metadata, skills/category chips, anonymized Client card (`OD-18`), eligibility/status notice for `FREELANCER` (preparing Milestone 4.3 "Submit Proposal" hook without fake submission).
3. **Freelance Landing (`/freelance`):** Update `FreelanceLandingComponent` to load real open projects preview alongside approved freelancers.
4. **Client Workspace (`/client/projects`, `/client/projects/new`, `/client/projects/:id/edit`):** `ClientProjectsComponent` & `ClientProjectEditorComponent` (`canActivate: [authGuard, roleGuard(['CLIENT'])]`) — create/edit draft, submit for review, inspect `rejectionReason`, resubmit, and withdraw/close with confirmation modal.
5. **Admin/Owner Moderation (`/admin/freelance`):** Add **Projects** tab to `AdminFreelanceManagementComponent` with status filters, country filter, detail inspection drawer/modal, Approve / Reject (with reason) / Hide / Restore / Soft-Delete actions.

---

## 5. Coordinated Implementation Task Breakdown (COMPLETE)

*(Planned as a single coordinated Milestone 4.2 implementation run once approved.)*

| Task ID | Objective | Backend / DB Changes | Frontend Changes | Permissions & Tests | Dependencies | Acceptance Criteria |
|---|---|---|---|---|---|---|
| **T4.2-01** | **COMPLETE:** `FreelanceProject` & `ClientProfile` models & indexes | Create `backend/src/models/freelanceProject.model.js` (`freelance_projects`, 6 indexes, `__v` OCC, soft-delete) and lightweight `clientProfile.model.js` (`OD-24`, auto-initialized from `User.fullName` + `User.countryCode`, no separate pre-moderation). | — | Schema validation & unique `slug` / `userId` indexes. | Phase 4.1 complete | Models load cleanly; indexes match query patterns; no duplicate strings for categories/skills. |
| **T4.2-02** | **COMPLETE:** Validation & Client Project/Profile CRUD | Create `freelanceProject.validation.js` & client project/inline profile handlers (`POST/PUT/submit/close/list/get` under `/freelance/client/*`). Add `AuditLog` entries. | — | `requireRole(['CLIENT'])`, ownership isolation, `__v` OCC, `OD-15` pre-moderation. | `T4.2-01` | Clients auto-initialize/edit inline profile, create drafts, submit to `PENDING_REVIEW`, edit/resubmit rejected projects, and close open projects. |
| **T4.2-03** | **COMPLETE:** Public Project Discovery & Detail APIs | Public `GET /freelance/projects` (open only) & `GET /freelance/projects/:slug` (full non-contact details; closed/expired accessible with status flag; `HIDDEN`/deleted return `404`) with `requirePortalEnabled('FREELANCE')`, `OD-18` projection. | — | Public + `FREELANCE` portal gating; zero private contact fields (`OD-25`, `OD-26`). | `T4.2-01` | Only `APPROVED` + `OPEN` + active-user projects appear in open search; closed/expired detail shows banner; disabled portal returns `503 PORTAL_DISABLED`. |
| **T4.2-04** | **COMPLETE:** Admin/Owner Project Moderation APIs | `GET /freelance/admin/projects`, `PATCH /freelance/admin/projects/:id/moderate`, `DELETE /freelance/admin/projects/:id`. Extend `ELIGIBLE_OWNER_NOTIFICATION_ACTIONS` in `ownerNotifications.service.js`. | — | `freelance:read`, `freelance:moderate`, `freelance:delete` + `FREELANCE` + country scope. | `T4.2-02` | Rejections require reason; Admin moderation triggers `AuditLog` + `OwnerNotification`; out-of-scope country denied (`403`). |
| **T4.2-05** | **COMPLETE:** Frontend `FreelanceService` & Public Project Pages | — | Extend `FreelanceService`; build `ProjectDirectoryComponent` (`/freelance/projects`), `ProjectPublicDetailComponent` (`/freelance/projects/:slug`), update `FreelanceLandingComponent` & `FREELANCE_ROUTES`. | `portalEnabledGuard('FREELANCE')`; loading/empty/error/responsive states. | `T4.2-03` | Public discovery, filters, pagination, and detail pages work cleanly on desktop/tablet/mobile with zero contact leakage. |
| **T4.2-06** | **COMPLETE:** Client Workspace UI (`/client/projects*`) | — | Build `ClientProjectsComponent` & `ClientProjectEditorComponent`; add `/client/projects*` routes in `app.routes.ts` and header nav link for `CLIENT`. | `authGuard`, `roleGuard(['CLIENT'])`. | `T4.2-02`, `T4.2-05` | Client can create, save draft, submit, view rejection reason, resubmit, and withdraw/close projects. |
| **T4.2-07** | **COMPLETE:** Admin/Owner Project Moderation UI (`/admin/freelance`) | — | Add **Projects** tab to `AdminFreelanceManagementComponent` with queue filters, detail modal, approve/reject/hide/restore/delete actions. | Existing `/admin/freelance` permissions & country scopes. | `T4.2-04`, `T4.2-06` | Owner and scoped Admin can moderate projects end-to-end; rejected reason modal enforced. |
| **T4.2-08** | **COMPLETE:** Automated Tests & Doc Sync | Add `backend/tests/phase4.milestone4_2.test.js` covering lifecycle, `OD-15`, `OD-18`, RBAC, country scope, `503 PORTAL_DISABLED`, OCC. | Add `frontend/src/app/phase4.milestone4_2.spec.ts`; run full backend, frontend, build, and `git diff --check`. | Full regression (`npm run check`, `npm test`, `ng test`, `ng build`). | `T4.2-01`–`T4.2-07` | All backend & frontend tests pass; docs synced accurately. |

---

## 6. Approved Phase 4.2 Decisions (`OD-24`, `OD-25`, `OD-26`)

*(Existing approved decisions `OD-15`, `OD-16`, `OD-18`, `OD-19`, `OD-22`, `OD-23` are preserved alongside these newly approved Phase 4.2 decisions.)*

1. **`OD-24` — Lightweight Optional/Auto-Initialized `ClientProfile` (APPROVED):**
   - Initialize from `User.fullName` and `User.countryCode`.
   - Client can edit profile details inline within the Client workspace.
   - Separate `ClientProfile` pre-moderation is **not** required; every submitted project must still follow `OD-15` pre-moderation.
2. **`OD-25` — Public Project Details & Contact Privacy (APPROVED):**
   - Full non-contact project details are publicly visible to guests and unapproved Freelancers.
   - Email, phone, and direct client contact information remain strictly private (`OD-18`).
   - Signed-in Freelancers may see an eligibility/readiness banner preparing for Milestone 4.3 proposals.
3. **`OD-26` — Closed / Expired Project Detail Visibility (APPROVED):**
   - Closed/expired projects remain accessible by direct URL (`/freelance/projects/:slug`) with a clear `"Closed / Expired"` status banner.
   - Closed/expired projects are excluded from default open project search.
   - `HIDDEN` and soft-deleted (`isDeleted: true`) projects must **not** be publicly accessible.
   - Preserves compatibility with future Milestone 4.3 proposal references.
