# Development Roadmap — Phased Execution Plan

Google Antigravity executes **one approved phase at a time**. Work on any subsequent phase MUST NOT begin until the Owner reviews the current phase deliverables and grants explicit approval.

---

## Phase 0: Project Planning & Technical Documentation (CURRENT — COMPLETE)
- **Deliverables:** All 14 planning & architecture documents (`README.md`, `AGENTS.md`, `docs/*.md`).
- **Constraints:** No application code, no dependencies installed, no database connections, ₹0 cost.
- **Gate:** Owner review and explicit approval to begin Phase 1.

---

## Phase 1: Foundation, Auth, RBAC & Global Location Engine
- **Scope:**
  - Initialize Express.js (JavaScript + JSDoc + Zod) backend with `/api/v1/` routing, error handling, security headers (`helmet`, CORS, rate limiting), and MongoDB/Mongoose connection.
  - Initialize Angular + Tailwind CSS frontend with separate `.ts`, `.html`, `.css` component files and global layout shell.
  - Implement `Users`, `Roles`, `Settings`, `AuditLogs`, `Locations`, `Categories`, `Skills`.
  - Implement Auth (`register`, `login`, `refresh`, `logout`) + Owner bootstrap script + Owner/Admin RBAC middleware.
  - Implement Configurable Global Location Hierarchy API & Admin Location Manager.
- **Exit Criteria:** Auth & RBAC integration tests pass; Owner can configure country hierarchies and add locations.

## Phase 2: Government Jobs & Information Portal + Job Alert Ticker
- **Scope:**
  - Implement `GovernmentPosts`, `Scholarships`, `Admissions`, `JobAlerts`, `Notifications`, `SavedItems`.
  - Build Multi-Country Government Portal UI (`/gov`, `/gov/:country/...`) with official source & verification badges.
  - Build Prominent Top Rotating Job Alert Ticker (zero-duplication references, pinned/priority/expiry) and `/alerts` hub.
  - Build Owner/Admin Government Content & Alert management consoles.
- **Exit Criteria:** Multi-country gov listings, verification workflow, and live rotating alert ticker verified.

## Phase 3: Global Private Jobs Portal
- **Scope:**
  - Implement `Employers`, `Candidates`, `Jobs`, `Applications`.
  - Build Employer verification & job posting workspace (`/employer/...`).
  - Build Global Private Jobs search, filters (country, location, remote, skills, salary), and idempotent candidate application flow.
- **Exit Criteria:** End-to-end employer posting and candidate application flow verified with duplicate/concurrency protections.

## Phase 4: Freelancing Marketplace
- **Scope:**
  - Implement `Clients`, `Freelancers`, `Projects`, `Proposals`.
  - Build Freelance project browsing, freelancer directory, proposal submission, and transactional proposal acceptance.
- **Exit Criteria:** Project lifecycle and atomic proposal acceptance verified.

## Phase 5: Career Tools & Career Blog Portal
- **Scope:**
  - Implement `Resumes` and `BlogPosts`.
  - Build Resume Builder, ATS Keyword Checker, Age/Eligibility Calculator, and Salary Calculator (`/tools/...`).
  - Build Career Blog (`/blog/...`) with Admin publishing workflow.
- **Exit Criteria:** Resume CRUD/export and blog publishing verified.

## Phase 6: Portal-Wise Analytics & Personalized Alerts
- **Scope:**
  - Implement `AnalyticsEvents` ingestion, bot filtering, and `DailyAnalytics` rollup job.
  - Build Owner/Admin Analytics Dashboard (`/admin/analytics`) showing portal-wise and country-wise page views, sessions, unique visitors, new vs. returning users, apply clicks, alert clicks, searches, and traffic sources.
  - Enable personalized user alert matching & notifications.
- **Exit Criteria:** Verified that page views never inflate unique visitor counts; accurate portal/country breakdowns.

## Phase 7: SEO Hardening, SSR, Security Audit & Zero-Cost Launch Prep
- **Scope:**
  - Enable Angular SSR, dynamic XML sitemaps, `robots.txt`, JSON-LD structured data, and `hreflang` tags.
  - Run full security & performance audit, Core Web Vitals tuning, and backup/restore verification.
- **Exit Criteria:** Production readiness sign-off from Owner.
