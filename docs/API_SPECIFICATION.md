# REST API Specification (`/api/v1/`)

All backend endpoints are served under the fixed prefix `/api/v1/` using JSON request and response bodies validated with **Zod**.

## 1. Standard Response Envelopes

### Success Response
```json
{
  "success": true,
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 142,
    "totalPages": 8
  }
}
```
*(The `meta` object is included on paginated list responses.)*

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request payload",
    "details": [
      { "field": "countryCode", "message": "Must be a 2-letter ISO code" }
    ]
  }
}
```

### Standard HTTP Status Codes
- `200 OK` / `201 Created` — Success
- `400 Bad Request` / `422 Unprocessable Entity` — Zod validation failure
- `401 Unauthorized` — Missing or invalid JWT
- `403 Forbidden` — Insufficient role or delegated permission/scope
- `404 Not Found` — Resource not found or soft-deleted
- `409 Conflict` — Duplicate record (unique index) or Optimistic Concurrency Control (`__v`) mismatch
- `429 Too Many Requests` — Rate limit exceeded

---

## 2. Endpoint Groups

### A. Auth & Profile (`/api/v1/auth`, `/api/v1/me`)
| Method | Path | Description | Auth |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Register Candidate, Employer, Freelancer, or Client (never `OWNER`/`ADMIN`) | Public |
| `POST` | `/auth/login` | Authenticate & issue access/refresh tokens | Public |
| `POST` | `/auth/refresh` | Rotate refresh token | Public (Cookie/Token) |
| `POST` | `/auth/logout` | Revoke session/refresh token | Authenticated |
| `POST` | `/auth/forgot-password` | Request password reset token | Public |
| `POST` | `/auth/reset-password` | Complete password reset | Public |
| `GET` | `/me` | Get current user + role profile | Authenticated |
| `PATCH` | `/me` | Update profile (supports `__v` OCC) | Authenticated |

### B. Locations & Taxonomy (`/api/v1/locations`, `/api/v1/categories`, `/api/v1/skills`)
| Method | Path | Description | Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/locations/countries` | List enabled countries & their configurable hierarchy definitions | Public |
| `GET` | `/locations/:countryCode/nodes` | Query location nodes (`?parentId=`, `?depth=`, `?q=`) | Public |
| `POST` | `/admin/locations/:countryCode/hierarchy` | Define/update country hierarchy | `OWNER` |
| `POST` | `/admin/locations/:countryCode/nodes` | Add location node | `OWNER` / permitted `ADMIN` |
| `GET` | `/categories` | List categories (`?portal=GOV\|PRIVATE\|FREELANCE\|BLOG`) | Public |
| `GET` | `/skills` | Search/list normalized skills (`?q=`) | Public |

### C. Government Portal (`/api/v1/gov`)
| Method | Path | Description | Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/gov/posts` | List gov posts (`?country=`, `?postType=`, `?locationId=`, `?category=`, `?q=`) | Public |
| `GET` | `/gov/posts/:countryCode/:slug` | Get gov post detail (includes official source & verification date) | Public |
| `GET` | `/gov/scholarships` | List scholarships (`?country=`, `?educationLevel=`) | Public |
| `GET` | `/gov/scholarships/:countryCode/:slug` | Get scholarship detail | Public |
| `GET` | `/gov/admissions` | List admissions (`?country=`, `?programLevel=`) | Public |
| `GET` | `/gov/admissions/:countryCode/:slug` | Get admission detail | Public |
| `POST` | `/admin/gov/posts` | Create gov post (requires `officialSourceUrl`, `officialSourceName`) | `OWNER` / permitted `ADMIN` |
| `PATCH` | `/admin/gov/posts/:id` | Update gov post (enforces `__v` OCC + country scope) | `OWNER` / permitted `ADMIN` |
| `POST` | `/admin/gov/posts/:id/verify` | Record `verifiedAt` & `verifiedBy` | `OWNER` / permitted `ADMIN` |

### D. Global Private Jobs (`/api/v1/jobs`, `/api/v1/employer`)
| Method | Path | Description | Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/jobs` | Search private jobs (`?country=`, `?locationId=`, `?workMode=`, `?category=`, `?skills=`) | Public |
| `GET` | `/jobs/:slug` | Get private job detail | Public |
| `POST` | `/jobs/:id/apply` | Submit candidate application (supports `Idempotency-Key`) | `CANDIDATE` |
| `GET` | `/employer/jobs` | List employer's own jobs | `EMPLOYER` |
| `POST` | `/employer/jobs` | Create job posting | `EMPLOYER` |
| `PATCH` | `/employer/jobs/:id` | Update job posting (`__v` OCC) | `EMPLOYER` |
| `GET` | `/employer/jobs/:id/applications` | List applicants for a job | `EMPLOYER` |
| `PATCH` | `/employer/applications/:id/status` | Shortlist/Reject/Hire applicant | `EMPLOYER` |

### E. Freelancing Marketplace (`/api/v1/freelance`)
| Method | Path | Description | Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/freelance/freelancers` | Public directory (`APPROVED`, complete, public, active users; search/filter/sort/paginate) | Public (`FREELANCE` enabled) |
| `GET` | `/freelance/freelancers/:username` | Public freelancer profile detail (`OD-18` contact-private) | Public (`FREELANCE` enabled) |
| `GET` | `/freelance/freelancers/check-username/:username` | Check username availability | `FREELANCER` |
| `GET`/`PUT` | `/freelance/freelancer/profile` | Get or upsert own freelancer profile (OCC `__v`, HTTPS URLs `OD-23`) | `FREELANCER` |
| `PATCH` | `/freelance/freelancer/profile/visibility` | Toggle `isPublic` / `availabilityStatus` | `FREELANCER` |
| `POST` | `/freelance/freelancer/profile/submit` | Submit or resubmit complete/rejected profile for pre-moderation (`OD-22`) | `FREELANCER` |
| `GET` | `/freelance/admin/profiles` | List profiles for Admin/Owner moderation (delegated scope) | `OWNER` / `ADMIN` (`freelance:read`) |
| `PATCH` | `/freelance/admin/profiles/:id/moderate` | Approve, reject (reason required), hide, or restore profile | `OWNER` / `ADMIN` (`freelance:moderate`) |
| `DELETE` | `/freelance/admin/profiles/:id` | Soft-delete freelancer profile | `OWNER` / `ADMIN` (`freelance:delete`) |
| `GET` | `/freelance/projects` | Browse approved open projects (filters, sort, pagination) | Public (`FREELANCE` enabled) |
| `GET` | `/freelance/projects/:slug` | Get public project detail (`OD-18` private contact, `OD-26` closed/expired banner, `404` hidden/deleted) | Public (`FREELANCE` enabled) |
| `GET` | `/freelance/client/profile` | Get or auto-initialize lightweight `ClientProfile` (`OD-24`) | `CLIENT` |
| `PUT` | `/freelance/client/profile` | Update `ClientProfile` inline (`__v` OCC) | `CLIENT` |
| `GET` | `/freelance/client/projects` | List authenticated Client's own projects | `CLIENT` |
| `GET` | `/freelance/client/projects/:id` | Get own project detail (including `rejectionReason`) | `CLIENT` |
| `POST` | `/freelance/client/projects` | Create project (`DRAFT` or `PENDING_REVIEW`) | `CLIENT` |
| `PUT` | `/freelance/client/projects/:id` | Update own project (`__v` OCC; editing `APPROVED` returns to `PENDING_REVIEW`) | `CLIENT` |
| `POST` | `/freelance/client/projects/:id/submit` | Submit `DRAFT` or `REJECTED` project for `OD-15` pre-moderation | `CLIENT` |
| `PATCH` | `/freelance/client/projects/:id/close` | Close/withdraw own `OPEN` project (`OD-26`) | `CLIENT` |
| `GET` | `/freelance/admin/projects` | List projects for Admin/Owner moderation queue (country-scoped) | `OWNER` / `ADMIN` (`freelance:read`) |
| `PATCH` | `/freelance/admin/projects/:id/moderate` | Approve, reject (reason required), hide, or restore project | `OWNER` / `ADMIN` (`freelance:moderate`) |
| `DELETE` | `/freelance/admin/projects/:id` | Soft-delete project | `OWNER` / `ADMIN` (`freelance:delete`) |
| `POST` | `/freelance/projects/:id/proposals` | Submit proposal (`OD-27` approved profile required, `OD-29` currency precision) | `FREELANCER` (`FREELANCE` enabled) |
| `GET` | `/freelance/freelancer/proposals` | List Freelancer's proposals (`OD-18` contact only when `ACCEPTED`) | `FREELANCER` |
| `GET` | `/freelance/freelancer/proposals/:id` | Get own proposal detail | `FREELANCER` |
| `PATCH` | `/freelance/freelancer/proposals/:id/withdraw` | Withdraw active proposal before `IN_PROGRESS` (`OD-16`) | `FREELANCER` |
| `PUT` | `/freelance/freelancer/proposals/:id/revise` | Submit single in-place revision (`OD-16`, `resubmissionCount: 0 -> 1`) | `FREELANCER` (`FREELANCE` enabled) |
| `GET` | `/freelance/client/projects/:id/proposals` | List proposals for owned project (`OD-18` contact only when `ACCEPTED`) | `CLIENT` |
| `PATCH` | `/freelance/client/proposals/:id/shortlist` | Shortlist `SUBMITTED` proposal | `CLIENT` |
| `PATCH` | `/freelance/client/proposals/:id/reject` | Reject `SUBMITTED`/`SHORTLISTED` proposal | `CLIENT` |
| `POST` | `/freelance/client/proposals/:id/accept` | Accept proposal (`rs0` transaction, `IN_PROGRESS`, `OD-28` auto-reject, `OD-18` contact reveal) | `CLIENT` |
| `GET` | `/freelance/workspace/:projectId` | Get active/completed/cancelled/disputed project workspace | Matched `CLIENT` / `FREELANCER` |
| `POST` | `/freelance/workspace/:projectId/progress` | Post progress update + optional HTTPS links | Matched `CLIENT` / `FREELANCER` |
| `POST` | `/freelance/workspace/:projectId/request-completion` | Request completion (`OD-30`) | Accepted `FREELANCER` |
| `POST` | `/freelance/workspace/:projectId/confirm-completion` | Confirm completion (`rs0` transaction + `completedProjectsCount++`) | Project `CLIENT` |
| `POST` | `/freelance/workspace/:projectId/reject-completion` | Reject completion with mandatory reason (`OD-31`) | Project `CLIENT` |
| `PATCH` | `/freelance/workspace/:projectId/extend-deadline` | Extend deadline forward (`OD-35`) | Project `CLIENT` |
| `POST` | `/freelance/workspace/:projectId/request-cancellation` | Request mutual cancellation (`OD-32`) | Matched `CLIENT` / `FREELANCER` |
| `POST` | `/freelance/workspace/:projectId/confirm-cancellation` | Confirm mutual cancellation (`OD-32`) | Counterparty |
| `POST` | `/freelance/workspace/:projectId/dispute` | Open dispute (freezes lifecycle actions, `OD-33`) | Matched `CLIENT` / `FREELANCER` |
| `PATCH` | `/freelance/admin/projects/:projectId/resolve-dispute` | Resolve `DISPUTED` project (`OD-33`, `AuditLog` + `OwnerNotification`) | `OWNER` / `ADMIN` (`freelance:moderate`) |

### F. Career Tools & Blog (`/api/v1/tools`, `/api/v1/blog`)
| Method | Path | Description | Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/tools/resumes` | List candidate's resumes | `CANDIDATE` |
| `POST` | `/tools/resumes` | Create resume | `CANDIDATE` |
| `PATCH` | `/tools/resumes/:id` | Update resume (`__v` OCC) | `CANDIDATE` |
| `POST` | `/tools/ats-check` | Compare resume text/skills against a target job | Authenticated |
| `GET` | `/blog/posts` | List published blog articles | Public |
| `GET` | `/blog/posts/:slug` | Get blog article detail | Public |

### G. Saved Items, Job Alerts, Notifications & Analytics
| Method | Path | Description | Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/saved` | List user's saved items | Authenticated |
| `POST` | `/saved` | Save item (`{ itemType, itemId }`, idempotent) | Authenticated |
| `DELETE` | `/saved/:itemType/:itemId` | Remove saved item | Authenticated |
| `GET` | `/alerts/ticker` | Get active rotating ticker alerts (`?country=`, cached) | Public |
| `GET` | `/alerts` | List all active alerts (`?portal=`, `?country=`, `?category=`) | Public |
| `POST` | `/admin/alerts` | Create alert referencing an existing listing | `OWNER` / permitted `ADMIN` |
| `GET` | `/notifications` | Get authenticated user's in-app notifications (`?view=all|unread`, 90d TTL `OD-34`) | Authenticated |
| `GET` | `/notifications/unread-count` | Get unread notification count | Authenticated |
| `PATCH` | `/notifications/:id/read` | Mark single notification read (ownership enforced) | Authenticated |
| `PATCH` | `/notifications/read-all` | Mark all unread notifications read | Authenticated |
| `POST` | `/analytics/events` | Ingest `PAGE_VIEW`, `APPLY_CLICK`, `ALERT_CLICK`, `SEARCH` | Public (rate-limited) |
| `GET` | `/admin/analytics/summary` | Portal-wise & country-wise analytics summary | `OWNER` / permitted `ADMIN` |

### H. Owner-Exclusive Governance (`/api/v1/owner`)
| Method | Path | Description | Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/owner/admins` | List all delegated Admins & their permissions | `OWNER` ONLY |
| `POST` | `/owner/admins` | Create/promote delegated Admin with explicit permissions & scope | `OWNER` ONLY |
| `PATCH` | `/owner/admins/:id/permissions` | Update or revoke Admin permissions/countries/portals | `OWNER` ONLY |
| `GET` | `/owner/settings` | Read global platform settings | `OWNER` ONLY |
| `PATCH` | `/owner/settings/:key` | Update global platform settings (`__v` OCC) | `OWNER` ONLY |
| `GET` | `/owner/audit-logs` | Query immutable audit logs | `OWNER` ONLY |


---

## Phase 3 Implemented Endpoints Sync

- **Search:** `GET /api/v1/search` (keyword, `portal`, `countryCode`, `locationId`, `categoryId`, `postType`, `employmentType`, `workMode`, pagination).
- **Saved Items (Authenticated):** `GET /api/v1/saved-items`, `GET /api/v1/saved-items/ids`, `POST /api/v1/saved-items`, `DELETE /api/v1/saved-items`, `DELETE /api/v1/saved-items/:id`.
- **Alerts Hub & Admin Console:**
  - Public: `GET /api/v1/alerts/ticker`, `GET /api/v1/alerts/hub` (`optionalAuthenticate`, supports `usePreferences=true`).
  - User Preferences: `GET /api/v1/alerts/preferences`, `PUT /api/v1/alerts/preferences`, `PATCH /api/v1/alerts/preferences/status`.
  - Admin Console: `GET /api/v1/alerts/admin`, `GET /api/v1/alerts/admin/:id`, `GET /api/v1/alerts/admin/lookup-targets`, `POST /api/v1/alerts/admin`, `PATCH /api/v1/alerts/admin/:id`, `PATCH /api/v1/alerts/admin/:id/status`, `PATCH /api/v1/alerts/admin/:id/pin`.
- **Employer Applicants (`EMPLOYER`):** `GET /api/v1/jobs/employer/applicants`, `GET /api/v1/jobs/employer/applicants/:applicationId`, `PATCH /api/v1/jobs/employer/applicants/:applicationId/status`.
- **Owner Governance (`OWNER`):** `GET /api/v1/owner/overview`, `GET /api/v1/owner/portals`, `PATCH /api/v1/owner/portals/:code/status`, `GET/POST /api/v1/owner/admins*`, `PATCH/DELETE /api/v1/owner/admins/:id/permissions`.
- **User Management (`OWNER` / scoped `ADMIN`):** `GET /api/v1/admin/users`, `GET /api/v1/admin/users/:id`, `PATCH /api/v1/admin/users/:id/status`.
- **Public Portal Status:** `GET /api/v1/portals/status`.

---

## Phase 6 Implemented Endpoints Sync (`/api/v1/analytics`)

- **Public Event Ingestion:** `POST /api/v1/analytics/events` (single or batch max 10; rate-limited, `DNT: 1` opt-out, bot-filtered, `OD-13` portal-gated, `OD-21` trusted-proxy country resolution).
- **Scoped Analytics Reporting (`OWNER` or `ADMIN` with `analytics:read` restricted to `delegatedScope.portals` & `delegatedScope.countries` per `OD-48`):**
  - `GET /api/v1/analytics/summary`
  - `GET /api/v1/analytics/trends`
  - `GET /api/v1/analytics/portals/gov`
  - `GET /api/v1/analytics/portals/private-jobs`
  - `GET /api/v1/analytics/portals/freelance`
  - `GET /api/v1/analytics/portals/tools-blog`
  - `GET /api/v1/analytics/countries` (strictly separates `visitorCountries` from `registeredUserCountries`)
  - `GET /api/v1/analytics/searches` (`topKeywords` & `zeroResultKeywords`)
- **`OWNER`-Only Export (`OD-49`):** `GET /api/v1/analytics/export?format=csv|json` (formula-injection-safe CSV, audited in `AuditLog` as `ANALYTICS_EXPORTED`).

---

## Phase 8 Implemented Endpoints Sync

- **Alert Digest & Unsubscribe (`OD-02`, `OD-54`):** Extended `PUT /api/v1/alerts/preferences` (`portals`, `digestFrequency`, `emailDigestConsent`, `digestTimezone`, `digestPreferredHour`) + `GET`/`POST /api/v1/alerts/digest/unsubscribe` (signed HMAC token).
- **Verified Employer Reviews (`OD-55`):** `GET /api/v1/jobs/employers/:employerId/reviews`, `POST /api/v1/jobs/detail/:slug/employer-reviews` (`CANDIDATE` with `INTERNAL` `JobApplication`), `POST /api/v1/jobs/employer-reviews/:reviewId/report`, `GET /api/v1/jobs/admin/employer-reviews`, `PATCH /api/v1/jobs/admin/employer-reviews/:reviewId/moderate`.
- **Support & Source-Correction Intake (`OD-56`):** `POST /api/v1/support/inquiries` (public/optional auth, rate-limited) + `GET /api/v1/support/admin/inquiries` & `PATCH /api/v1/support/admin/inquiries/:id` (`OWNER` / `ADMIN`).
