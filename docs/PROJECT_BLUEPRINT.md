# Project Blueprint — Global Career Platform

## 1. Executive Vision

The **Global Career Platform** is an all-in-one career ecosystem connecting job seekers, exam aspirants, private employers, freelancers, clients, and career learners across borders. It combines high-trust public-sector information with global private hiring, freelance work, practical career tools, and educational content—built on a zero-cost, SEO-first, modular monolith architecture.

## 2. Five Major Portals

### Portal 1: Government Jobs & Information Portal
- **Scope:** Multi-country public-sector career and examination hub from Day 1.
- **Content Types:**
  - Government Jobs & Recruitment Notifications
  - Exam Results
  - Admit Cards / Hall Tickets
  - Scholarships & Fellowships
  - University & Institutional Admissions
  - Official Answer Keys
  - Exam Calendars & Timelines
  - Syllabuses & Exam Patterns
  - General Government Notices & Circulars
- **Trust & Verification:** Every listing must store `officialSourceUrl`, `officialSourceName`, `verifiedAt`, and `verifiedBy` so users can trace every update to an authoritative government source.
- **Locations:** Configurable country-by-country location hierarchies (see [GLOBAL_LOCATION_ARCHITECTURE.md](GLOBAL_LOCATION_ARCHITECTURE.md)).

### Portal 2: Global Private Jobs Portal
- **Scope:** Worldwide private-sector hiring across on-site, hybrid, and remote roles.
- **Capabilities:** Company profiles, structured job postings, skill/experience/salary/location filters, candidate applications, resume attachments, and saved jobs.

### Portal 3: Freelancing Marketplace
- **Scope:** Global project-based work connecting clients and independent freelancers.
- **Capabilities:** Project listings (fixed-price or hourly), freelancer portfolios & skill tags, proposal/bid submissions, milestone/status tracking, and saved projects.
- *Note:* Payment gateway/escrow integration is deferred and tracked in [OPEN_DECISIONS.md](OPEN_DECISIONS.md) due to the ₹0 initial budget.

### Portal 4: Career Tools
- **Scope:** Free, high-utility tools that attract organic traffic and retain registered users.
- **Capabilities:**
  - Structured Resume Builder (stored in `Resumes` collection, exportable/printable)
  - Job/Exam Eligibility & Age Calculator
  - Salary / Take-Home / Freelance Rate Calculators
  - ATS Keyword & Profile Completeness Checker

### Portal 5: Career Blog & Information Portal
- **Scope:** SEO-driven editorial content supporting all other portals.
- **Capabilities:** Career guides, exam preparation strategies, interview Q&As, freelancing tips, and country-specific hiring insights, linked to relevant job categories and alerts.

## 3. Core User Personas

| Persona | Primary Portals | Key Needs |
| :--- | :--- | :--- |
| **Anonymous Visitor** | All 5 Portals | Fast search, clean reading, top alert ticker, zero-friction browsing |
| **Candidate / Aspirant** | Gov Portal, Private Jobs, Career Tools, Blog | Personalized job alerts, saved items, resume builder, one-click/tracked applications |
| **Employer (Private)** | Private Jobs | Post/manage jobs, review candidate applications, company branding |
| **Freelancer** | Freelancing Marketplace, Career Tools | Showcase skills, submit proposals, manage active work |
| **Client (Hiring Freelancers)** | Freelancing Marketplace | Post projects, compare proposals, select freelancers |
| **Delegated Admin** | Assigned Portals/Countries | Moderate content, verify gov sources, manage scoped alerts |
| **Owner / Super Admin** | Entire Platform | Full system control, admin delegation, global settings, analytics, audit logs |

## 4. Non-Negotiable Product Decisions

1. **Multi-Country Government Support:** No hard-coded single-country assumptions (no India-only schema).
2. **Configurable Location Hierarchies:** Each country defines its own administrative levels.
3. **Owner-Controlled Governance:** Owner has absolute authority; Admins only exercise delegated permissions.
4. **Prominent Top Rotating Job Alert Ticker:** Visible across the site, powered by canonical listing references (zero duplication).
5. **Personalized Job Alerts:** Users subscribe by portal, country, location, category, and keywords.
6. **Accurate Portal-Wise & Country-Wise Analytics:** Distinct tracking of page views, sessions, unique visitors, registered users, new vs. returning users, apply clicks, searches, and traffic sources.
7. **SEO from Day 1:** Architecture designed for crawlability, structured data, and fast mobile rendering.
8. **Zero-Cost Start (₹0):** All Phase 1–N components must run without paid external services.
