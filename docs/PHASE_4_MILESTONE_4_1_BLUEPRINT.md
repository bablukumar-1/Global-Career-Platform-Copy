# Global Career Platform — Phase 4.1 Implementation Blueprint
## Freelancer Profiles & Public Directory

**Project:** Global Career Platform (`GLJobFinder`)  
**Branch / Baseline:** `master` @ `b41869c` (Phase 3 completed and committed)  
**Document Status:** IMPLEMENTED (Phase 4.1 Complete — `OD-22` PRE-MODERATION & `OD-23` HTTPS URLs Only approved and implemented; awaiting Owner review & commit approval)  
**Budget Constraint:** ₹0 (Zero paid services, external upload SaaS, or paid APIs)  
**Stack:** Angular 19 + Tailwind CSS v3 (separate `.ts`, `.html`, `.css`) | Node.js + Express.js (JavaScript ESM + JSDoc + Zod) | MongoDB + Mongoose  

---

## 1. Scope & Strict Boundaries

### In Scope (Milestone 4.1)
1. Authenticated `FREELANCER` profile creation, editing, completeness tracking, visibility toggle, and portfolio/work-sample management.
2. Public Freelancer Directory (`/freelance/freelancers`) with search, multi-criteria filters, sorting, and pagination.
3. Public Freelancer Profile detail page (`/freelance/freelancers/:username`) respecting `OD-18` contact privacy.
4. Owner/Admin moderation & listing controls for Freelancer profiles (`/admin/freelance` initial directory moderation tab) enforcing `freelance:read`, `freelance:moderate`, `freelance:delete`, and `FREELANCE` + country scopes.
5. `FREELANCE` portal availability integration (`503 PORTAL_DISABLED` + navigation hiding per `OD-13`).

### Out of Scope (Deferred to Milestones 4.2–4.5)
- Client Project posting, pre-moderation, and public project listings (Milestone 4.2).
- Freelancer proposals, bidding, withdrawal, and transactional acceptance (Milestone 4.3).
- Project lifecycle progress tracking, completion, and in-app `Notification` inbox (Milestone 4.4).
- Double-blind `ProjectReview` ratings/reviews (Milestone 4.5).
- `ClientProfile` full workspace (if needed before 4.2, only lightweight placeholder or deferred to 4.2).

---

## 2. Existing Architecture Findings & Reusable Foundations

| Area | Existing Implementation | Reuse Strategy in Phase 4.1 |
|---|---|---|
| **Auth & Roles** | `backend/src/modules/rbac/rbac.constants.js` defines `ROLES.FREELANCER` and `ROLES.CLIENT` in `PUBLIC_REGISTER_ROLES`; `User` enforces single `roleCode` per account. | Reuse `authenticate`, `requireRole(['FREELANCER'])`, `requireOwner()`, and `requirePermission(...)`. |
| **Admin RBAC** | `ADMIN_PERMISSIONS` already includes `freelance:read`, `freelance:moderate`, `freelance:delete`; `PORTAL_SCOPES` includes `'FREELANCE'`. | Enforce `freelance:read`, `freelance:moderate`, `freelance:delete` + `delegatedScope.portals` (`'FREELANCE'`) + `delegatedScope.countries`. |
| **Portal Gating** | `assertPortalEnabled('FREELANCE')`, `portalEnabledGuard('FREELANCE')`, and `/admin/portals` toggle (`OD-13`). | Gate public `/api/v1/freelance/freelancers*` with `requirePortalEnabled('FREELANCE')` and `/freelance*` routes with `portalEnabledGuard('FREELANCE')`. |
| **Shared Taxonomies** | `Location` (country/state/city hierarchy with `ancestorIds`), `Category` (`portalScope: ['FREELANCE']`), `Skill` (`skills` collection). | Reference `Category` (`categoryIds`), `Skill` (`skillIds`), and `Location` (`locationId` / `countryCode`) via `ObjectId`s instead of duplicating strings. |
| **Security & Audit** | `sanitizeJobHtml`, `validateRequest` (Zod), `AppError`, `createAuditLog`, `OwnerNotification` (`ownerNotifications.service.js`). | Sanitize bio/descriptions, validate all inputs with Zod, audit all profile moderation/visibility/admin mutations. |
| **Frontend Shared UI** | `ListingCardComponent`, `PaginationComponent`, `LoadingStateComponent`, `EmptyStateComponent`, `ErrorStateComponent`, `HeaderComponent`, `ThemeService`. | Reuse shared components and `.page-hero` / `.surface-card` / `.table-shell` tokens; keep Dark Mode restricted strictly to Owner/Admin dashboard headers. |

---

## 3. Freelancer Profile Structure

A `FreelancerProfile` represents the public-facing professional identity of a `FREELANCER` user:

1. **Identity & Handle:**
   - `displayName` (2–120 chars; initialized from `User.fullName`, editable independently).
   - `username` (unique, lowercase alphanumeric + hyphens `^[a-z0-9][a-z0-9-]{2,39}$`, reserved words blocked e.g. `admin`, `owner`, `me`, `profile`, `search`).
   - `profilePhotoUrl` (optional HTTPS URL or validated local asset path per `OD-23`; never raw data-URI XSS; safe initials fallback in UI).
   - `headline` (10–140 chars, e.g., *"Full-Stack Angular & Node.js Engineer"*).
2. **Geography (`Location` Hierarchy):**
   - `countryCode` (required ISO 2-letter uppercase `^[A-Z]{2}$`).
   - `locationId` (optional `ObjectId` ref `Location` representing city/state/region; server resolves/stores `locationAncestors` or queries `Location` subtree).
3. **Professional Details:**
   - `bio` / description (50–4000 chars, sanitized HTML/plain text via `sanitizeJobHtml`).
   - `experienceYears` (integer `0–60`).
   - `categoryIds[]` (1–5 `ObjectId` refs to `Category` scoped to `FREELANCE`).
   - `skillIds[]` (1–20 `ObjectId` refs to `Skill`).
   - `languages[]` (up to 10 items: `{ name, proficiency: 'BASIC' | 'CONVERSATIONAL' | 'FLUENT' | 'NATIVE' }`).
4. **Pricing & Availability:**
   - `pricingModel`: `'HOURLY' | 'FIXED' | 'BOTH'`.
   - `hourlyRate` (nullable number `>= 0`, required if `pricingModel` is `'HOURLY'` or `'BOTH'`).
   - `fixedStartingPrice` (nullable number `>= 0`, required if `pricingModel` is `'FIXED'` or `'BOTH'`).
   - `currency`: `'USD' | 'INR' | 'AED' | 'GBP' | 'RUB' | 'EUR'` (default `'USD'`).
   - `availabilityStatus`: `'AVAILABLE' | 'BUSY' | 'UNAVAILABLE'` (default `'AVAILABLE'`).
5. **Portfolio & Work Samples (Bounded Array, Max 10):**
   - `{ title, description, projectUrl, repositoryUrl, imageUrl, skillsUsed[] }`.
   - Every URL validated strictly as `http:`/`https:` (reject `javascript:`, `data:`, `vbscript:`).
6. **Education & Certifications (Bounded Arrays, Max 10 each):**
   - `education[]`: `{ institution, degree, fieldOfStudy, startYear, endYear }`.
   - `certifications[]`: `{ name, issuer, issueYear, credentialUrl }`.

---

## 4. Public Freelancer Directory & Detail Page

### Directory (`/freelance/freelancers`)
- **Cards:** Reuse/extend `ListingCardComponent` (or a dedicated `FreelancerCardComponent` built on `.surface-card-interactive` tokens) displaying: profile photo or deterministic initials avatar, `displayName`, `@username`, `headline`, verified/moderation badge, `countryCode` + `locationLabel`, `experienceYears`, top 4 skills (`+N more`), availability pill (`AVAILABLE` / `BUSY`), starting rate + currency, and `View Profile` link.
- **Search:** Keyword `q` matching `displayName`, `username`, `headline`, `bio`, or matched `Skill.name` (regex-escaped, max 100 chars).
- **Filters:**
  - `countryCode` (All Countries or `IN`, `US`, `AE`, `GB`, `RU`, etc.)
  - `locationId` (subtree-aware via `Location.ancestorIds`)
  - `categoryId` (`FREELANCE` categories)
  - `skillIds` (comma-separated ObjectIds, up to 10)
  - `minExperience` / `maxExperience`
  - `availabilityStatus` (`AVAILABLE`, `BUSY`)
  - `maxRate` + `currency`
- **Sorting:** `newest` (default `updatedAt`/`publishedAt`), `experience_desc`, `rate_asc`, `rate_desc`, `rating_desc` (uses `ratingAverage` populated in Milestone 4.5; defaults cleanly to `0`).
- **Pagination:** `page` (min `1`), `limit` (default `12`, max `30`), standard `{ items, meta }`.

### Public Profile (`/freelance/freelancers/:username`)
- Displays complete public profile, location, categories, skills, languages, pricing, availability, portfolio cards, education, certifications, and placeholder `"Reviews (0) — Completed project reviews will appear here"` (no fake reviews).
- **Strict `OD-18` Contact Privacy:** Never displays `User.email`, `User.phone`, WhatsApp, Telegram, or personal contact fields on public directory or profile responses.

---

## 5. Business Rules

1. **One Profile Per User:** Enforced at database level via unique `{ userId: 1 }` on `freelancer_profiles`.
2. **Role Separation (`FREELANCER` vs `CLIENT`):** Existing `User` model stores a single `roleCode`. Only `FREELANCER` users can create/edit a `FreelancerProfile`. `CLIENT` users browse the directory (and in Milestone 4.2+ manage `ClientProfile` and `Project`s). Users wishing to act as both roles must use separate accounts unless multi-role support is explicitly approved later.
3. **Completeness & Public Visibility:**
   - Profile stores `isComplete` (computed server-side: requires `displayName`, `username`, `headline`, `bio` >= 50 chars, `countryCode`, `categoryIds.length >= 1`, `skillIds.length >= 1`, and valid pricing when `AVAILABLE`).
   - Incomplete profiles (`isComplete: false`) can be saved as drafts by the freelancer (`GET/PUT /freelance/freelancer/profile`) but are **never** returned in public directory or detail endpoints.
   - Freelancer controls `isPublic` (`true`/`false`) to hide/show their completed profile in the directory.
4. **Moderation & Approval (`OD-22` Pending Owner Confirmation):**
   - **Recommended Policy:** Support `moderationStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'HIDDEN'` (default `'APPROVED'` if post-moderation is chosen, or `'PENDING'` if pre-moderation is chosen per `OD-22`).
   - Only `moderationStatus === 'APPROVED'`, `isComplete === true`, `isPublic === true`, `isDeleted === false`, AND owner `User.status === 'ACTIVE'` profiles appear publicly.
5. **Suspended Users:** Public directory/detail queries join/filter against `User.status === 'ACTIVE'` (and `User.isDeleted === false`), or sync suspension state so suspended users are immediately hidden from public search/directory.
6. **Disabled `FREELANCE` Portal (`OD-13`):**
   - Public `/api/v1/freelance/freelancers*` endpoints return `503 PORTAL_DISABLED`.
   - Public navigation hides Freelancing links for non-Owner roles.
   - Authenticated `FREELANCER` retains read/draft edit access to own profile, while Owner/Admin retain moderation/read access (`/admin/freelance`), and existing data is preserved.
7. **Admin & Owner Governance:**
   - `OWNER` has unrestricted moderation/hide/restore/delete authority.
   - `ADMIN` requires `freelance:read` (list/inspect), `freelance:moderate` (approve/reject/hide), `freelance:delete` (soft-delete) AND matching `delegatedScope.portals` (`'FREELANCE'`) + `delegatedScope.countries` (`countryCode`).

---

## 6. Database Schema Plan (`FreelancerProfile` — Planning Only)

**Collection:** `freelancer_profiles`  
**Options:** `{ timestamps: true, versionKey: '__v', optimisticConcurrency: true }`

| Field | Type / Constraint | Notes |
|---|---|---|
| `userId` | `ObjectId`, ref `User`, required | Unique index `{ userId: 1 }` |
| `username` | `String`, lowercase, trim, `^[a-z0-9][a-z0-9-]{2,39}$`, required | Unique index `{ username: 1 }` |
| `displayName` | `String`, trim, 2–120 chars, required | Shown on cards & profile |
| `profilePhotoUrl` | `String`, trim, max 500, default `null` | Safe HTTPS/local URL (`OD-23`) |
| `headline` | `String`, trim, max 140, default `''` | Professional headline |
| `bio` | `String`, trim, max 4000, default `''` | Sanitized with `sanitizeJobHtml` |
| `countryCode` | `String`, uppercase, `^[A-Z]{2}$`, required | Indexed for directory & Admin scope |
| `locationId` | `ObjectId`, ref `Location`, default `null` | City/State reference |
| `experienceYears` | `Number`, min `0`, max `60`, default `0` | Integer years |
| `categoryIds` | `[ObjectId]`, ref `Category`, max 5 | `FREELANCE`-scoped categories |
| `skillIds` | `[ObjectId]`, ref `Skill`, max 20 | Indexed for skill filtering |
| `languages` | `[{ name, proficiency }]`, max 10 | `BASIC \| CONVERSATIONAL \| FLUENT \| NATIVE` |
| `pricingModel` | `String`, enum `['HOURLY', 'FIXED', 'BOTH']`, default `'HOURLY'` | Pricing mode |
| `hourlyRate` | `Number`, min `0`, default `null` | Nullable |
| `fixedStartingPrice` | `Number`, min `0`, default `null` | Nullable |
| `currency` | `String`, enum `['USD', 'INR', 'AED', 'GBP', 'RUB', 'EUR']`, default `'USD'` | Pricing currency |
| `availabilityStatus` | `String`, enum `['AVAILABLE', 'BUSY', 'UNAVAILABLE']`, default `'AVAILABLE'` | Availability badge |
| `portfolioItems` | `[{ title, description, projectUrl, repositoryUrl, imageUrl, skillsUsed }]`, max 10 | Validated HTTP/HTTPS URLs |
| `education` | `[{ institution, degree, fieldOfStudy, startYear, endYear }]`, max 10 | Optional |
| `certifications` | `[{ name, issuer, issueYear, credentialUrl }]`, max 10 | Optional |
| `isComplete` | `Boolean`, default `false` | Server-computed completeness flag |
| `isPublic` | `Boolean`, default `true` | Freelancer visibility preference |
| `moderationStatus` | `String`, enum `['PENDING', 'APPROVED', 'REJECTED', 'HIDDEN']`, default per `OD-22` | Admin/Owner moderation gate |
| `moderationNote` | `String`, max 500, default `null` | Reason for reject/hide |
| `moderatedBy` | `ObjectId`, ref `User`, default `null` | Actor reference |
| `moderatedAt` | `Date`, default `null` | Timestamp |
| `completedProjectsCount` | `Number`, default `0`, min `0` | Updated in Milestone 4.4 |
| `ratingAverage` | `Number`, default `0`, min `0`, max `5` | Updated in Milestone 4.5 |
| `ratingCount` | `Number`, default `0`, min `0` | Updated in Milestone 4.5 |
| `isDeleted` | `Boolean`, default `false` | Soft-delete flag |
| `deletedAt` | `Date`, default `null` | Soft-delete timestamp |

### Proposed Indexes
1. `{ userId: 1 }` — `unique: true` (one profile per user).
2. `{ username: 1 }` — `unique: true` (canonical public URL handle).
3. `{ isDeleted: 1, isPublic: 1, isComplete: 1, moderationStatus: 1, countryCode: 1, availabilityStatus: 1, updatedAt: -1 }` — primary public directory query & sort index.
4. `{ skillIds: 1, isDeleted: 1, isPublic: 1, moderationStatus: 1 }` — skill filter index.
5. `{ categoryIds: 1, isDeleted: 1, isPublic: 1, moderationStatus: 1 }` — category filter index.
6. `{ moderationStatus: 1, countryCode: 1, isDeleted: 1, updatedAt: -1 }` — Admin moderation queue index.

---

## 7. REST API Specifications (`/api/v1/freelance`)

All endpoints use Express Router, JSDoc comments, `validateRequest` (Zod), `AppError`, and standard `{ success, data, meta? }` envelopes.

| Method & Endpoint | Purpose | Auth & RBAC | Validation & Behaviour |
|---|---|---|---|
| `GET /api/v1/freelance/freelancers` | Public directory listing | Public + `requirePortalEnabled('FREELANCE')` | Zod query (`q`, `countryCode`, `locationId`, `categoryId`, `skillIds`, `minExperience`, `maxExperience`, `availabilityStatus`, `maxRate`, `currency`, `sort`, `page`, `limit`). Filters active, complete, public, approved, non-suspended users. Strips email/phone/tokens (`OD-18`). |
| `GET /api/v1/freelance/freelancers/check-username/:username` | Live username availability check | `authenticate` + `requireRole(['FREELANCER'])` | Zod param (`username`). Returns `{ available: boolean, reason?: string }` checking reserved words & uniqueness. |
| `GET /api/v1/freelance/freelancers/:username` | Public freelancer profile detail | Public + `requirePortalEnabled('FREELANCE')` | Zod param (`username`). Returns full public profile + populated `Location`, `Category`, `Skill`. Returns `404` if incomplete, private, hidden, rejected, deleted, or user suspended. |
| `GET /api/v1/freelance/freelancer/profile` | Fetch own freelancer profile | `authenticate` + `requireRole(['FREELANCER'])` | Returns `{ profile, completenessMissingFields[] }` (or `null` if not yet created). Works even if `FREELANCE` portal is disabled (`OD-13`). |
| `PUT /api/v1/freelance/freelancer/profile` | Create or upsert own profile | `authenticate` + `requireRole(['FREELANCER'])` | Zod body validation + `sanitizeJobHtml` on `bio` & portfolio descriptions + OCC `__v` check on updates (`409` on conflict) + `User.countryCode` / `Location` validation + `AuditLog` entry. |
| `PATCH /api/v1/freelance/freelancer/profile/visibility` | Toggle `isPublic` / `availabilityStatus` | `authenticate` + `requireRole(['FREELANCER'])` | Zod body (`{ isPublic?: boolean, availabilityStatus?: enum }`). Rejects `isPublic: true` with `400` if `isComplete === false`. Audited. |
| `GET /api/v1/freelance/admin/profiles` | List profiles for Admin/Owner moderation | `authenticate` + `requirePermission('freelance:read')` | Enforces `FREELANCE` portal scope + delegated `countryCode` scope for `ADMIN`; unrestricted for `OWNER`. Supports status/country/search filters + pagination. |
| `PATCH /api/v1/freelance/admin/profiles/:id/moderate` | Approve, reject, hide, or restore profile | `authenticate` + `requirePermission('freelance:moderate')` | Zod params + body (`{ action: 'APPROVE' \| 'REJECT' \| 'HIDE' \| 'RESTORE', note?: string }`). Enforces country + `FREELANCE` scope; creates `AuditLog` (and eligible `OwnerNotification` when `ADMIN` acts). |
| `DELETE /api/v1/freelance/admin/profiles/:id` | Soft-delete freelancer profile | `authenticate` + `requirePermission('freelance:delete')` | Sets `isDeleted = true`, `deletedAt = now`, `isPublic = false`; creates `AuditLog`. |

---

## 8. Frontend Architecture Plan (Angular 19 + Tailwind CSS v3)

All components must use separate `.ts`, `.html`, and `.css` files and adhere to `styles.css` light/dark tokens (with Dark Mode toggle strictly absent on public, `CANDIDATE`, `EMPLOYER`, and `FREELANCER` views).

### Routes
- **Public (`app.routes.ts` under `portalEnabledGuard('FREELANCE')`):**
  - `/freelance` -> `FreelanceLandingComponent` (portal entry linking to Directory and upcoming Projects section, preserving placeholder notice for 4.2 projects without fake data).
  - `/freelance/freelancers` -> `FreelancerDirectoryComponent` (filters, search, sorting, `ListingCardComponent` / freelancer cards, `PaginationComponent`).
  - `/freelance/freelancers/:username` -> `FreelancerPublicProfileComponent` (complete public profile, portfolio, skills, education, certifications, zero contact leakage).
- **Authenticated Freelancer (`app.routes.ts` with `authGuard`, `roleGuard(['FREELANCER'])`):**
  - `/freelancer/profile` -> `FreelancerProfileEditorComponent` (completeness meter, username availability check, location selector, skill/category multi-select, languages, pricing, portfolio builder, education/certifications, visibility toggle).
- **Admin / Owner (`admin.routes.ts`):**
  - `/admin/freelance` -> `AdminFreelanceManagementComponent` (guarded by `freelance:read`/`freelance:moderate`/`freelance:delete` + `FREELANCE` portal scope in `AdminLayoutComponent`).

### Services & Reusable Components
- `frontend/src/app/core/services/freelance.service.ts` — Strongly typed HTTP client for public directory, profile detail, freelancer self-service CRUD, and admin moderation endpoints.
- `HeaderComponent` — Add `Freelancer Profile` link when `authService.hasRole(['FREELANCER']) && siteContext.isPortalEnabled('FREELANCE')` (matching `Post Jobs` for `EMPLOYER`).
- `ListingCardComponent` — Extend `ListingCardData` cleanly (if shared) for freelancer hourly/fixed rate, availability badge, and initials/photo avatar.

---

## 9. Security & Privacy Plan

1. **Contact Privacy (`OD-18`):** Backend DTO serializer (`toPublicFreelancerProfile(doc)`) explicitly whitelists public fields; `User.email`, `User.phone`, and auth metadata are never projected or returned in public endpoints.
2. **XSS & Sanitization:** `bio` and portfolio/education descriptions run through `sanitizeJobHtml` on write; Angular template binding relies on built-in DOM sanitization without `bypassSecurityTrustHtml`.
3. **URL & Upload Safety (`OD-23`):** Portfolio links, `credentialUrl`, and `profilePhotoUrl` must validate as `http:` or `https:` (or safe uploaded asset path if local disk upload is approved); reject `javascript:`, `data:`, and oversized payloads.
4. **Ownership & OCC:** `GET/PUT /freelance/freelancer/profile` always scopes queries by `userId: req.user.id` (never trusts a `userId` from body/params) and validates `__v` for optimistic concurrency.
5. **Account Suspension & Disabled Portal:** Suspended users (`User.status !== 'ACTIVE'`) are filtered out of public directory/detail queries; disabled `FREELANCE` portal returns `503 PORTAL_DISABLED` on public routes while keeping Owner/Admin & self-profile management accessible (`OD-13`).
6. **Audit & Owner Notifications:** Profile creation/update, visibility change, moderation (`APPROVE`/`REJECT`/`HIDE`/`RESTORE`), and soft-delete emit `AuditLog` entries; Admin moderation actions trigger `OwnerNotification` alerts cleanly.
7. **Abuse Prevention:** Escape regex special characters in `q`, cap `limit <= 30`, cap array lengths (`skillIds <= 20`, `portfolioItems <= 10`, `education <= 10`, `certifications <= 10`), and apply existing API rate limiters.

---

## 10. Task-Wise Implementation Roadmap (Milestone 4.1)

| Task ID | Objective | Backend Work | Frontend Work | DB Requirements | Dependencies | Acceptance Criteria | Required Tests | Complexity |
|---|---|---|---|---|---|---|---|---|
| **T4.1-01** | `FreelancerProfile` Model & Indexes | Create `freelancerProfile.model.js` with OCC, soft delete, validation, and 6 indexes. | None | New `freelancer_profiles` collection schema | `OD-22`, `OD-23` | Model enforces unique `userId` & `username`, valid enums, and bounded arrays. | Schema unit tests (uniqueness, enums, bounds) | Medium |
| **T4.1-02** | Freelancer Self-Profile APIs | Create `freelance.validation.js`, `freelance.service.js`, `freelance.controller.js`, `freelance.routes.js`; mount `/api/v1/freelance`; `GET/PUT /freelancer/profile`, `PATCH .../visibility`, username check. | Create `FreelanceService` (`freelance.service.ts`) | `FreelancerProfile`, `User`, `Category`, `Skill`, `Location`, `AuditLog` | `T4.1-01` | Freelancers can create/edit own profile, check username, toggle visibility; non-freelancers get `403`; OCC `409` works. | Integration tests (role guard, OCC `409`, completeness, sanitize HTML, `OD-18` privacy) | High |
| **T4.1-03** | Public Directory & Detail APIs | Implement `listPublicFreelancers` & `getPublicFreelancerByUsername` with `requirePortalEnabled('FREELANCE')`, filters, sorting, and suspended-user exclusion. | Wire `FreelanceService` public methods | Directory & filter indexes | `T4.1-01`, `T4.1-02` | Only `isComplete && isPublic && APPROVED && !isDeleted && user.ACTIVE` appear; `503 PORTAL_DISABLED` when disabled. | Integration tests (filters, sort, pagination, suspended user hidden, `503` check, no email/phone leak) | High |
| **T4.1-04** | Admin/Owner Moderation APIs | Implement `/admin/profiles`, `.../moderate`, `DELETE .../profiles/:id` with `freelance:*` permissions, country + `FREELANCE` scopes, `AuditLog`, and `OwnerNotification`. | Add admin methods to `FreelanceService` | Moderation index | `T4.1-01` | Owner has full control; scoped Admin works in-country only (`403` out-of-scope); audit & notification created. | RBAC & scope matrix tests (`OWNER`, scoped `ADMIN`, out-of-scope `ADMIN`, standard user `403`) | Medium |
| **T4.1-05** | Freelancer Profile Editor UI | None | Build `FreelancerProfileEditorComponent` (`/freelancer/profile`), `HeaderComponent` link, completeness bar, portfolio/education/cert builders. | None | `T4.1-02` | Separate `.ts/.html/.css`; saves profile, validates URLs/rates, displays loading/error/success; no Dark Mode toggle. | Angular component tests (form validation, role guard, save flow) | High |
| **T4.1-06** | Public Directory & Detail UI | None | Build `FreelanceLandingComponent`, `FreelancerDirectoryComponent`, `FreelancerPublicProfileComponent` reusing `ListingCardComponent`, `PaginationComponent`, `.page-hero`. | None | `T4.1-03` | Responsive across 1440/1280/768/390px; filters/sort/pagination work; zero contact fields shown; `portalEnabledGuard('FREELANCE')` enforced. | Angular tests (filters, empty/error/loading states, `OD-18` UI privacy) | High |
| **T4.1-07** | Admin Freelance Console UI | None | Build `AdminFreelanceManagementComponent` (`/admin/freelance`), register in `admin.routes.ts` & `AdminLayoutComponent` sidebar/header (`freelance:read` + `FREELANCE` portal). | None | `T4.1-04` | Dark/light mode works in `/admin/freelance`; `OWNER` & authorized `ADMIN` can moderate/hide/delete; unauthorized Admins blocked. | Angular tests (permission visibility, moderation actions, dark mode layout) | Medium |
| **T4.1-08** | Phase 4.1 Regression & Docs Sync | Run `npm run check` & full `npm test`. | Run `ng test`, `ng build`, `git diff --check`. | Verify indexes | `T4.1-01`–`T4.1-07` | Zero regressions across Phase 1–3 + Phase 4.1 suites; docs updated. | Full backend + frontend suites & production build | Low |

---

## 11. New Owner Decisions Requiring Approval

1. **`OD-22` — Freelancer Profile Moderation Policy:** Should newly completed Freelancer profiles become publicly visible immediately (**Option A: Post-moderation**, default `moderationStatus: 'APPROVED'`, Admin/Owner can `HIDE`/`REJECT` later) or require Admin/Owner approval before first public appearance (**Option B: Pre-moderation**, default `'PENDING'` matching Client projects `OD-15`)?
2. **`OD-23` — Freelancer Profile Photo & Portfolio Media Strategy (₹0):** Should Milestone 4.1 accept validated external HTTPS image/portfolio URLs only (**Option A: Zero-storage HTTPS URLs**, simplest for ₹0 MVP) or also support local disk multipart image uploads with size/MIME validation (**Option B: Local disk `/uploads` outside web root**, see `OD-08`)?
