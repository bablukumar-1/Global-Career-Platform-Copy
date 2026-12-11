# Platform Sitemap & URL Architecture

All public URLs are designed to be human-readable, lowercase, hyphenated, SEO-friendly, and structured by portal and country where applicable.

## 1. Global & Shared Routes

| Route | Purpose | Access |
| :--- | :--- | :--- |
| `/` | Global Landing Page (featured portals, top alert ticker, search bar, trending jobs/alerts) | Public |
| `/alerts` | Central Job Alerts Hub (pinned, urgent, filterable by portal, country, category) | Public |
| `/search` | Unified cross-portal search results | Public |
| `/auth/login` | User login | Public |
| `/auth/register` | User registration (Candidate, Employer, Freelancer, Client) | Public |
| `/auth/forgot-password` | Password reset request | Public |
| `/auth/reset-password` | Password reset confirmation | Public |
| `/dashboard` | Role-aware user dashboard redirector | Authenticated |
| `/dashboard/saved` | Saved jobs, gov posts, scholarships, projects, blog posts | Authenticated |
| `/dashboard/alerts` | Personalized job alert subscriptions & notification preferences | Authenticated |
| `/dashboard/notifications` | In-app notification center | Authenticated |
| `/about`, `/contact`, `/privacy`, `/terms`, `/disclaimer` | Trust, legal, and official-source disclaimer pages | Public |

## 2. Portal 1: Government Jobs & Information Portal (`/gov`)

Supports country-scoped browsing (`/gov/:countryCode/...`) as well as global/multi-country overview (`/gov`).

| Route | Purpose |
| :--- | :--- |
| `/gov` | Government Portal Home (country selector, latest verified updates, pinned alerts) |
| `/gov/:country` | Country-specific Government Hub (e.g., `/gov/in`, `/gov/us`, `/gov/ae`, `/gov/ru`, `/gov/gb`) |
| `/gov/:country/jobs` | Government Jobs listing (filterable by location hierarchy, department, qualification) |
| `/gov/:country/jobs/:slug` | Government Job detail page (with official source & verification badge) |
| `/gov/:country/results` | Exam Results listing & `/gov/:country/results/:slug` |
| `/gov/:country/admit-cards` | Admit Cards listing & `/gov/:country/admit-cards/:slug` |
| `/gov/:country/answer-keys` | Answer Keys listing & `/gov/:country/answer-keys/:slug` |
| `/gov/:country/syllabuses` | Syllabuses & Exam Patterns & `/gov/:country/syllabuses/:slug` |
| `/gov/:country/exam-calendars` | Upcoming Exam Calendars |
| `/gov/:country/notifications` | Official Government Notices & Circulars |
| `/gov/:country/scholarships` | Scholarships listing & `/gov/:country/scholarships/:slug` |
| `/gov/:country/admissions` | Admissions listing & `/gov/:country/admissions/:slug` |
| `/gov/:country/locations/:locationSlug` | Location-filtered government updates (adapts to country hierarchy) |

## 3. Portal 2: Global Private Jobs Portal (`/jobs`)

| Route | Purpose |
| :--- | :--- |
| `/jobs` | Global Private Jobs search & directory (country, city, remote, salary, category, skills) |
| `/jobs/remote` | Remote-only private jobs |
| `/jobs/:country` | Country-scoped private jobs |
| `/jobs/category/:categorySlug` | Category-scoped private jobs |
| `/jobs/company/:companySlug` | Employer public profile & active openings |
| `/jobs/detail/:slug` | Private Job detail page & Apply action |
| `/employer/dashboard` | Employer overview, active listings, applicant counts |
| `/employer/jobs/new` | Create private job posting |
| `/employer/jobs/:id/applicants` | Review & update applicant statuses |

## 4. Portal 3: Freelancing Marketplace (`/freelance`)

| Route | Purpose |
| :--- | :--- |
| `/freelance` | Marketplace Home (featured projects, categories, top skills) |
| `/freelance/projects` | Browse open freelance projects |
| `/freelance/projects/:slug` | Project detail & proposal submission |
| `/freelance/freelancers` | Browse freelancer directory |
| `/freelance/freelancers/:username` | Freelancer public profile & portfolio |
| `/freelance/client/projects/new` | Post a new freelance project |
| `/freelance/client/projects/:id/proposals` | Review incoming proposals |
| `/freelance/my-proposals` | Freelancer's submitted proposals & statuses |

## 5. Portal 4: Career Tools (`/tools`)

| Route | Purpose |
| :--- | :--- |
| `/tools` | Career Tools Hub |
| `/tools/resume-builder` | Interactive Resume Builder (create, edit, preview, print/export) |
| `/tools/ats-checker` | Resume-to-job keyword match & readiness checker |
| `/tools/age-eligibility-calculator` | Government exam age & eligibility calculator |
| `/tools/salary-calculator` | Gross-to-net / hourly-to-annual rate calculator |

## 6. Portal 5: Career Blog & Information Portal (`/blog`)

| Route | Purpose |
| :--- | :--- |
| `/blog` | Editorial Home (featured articles, categories, search) |
| `/blog/category/:categorySlug` | Category archive |
| `/blog/:slug` | Article detail page (with related jobs/alerts) |

## 7. Owner & Admin Console (`/admin`)

| Route | Purpose | Access |
| :--- | :--- | :--- |
| `/admin` | Admin/Owner Overview Dashboard | `OWNER`, `ADMIN` (scoped) |
| `/admin/analytics` | Portal-wise & country-wise analytics dashboard | `OWNER`, permitted `ADMIN` |
| `/admin/alerts` | Job Alert ticker & pinned alert manager | `OWNER`, permitted `ADMIN` |
| `/admin/gov-posts` | Government posts, scholarships, admissions moderation & verification | `OWNER`, permitted `ADMIN` |
| `/admin/private-jobs` | Private job & employer moderation | `OWNER`, permitted `ADMIN` |
| `/admin/freelance` | Freelance projects & dispute/content moderation | `OWNER`, permitted `ADMIN` |
| `/admin/blog` | Blog post editor & publishing | `OWNER`, permitted `ADMIN` |
| `/admin/locations` | Country & configurable location hierarchy manager | `OWNER`, permitted `ADMIN` |
| `/admin/users` | User & role status management | `OWNER`, permitted `ADMIN` |
| `/admin/admins` | Delegated Admin creation & permission matrix | **`OWNER` ONLY** |
| `/admin/settings` | Global platform settings & feature flags | **`OWNER` ONLY** |
| `/admin/audit-logs` | Immutable audit trail viewer | **`OWNER` ONLY** (or read-only if explicitly delegated) |


---

## Phase 3 Implemented Routes Sync

| Route | Component / Scope | Access | Status |
| :--- | :--- | :--- | :--- |
| `/gov`, `/gov/:country`, `/gov/:country/:section`, `/gov/:country/:section/:slug` | Government Portal | Public (gated by `GOV` portal status) | Implemented |
| `/jobs`, `/jobs/detail/:slug`, `/jobs/recommended` | Private Jobs & Recommendations | Public / Auth (`PRIVATE` portal gated) | Implemented |
| `/employer/jobs`, `/employer/applicants` | Employer Workspace & Applicant Review | `EMPLOYER` | Implemented |
| `/dashboard`, `/dashboard/alerts`, `/dashboard/applications`, `/dashboard/saved-items` | Candidate / User Dashboard | Authenticated | Implemented |
| `/search` | Unified Global Search | Public (filters out disabled portals) | Implemented |
| `/alerts` | Centralized Alerts Hub | Public (optional preference matching) | Implemented |
| `/portal-unavailable/:code` | Disabled Portal Notice | Public | Implemented |
| `/admin`, `/admin/users`, `/admin/admins`, `/admin/portals`, `/admin/alerts`, `/admin/gov/*`, `/admin/private-jobs`, `/admin/locations`, `/admin/categories`, `/admin/skills`, `/admin/audit-logs`, `/admin/settings` | Owner / Admin Console | `OWNER` / scoped `ADMIN` | Implemented |
| `/freelance`, `/tools`, `/blog` | Future Portals | Public (portal gated) | Placeholder (Phase 4–5) |
