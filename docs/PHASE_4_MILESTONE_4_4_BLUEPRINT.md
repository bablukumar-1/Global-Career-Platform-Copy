# Global Career Platform — Phase 4.4 Implementation Blueprint
## Freelance Project Lifecycle, Completion, Disputes & In-App Notifications

**Project:** Global Career Platform (`GLJobFinder`)
**Branch / Baseline:** `master` @ `c8cc094` (Phase 4.1, 4.2, and 4.3 completed and committed)
**Document Status:** IMPLEMENTED (Phase 4.4 Complete — `OD-30`–`OD-35` and all 6 safeguards implemented; awaiting Owner review & commit approval)
**Budget Constraint:** ₹0 (Zero paid services, escrow, paid email/SMS, or external push/WebSocket SaaS)
**Stack:** Angular 19 + Tailwind CSS v3 (separate `.ts`, `.html`, `.css`) | Node.js + Express.js (JavaScript ESM + JSDoc + Zod) | MongoDB + Mongoose (`rs0` transactions)

---

## 1. Scope & Strict Boundaries

### In Scope (Milestone 4.4 — PLANNED)
1. **Active Project Workspace (`/freelance/workspace/:projectId`):** Dedicated authenticated workspace accessible **only** to the matched Client (`project.clientId`), the accepted Freelancer (`project.acceptedFreelancerId`), and authorized `OWNER`/`ADMIN` (`freelance:read`/`freelance:moderate`) when disputed.
2. **Project Progress Updates & Activity Timeline:** Append-only `projectEvents[]` / `FreelanceProjectActivity` timeline recording status transitions, progress notes, HTTPS deliverable links (`OD-23`), deadline extensions, completion requests/confirmations/rejections, cancellation requests, and dispute actions.
3. **Completion Workflow:** Freelancer completion request (`COMPLETION_REQUESTED`), Client confirmation (`COMPLETED` — updating `FreelancerProfile.completedProjectsCount` atomically inside a transaction), or Client rejection with mandatory reason (`IN_PROGRESS`).
4. **Deadline & Overdue Handling:** Overdue indicator when `projectStatus === 'IN_PROGRESS'` and `deadlineAt < now` (does not auto-cancel active work); Client deadline extension (`OD-35`).
5. **Cancellation & Zero-Budget Dispute Handling:** Mutual cancellation workflow (`OD-32`) and `DISPUTED` sub-state resolved by `OWNER` or country-scoped `ADMIN` (`freelance:moderate`) (`OD-33`).
6. **User-Facing In-App Notification System (`OD-19`):**
   - `Notification` Mongoose model (`notifications` collection) for `CLIENT`, `FREELANCER`, `CANDIDATE`, `EMPLOYER` (keeping `OwnerNotification` separate for Owner-only `ADMIN`/`EMPLOYER` activity alerts).
   - Header Bell icon + unread count badge for authenticated standard users (`CLIENT`/`FREELANCER`/etc.) navigating to `/dashboard/notifications` (or `/notifications`), with All/Unread filters, Mark as Read, Mark All as Read, and deep links to affected project/proposal.

### Out of Scope (Deferred to Milestone 4.5+)
- Double-blind `ProjectReview` ratings/reviews on `COMPLETED` projects (`OD-17`) — **Milestone 4.5**.
- Paid email/SMS/push notifications (`OD-02`, `OD-19`) or paid escrow (`OD-06`).

---

## 2. Existing Foundation Discovered

| Component | Current Implementation (Baseline `c8cc094`) | Integration in Phase 4.4 |
|---|---|---|
| **`FreelanceProject`** | `projectStatus: ['OPEN', 'IN_PROGRESS', 'COMPLETED', 'CLOSED', 'CANCELLED']`, `acceptedProposalId`, `acceptedFreelancerId`, `startedAt`, `deadlineAt`, `__v` OCC | Add lifecycle sub-fields (`lifecycleStage`, `completionRequestedAt`, `completionNote`, `completionDeliverables[]`, `completedAt`, `cancellationRequestedBy`, `cancellationReason`, `disputeStatus`, `disputeReason`, `disputeOpenedBy`, `disputeResolvedBy`, `disputeResolutionNote`, `activityLog[]`). |
| **`FreelancerProfile`** | `completedProjectsCount` (currently `0`), `ratingAverage`, `ratingCount` | Atomically `$inc: { completedProjectsCount: 1 }` when `FreelanceProject` transitions to `COMPLETED` (preparing Milestone 4.5 `OD-17` review eligibility). |
| **`FreelanceProposal`** | `status: 'ACCEPTED'`, `clientId`, `freelancerId`, `projectId` | Identify matched parties strictly via `project.clientId` and `project.acceptedFreelancerId`. |
| **`OwnerNotification`** | `backend/src/models/ownerNotification.model.js` (Owner-only `ADMIN`/`EMPLOYER` audit alerts) | Preserve untouched for Owner `/admin/notifications`; introduce separate `Notification` (`notifications`) for user-facing in-app alerts (`OD-19`). |
| **`AuditLog` & RBAC** | `createAuditLog`, `authorizePermission('freelance:moderate', 'FREELANCE')`, country scope | Audit all lifecycle transitions, completions, cancellations, and Admin/Owner dispute resolutions. |

---

## 3. Approved Decisions Respected (No Reopening)

- **`OD-15`–`OD-19`:** Pre-moderation (`OD-15`), 1 proposal revision (`OD-16`), `COMPLETED`-only double-blind reviews deferred to 4.5 (`OD-17`), matched-party contact visibility (`OD-18`), and **₹0 in-app notifications only** (`OD-19`).
- **`OD-23`:** Any deliverable/reference URLs submitted during progress updates or completion requests MUST be strictly validated as `https://`.
- **`OD-24`–`OD-29`:** Preserved untouched.

### 3.1 Explicit Phase 4.4 Architectural Safeguards
1. **Immutable Terminal `COMPLETED` State:** Once a project reaches `COMPLETED`, it **cannot** be reopened through ordinary Client or Freelancer actions.
2. **Atomic Completion & Counter Increment (`rs0`):** Completion confirmation (`projectStatus: 'IN_PROGRESS' -> 'COMPLETED'`) and `FreelancerProfile.completedProjectsCount` (`$inc: 1`) MUST execute atomically inside a single MongoDB replica-set transaction, guarded by a conditional `IN_PROGRESS` filter so retried/concurrent confirmations can never double-increment `completedProjectsCount`.
3. **Mandatory Dispute Resolution Audit:** Every Admin/Owner dispute resolution MUST record `actorId`/`actorRole`, `reason`, `timestamp`, and `outcome` (`IN_PROGRESS`, `COMPLETED`, or `CANCELLED`) in immutable `AuditLog` (and `OwnerNotification` when resolved by `ADMIN`).
4. **Idempotent Notifications:** `Notification` creation MUST use a unique sparse `idempotencyKey` (`{ userId, type, resourceId, eventKey }`) so retried lifecycle requests never create duplicate notifications.
5. **Freeze While `DISPUTED`:** When `lifecycleStage === 'DISPUTED'`, all completion requests/confirmations/rejections, cancellation requests/confirmations, deadline extensions, and ordinary progress updates are blocked (`409 PROJECT_DISPUTED`) until authorized `OWNER`/`ADMIN` resolution.
6. **Participant-Only & Contact-Safe Notifications:** Notification recipients are strictly restricted to the relevant project participants (`project.clientId` / `project.acceptedFreelancerId`), and notification payloads (`title`, `message`) MUST NEVER expose private `email`, `phone`, or secrets.

---

## 4. Proposed Architecture & Workflows

### 4.1 `IN_PROGRESS` Lifecycle & State Machine
- **Valid Sub-States while `projectStatus === 'IN_PROGRESS'` (`lifecycleStage`):**
  - `'ACTIVE'` (default upon `acceptProposal` in Phase 4.3)
  - `'COMPLETION_REQUESTED'` (set by `acceptedFreelancerId` with summary + optional HTTPS deliverable URLs per `OD-30`)
  - `'CANCELLATION_REQUESTED'` (set by either matched party with mandatory reason per `OD-32`)
  - `'DISPUTED'` (set by either matched party with mandatory reason per `OD-33`; freezes unilateral actions until Owner/Admin resolution)
- **Terminal Transitions:**
  - `COMPLETION_REQUESTED` -> Client confirms -> `projectStatus = 'COMPLETED'`, `completedAt = now`, atomic `$inc: { completedProjectsCount: 1 }` on `FreelancerProfile` inside MongoDB transaction (`rs0`).
  - `COMPLETION_REQUESTED` -> Client rejects (mandatory reason >= 10 chars, `OD-31`) -> `lifecycleStage = 'ACTIVE'` + activity entry + notification to Freelancer.
  - `CANCELLATION_REQUESTED` -> Counterparty confirms -> `projectStatus = 'CANCELLED'`, `closedAt = now`, `closedReason` recorded.
  - `DISPUTED` -> Owner or country-scoped Admin (`freelance:moderate`) resolves -> `IN_PROGRESS` (`ACTIVE`), `COMPLETED`, or `CANCELLED` inside transaction + `AuditLog` + `OwnerNotification` (if Admin) + user notifications.
- **Overdue Handling (`OD-35`):**
  - `isOverdue = projectStatus === 'IN_PROGRESS' && deadlineAt && deadlineAt < now` (computed flag + UI warning badge; work is not auto-cancelled).
  - Client may extend `deadlineAt` to a future date (`<= 365 days` from now) with optional reason; notifies Freelancer in-app.

### 4.2 In-App `Notification` Model (`notifications` collection — `OD-19`)
- **Fields:**
  - `userId` (`ObjectId` ref `User`, required)
  - `roleScope` (`String`, e.g., `'CLIENT' | 'FREELANCER' | 'CANDIDATE' | 'EMPLOYER'`)
  - `type` (`String` enum — `PROPOSAL_RECEIVED`, `PROPOSAL_SHORTLISTED`, `PROPOSAL_REJECTED`, `PROPOSAL_ACCEPTED`, `PROJECT_PROGRESS_UPDATED`, `COMPLETION_REQUESTED`, `COMPLETION_CONFIRMED`, `COMPLETION_REJECTED`, `DEADLINE_EXTENDED`, `CANCELLATION_REQUESTED`, `PROJECT_CANCELLED`, `DISPUTE_OPENED`, `DISPUTE_RESOLVED`)
  - `title` (max 140 chars), `message` (max 500 chars), `actionRoute` (internal Angular route e.g. `/freelance/workspace/:id`)
  - `resourceType` (`'FreelanceProject' | 'FreelanceProposal'`), `resourceId` (`ObjectId`)
  - `actorId` (`ObjectId` ref `User`, nullable)
  - `isRead` (`Boolean`, default `false`), `readAt` (`Date`, nullable)
  - `idempotencyKey` (`String`, trim, nullable — prevents duplicate notifications on retried operations)
  - `expiresAt` (`Date`, default `now + 90 days` per `OD-34`), `isDeleted` (`Boolean`, default `false`)
  - `timestamps: true`, `collection: 'notifications'`
- **Indexes:**
  1. `{ userId: 1, isDeleted: 1, isRead: 1, createdAt: -1 }` (unread count & inbox queries)
  2. `{ idempotencyKey: 1 }` (`unique: true, sparse: true` — idempotent delivery)
  3. `{ expiresAt: 1 }` (`expireAfterSeconds: 0` TTL index for 90-day retention per `OD-34`)
- **Role-Based Visibility & Isolation:**
  - Users can ONLY query, view, and mark read their own `Notification` documents (`userId: req.user.id`).
  - Notification creation failsafe: wrapped cleanly so notification helper errors do not corrupt primary business transactions unless inside atomic scope where appropriate, and never leak `email`/`phone`/secrets in `message`.

### 4.3 Planned API Endpoints (`/api/v1/...`)
- **Project Lifecycle Workspace (`/api/v1/freelance/workspace/...`):**
  - `GET /freelance/workspace/:projectId` (Matched Client or accepted Freelancer only)
  - `POST /freelance/workspace/:projectId/progress` (Append progress note + optional HTTPS links)
  - `POST /freelance/workspace/:projectId/request-completion` (Accepted Freelancer, `OD-30`)
  - `POST /freelance/workspace/:projectId/confirm-completion` (Client, transactional `COMPLETED` + `completedProjectsCount++`)
  - `POST /freelance/workspace/:projectId/reject-completion` (Client, mandatory reason, `OD-31`)
  - `PATCH /freelance/workspace/:projectId/extend-deadline` (Client, future date, `OD-35`)
  - `POST /freelance/workspace/:projectId/request-cancellation` (Matched party, `OD-32`)
  - `POST /freelance/workspace/:projectId/confirm-cancellation` (Counterparty, `OD-32`)
  - `POST /freelance/workspace/:projectId/dispute` (Matched party, opens `DISPUTED`, `OD-33`)
  - `PATCH /freelance/admin/projects/:projectId/resolve-dispute` (`OWNER` or `ADMIN` `freelance:moderate` + country scope, `OD-33`)
- **In-App Notifications (`/api/v1/notifications/...`):**
  - `GET /notifications` (`?view=all|unread`, `?page=`, `?limit=`)
  - `GET /notifications/unread-count`
  - `PATCH /notifications/:id/read` (ownership enforced)
  - `PATCH /notifications/read-all`

### 4.4 Frontend Screens (Angular 19 + Tailwind CSS v3)
1. **Active Project Workspace (`/freelance/workspace/:projectId`):** `ProjectWorkspaceComponent` — header with status/overdue badge, matched counterparty contact card (`OD-18`), progress update form, activity timeline, role-specific action controls (Request/Confirm/Reject Completion, Extend Deadline, Request/Confirm Cancellation, Open Dispute).
2. **In-App Notifications Center (`/notifications`):** `NotificationsCenterComponent` — All/Unread tabs, Mark as Read, Mark All as Read, deep-link navigation, loading/empty/error states.
3. **Header Bell Icon (Non-Owner Authenticated Roles):** Show unread badge + link to `/notifications` in `HeaderComponent` (keeping Owner's existing `/admin/notifications` Bell untouched).
4. **Admin Dispute Queue (`/admin/freelance`):** Add dispute filter & "Resolve Dispute" modal in `AdminFreelanceManagementComponent`.

---

## 5. Task Breakdown (`T4.4-01` – `T4.4-08`, COMPLETE)

| Task ID | Objective | Dependencies | Acceptance Criteria |
|---|---|---|---|
| **T4.4-01** | **COMPLETE:** Extend `FreelanceProject` lifecycle/activity fields & create `Notification` model + TTL/query indexes | Phase 4.3 (`c8cc094`), `OD-30`–`OD-35` | Schema supports lifecycle sub-states, bounded activity timeline, and 90-day TTL `notifications` collection. |
| **T4.4-02** | **COMPLETE:** User In-App `Notification` service, controller, routes & unread-count API | `T4.4-01` | Authenticated users read/mark-read only their own notifications; zero cross-user leakage; integrates cleanly with Phase 4.3 & 4.4 events. |
| **T4.4-03** | **COMPLETE:** Active Project Workspace APIs (`get`, `progress`, `extend-deadline`) | `T4.4-01`, `T4.4-02` | Strictly restricted to matched Client & accepted Freelancer; HTTPS-only links (`OD-23`); OCC + `AuditLog` + in-app notifications. |
| **T4.4-04** | **COMPLETE:** Completion Request, Confirmation (transactional `COMPLETED` + `completedProjectsCount`) & Rejection APIs | `T4.4-03` | Freelancer requests; Client confirms transactionally or rejects with mandatory reason (`OD-30`, `OD-31`). |
| **T4.4-05** | **COMPLETE:** Mutual Cancellation, Dispute Opening & Admin/Owner Dispute Resolution APIs | `T4.4-03` | Mutual cancellation (`OD-32`); `DISPUTED` freezes unilateral actions until Owner/scoped Admin resolves (`OD-33`) with `AuditLog` + `OwnerNotification`. |
| **T4.4-06** | **COMPLETE:** Frontend `ProjectWorkspaceComponent` (`/freelance/workspace/:projectId`) + links from `/client/projects` & `/freelancer/proposals` | `T4.4-03`–`T4.4-05` | Responsive workspace with timeline, overdue badge, completion/cancellation/dispute modals, and `OD-18` contact card. |
| **T4.4-07** | **COMPLETE:** Frontend `NotificationsCenterComponent` (`/notifications`), Header Bell + Admin Dispute UI | `T4.4-02`, `T4.4-05` | Non-Owner users see unread Bell badge & `/notifications` page; Admin/Owner resolve disputes in `/admin/freelance`. |
| **T4.4-08** | **COMPLETE:** Backend & Frontend tests, Phase 4.1–4.3 regression & doc sync | `T4.4-01`–`T4.4-07` | `phase4.milestone4_4.test.js` & `phase4.milestone4_4.spec.ts` pass; full regression & `ng build` pass. |

---

## 6. Approved Phase 4.4 Decisions (`OD-30` – `OD-35`)

1. **`OD-30` — Who Can Request Completion (`APPROVED`):**
   - Only the accepted Freelancer can request completion (`COMPLETION_REQUESTED`) with delivery note/HTTPS links; the Client confirms (`COMPLETED`).
2. **`OD-31` — Client Rejection of Completion Request (`APPROVED`):**
   - Client may reject completion with a mandatory reason (`>= 10` chars), returning the project to `ACTIVE` `IN_PROGRESS`.
3. **`OD-32` — Cancellation Rules After Acceptance (`APPROVED`):**
   - Cancellation after acceptance requires mutual request + counterparty confirmation, or `OWNER`/`ADMIN` dispute resolution.
4. **`OD-33` — Zero-Budget Dispute Workflow (`APPROVED`):**
   - Formal `DISPUTED` sub-state freezing unilateral completion, cancellation, deadline extension, and ordinary progress changes until `OWNER` or country-scoped `ADMIN` (`freelance:moderate`) resolves it.
5. **`OD-34` — User In-App Notification Events & Retention (`APPROVED`):**
   - Implement user-facing proposal and lifecycle notifications (`notifications` collection) with **90-day TTL retention** (`expiresAt`).
6. **`OD-35` — Deadline Extension Rules (`APPROVED`):**
   - Client may extend `deadlineAt` forward by up to 365 days with notification. Overdue `IN_PROGRESS` projects show an overdue badge and are not automatically cancelled.
