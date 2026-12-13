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
- **Remaining Milestones (4.2–4.5 PLANNED — Not Implemented):**
  - Milestone 4.2 (**COMPLETE — Committed `7414230`:** [PHASE_4_MILESTONE_4_2_BLUEPRINT.md](PHASE_4_MILESTONE_4_2_BLUEPRINT.md)): Project Posting, Pre-Moderation (`OD-15`), Lightweight `ClientProfile` (`OD-24`), Public Project Discovery (`OD-25`, `OD-26`), Client Workspace, and Admin/Owner Projects Moderation (`/freelance/projects`, `/freelance/projects/:slug`, `/client/projects*`, `/admin/freelance` Projects tab).
  - Milestone 4.3 (**COMPLETE — Committed `c8cc094`:** [PHASE_4_MILESTONE_4_3_BLUEPRINT.md](PHASE_4_MILESTONE_4_3_BLUEPRINT.md)): Proposals, Bidding, 1 Withdrawal-and-Revision Cycle (`OD-16`), Transactional Acceptance (`OD-28`), Currency Precision & Budget Flexibility (`OD-29`), Mandatory Approved Freelancer Profile (`OD-27`), and Contact Reveal (`OD-18`).
  - Milestone 4.4 (**COMPLETE — Awaiting Owner Review:** [PHASE_4_MILESTONE_4_4_BLUEPRINT.md](PHASE_4_MILESTONE_4_4_BLUEPRINT.md)): Active Project Workspace, Freelancer Completion Request (`OD-30`), Client Confirmation/Rejection (`OD-31`), Mutual Cancellation (`OD-32`), Formal `DISPUTED` Resolution (`OD-33`), Forward Deadline Extensions (`OD-35`), and 90-day TTL In-App Notifications (`OD-19`, `OD-34`).
  - Milestone 4.5: Double-Blind Ratings & Reviews (`OD-17`).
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
  - **Country-Wise Visitor Analytics (Approved Planning):** Track country-wise visitors, unique visitors, sessions, page views, and portal-wise breakdown using privacy-conscious ₹0 country-level GeoIP without storing raw IP addresses, supporting `Today`, `7d`, `30d`, `90d`, and custom date filters.
  - Strictly separate website visitor metrics from existing Phase 3 `User.countryCode` registered-user metrics (never mix or double-count).
  - Build Owner/Admin Analytics Dashboard (`/admin/analytics`) showing portal-wise and country-wise page views, sessions, unique visitors, new vs. returning users, apply clicks, alert clicks, searches, and traffic sources.
  - Enable personalized user alert matching & notifications.
- **Exit Criteria:** Verified that page views never inflate unique visitor counts; accurate portal/country breakdowns.

## Phase 7: SEO Hardening, SSR, Security Audit & Zero-Cost Launch Prep
- **Scope:**
  - Enable Angular SSR, dynamic XML sitemaps, `robots.txt`, JSON-LD structured data, and `hreflang` tags.
  - Run full security & performance audit, Core Web Vitals tuning, and backup/restore verification.
- **Exit Criteria:** Production readiness sign-off from Owner.
