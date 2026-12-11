# Phase 4 — Freelancing Marketplace Implementation Blueprint

**Project:** Global Career Platform (`GLJobFinder`)  
**Status:** Planning & Blueprint Updated (`OD-15`–`OD-19` Approved; awaiting `OD-17` parameter finalization & Milestone 4.1 start approval)  
**Budget Constraint:** ₹0 (No paid services, escrow, payment gateways, or paid APIs)  
**Stack:** Angular 19 + Tailwind CSS v3 (separate `.ts`, `.html`, `.css` files) | Node.js + Express.js (JavaScript ESM + JSDoc + Zod) | MongoDB + Mongoose

---

## 1. Existing Repository Findings

### Reusable Foundations Already Present
- **Auth & Roles (`backend/src/modules/rbac/rbac.constants.js`):** `ROLES.FREELANCER` and `ROLES.CLIENT` are already in `PUBLIC_REGISTER_ROLES` and selectable in `RegisterComponent`.
- **Admin Permissions (`rbac.constants.js`):** `freelance:read`, `freelance:moderate`, `freelance:delete` are already registered in `ADMIN_PERMISSIONS`; `'FREELANCE'` is in `PORTAL_SCOPES`.
- **Portal Management (`backend/src/modules/portals/portals.service.js`, `app.routes.ts`):** `FREELANCE` portal toggle is live in `/admin/portals` and `/freelance` is gated by `portalEnabledGuard('FREELANCE')`.
- **Shared Modules:** `Location` (country hierarchies), `Category` (`portalScope: ['FREELANCE']`), `Skill`, `AuditLog`, `sanitizeJobHtml`, `AppError`, and `validateRequest` are ready to reuse.

### Unfinished / Missing Foundations
- No `FreelancerProfile`, `ClientProfile`, `Project`, `Proposal`, `ProjectReview`, or `Notification` Mongoose models exist yet.
- No `/api/v1/freelance/*` backend module or `/admin/freelance` routes exist yet.
- Frontend `/freelance` currently points to the `loadPortalFoundation` placeholder.

---

## 2. Approved Phase 4 Policy Decisions & Pending Details

### Approved Decisions (`OD-15` to `OD-19`)
- **`OD-15` (Pre-Moderation Required):** All Client-posted freelance projects require Admin (`freelance:moderate`) or `OWNER` pre-moderation (`moderationStatus: 'APPROVED'`) before appearing publicly in `/freelance` or `/search`.
- **`OD-16` (Withdrawal & Single Resubmission):** A Freelancer may withdraw a submitted/shortlisted proposal (`WITHDRAWN`) and submit **at most one** revised proposal (`resubmissionCount <= 1`) on that project, strictly before the project transitions to `IN_PROGRESS`.
- **`OD-17` (Double-Blind Reviews):** Reviews are strictly limited to `COMPLETED` projects and are **double-blind**: submitted reviews stay hidden (`isPublished: false`) until **both** the Client and accepted Freelancer submit, or until a defined reveal deadline expires if only one party submits.
- **`OD-18` (Contact Privacy Until Acceptance):** Client and Freelancer direct contact details (email, phone, direct contact info) are never exposed in public profiles, project listings, or pre-acceptance proposals; they are revealed only between the Client and Freelancer once a proposal reaches `ACCEPTED`.
- **`OD-19` (In-App Notifications Only):** Phase 4 uses in-app `Notification` records exclusively for the ₹0 MVP — no paid email, SMS, or external notification APIs.

### Remaining Details Awaiting Specification
- **`OD-17` Parameters:** Exact double-blind reveal deadline duration (e.g., 7 or 14 days after project completion) and post-submission review edit policy (immutable vs editable prior to reveal) remain to be finalized before Milestone 4.5 implementation.

---

## 3. Proposed Phase 4 Milestone Sequence

1. **Milestone 4.1 — Profiles & Directory (`FreelancerProfile` + `ClientProfile`)**
   - Freelancer profile management (`/freelancer/profile`), skills, experience, hourly rate, portfolio links, availability status, and visibility toggle.
   - Client profile management (`/client/profile`), company/display info, country/location.
   - Public Freelancer directory (`/freelance/freelancers` and `/freelance/freelancers/:username`), strictly excluding direct contact details (`OD-18`).
2. **Milestone 4.2 — Project Posting, Pre-Moderation & Discovery (`Project`)**
   - Client project creation/edit/archive (`/client/projects`), categories, skills, budget type (`FIXED` | `HOURLY`), budget range, currency, deadline, work mode (`REMOTE` | `ONSITE` | `HYBRID`), and **pre-moderation** submission (`DRAFT` -> `PENDING` -> `APPROVED` + `OPEN` per `OD-15`).
   - Public `/freelance` landing & `/freelance/projects/:slug` detail page showing only `APPROVED` + `OPEN` projects with keyword, category, skill, budget, country, and work-mode filters, respecting `FREELANCE` portal availability.
3. **Milestone 4.3 — Proposals, Bidding & Transactional Acceptance (`Proposal`)**
   - Freelancer proposal submission (`/freelance/projects/:slug/propose`), cover letter, proposed amount, estimated days, withdrawal + max **one** revised resubmission before `IN_PROGRESS` (`OD-16`), and My Proposals dashboard (`/freelancer/proposals`).
   - Client proposal review (`/client/projects/:id/proposals`), shortlist, reject, and **atomic MongoDB transaction** acceptance (sets `project.status = 'IN_PROGRESS'`, `selectedProposalId`, marks winning proposal `ACCEPTED`, rejects competing submitted/shortlisted proposals, and unlocks Client/Freelancer contact details per `OD-18`).
4. **Milestone 4.4 — Project Lifecycle, Completion & In-App Notifications (`Notification`)**
   - Progress tracking & milestone/deliverable status notes between Client and accepted Freelancer.
   - Project completion workflow (`IN_PROGRESS` -> `COMPLETED` or `CANCELLED`) with mutual/client confirmation and `completedProjectsCount` atomic `$inc`.
   - In-app `Notification` model & bell/inbox for proposal status, project acceptance, and completion events (`OD-19`, ₹0 in-app only).
5. **Milestone 4.5 — Double-Blind Ratings & Reviews + Admin Moderation Console**
   - Verified post-completion double-blind ratings & reviews (`ProjectReview`: 1–5 stars + comment, strictly gated to `COMPLETED` projects, revealed when both parties submit or after the `OD-17` reveal deadline; deadline & edit policy to be finalized).
   - Admin Freelance Moderation Console (`/admin/freelance`) enforcing `freelance:read`, `freelance:moderate`, `freelance:delete`, and delegated `FREELANCE` + country scopes, with `AuditLog` coverage.
   - Optional cross-integration: extend `SavedItem` to support `FREELANCE_PROJECT` and update Live Owner Overview metrics for `FREELANCE`.

---

## 4. Database Architecture (Models, Relationships & Indexes)

### A. `FreelancerProfile` (`freelancer_profiles`)
- **Fields:** `userId` (unique ref `User`), `username` (unique lowercase slug), `headline`, `bio` (sanitized), `experienceYears`, `hourlyRate`, `currency`, `skillIds[]` (ref `Skill`), `portfolioItems[]` (bounded max 10: `{ title, url, description }`), `countryCode`, `locationId` (ref `Location`), `availabilityStatus` (`AVAILABLE` | `BUSY` | `UNAVAILABLE`), `isPublic` (Boolean), `completedProjectsCount`, `ratingAverage`, `ratingCount`, `isDeleted`, `deletedAt`, OCC `__v`.
- **Indexes:** `{ userId: 1 }` (`unique`), `{ username: 1 }` (`unique`), `{ isPublic: 1, isDeleted: 1, countryCode: 1, availabilityStatus: 1 }`, `{ skillIds: 1 }`.

### B. `ClientProfile` (`client_profiles`)
- **Fields:** `userId` (unique ref `User`), `displayName`, `companyName` (optional), `website` (optional), `description`, `countryCode`, `locationId` (ref `Location`), `postedProjectsCount`, `ratingAverage`, `ratingCount`, `isDeleted`, `deletedAt`, OCC `__v`.
- **Indexes:** `{ userId: 1 }` (`unique`), `{ countryCode: 1, isDeleted: 1 }`.

### C. `Project` (`projects`)
- **Fields:** `clientId` (ref `ClientProfile`), `createdBy` (ref `User`), `title`, `slug` (unique), `description` (sanitized HTML), `categoryId` (ref `Category`), `skillIds[]` (ref `Skill`), `workMode` (`REMOTE` | `ONSITE` | `HYBRID`), `countryCode`, `locationIds[]` (ref `Location`), `budgetType` (`FIXED` | `HOURLY`), `budgetMin`, `budgetMax`, `currency`, `deadlineAt`, `moderationStatus` (`PENDING` | `APPROVED` | `REJECTED`), `rejectionReason`, `status` (`DRAFT` | `OPEN` | `IN_PROGRESS` | `COMPLETED` | `CANCELLED` | `ARCHIVED`), `selectedProposalId` (ref `Proposal`, nullable), `acceptedFreelancerId` (ref `FreelancerProfile`, nullable), `proposalCount`, `progressNotes[]` (bounded updates), `publishedAt`, `completedAt`, `isDeleted`, `deletedAt`, OCC `__v`.
- **Indexes:** `{ slug: 1 }` (`unique`), `{ status: 1, moderationStatus: 1, isDeleted: 1, countryCode: 1, publishedAt: -1 }`, `{ clientId: 1, status: 1, isDeleted: 1 }`, `{ categoryId: 1, budgetType: 1, workMode: 1 }`, `{ skillIds: 1 }`.

### D. `Proposal` (`proposals`)
- **Fields:** `projectId` (ref `Project`), `clientId` (ref `ClientProfile`), `freelancerId` (ref `FreelancerProfile`), `createdBy` (ref `User`), `coverLetter`, `proposedAmount`, `currency`, `estimatedDays`, `status` (`SUBMITTED` | `SHORTLISTED` | `ACCEPTED` | `REJECTED` | `WITHDRAWN`), `resubmissionCount` (integer, default `0`, max `1` per `OD-16`), `withdrawnAt`, `statusHistory[]`, `isDeleted`, `deletedAt`, OCC `__v`.
- **Indexes:** `{ projectId: 1, freelancerId: 1 }` (`unique` — one proposal document per freelancer per project; a single revised resubmission before `IN_PROGRESS` updates the existing record and increments `resubmissionCount`), `{ freelancerId: 1, status: 1, isDeleted: 1 }`, `{ projectId: 1, status: 1, createdAt: -1 }`.

### E. `ProjectReview` (`project_reviews`)
- **Fields:** `projectId` (ref `Project`), `reviewerId` (ref `User`), `revieweeId` (ref `User`), `reviewerRole` (`CLIENT` | `FREELANCER`), `rating` (1–5 integer), `comment` (max 1000 chars), `isPublished` (Boolean, default `false` — double-blind per `OD-17`), `revealAt` (Date — reveal deadline after project completion, exact duration TBD), `publishedAt`, `isHidden` (moderation flag), `moderationNote`, `isDeleted`, OCC `__v`.
- **Indexes:** `{ projectId: 1, reviewerId: 1 }` (`unique` — one review per participant per completed project), `{ revieweeId: 1, isPublished: 1, isHidden: 1, isDeleted: 1, createdAt: -1 }`, `{ isPublished: 1, revealAt: 1, isDeleted: 1 }`.

### F. `Notification` (`notifications`)
- **Fields:** `userId` (ref `User`), `type` (`PROPOSAL_RECEIVED` | `PROPOSAL_STATUS` | `PROJECT_COMPLETED` | `REVIEW_RECEIVED` | `SYSTEM`), `title`, `message`, `route`, `isRead`, `readAt`, `createdAt`.
- **Indexes:** `{ userId: 1, isRead: 1, createdAt: -1 }`.

---

## 5. Proposed API Endpoints (`/api/v1/freelance`)

| Method | Endpoint | Purpose | Access |
| :--- | :--- | :--- | :--- |
| `GET` | `/freelance/freelancers` | Browse public freelancer profiles | Public (`FREELANCE` enabled) |
| `GET` | `/freelance/freelancers/:username` | Public freelancer profile detail | Public (`FREELANCE` enabled) |
| `GET`/`PUT` | `/freelance/freelancer/profile` | Manage own freelancer profile | `FREELANCER` |
| `GET`/`PUT` | `/freelance/client/profile` | Manage own client profile | `CLIENT` |
| `GET` | `/freelance/projects` | Search & filter open projects | Public (`FREELANCE` enabled) |
| `GET` | `/freelance/projects/:slug` | Public project detail | Public (`FREELANCE` enabled) |
| `GET`/`POST` | `/freelance/client/projects` | List own / create project | `CLIENT` |
| `PATCH`/`POST` | `/freelance/client/projects/:id` / `:id/complete` | Update, cancel, or complete project | `CLIENT` (owner only) |
| `POST` | `/freelance/projects/:slug/proposals` | Submit proposal (unique + transaction) | `FREELANCER` (`FREELANCE` enabled) |
| `GET` | `/freelance/freelancer/proposals` | List own proposals | `FREELANCER` |
| `PATCH` | `/freelance/freelancer/proposals/:id/withdraw` | Withdraw proposal | `FREELANCER` (owner only) |
| `GET` | `/freelance/client/projects/:id/proposals` | List proposals for owned project | `CLIENT` (owner only) |
| `PATCH` | `/freelance/client/proposals/:id/shortlist` | Shortlist or reject proposal | `CLIENT` (owner only) |
| `POST` | `/freelance/client/proposals/:id/accept` | Accept proposal (ACID transaction) | `CLIENT` (owner only) |
| `POST` | `/freelance/projects/:id/progress` | Add progress update | `CLIENT` or accepted `FREELANCER` |
| `POST` | `/freelance/projects/:id/reviews` | Submit rating/review (`COMPLETED` only) | `CLIENT` or accepted `FREELANCER` |
| `GET` | `/freelance/admin/projects` | Moderate/list freelance projects | `OWNER` / `ADMIN` (`freelance:read`) |
| `POST` | `/freelance/admin/projects/:id/status` | Approve/reject/hide project | `OWNER` / `ADMIN` (`freelance:moderate`) |
| `DELETE` | `/freelance/admin/projects/:id` | Soft-delete project | `OWNER` / `ADMIN` (`freelance:delete`) |
| `PATCH` | `/freelance/admin/reviews/:id/moderate` | Hide/restore abusive review | `OWNER` / `ADMIN` (`freelance:moderate`) |

---

## 6. RBAC & Security Matrix

| Role / Permission | Public Browse | Profile CRUD | Project Post & Proposal Review | Submit / Revise Proposal | Accept / Complete | Contact Visibility | Admin Moderate / Delete |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Guest | Approved & Open only (if enabled) | `401` | `401` | `401` | `401` | Hidden (`OD-18`) | `401` |
| `FREELANCER` | Approved & Open only | Own `FreelancerProfile` | `403` | Yes (max 1 revision after withdraw before `IN_PROGRESS`, `OD-16`) | Progress notes & double-blind review on accepted project | Revealed after `ACCEPTED` (`OD-18`) | `403` |
| `CLIENT` | Approved & Open only | Own `ClientProfile` | Own `Project`s (pre-moderated `OD-15`) & their `Proposal`s | `403` | Own projects & double-blind review | Revealed after `ACCEPTED` (`OD-18`) | `403` |
| `ADMIN` (`freelance:read`) | Yes | No | Read in delegated scope | No | No | Audit/admin view in scope | Read in delegated scope |
| `ADMIN` (`freelance:moderate`) | Yes | No | Pre-moderate projects (`OD-15`) & hide abusive reviews | No | No | Audit/admin view in scope | Approve/reject/hide in scope |
| `ADMIN` (`freelance:delete`) | Yes | No | No | No | No | Audit/admin view in scope | Soft-delete in scope |
| `OWNER` | Yes | N/A | Full oversight | N/A | Full oversight | Full oversight | Unrestricted |

### Security, Privacy & Abuse-Prevention Controls
- **Zero Payment/Escrow Risk:** No card/bank/escrow data collected (`OD-06`).
- **Pre-Moderation Gate (`OD-15`):** Public `/freelance/projects` and `/search` only return projects with `moderationStatus === 'APPROVED'` and `status === 'OPEN'`.
- **Contact Privacy (`OD-18`):** Email, phone, and direct contact fields are omitted from public profiles, project cards, and pre-acceptance proposals; only revealed between the Client and accepted Freelancer once `proposal.status === 'ACCEPTED'`.
- **XSS & HTML Sanitization:** Reuse `sanitizeJobHtml` on project descriptions and `bio`.
- **Strict Ownership & State Guards:** Clients can only inspect proposals for their own projects; Freelancers can withdraw and resubmit at most once (`resubmissionCount <= 1`) before `IN_PROGRESS` (`OD-16`); double-blind reviews (`OD-17`) are strictly blocked until `project.status === 'COMPLETED'`.
- **Concurrency & Rate Limiting:** MongoDB ACID transaction on proposal acceptance; OCC (`__v`) on project/proposal updates; rate limiting on proposal & review creation.
- **In-App Notifications Only (`OD-19`):** All notifications are stored in the `Notification` collection at ₹0 with no paid external notification APIs.
- **Disabled Portal Behavior:** When `FREELANCE` is disabled via `/admin/portals`, public `/freelance*` APIs return `503 PORTAL_DISABLED` and navigation hides `/freelance`, while existing records remain preserved and Owner/Admin retain read/management access (`OD-13`).
