# Technical Architecture — Global Career Platform

## 1. Architectural Style: Modular Monolith

The platform is structured as a **Modular Monolith** with a single deployable Node.js/Express backend and an Angular + Tailwind CSS frontend. This minimizes operational overhead and cost (₹0 initial budget) while enforcing strict domain boundaries so individual modules can be extracted into services later if scale demands it.

```
+-------------------------------------------------------------------+
|                     Angular + Tailwind CSS                        |
|  (Separate .ts, .html, .css | SSR-ready | Top Alert Ticker Shell) |
+---------------------------------+---------------------------------+
                                  | HTTPS / REST (/api/v1/*)
                                  v
+-------------------------------------------------------------------+
|                  Node.js + Express.js (JavaScript)                |
|  Middleware: Helmet, CORS, Rate Limit, Auth, RBAC, Zod, Analytics |
|                                                                   |
|  +-------------+  +--------------+  +------------+  +----------+  |
|  | Auth & RBAC |  | Gov Portal   |  | Private    |  | Freelance|  |
|  | Module      |  | Module       |  | Jobs Mod.  |  | Module   |  |
|  +-------------+  +--------------+  +------------+  +----------+  |
|  +-------------+  +--------------+  +------------+  +----------+  |
|  | Career Tools|  | Blog Module  |  | Job Alerts |  | Analytics|  |
|  | Module      |  |              |  | Module     |  | Module   |  |
|  +-------------+  +--------------+  +------------+  +----------+  |
|  +-------------+  +--------------+                                |
|  | Locations   |  | Admin/Audit  |                                |
|  | Module      |  | Module       |                                |
|  +-------------+  +--------------+                                |
+---------------------------------+---------------------------------+
                                  | Mongoose ODM
                                  v
+-------------------------------------------------------------------+
|                        MongoDB (Replica Set)                      |
|     Normalized Collections | Indexes | Transactions | __v OCC     |
+-------------------------------------------------------------------+
```

## 2. Frontend Architecture (Angular + Tailwind CSS)

### Mandatory Component Rules
- Every component MUST have **separate files**:
  - `feature-name.component.ts`
  - `feature-name.component.html`
  - `feature-name.component.css`
- **No inline HTML templates** (`template: ...` is strictly forbidden).
- Tailwind CSS utility classes handle layout, responsive breakpoints, and theming.

### Frontend Module / Feature Structure
- `core/`: Auth service, HTTP interceptors (JWT + Idempotency-Key + Visitor/Session headers), Error handler, SEO meta/JSON-LD service, Analytics tracker service.
- `shared/`: Top Rotating Job Alert Ticker component, Location Selector (dynamic country hierarchy), Pagination, Verification Badge, Empty/Loading states.
- `features/home/`: Global landing page.
- `features/gov/`: Government portal (country hub, jobs, results, admit cards, scholarships, admissions, answer keys, calendars, syllabuses).
- `features/jobs/`: Private jobs portal & employer workspace.
- `features/freelance/`: Freelance marketplace, projects, proposals, freelancer directory.
- `features/tools/`: Resume builder, ATS keyword checker, age/eligibility calculator, salary calculator.
- `features/blog/`: Career blog & editorial articles.
- `features/dashboard/`: Candidate/User saved items, personalized alerts, notifications.
- `features/admin/`: Owner & Delegated Admin console.

### SSR & Performance Strategy
- Angular SSR (`@angular/ssr`) is planned from the start to ensure search engines receive fully rendered HTML for all public job, government post, scholarship, admission, and blog pages.
- Route-level lazy loading keeps initial JS bundles small for mobile users on low-bandwidth connections.

## 3. Backend Architecture (Node.js + Express.js — JavaScript)

### Mandatory Language & Code Standards
- **Pure JavaScript (`.js`) only** — NO TypeScript in the backend.
- **JSDoc** on every exported function, middleware, service method, and schema helper for IDE type safety and maintainability.
- **Zod** schemas validate `req.body`, `req.query`, and `req.params` at the route boundary before any controller runs.

### Layered Module Structure
Each domain module under `src/modules/<module-name>/` follows a strict 4-layer separation:
1. `<module>.routes.js` — Express router, auth/RBAC middleware, Zod validation middleware.
2. `<module>.validation.js` — Zod schemas for request validation.
3. `<module>.controller.js` — HTTP request/response mapping (no business logic or direct DB queries).
4. `<module>.service.js` — Business logic, transactions, optimistic concurrency checks, and Mongoose interactions.

Shared infrastructure lives in:
- `src/config/` — Environment validation (Zod), DB connection, constants.
- `src/middlewares/` — `authenticate`, `authorizeOwner`, `authorizePermission`, `validateRequest`, `rateLimiter`, `idempotency`, `errorHandler`, `requestLogger`.
- `src/models/` — Mongoose schemas and indexes.
- `src/utils/` — Pagination, slug generator, API response envelope, sanitizer, crypto helpers.

### Internal Module Communication
- Modules communicate through exported service functions (never by reaching into another module's internal Mongoose queries directly if cross-cutting rules apply).
- Cross-cutting side effects (e.g., creating an `AuditLog`, queuing a `Notification`, recording an `AnalyticsEvent`) are invoked via dedicated internal service calls or lightweight in-process event emitters.

## 4. Zero-Cost Infrastructure & Background Processing

- **Database:** MongoDB Community Edition (local/self-hosted or free-tier Atlas M0; note: transactions require a replica set—local single-node replica set in dev, Atlas M0 supports multi-document transactions).
- **Caching:** In-memory TTL cache (e.g., `node-cache`) for hot read-heavy endpoints like the **Top Job Alert Ticker**, **Country Location Hierarchies**, and **Global Settings**, with explicit cache invalidation on Owner/Admin updates. No paid Redis required initially.
- **Scheduled Jobs:** In-process scheduler (`node-cron` or similar open-source package) for:
  - Daily analytics rollup (`analytics_events` → `daily_analytics`)
  - Expiring stale job alerts and jobs
  - Archiving old records
- **File Uploads (Resumes, Official PDFs):** Abstracted behind a storage adapter interface. Initial ₹0 mode stores validated files on local disk (outside web root) or links to official external government PDFs; cloud object storage can be plugged in later without changing callers.


---

## Phase 3 Implemented Modules Sync

- **Backend Modules (`backend/src/modules/`):** `auth`, `users` (`me`, `adminUsers`), `owner` (`owner`, `ownerOverview`), `portals`, `gov`, `jobs` (including `employer/applicants` and `INTERNAL`/`EXTERNAL` application flows), `alerts` (ticker, preferences, `/hub`, `/admin*`), `saved-items`, `search`, `locations`, `taxonomy`, `audit`, `rbac`.
- **Frontend Feature Modules (`frontend/src/app/features/`):** `home`, `auth`, `gov`, `jobs`, `employer` (`employer-jobs`, `applicants`), `dashboard` (`alerts`, `applications`, `saved-items`), `search`, `alerts`, `portal-unavailable`, `admin` (`overview`, `users`, `admins`, `portals`, `alerts`, `gov`, `jobs`, `locations`, `taxonomy`, `audit-logs`, `settings`).
- **Component & Code Standards Verified:** All Angular components use separate `.ts`, `.html`, and `.css` files; all backend modules use JavaScript ESM with JSDoc and Zod validation under `/api/v1/`.
