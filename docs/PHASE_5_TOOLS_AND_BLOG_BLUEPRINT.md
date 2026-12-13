# Global Career Platform — Phase 5 Implementation Blueprint
## Career Tools Portal (`/tools`) & Career Blog CMS (`/blog`)

**Project:** Global Career Platform (`GLJobFinder`)
**Branch / Baseline:** `master` (Phase 4.1–4.8 implemented; Phase 4 commit pending Owner authorization)
**Document Status:** IMPLEMENTED (Phase 5.1–5.4 Complete — `OD-42`–`OD-46` implemented; awaiting Owner review & commit)
**Budget Constraint:** ₹0 (Zero paid AI/LLM APIs, zero paid PDF/storage SaaS, zero paid CMS/email services)
**Stack:** Angular 19 + Tailwind CSS v3 (separate `.ts`, `.html`, `.css`) | Node.js + Express.js (JavaScript ESM + JSDoc + Zod) | MongoDB + Mongoose (`rs0`)

---

## 1. Executive Scope & Portal Boundaries

Phase 5 activates the final two user-facing portals in `PORTAL_SCOPES`:
1. **Portal 4 — Career Tools (`/tools`, `TOOLS`):** High-utility, zero-cost tools driving organic traffic and user retention:
   - Career Tools Hub (`/tools`)
   - Structured Resume/CV Builder & Manager (`/tools/resume-builder`, backed by `resumes` collection + browser print-to-PDF)
   - ATS Keyword & Job Readiness Checker (`/tools/ats-checker`)
   - Government Exam Age & Eligibility Calculator (`/tools/age-eligibility-calculator`)
   - Gross-to-Net Salary & Freelance Rate Calculator (`/tools/salary-calculator`)
2. **Portal 5 — Career Blog & Information Portal (`/blog`, `BLOG`):** SEO-first editorial CMS and public reading experience:
   - Editorial Home (`/blog` — featured, latest, category/tag/country filters, search)
   - Category Archive (`/blog/category/:categorySlug`)
   - Article Detail (`/blog/:slug` — sanitized rich content, SEO metadata/JSON-LD, related jobs/gov posts/alerts)
   - Admin/Owner Blog CMS (`/admin/blog` — create, edit, schedule, publish, archive, delete)

### Out of Scope (Deferred to Phase 6–7)
- Visitor GeoIP analytics & `DailyAnalytics` rollups (**Phase 6**).
- Angular SSR activation, dynamic XML sitemaps, and full `hreflang` rollout (**Phase 7**).
- Paid AI resume rewriters or third-party cloud PDF/storage services (`OD-08`, `₹0` constraint).

---

## 2. Dependencies on Existing Foundation

| Existing Module | Current State | Phase 5 Integration |
|---|---|---|
| **Portal Management (`OD-13`)** | `TOOLS` & `BLOG` in `PORTAL_SCOPES`; `portalEnabledGuard` already wraps `/tools` and `/blog` in `app.routes.ts` | Backend public routes use `requirePortalEnabled('TOOLS' \| 'BLOG')`; disabled portals return `503 PORTAL_DISABLED`, hide nav links for non-Owners, and block Admin publishing. |
| **RBAC (`rbac.constants.js`)** | `blog:read`, `blog:write`, `blog:publish`, `blog:delete` already registered | Enforce granular permissions + `delegatedScope.countries` on `/api/v1/blog/admin*` and `/admin/blog` sidebar/UI. |
| **Taxonomy (`Category`, `Skill`)** | `Category.portalScope` already supports `'BLOG'` | Reuse `Category` (`portalScope: 'BLOG'`) for blog categories; reuse `Skill` in Resume Builder & ATS Checker. |
| **Sanitization & Media (`OD-23`)** | `htmlSanitizer.js` + `https://` URL validation | Sanitize `BlogPost.contentHtml` server-side; enforce `https://` only for `coverImageUrl`. |
| **AuditLog & OwnerNotification** | Immutable `AuditLog` + `OwnerNotification` for `ADMIN` actions | Add `BLOG_POST_*` triggers to `ELIGIBLE_OWNER_NOTIFICATION_ACTIONS` for Admin CMS actions. |
| **Owner Overview (`OD-12`)** | `/api/v1/owner/overview` aggregates `GOV`, `PRIVATE`, `FREELANCE` | Extend `$facet` aggregations with `TOOLS` (`resumes`) and `BLOG` (`blog_posts` by status). |

---

## 3. Proposed Database Models & Indexes

### 3.1 `Resume` (`resumes` collection)
- **Fields:** `userId` (`ObjectId`, ref `User`, required), `title` (`String`, 2–120), `templateKey` (`'CLASSIC' | 'MODERN' | 'MINIMAL'`), `personalInfo` (`{ fullName, email, phone, locationLabel, headline, portfolioUrl, linkedinUrl }`), `summary` (`String`, max 2000), `experience[]` (bounded max 20), `education[]` (bounded max 15), `skills[]` (max 40 strings/refs), `projects[]` (max 15), `certifications[]` (max 15), `languages[]` (max 15), `isDefault` (`Boolean`, default `false`), `isDeleted` (`Boolean`, default `false`), `deletedAt` (`Date | null`), `__v` OCC, `timestamps`.
- **Indexes:**
  1. `{ userId: 1, isDeleted: 1, updatedAt: -1 }` (list user resumes)
  2. `{ userId: 1, isDefault: 1 }` (`partialFilterExpression: { isDefault: true, isDeleted: false }` unique — at most one default resume per user).

### 3.2 `BlogPost` (`blog_posts` collection)
- **Fields:** `title` (`String`, 5–200), `slug` (`String`, lowercase unique partial `{ isDeleted: false }`), `excerpt` (`String`, 20–500), `contentHtml` (`String`, sanitized HTML), `coverImageUrl` (`String | null`, `https://` only), `authorId` (`ObjectId`, ref `User`), `categoryId` (`ObjectId`, ref `Category`), `tags[]` (`String[]`, max 10), `countryCode` (`String | null`, ISO-2), `relatedPortal` (`'GOV' | 'PRIVATE' | 'FREELANCE' | 'TOOLS' | 'GENERAL'`), `status` (`'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ARCHIVED'`), `scheduledFor` (`Date | null`), `publishedAt` (`Date | null`), `seoTitle` (`String | null`), `seoDescription` (`String | null`), `viewCount` (`Number`, default `0`), `moderatedBy` (`ObjectId | null`), `isDeleted` (`Boolean`, default `false`), `deletedAt` (`Date | null`), `__v` OCC, `timestamps`.
- **Indexes:**
  1. `{ slug: 1 }` (Unique partial `{ isDeleted: false }`)
  2. `{ status: 1, isDeleted: 1, publishedAt: -1 }` (public editorial listing)
  3. `{ status: 1, scheduledFor: 1, isDeleted: 1 }` (lazy scheduled publish sweep)
  4. `{ categoryId: 1, status: 1, isDeleted: 1, publishedAt: -1 }` (category archive)
  5. `{ countryCode: 1, status: 1, isDeleted: 1, publishedAt: -1 }` (country filtering & Admin scope)
  6. `{ tags: 1, status: 1, isDeleted: 1 }` (tag filtering).

---

## 4. Milestones & Implementation Tasks (**4 Milestones / 24 Tasks Total**)

### Milestone 5.1 — Career Tools Hub & Client-Side Calculators (`T5.1-01`–`T5.1-06`)
| Task ID | Description | Acceptance Criteria |
|---|---|---|
| **T5.1-01** | Replace `/tools` placeholder with `ToolsHubComponent` showcasing all 4 tools with `portalEnabledGuard('TOOLS')` & responsive cards. | Clean navigation, loading/empty-safe, SSR-safe. |
| **T5.1-02** | Build `AtsCheckerComponent` (`/tools/ats-checker`, `OD-46`): deterministic keyword/skill overlap scoring against pasted JD or selected listing, missing keyword highlights, formatting checklist. | Zero paid AI calls; works offline/in-browser; `isPlatformBrowser` safe. |
| **T5.1-03** | Build `AgeEligibilityCalculatorComponent` (`/tools/age-eligibility-calculator`): exact age at cutoff date, category relaxation presets, and quick-link to matching `/gov` categories. | Accurate leap-year/date math; accessible form validation. |
| **T5.1-04** | Build `SalaryCalculatorComponent` (`/tools/salary-calculator`): gross-to-net estimator (`IN`, `US`, `GB`, `AE`, `RU` presets) + hourly/daily/annual freelance rate converter. | Zero external API dependencies; responsive inputs & summary cards. |
| **T5.1-05** | Add SEO `Title`/`Meta` tags & shared header/footer `TOOLS` portal visibility verification (`OD-13`). | Disabled `TOOLS` hides links and routes to maintenance page. |
| **T5.1-06** | Frontend unit tests (`phase5.milestone5_1.spec.ts`) for all calculators, deterministic ATS scoring, and `OD-13` portal guard. | All tests pass in `ChromeHeadless`. |

### Milestone 5.2 — Structured Resume/CV Builder & Management (`T5.2-01`–`T5.2-06`)
| Task ID | Description | Acceptance Criteria |
|---|---|---|
| **T5.2-01** | Create `Resume` Mongoose model + indexes (`resumes`) and Zod validation (`resumes.validation.js`) enforcing max 5 active resumes per user & `https://` links (`OD-42`). | Schema & partial unique default index initialize cleanly. |
| **T5.2-02** | Backend Resume CRUD APIs (`GET/POST/PUT/DELETE /api/v1/tools/resumes`, `PATCH /api/v1/tools/resumes/:id/default`) with strict user ownership, OCC `__v`, `AuditLog`, and `requirePortalEnabled('TOOLS')`. | Cross-user access returns `404`; cap > 5 returns `409`. |
| **T5.2-03** | Frontend `ToolsService` + `ResumeBuilderComponent` (`/tools/resume-builder`) with multi-section editor, template switcher, live preview, and JSON export/import. | Validation, loading/error/empty states, and save confirmation work cleanly. |
| **T5.2-04** | Print-ready `@media print` stylesheet for zero-cost browser PDF export (`window.print()` guarded by `isPlatformBrowser`). | Clean A4/Letter resume output without site header/footer chrome. |
| **T5.2-05** | Integrate saved Resume selector into `AtsCheckerComponent` (optional load from user's saved resumes). | Authenticated users can score any saved resume in 1 click. |
| **T5.2-06** | Backend (`phase5.milestone5_2.test.js`) & Frontend (`phase5.milestone5_2.spec.ts`) tests for Resume CRUD, ownership isolation, cap, default toggle, and `OD-13`. | 100% tests pass. |

### Milestone 5.3 — Career Blog Portal & Admin CMS (`T5.3-01`–`T5.3-07`)
| Task ID | Description | Acceptance Criteria |
|---|---|---|
| **T5.3-01** | Create `BlogPost` model + indexes (`blog_posts`); extend `ownerNotifications.service.js` (`BLOG_POST_CREATED`, `BLOG_POST_UPDATED`, `BLOG_POST_PUBLISHED`, `BLOG_POST_ARCHIVED`, `BLOG_POST_DELETED`). | Indexes initialize without conflict; `OwnerNotification` triggers registered. |
| **T5.3-02** | Backend Public Blog APIs (`GET /api/v1/blog/posts`, `GET /api/v1/blog/posts/:slug`, `GET /api/v1/blog/categories`) with `requirePortalEnabled('BLOG')`, lazy `SCHEDULED -> PUBLISHED` promotion (`OD-44`), atomic `$inc: { viewCount: 1 }`, and related jobs/gov posts lookup. | Drafts/archived/deleted posts never leak publicly; `503 PORTAL_DISABLED` when `BLOG` disabled. |
| **T5.3-03** | Backend Admin/Owner Blog CMS APIs (`/api/v1/blog/admin/posts*`) enforcing `blog:read`, `blog:write`, `blog:publish`, `blog:delete` (`OD-43`), country scope, `OD-13` publish block when disabled, HTML sanitization, and `https://` cover URL (`OD-23`). | Separation of duties verified (`blog:write` cannot publish without `blog:publish`). |
| **T5.3-04** | Frontend `BlogService` + Public Blog UI (`BlogHomeComponent` `/blog`, `BlogCategoryComponent` `/blog/category/:categorySlug`, `BlogDetailComponent` `/blog/:slug` with SEO `Title`/`Meta` + JSON-LD `Article` + related listings). | Responsive reading layout, pagination, search/tag filters, empty/error states. |
| **T5.3-05** | Frontend Admin/Owner Blog CMS (`/admin/blog` — `AdminBlogManagementComponent`) + Admin sidebar link gated by `blog:read` and `BLOG` portal visibility (`OD-13`). | Rich text editor, schedule date/time picker, publish/archive/delete modals. |
| **T5.3-06** | Ensure `BlogDetailComponent` sanitizes rendered HTML cleanly and avoids SSR/DOM XSS risks. | Zero unsafe `innerHTML` script execution. |
| **T5.3-07** | Backend (`phase5.milestone5_3.test.js`) & Frontend (`phase5.milestone5_3.spec.ts`) tests for Blog RBAC, scheduling, sanitization, country scope, and `OD-13`. | 100% tests pass. |

### Milestone 5.4 — Cross-Portal Integration, Security/SEO Audit & Sign-Off (`T5.4-01`–`T5.4-05`)
| Task ID | Description | Acceptance Criteria |
|---|---|---|
| **T5.4-01** | Optional `SavedItem` (`BLOG_POST`) & `GlobalSearch` (`BLOG`) integration per `OD-45` (respecting `OD-13` portal gating). | Saved blog posts appear in `/dashboard/saved-items` & `/search` only when `BLOG` is enabled. |
| **T5.4-02** | Extend `GET /api/v1/owner/overview` (`ownerOverview.service.js`) and `AdminOverviewComponent` with live `TOOLS` (`resumes`) and `BLOG` (`blog_posts`) `$facet` metrics (`OD-12`). | `OWNER`-only access enforced (`403` for `ADMIN`/users). |
| **T5.4-03** | Security, PII, Index & `OD-13` Regression Audit (`phase5.milestone5_4.test.js`): verify `Resume` PII never leaks publicly, XSS sanitization, and `503 PORTAL_DISABLED` across all Phase 5 public routes. | Full Phase 1–5 backend regression passes. |
| **T5.4-04** | Responsive browser QA (`1440px`, `768px`, `390px`), print stylesheet check, dark mode (Admin/Owner), and full `ng test` + `ng build`. | Zero horizontal overflow, zero build/test errors. |
| **T5.4-05** | Synchronize `PROJECT_BLUEPRINT.md`, `DATABASE_DESIGN.md`, `API_SPECIFICATION.md`, `SITEMAP.md`, `DEVELOPMENT_ROADMAP.md`, and `OPEN_DECISIONS.md`. | All docs accurately reflect Phase 5 implementation. |

---

## 5. Approved Decisions (`OD-42`–`OD-46`)

- **`OD-42` (APPROVED — Option A):** Structured MongoDB `resumes` collection (max 5 active resumes/user) + client-side `@media print` PDF export + JSON backup.
- **`OD-43` (APPROVED — Option A):** `blog:write` allows creating/editing `DRAFT`; publishing/scheduling/archiving requires `blog:publish` (or `OWNER`).
- **`OD-44` (APPROVED — Option A):** Lazy atomic promotion (`status: 'SCHEDULED'`, `scheduledFor <= now`) on public blog queries + lightweight in-process check.
- **`OD-45` (APPROVED — Option A):** Support `BLOG_POST` in `/dashboard/saved-items` and published `BLOG` posts in `/search` (`OD-13` gated).
- **`OD-46` (APPROVED — Option A):** Deterministic client-side keyword/skill matching + multi-country salary/age presets (zero paid AI/LLM APIs).

---

## 6. Risk Assessment & Testing Strategy

- **Risks & Mitigations:**
  1. **HTML/XSS Risk in Blog CMS:** Mitigated by server-side sanitization (`htmlSanitizer.js`), Angular DOM sanitization, and `https://`-only image URLs (`OD-23`).
  2. **Resume PII Exposure:** Mitigated by strict `userId === actor.id` ownership scoping and excluding `resumes` from all public/search/admin-user endpoints.
  3. **Scheduled Post Race Conditions:** Mitigated by atomic `updateMany` / `findOneAndUpdate` with `{ status: 'SCHEDULED', scheduledFor: { $lte: now } }`.
- **Testing Strategy:**
  - Backend Node test suites (`phase5.milestone5_2.test.js`, `5_3`, `5_4`) covering MongoDB `rs0`, RBAC, `OD-13`, XSS/URL validation, and `OwnerOverview`.
  - Frontend Karma/Jasmine specs (`phase5.milestone5_1.spec.ts`–`5_3.spec.ts`) covering calculators, Resume Builder, Blog views, and Admin Blog CMS.
  - Full regression (`npm run check`, `npm test`, `ng test`, `ng build`, `git diff --check`) and responsive UI QA (`1440px`, `768px`, `390px`).
