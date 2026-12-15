# Global Career Platform (GLJobFinder)

> **Current Status:** Phase 3 Complete (Auth/RBAC, Global Locations, Government Portal, Private Jobs + Employer Applicant Review, Saved Items, Global Search, Alerts Hub & Admin Console, Owner User/Permission/Overview/Portal Management)
> **Next Phase:** Phase 4 — Freelancing Marketplace (Not Started; awaiting Owner approval)
> **Initial Budget:** ₹0 (Zero-cost architecture; no paid services, subscriptions, APIs, or hosting)

## Overview

The **Global Career Platform** is a multi-portal web application designed to serve job seekers, government exam aspirants, private-sector employers, freelancers, clients, and career learners worldwide.

It unifies **five major portals** under a single modular monolith architecture:

1. **Government Jobs & Information Portal** — Multi-country public-sector jobs, exam results, admit cards, scholarships, admissions, answer keys, exam calendars, syllabuses, and official notifications with configurable country-specific location hierarchies and verified official sources.
2. **Global Private Jobs Portal** — Worldwide private-sector job listings, company profiles, candidate applications, and location/remote filtering.
3. **Freelancing Marketplace** — Project postings, freelancer profiles, proposals/bids, and client-freelancer collaboration workflows.
4. **Career Tools** — Resume builder, ATS/keyword readiness helpers, salary/offer calculators, and exam/career utilities.
5. **Career Blog & Information Portal** — Editorial career guides, interview prep, exam strategies, and industry insights.

## Fixed Technology Stack

| Layer | Technology | Constraints & Standards |
| :--- | :--- | :--- |
| **Frontend** | Angular + Tailwind CSS | Separate `.ts`, `.html`, and `.css` component files; **no inline HTML templates** |
| **Backend** | Node.js + Express.js | **JavaScript only (NOT TypeScript)**; JSDoc documentation; Zod schema validation |
| **Database** | MongoDB + Mongoose | Normalized schema design, strict indexing, optimistic concurrency control, transactions where needed |
| **Architecture** | Modular Monolith | REST API with `/api/v1/` version prefix |

## Key Architectural Pillars

- **Multi-Country Configurable Locations:** No single rigid hierarchy is forced on all countries (e.g., India uses `State → District → City → Locality`, USA uses `State → County → City`, UAE uses `Emirate → City → Area`, Russia uses `Federal District → Region → City`, UK uses `Region/County → Town/City`).
- **Owner-First Governance:** The Owner/Super Admin holds ultimate platform control. Sub-admins receive only explicitly delegated, revocable permissions.
- **Job Alert Ticker & Personalized Alerts:** A prominent rotating alert ticker at the top of the site plus personalized user alerts, referencing canonical listings without duplicating job records.
- **Accurate Analytics:** Portal-wise and country-wise tracking distinguishing page views, sessions, unique visitors, registered users, new vs. returning users, apply clicks, popular searches, and traffic sources.
- **SEO-First Design:** Clean semantic URLs, canonical tags, JSON-LD structured data, dynamic XML sitemaps, and SSR/prerendering readiness.
- **Zero-Cost Constraint:** Phase 0 and initial implementation use exclusively free/open-source tooling and self-hosted/free-tier-compatible designs.

## Documentation Index

| Document | Purpose |
| :--- | :--- |
| [AGENTS.md](AGENTS.md) | Operating rules, coding standards, and phase-gating rules for AI agents |
| [docs/PROJECT_BLUEPRINT.md](docs/PROJECT_BLUEPRINT.md) | Vision, portal scope, user personas, and core product decisions |
| [docs/SITEMAP.md](docs/SITEMAP.md) | Complete URL structure and navigation hierarchy across all five portals |
| [docs/TECHNICAL_ARCHITECTURE.md](docs/TECHNICAL_ARCHITECTURE.md) | Modular monolith structure, frontend/backend patterns, and integration boundaries |
| [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) | MongoDB/Mongoose collections, normalization, indexes, concurrency, and integrity |
| [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md) | `/api/v1/` REST endpoint contracts, envelopes, pagination, and error codes |
| [docs/OWNER_ADMIN_RBAC.md](docs/OWNER_ADMIN_RBAC.md) | Owner supremacy, delegated admin permissions, and auditability |
| [docs/GLOBAL_LOCATION_ARCHITECTURE.md](docs/GLOBAL_LOCATION_ARCHITECTURE.md) | Country-configurable location hierarchy model and examples |
| [docs/SEO_STRATEGY.md](docs/SEO_STRATEGY.md) | Technical SEO, structured data, sitemaps, and international targeting |
| [docs/SECURITY_STRATEGY.md](docs/SECURITY_STRATEGY.md) | Auth, RBAC enforcement, Zod validation, rate limiting, and OWASP defenses |
| [docs/ANALYTICS_AND_JOB_ALERTS.md](docs/ANALYTICS_AND_JOB_ALERTS.md) | Visitor/session/event analytics model and Job Alert ticker/subscription design |
| [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) | Phased execution plan (Phase 0 through Production Hardening) |
| [docs/OPEN_DECISIONS.md](docs/OPEN_DECISIONS.md) | Unresolved product, legal, and technical decisions requiring Owner sign-off |

## Phase Gate & Listing Integrity Policy

- Work on **Phase 4** (Freelancing Marketplace) and later phases must not begin without explicit Owner approval.
- **Minimum Published Listing Requirement:**
  - Government Jobs: minimum **10** genuine, officially verified and published job posts.
  - Private Jobs: minimum **10** genuine, employer-provided, approved and published job posts.
  - Draft, rejected, expired, and unpublished records do not count; listings must never be fabricated or bypass verification/moderation. If fewer than 10 eligible listings exist, the platform displays the actual count.
- **Rating & Review System:** Planned for a future phase; **not implemented** in Phase 3.

## Local Owner Initialization (Development / Test Only)

To initialize the single `OWNER` account in a fresh local development database (never in production):

```powershell
$env:ALLOW_LOCAL_OWNER_INIT="true"; npm run bootstrap:owner --prefix backend
```

- Requires `ALLOW_LOCAL_OWNER_INIT=true` and rejects `NODE_ENV=production`.
- Preserves any existing active `OWNER` account without modifying or overwriting credentials.
- Hashes the password via the platform auth service and records an `OWNER_BOOTSTRAPPED` `AuditLog` entry.
