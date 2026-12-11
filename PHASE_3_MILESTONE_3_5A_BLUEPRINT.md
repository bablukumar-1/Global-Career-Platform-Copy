# Phase 3 — Milestone 3.5A Detailed Implementation Blueprint

**Project:** Global Career Platform (`GLJobFinder`)  
**Baseline:** Branch `master`, commit `8d59726` (`feat(phase-3): implement private jobs portal and employer workflows`)  
**Status:** Implemented (Milestones 3.5A-1, 3.5A-2, and 3.5A-3 Complete)  
**Stack:** Angular 19 + Tailwind CSS v3 | Node.js + Express.js (JavaScript ESM + JSDoc + Zod) | MongoDB + Mongoose  
**Budget Constraint:** ₹0 (zero paid services, APIs, or hosting)

---

## 1. Executive Summary & Scope

Milestone 3.5A closes the core Owner Control Center governance gaps identified in the Phase 3 Audit without starting Phase 4 (Freelancing Marketplace) or Phase 6 (full `AnalyticsEvents` ingestion):

1. **Part A — Owner User Management:** Full user directory, search, filtering, safe detail inspection, audit history, and transactional suspend/reactivate + session revocation, aligned with existing `users:read` and `users:suspend` RBAC keys.
2. **Part B — Live Platform Overview:** Real-time, bounded MongoDB aggregation dashboard replacing the static `AdminOverviewComponent` cards with actual database counts, status breakdowns, recent registrations, and recent administrative audit activity.
3. **Part C — Portal Management:** Owner-only master toggles for the 5 portals (`GOV`, `PRIVATE`, `FREELANCE`, `TOOLS`, `BLOG`) stored in the existing `Setting` collection (`portal_visibility`), preserving all data when disabled.

---

## 2. Part A — Owner User Management

### 2.1 Existing RBAC & Model Baseline
- `backend/src/modules/rbac/rbac.constants.js` already defines `users:read` and `users:suspend` in `ADMIN_PERMISSIONS`.
- `backend/src/models/user.model.js` defines `roleCode` (`OWNER`, `ADMIN`, `CANDIDATE`, `EMPLOYER`, `FREELANCER`, `CLIENT`), `status` (`ACTIVE`, `SUSPENDED`, `DELETED`), `isEmailVerified`, `lastLoginAt`, `isDeleted`, `createdAt`, `updatedAt`, and `toSafeUser()`.
- **Important Schema Observation & Approved Decision (`OD-11`):** Add optional nullable `User.countryCode` (`^[A-Z]{2}$`, uppercase, default `null`) captured/validated during registration. Owner User Management filters strictly by `User.countryCode` (without deriving country from `Employer` or `JobSeekerProfile`). Existing users without `countryCode` remain backward-compatible.

### 2.2 Functional Requirements
- **Paginated User Listing (`/admin/users`):**
  - Default `page = 1`, `limit = 20` (max `100`).
  - Search `q` (case-insensitive escaped regex on `fullName` and `email`).
  - Filters: `roleCode`, `status` (`ACTIVE`, `SUSPENDED`), `countryCode` (per `OD-11`), `registeredFrom` / `registeredTo` (ISO dates on `createdAt`).
- **User Detail View (Modal or `/admin/users/:id`):**
  - Displays safe fields only: `id`, `fullName`, `email`, `phone`, `roleCode`, `status`, `isEmailVerified`, `lastLoginAt`, `createdAt`, `updatedAt`, `version`.
  - If `EMPLOYER`: safe `Employer` summary (`companyName`, `countryCode`, `verificationStatus`).
  - If `CANDIDATE`: safe `JobSeekerProfile` summary (`preferredCountries`, `experienceYears`) and application count.
  - Active session count (`Session.countDocuments({ userId, revokedAt: null, expiresAt: { $gt: now } })`) — never token hashes or secrets.
  - Relevant `AuditLog` entries (`{ $or: [{ actorId: targetId }, { resourceType: 'User', resourceId: targetId }] }`, limit `50`, sorted `createdAt: -1`).
- **Account Actions (with Confirmation Dialog):**
  - **Suspend Account:** Requires confirmation and optional/recommended `reason` (min 5 chars). Sets `status = 'SUSPENDED'` and revokes all active `Session` documents inside a MongoDB transaction.
  - **Reactivate Account:** Requires confirmation. Sets `status = 'ACTIVE'` (does not auto-create sessions; user must sign in again).
  - **Revoke Active Sessions:** Reuses/integrates `POST /api/v1/owner/users/:id/revoke-sessions`.

### 2.3 Strict Security Rules
1. **Owner Supremacy & Hierarchy Protection:**
   - `OWNER` accounts **must never** appear in delegated `ADMIN` user listings, detail views, or mutation targets (`403 OWNER_PROTECTED` if targeted).
   - Delegated `ADMIN`s with `users:read` / `users:suspend` **must not** view, suspend, reactivate, or modify other `ADMIN` accounts (`403 FORBIDDEN` — only `OWNER` manages `ADMIN`s via `/api/v1/owner/admins`).
   - Standard users (`CANDIDATE`, `EMPLOYER`, `FREELANCER`, `CLIENT`) receive `403 FORBIDDEN` on all management APIs.
2. **Self-Lockout & Last-Owner Protection:**
   - Reject any suspension targeting `req.user.id` (`400 CANNOT_SUSPEND_SELF`).
   - Reject any suspension/deletion of an `OWNER` account (`403 OWNER_PROTECTED`), guaranteeing the last active `OWNER` can never be suspended.
3. **Zero Secret Exposure:**
   - Never return `passwordHash`, `failedLoginAttempts`, `lockUntil`, `refreshTokenHash`, `previousTokenHash`, `replacedByTokenHash`, or password reset token hashes. Always project explicitly or pass through `toSafeUser()`.
4. **Immediate Session Revocation on Suspension:**
   - Inside a Mongoose transaction (`dbSession.withTransaction`):
     1. Update `target.status = 'SUSPENDED'` with OCC (`version`).
     2. Run `Session.updateMany({ userId: target._id, revokedAt: null }, { $set: { revokedAt: now, revokedReason: 'ACCOUNT_SUSPENDED' } }, { session: dbSession })`.
     3. Write immutable `AuditLog` (`USER_SUSPENDED` with `beforeSnapshot`, `afterSnapshot`, `reason`).
   - Because `authenticate` (`backend/src/middlewares/auth.middleware.js`) queries `User.findById(payload.sub)` on every request and rejects `user.status !== 'ACTIVE'`, existing access tokens fail immediately with `401 ACCOUNT_INACTIVE`, and refresh tokens fail because all sessions are revoked.

---

## 3. Part B — Live Platform Overview

### 3.1 Real-Data Aggregation Strategy
Replace the static cards in `AdminOverviewComponent` with live, bounded MongoDB queries via `GET /api/v1/owner/overview` (`OWNER`-only by default per approved `OD-12`; `ADMIN` has no default access, with future explicit `analytics:read` delegation supported separately with sensitive-metric restrictions).

**Metrics Returned (Actual Database Data Only — Never Fake/Placeholder):**
1. **User Metrics (`User` `$facet` aggregation on `{ isDeleted: false }`):**
   - `totalUsers`
   - `byStatus`: `{ ACTIVE, SUSPENDED }`
   - `byRole`: `{ OWNER, ADMIN, CANDIDATE, EMPLOYER, FREELANCER, CLIENT }` (explicitly surfacing `CANDIDATE`, `EMPLOYER`, `ADMIN` counts)
2. **Government Portal Metrics (`GovernmentPost` `$facet` aggregation on `{ isDeleted: false }`):**
   - `byPostType`: counts for `JOB`, `RESULT`, `ADMIT_CARD`, `ANSWER_KEY`, `SCHOLARSHIP`, `ADMISSION`, `EXAM_CALENDAR`, `NOTIFICATION`
   - `byStatus`: counts for `DRAFT`, `PENDING_VERIFICATION`, `VERIFIED`, `REJECTED`, `PUBLISHED`, `EXPIRED`, `ARCHIVED`
   - `pendingVerificationCount` (`PENDING_VERIFICATION`)
   - `activePublishedCount` (`PUBLISHED` and `(expiresAt == null || expiresAt > now)`)
   - `expiredCount` (`EXPIRED` or `PUBLISHED` with `expiresAt <= now`)
3. **Private Jobs Metrics (`Job` `$facet` aggregation on `{ isDeleted: false }`):**
   - `byPublicationStatus`: counts for `DRAFT`, `PENDING_REVIEW`, `APPROVED`, `REJECTED`, `PUBLISHED`, `EXPIRED`, `ARCHIVED`
   - `pendingVerificationCount` (`verificationStatus: 'PENDING'` or `publicationStatus: 'PENDING_REVIEW'`)
   - `activePublishedCount` (`PUBLISHED`, `VERIFIED`, non-expired)
   - `expiredCount` (`EXPIRED` or `PUBLISHED` with `expiresAt <= now`)
4. **Engagement Integrity Metrics (Clear Distinction):**
   - `totalJobApplyClicks`: sum of `Job.applyClickCount` (explicitly labeled **"External/Apply Clicks"**)
   - `confirmedInternalApplications`: count of `JobApplication` with `{ isDeleted: false, applyMode: 'INTERNAL', status: 'SUBMITTED' }`
   - `externalLinksOpened`: count of `JobApplication` with `{ isDeleted: false, applyMode: 'EXTERNAL', status: 'APPLICATION_LINK_OPENED' }`
   - *Never* combine apply clicks with confirmed internal applications.
5. **Bounded Recent Activity Lists (max 10 items each):**
   - `recentRegistrations`: `User.find({ isDeleted: false }).sort({ createdAt: -1 }).limit(10)` mapped through safe projection (`id`, `fullName`, `email`, `roleCode`, `status`, `createdAt`).
   - `recentAdminActivities`: `AuditLog.find({ actorRole: { $in: ['OWNER', 'ADMIN'] } }).sort({ createdAt: -1 }).limit(10)` (safe fields only).

### 3.2 Performance & Query Guardrails
- Optional `days` query filter (`7 | 30 | 90 | all`, default `all`) applies only to `createdAt`-indexed fields (`recentRegistrations`, `recentAdminActivities`, and windowed registration counts) where timestamps are reliable.
- All aggregations filter `{ isDeleted: false }` first to hit existing compound indexes, use `$facet` to minimize collection round-trips, and enforce hard `.limit(10)` on recent lists.
- Never load full collections into Node.js memory.

---

## 4. Part C — Portal Management

### 4.1 Storage Design (Reusing `Setting` + `PORTAL_SCOPES`)
- Reuse the existing `Setting` model (`backend/src/models/setting.model.js`) with canonical key `portal_configs` (`isPublic: true`) rather than creating a redundant `Portals` collection.
- Align keys strictly with `PORTAL_SCOPES` (`['GOV', 'PRIVATE', 'FREELANCE', 'TOOLS', 'BLOG']`):
  ```json
  {
    "GOV":       { "enabled": true,  "label": "Government Jobs", "maintenanceMessage": "" },
    "PRIVATE":   { "enabled": true,  "label": "Private Jobs",    "maintenanceMessage": "" },
    "FREELANCE": { "enabled": false, "label": "Freelancing",     "maintenanceMessage": "Coming in Phase 4." },
    "TOOLS":     { "enabled": false, "label": "Career Tools",    "maintenanceMessage": "Coming in Phase 5." },
    "BLOG":      { "enabled": false, "label": "Career Blog",     "maintenanceMessage": "Coming in Phase 5." }
  }
  ```
- If `portal_configs` has not been saved in `settings` yet, `getPortalConfigs()` returns the safe default map without mutating the database.

### 4.2 Behaviour When a Portal Is Disabled
- **Data Preservation:** Disabling a portal **never** deletes, archives, or mutates any `GovernmentPost`, `Job`, `Employer`, `JobApplication`, or `AlertSubscription` documents.
- **Public Routes & Navigation:**
  - Frontend `SiteContextService` loads `GET /api/v1/portals/status` on startup.
  - Header/footer navigation hides or marks disabled portals; navigating directly to a disabled portal route (e.g., `/jobs` or `/gov`) renders a clean **Portal Unavailable / Maintenance** notice (`maintenanceMessage`) instead of crashing.
- **Public APIs & Alert Ticker:**
  - Public endpoints for a disabled portal (`/api/v1/gov/*` when `GOV.enabled === false`, `/api/v1/jobs` public endpoints when `PRIVATE.enabled === false`) return `503 PORTAL_DISABLED` with the Owner's `maintenanceMessage`.
  - `getTickerAlerts()` in `alerts.service.js` filters out alerts belonging to disabled portals so disabled portal items do not appear in the global ticker.
- **Admin / Owner Publishing Behaviour (Approved `OD-13`):**
  - Owner and delegated Admins retain access to view and manage existing records inside `/admin/*`.
  - New publishing and publishing-related actions (`PUBLISH`, `UNPUBLISH`, `VERIFY_SOURCE`/`APPROVE` toward publishing) on a disabled portal are blocked while disabled, and all existing data is preserved.
- **Access & Audit:**
  - Only `OWNER` can update `portal_configs` (`403 FORBIDDEN` for `ADMIN` and standard users).
  - Updates use OCC (`version`) inside a MongoDB transaction and write `PORTAL_CONFIG_UPDATED` to `AuditLog` with `beforeSnapshot` and `afterSnapshot`.

---

## 5. Part D — UI/UX Design (Owner Control Center)

- **Design System:** Preserves existing white (`#ffffff`), slate/navy (`slate-900`), indigo (`indigo-700`), and orange (`orange-600`) palette, `.surface-card`, `.btn-primary`, `.btn-secondary`, `.btn-accent`, `.badge-primary`, `.badge-accent`, `.form-input`.
- **Component Separation:** Every Angular component strictly uses separate `.ts`, `.html`, and `.css` files (`templateUrl` / `styleUrl`).
- **Sidebar Navigation (`AdminLayoutComponent`):**
  - Add `User Management` (`/admin/users`, visible for `OWNER` or `ADMIN` with `users:read`).
  - Add `Portal Management` (`/admin/portals`, visible for `OWNER` only).
- **Live Overview (`/admin`):**
  - Responsive 4-column summary card grid (Users, Gov Posts, Private Jobs, Applications/Clicks), status breakdown panels, and 2-column recent registrations + recent admin audit activity tables, with loading, empty, and error-retry states.
- **User Management (`/admin/users`):**
  - Filter bar (search, role, status, registration date range) + responsive paginated table + User Detail modal (profile, safe linked Employer/Seeker summary, active session count, audit history) + Confirmation modal for Suspend / Reactivate / Revoke Sessions.
- **Portal Management (`/admin/portals`):**
  - 5 portal cards (`GOV`, `PRIVATE`, `FREELANCE`, `TOOLS`, `BLOG`) with current status badge, toggle switch, customizable maintenance message, and confirmation prompt before disabling an active portal (`GOV` or `PRIVATE`).

---

## 6. Part E — Database & API Design

### 6.1 Proposed Endpoints

| Method | URL | Auth / RBAC | Query / Body (Zod) | Response (`200`) | Errors | Audit Log |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/users` | `authenticate` + `authorizePermission('users:read')` | Query: `q`, `roleCode`, `status`, `registeredFrom`, `registeredTo`, `page`, `limit` | `{ items: SafeUser[], meta }` (`OWNER` excluded for `ADMIN`; `ADMIN` excluded for `ADMIN`) | `400`, `401`, `403` | Optional read log on sensitive filter/export |
| `GET` | `/api/v1/admin/users/:id` | `authenticate` + `authorizePermission('users:read')` | Params: `id` (ObjectId) | `{ user: SafeUser, linkedProfile, activeSessionCount, auditLogs }` | `400`, `401`, `403`, `404` | — |
| `PATCH` | `/api/v1/admin/users/:id/status` | `authenticate` + `authorizePermission('users:suspend')` | Params: `id`; Body: `{ status: 'ACTIVE' \| 'SUSPENDED', reason?: string, version?: number }` | `{ user: SafeUser, revokedSessionsCount }` | `400` (self-suspend), `403` (`OWNER_PROTECTED` / `ADMIN_PROTECTED`), `404`, `409` (OCC) | `USER_SUSPENDED` / `USER_REACTIVATED` |
| `GET` | `/api/v1/owner/overview` | `authenticate` + `requireOwner()` | Query: `days?: '7' \| '30' \| '90' \| 'all'` | `{ users, govPosts, privateJobs, applications, recentRegistrations, recentAuditLogs }` | `400`, `401`, `403` | — |
| `GET` | `/api/v1/portals/status` | Public | None | `{ portals: Record<PortalCode, { enabled, label, maintenanceMessage }> }` | `500` | — |
| `GET` | `/api/v1/owner/portals` | `authenticate` + `requireOwner()` | None | `{ portals, version }` | `401`, `403` | — |
| `PUT` | `/api/v1/owner/portals` | `authenticate` + `requireOwner()` | Body: `{ portals: { GOV, PRIVATE, FREELANCE, TOOLS, BLOG }, version?: number }` | `{ portals, version }` | `400`, `401`, `403`, `409` (OCC) | `PORTAL_CONFIG_UPDATED` |

### 6.2 MongoDB Indexes
- Existing indexes on `User` (`email` unique, `{ roleCode, status, isDeleted }`, `unique_active_owner`), `Session` (`{ userId, revokedAt, expiresAt }`), `Setting` (`key` unique), `GovernmentPost`, `Job`, `JobApplication`, and `AuditLog` already cover most queries.
- **Recommended New Indexes (to add during Milestone 3.5A implementation):**
  - `User`: `{ isDeleted: 1, createdAt: -1 }` (supports date-range filtering & recent registrations).
  - `AuditLog`: `{ resourceType: 1, resourceId: 1, createdAt: -1 }` and `{ actorRole: 1, createdAt: -1 }` (supports fast user detail audit history & recent Owner/Admin activity).

---

## 7. Part F — Testing & Security Plan

- **Backend Integration Tests (`node --test` + `supertest`):**
  - `OWNER` lists, filters, paginates, inspects, suspends, and reactivates `CANDIDATE`/`EMPLOYER`; active `Session`s are revoked and subsequent `/me` or `/auth/refresh` calls fail immediately (`401`).
  - `ADMIN` with `users:read` + `users:suspend` cannot see or target `OWNER` or other `ADMIN` accounts (`403`).
  - Self-suspension (`400`) and `OWNER` suspension (`403`) are blocked.
  - `passwordHash`, tokens, and lock internals are never present in responses.
  - Overview aggregations match exact seeded counts (`User`, `GovernmentPost`, `Job`, `JobApplication`) and separate `applyClickCount` from `SUBMITTED` applications.
  - Portal disable (`GOV`/`PRIVATE`) returns `503 PORTAL_DISABLED` on public routes, removes items from `/api/v1/alerts/ticker`, preserves all DB records, and rejects `ADMIN` mutations (`403`).
- **Frontend Unit Tests (`ng test --watch=false --browsers=ChromeHeadless`):**
  - `AdminOverviewComponent` renders real metrics, loading, empty, and error states.
  - `AdminUsersManagementComponent` renders filters, detail modal, and confirmation dialogs for suspend/reactivate.
  - `AdminPortalsManagementComponent` enforces Owner-only access and confirmation before disabling a portal.
- **Build & Diff Checks:** `npm run check`, `npm run build`, `git diff --check`.
- **Manual Browser Checklist:** Verify sidebar links, mobile responsiveness, suspending a test candidate in one browser and confirming immediate session invalidation, toggling a portal off/on and checking public route + ticker + data preservation.

---

## 8. Part G — Phased Implementation Breakdown

| Sub-Milestone | Exact Scope | Likely Files / Modules | DB / API Changes | Risks & Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- |
| **3.5A-1: Owner User Management** | User list/filter/detail/suspend/reactivate backend + `/admin/users` UI | `backend/src/modules/users/` (or `admin-users/`), `user.model.js` (index), `admin.routes.ts`, `admin-layout.component.ts`, `admin/users/` | `GET /api/v1/admin/users`, `GET /api/v1/admin/users/:id`, `PATCH /api/v1/admin/users/:id/status` | **Risk:** Admin targeting Owner/Admin. **Criteria:** 403 enforced, sessions revoked atomically, tests pass. |
| **3.5A-2: Live Platform Overview** | Real MongoDB aggregation endpoint + `AdminOverviewComponent` upgrade | `backend/src/modules/owner/owner.{routes,controller,service}.js`, `admin-overview.component.{ts,html,css}` | `GET /api/v1/owner/overview` | **Risk:** Slow unbounded queries. **Criteria:** Bounded `$facet` + `.limit(10)`, zero fake numbers, tests pass. |
| **3.5A-3: Portal Management** | `portal_configs` in `Setting`, public status endpoint, ticker/route guards, `/admin/portals` UI | `settings.service.js`, `owner.routes.js`, `alerts.service.js`, `gov.routes.js`, `jobs.routes.js`, `site-context.service.ts`, `admin/portals/` | `GET /api/v1/portals/status`, `GET/PUT /api/v1/owner/portals` | **Risk:** Accidental data loss or broken UI on disable. **Criteria:** 0 records deleted, clean maintenance UI, tests pass. |


---

## 9. Planned Enhancement — Owner Activity Alerts & Notification Center (Approved Planning, Not Yet Implemented)

- **Classification:** Phase 3 Owner Control Center enhancement (approved planning requirement; **not yet implemented**).
- **Preserved Existing Baseline:** Live Owner Overview (`GET /api/v1/owner/overview`, Milestone 3.5A-2) continues to report `User.countryCode` registered-user breakdowns (`IN`, `US`, `AE`, `GB`, `RU`, Other, Unknown) separately from future Phase 6 visitor analytics.
- **Confirmed Header & Navigation Behavior (`OWNER`-Only):**
  - Display a notification **Bell icon** with an **unread count badge** in the Owner Dashboard navigation/header across both **desktop and mobile** layouts.
  - Clicking the Bell icon navigates **directly to `/admin/notifications`** — **no dropdown or popover**.
  - Unread badge refreshes automatically when notification read status changes (`Mark as Read` / `Mark All as Read`) and when new alerts arrive.
- **Confirmed Notification Center Page (`/admin/notifications`, `OWNER`-Only):**
  - Displays separate **Total Alerts** and **Unread Alerts** summary counts.
  - Provides **All** and **Unread** views.
  - Filters: **Admin** and **Employer** actor role filters, plus **country**, **portal**, **date**, and **action** filters.
  - Notification detail inspection with safe `beforeSnapshot`/`afterSnapshot` diffs, `reason` (where applicable), and direct navigation to the affected record.
  - Actions: **Mark as Read** and **Mark All as Read**.
- **Monitored Actors:** `ADMIN` and `EMPLOYER` successful mutations only. Ordinary `CANDIDATE`, `FREELANCER`, and `CLIENT` activity is **excluded**.
- **Architecture & Security:**
  - Reuses the existing immutable `AuditLog` collection without duplicating audit history or mutating `AuditLog` entries.
  - Read/unread state is stored **separately** from immutable `AuditLog` records (exact schema/watermark mechanism remains unresolved under `OD-20`).
  - `OWNER`-only backend and frontend access; never exposes passwords, tokens, refresh tokens, or sensitive personal data; ₹0 budget (no paid notification services or APIs).
