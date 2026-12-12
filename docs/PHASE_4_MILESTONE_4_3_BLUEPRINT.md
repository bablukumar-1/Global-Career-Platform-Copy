# Global Career Platform — Phase 4.3 Implementation Blueprint
## Proposals, Bidding & Transactional Project Acceptance

**Project:** Global Career Platform (`GLJobFinder`)  
**Branch / Baseline:** `master` @ `7414230` (Phase 4.1 & Phase 4.2 completed and committed)  
**Document Status:** IMPLEMENTED (Phase 4.3 Complete — `OD-16`, `OD-18`, `OD-27`, `OD-28`, and `OD-29` implemented; awaiting Owner review & commit approval)  
**Budget Constraint:** ₹0 (Zero paid services, escrow providers, paid email/SMS, or external notification APIs)  
**Stack:** Angular 19 + Tailwind CSS v3 (separate `.ts`, `.html`, `.css`) | Node.js + Express.js (JavaScript ESM + JSDoc + Zod) | MongoDB + Mongoose (`rs0` transactions)  

---

## 1. Scope & Strict Boundaries

### In Scope (Milestone 4.3 — PLANNED)
1. **Freelancer Proposal Submission (`FREELANCER`):** Submit a proposal on an `APPROVED`, `OPEN`, non-expired, non-deleted `FreelanceProject` with proposed budget (`proposedAmount`, `currency`), delivery timeline (`deliveryDays`), cover letter (`coverLetter`), and optional portfolio item references (`portfolioItemRefs[]` from `FreelancerProfile.portfolioItems`).
2. **Proposal Withdrawal & One-Time Revision (`OD-16`):** Freelancer may withdraw an active (`SUBMITTED` / `SHORTLISTED`) proposal (`WITHDRAWN`) and submit **at most one** revised proposal (`resubmissionCount <= 1`) on the same project before the project reaches `IN_PROGRESS`.
3. **Client Proposal Inbox & Review (`CLIENT`):** View, filter (`status`, `sort`), shortlist (`SHORTLISTED`), reject (`REJECTED` with optional/short note), and **accept** (`ACCEPTED`) proposals on owned projects.
4. **Transactional Acceptance & Single-Winner Invariant:** Atomically transition `FreelanceProject.projectStatus` from `OPEN` to `IN_PROGRESS` inside a MongoDB transaction (`rs0`), preventing multiple accepted proposals for a single project.
5. **Contact Reveal After Acceptance (`OD-18`):** Once a proposal reaches `ACCEPTED` on a project, expose Client and Freelancer direct contact details (`email`, `phone`) **only to those two matched parties** on that accepted project/proposal view — never publicly and never for `SUBMITTED`/`SHORTLISTED`/`REJECTED`/`WITHDRAWN` proposals.
6. **Admin/Owner Read/Oversight & Audit:** Record `AuditLog` entries for all proposal lifecycle events; preserve `FREELANCE` portal gating (`OD-13`); keep in-app only policy (`OD-19`).

### Out of Scope (Deferred to Milestones 4.4–4.5)
- Active project progress updates, deliverables handoff, completion workflow (`COMPLETED`), and dedicated user-facing `Notification` inbox (`OD-19`) — **Milestone 4.4**.
- Double-blind `ProjectReview` ratings/reviews (`OD-17`) — **Milestone 4.5**.
- Payments, escrow, or paid bidding boosts (`OD-06` deferred, ₹0 budget).

---

## 2. Existing Foundation Discovered

| Component | Current Implementation (Baseline `7414230`) | Integration in Phase 4.3 |
|---|---|---|
| **`FreelancerProfile`** | `backend/src/models/freelancerProfile.model.js` (`userId`, `moderationStatus: 'APPROVED'`, `isComplete`, `portfolioItems[]`, `hourlyRate`, `fixedStartingPrice`, `currency`) | Validate eligibility (`OD-27`), attach `freelancerProfileId`, and allow referencing existing `portfolioItems` by index/title without duplicating portfolio URLs. |
| **`FreelanceProject`** | `backend/src/models/freelanceProject.model.js` (`clientId`, `projectStatus: 'OPEN' | 'IN_PROGRESS' | ...`, `moderationStatus`, `deadlineAt`, `proposalCount`, `__v` OCC) | Check `OPEN` + `APPROVED` + not expired; increment/update `proposalCount` atomically; add optional `acceptedProposalId` & `acceptedFreelancerId` fields on acceptance. |
| **`ClientProfile`** | `backend/src/models/clientProfile.model.js` (`userId`, `displayName`, `companyName`, `countryCode`) | Display Client summary in Freelancer's "My Proposals" list; reveal `User.email`/`User.phone` only when `proposal.status === 'ACCEPTED'` (`OD-18`). |
| **Auth, RBAC & Portal** | `authenticate`, `requireRole([ROLES.FREELANCER / ROLES.CLIENT])`, `requirePortalEnabled('FREELANCE')`, `authorizePermission('freelance:read', 'FREELANCE')` | Enforce strict role & ownership isolation; block new proposal submissions/acceptances when `FREELANCE` portal is disabled (`503 PORTAL_DISABLED`). |
| **Audit & Notifications** | `createAuditLog` (`audit_logs`), `OwnerNotification` (`owner_notifications` — Owner-only) | Audit every proposal submission, withdrawal, revision, shortlist, rejection, and acceptance; leave user-facing `Notification` inbox to Milestone 4.4 (`OD-19`). |
| **Frontend Shell** | `FreelanceService`, `ProjectPublicDetailComponent`, `ClientProjectsComponent`, `HeaderComponent` | Replace Milestone 4.3 placeholder CTA in `ProjectPublicDetailComponent` with live "Submit Proposal" form/drawer; add `/freelancer/proposals` and `/client/projects/:id/proposals`. |

---

## 3. Approved Phase 4 Decisions Respected (No Reopening)

- **`OD-15`:** Proposals can only target projects with `moderationStatus === 'APPROVED'` (never `DRAFT`, `PENDING_REVIEW`, `REJECTED`, or `HIDDEN`).
- **`OD-16`:** A Freelancer may withdraw (`WITHDRAWN`) a proposal and submit **only one** revised proposal (`resubmissionCount <= 1`) on the same project before `IN_PROGRESS`. A second withdrawal cannot be resubmitted (`resubmissionCount === 1`).
- **`OD-18`:** Client and Freelancer direct contact info (`email`, `phone`) remains strictly hidden until a proposal reaches `ACCEPTED` on that project, and is then visible **only** to that Client and that accepted Freelancer.
- **`OD-19`:** ₹0 in-app only; no email/SMS APIs.

### 3.1 Explicit Phase 4.3 Safeguards
1. **One Withdrawal-and-Revision Cycle (`OD-16`):** Enforced at service and database layers (`resubmissionCount <= 1`, blocked once `projectStatus === 'IN_PROGRESS'`). Withdrawing moves the existing proposal to `WITHDRAWN`; revising updates that **existing** proposal in-place (`resubmissionCount: 0 -> 1`, `status: 'SUBMITTED'`) and **must not** create a duplicate document.
2. **In-Place Revision (No Duplicate Proposals):** Unique index `{ projectId: 1, freelancerId: 1 }` ensures one canonical `FreelanceProposal` record per `(project, freelancer)`; revision mutates the existing document in-place.
3. **Currency-Aware Amount Precision:** Validate `proposedAmount > 0` in `project.currency` with decimal precision matching the currency's minor units (max 2 decimal places for `USD`/`INR`/`AED`/`GBP`/`EUR`/`RUB`; reject `NaN`, `Infinity`, or excessive fractional digits).
4. **Atomic Acceptance Transaction (`rs0`):** Inside `session.withTransaction(...)`, atomically update `FreelanceProject` (`OPEN` -> `IN_PROGRESS`), winning `FreelanceProposal` (`SUBMITTED`/`SHORTLISTED` -> `ACCEPTED`), competing `SUBMITTED`/`SHORTLISTED` proposals (`-> REJECTED` per `OD-28`), and `AuditLog` entries.
5. **Concurrency & Race Protection:** Unique `{ projectId, freelancerId }` prevents duplicate submissions; partial unique `{ projectId }` on `status: 'ACCEPTED'` + conditional `OPEN` update + `__v` OCC prevent concurrent acceptance races.
6. **Strict Contact Privacy (`OD-18`):** Public, unaccepted, withdrawn, rejected, and non-matching views never include `email` or `phone` — revealed strictly to the matched Client and accepted Freelancer after `ACCEPTED`.

---

## 4. Database Schema, Indexes & Concurrency (`freelance_proposals`)

### 4.1 `FreelanceProposal` Model (`backend/src/models/freelanceProposal.model.js`)
- **Fields:**
  - `projectId` (`ObjectId` ref `FreelanceProject`, required)
  - `clientId` (`ObjectId` ref `User`, required — denormalized canonical owner ref for fast Client inbox auth/queries)
  - `freelancerId` (`ObjectId` ref `User`, required)
  - `freelancerProfileId` (`ObjectId` ref `FreelancerProfile`, required)
  - `status`: `'SUBMITTED' | 'SHORTLISTED' | 'REJECTED' | 'WITHDRAWN' | 'ACCEPTED'` (default `'SUBMITTED'`)
  - `proposedAmount` (`Number`, min `1`, required)
  - `currency` (`String`, enum `FREELANCER_CURRENCIES`, matches `project.currency`)
  - `deliveryDays` (`Number`, integer `1`–`365`, required)
  - `coverLetter` (`String`, sanitized via `sanitizeJobHtml`, 50–4000 plain-text chars, required)
  - `portfolioReferences`: bounded array (max 5) of `{ title, projectUrl, repositoryUrl }` copied/validated from `FreelancerProfile.portfolioItems` (HTTPS-only `OD-23`)
  - `resubmissionCount` (`Number`, min `0`, max `1`, default `0`)
  - `submittedAt` (`Date`), `withdrawnAt` (`Date`, nullable), `revisedAt` (`Date`, nullable), `shortlistedAt` (`Date`, nullable), `rejectedAt` (`Date`, nullable), `acceptedAt` (`Date`, nullable)
  - `clientNote` (`String`, maxlength 500, default `null` — optional rejection/shortlist note)
  - `isDeleted` (`Boolean`, default `false`), `deletedAt` (`Date`, default `null`)
  - `versionKey: '__v'`, `optimisticConcurrency: true`, `timestamps: true`, `collection: 'freelance_proposals'`

### 4.2 Indexes & Concurrency Guarantees
1. `{ projectId: 1, freelancerId: 1 }` (`unique: true`) — Enforces at most one proposal record per `(project, freelancer)` pair; withdrawal + 1 revision (`OD-16`) updates this record in-place (`resubmissionCount: 0 -> 1`) so duplicate proposal records are impossible even under concurrent `POST` requests.
2. `{ projectId: 1 }` (`unique: true, partialFilterExpression: { status: 'ACCEPTED', isDeleted: false }`) — Database-level guarantee that **at most one** proposal can ever be `ACCEPTED` for a given project.
3. `{ projectId: 1, status: 1, isDeleted: 1, createdAt: -1 }` — Client proposal inbox & filtering.
4. `{ freelancerId: 1, status: 1, isDeleted: 1, updatedAt: -1 }` — Freelancer "My Proposals" list.
5. **MongoDB Transaction (`rs0`) on Acceptance:**
   - Inside `session.withTransaction(...)`:
     1. Conditionally update `FreelanceProject`: `{ _id: projectId, clientId: actor.id, projectStatus: 'OPEN', moderationStatus: 'APPROVED', isDeleted: false, $or: [{ deadlineAt: null }, { deadlineAt: { $gt: now } }] }` -> `$set: { projectStatus: 'IN_PROGRESS', acceptedProposalId, acceptedFreelancerId, startedAt: now }`. Abort (`409` / `400`) if not matched.
     2. Conditionally update `FreelanceProposal`: `{ _id: proposalId, projectId, clientId: actor.id, status: { $in: ['SUBMITTED', 'SHORTLISTED'] }, isDeleted: false }` -> `$set: { status: 'ACCEPTED', acceptedAt: now }`.
     3. Auto-reject all competing `SUBMITTED`/`SHORTLISTED` proposals on the same `projectId` (`OD-28`, `rejectedAt: now`, `clientNote: 'Another proposal was accepted for this project'`).
     4. Create `AuditLog` entries inside the same transaction (`{ session }`).

---

## 5. Planned API Endpoints (`/api/v1/freelance/...`)

| Method | Path | Purpose | Auth & Rules |
|---|---|---|---|
| `POST` | `/freelance/projects/:id/proposals` | Submit initial proposal (`SUBMITTED`) | `FREELANCER`, `requirePortalEnabled('FREELANCE')`, rate-limited, `OD-27` profile check |
| `GET` | `/freelance/freelancer/proposals` | List Freelancer's own proposals (`?status=`, `?page=`, `?limit=`) | `FREELANCER` (includes revealed client contact ONLY where `status === 'ACCEPTED'`) |
| `GET` | `/freelance/freelancer/proposals/:id` | Get own proposal detail | `FREELANCER` + ownership check |
| `PATCH` | `/freelance/freelancer/proposals/:id/withdraw` | Withdraw active proposal (`WITHDRAWN`) | `FREELANCER` + ownership + project not `IN_PROGRESS` + `__v` OCC |
| `PUT` | `/freelance/freelancer/proposals/:id/revise` | Submit 1 revised proposal (`OD-16`, `resubmissionCount: 0 -> 1`) | `FREELANCER` + `status === 'WITHDRAWN'` + `resubmissionCount === 0` + project `OPEN` |
| `GET` | `/freelance/client/projects/:id/proposals` | Client proposal inbox for owned project (`?status=`, `?sort=`, `?page=`) | `CLIENT` + project ownership (`OD-18` hides freelancer contact unless `ACCEPTED`) |
| `PATCH` | `/freelance/client/proposals/:id/shortlist` | Move `SUBMITTED` -> `SHORTLISTED` | `CLIENT` + ownership + project `OPEN` + `__v` OCC |
| `PATCH` | `/freelance/client/proposals/:id/reject` | Move `SUBMITTED`/`SHORTLISTED` -> `REJECTED` | `CLIENT` + ownership + project `OPEN` + `__v` OCC |
| `POST` | `/freelance/client/proposals/:id/accept` | Transactional accept (`ACCEPTED` + project `IN_PROGRESS` + `OD-18` contact reveal) | `CLIENT` + ownership + MongoDB transaction + `__v` OCC |

---

## 6. Frontend Screens & Responsive UI (Angular 19 + Tailwind CSS v3)

1. **`ProjectPublicDetailComponent` (`/freelance/projects/:slug`):**
   - When signed in as `FREELANCER` with eligible profile (`OD-27`) and project is `OPEN`, display an inline **"Submit Proposal"** panel (budget, delivery days, cover letter, portfolio item checkboxes) or show the Freelancer's existing proposal status + link to `/freelancer/proposals`.
2. **`FreelancerProposalsComponent` (`/freelancer/proposals`):**
   - `FREELANCER`-only workspace listing submitted, shortlisted, withdrawn, rejected, and accepted proposals with status filter, Withdraw button, Revise modal/form (`OD-16`, disabled with clear notice once `resubmissionCount >= 1` or project is `IN_PROGRESS`), and **Accepted Contact Card** (`OD-18`: Client `email` + `phone` shown only when `ACCEPTED`).
3. **`ClientProjectProposalsComponent` (`/client/projects/:id/proposals`):**
   - `CLIENT`-only proposal inbox linked from `ClientProjectsComponent`, showing proposal cards with Freelancer headline/skills/rate/timeline/cover letter/portfolio links, Shortlist / Reject / Accept buttons (with confirmation modal before transactional acceptance), and **Accepted Freelancer Contact Card** (`OD-18`).
4. **Header Navigation:** Add `My Proposals` link for `FREELANCER` when `FREELANCE` portal is enabled.

---

## 7. Implementation Task Breakdown (COMPLETE)

| Task ID | Objective | Dependencies | Acceptance Criteria |
|---|---|---|---|
| **T4.3-01** | **COMPLETE:** `FreelanceProposal` model, unique/partial indexes & `FreelanceProject` acceptance fields | Phase 4.2 (`7414230`), `OD-27`–`OD-29` | Unique `{ projectId, freelancerId }` & partial unique `ACCEPTED` index created; `FreelanceProject` supports `acceptedProposalId`/`acceptedFreelancerId`/`startedAt`. |
| **T4.3-02** | **COMPLETE:** Zod validation & Freelancer proposal APIs (`submit`, `list`, `detail`, `withdraw`, `revise`) | `T4.3-01` | Enforces `OD-16` (`resubmissionCount <= 1`, blocked after `IN_PROGRESS`), `OD-27` eligibility, XSS sanitization, rate limiting, OCC, and `AuditLog`. |
| **T4.3-03** | **COMPLETE:** Client proposal inbox, `shortlist`, `reject` & transactional `accept` APIs | `T4.3-01` | Strict Client ownership; MongoDB transaction atomically accepts 1 proposal, sets project `IN_PROGRESS`, auto-rejects competing bids (`OD-28`), and reveals contact info only for `ACCEPTED` (`OD-18`). |
| **T4.3-04** | **COMPLETE:** Frontend `FreelanceService` extensions & `ProjectPublicDetailComponent` proposal submission | `T4.3-02` | Eligible Freelancers can submit proposals directly from `/freelance/projects/:slug`; loading/empty/error/validation states work cleanly. |
| **T4.3-05** | **COMPLETE:** Freelancer Proposals Workspace (`/freelancer/proposals`) | `T4.3-02`, `T4.3-04` | Freelancer views status, withdraws, submits 1 revision (`OD-16`), and sees Client contact details only after `ACCEPTED` (`OD-18`). |
| **T4.3-06** | **COMPLETE:** Client Proposal Inbox & Acceptance UI (`/client/projects/:id/proposals`) | `T4.3-03` | Client filters/reviews proposals, shortlists/rejects, confirms transactional acceptance, and sees Freelancer contact details only after `ACCEPTED`. |
| **T4.3-07** | **COMPLETE:** Backend & Frontend tests, regression & doc sync | `T4.3-01`–`T4.3-06` | `phase4.milestone4_3.test.js` & `phase4.milestone4_3.spec.ts` pass; concurrency/transaction/privacy/portal-disabled tests pass; Phase 4.1 & 4.2 regression passes. |

---

## 8. Approved Phase 4.3 Decisions (`OD-27` – `OD-29`)

1. **`OD-27` — Freelancer Profile Approval Required to Bid (`APPROVED`):**
   - `FreelancerProfile` with `moderationStatus === 'APPROVED'` and `isComplete === true` is mandatory before submitting proposals.
2. **`OD-28` — Competing Proposals on Acceptance (`APPROVED`):**
   - Automatically reject all competing `SUBMITTED`/`SHORTLISTED` proposals on the project inside the acceptance MongoDB transaction.
3. **`OD-29` — Proposal Budget Bounds (`APPROVED`):**
   - Allow any positive `proposedAmount` (`> 0`) in `project.currency` (validated for currency decimal precision), even outside `[budgetMin, budgetMax]`, with a clear UI warning when outside the project's range.
