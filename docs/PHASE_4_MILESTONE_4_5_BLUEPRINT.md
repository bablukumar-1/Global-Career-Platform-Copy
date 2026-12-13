# Global Career Platform — Phase 4.5 Implementation Blueprint
## Double-Blind Ratings, Reviews & Moderation

**Project:** Global Career Platform (`GLJobFinder`)
**Branch / Baseline:** `master` @ `a3ac3ee` (Phase 4.1–4.4 completed and committed)
**Document Status:** APPROVED FOR PLANNING — `OD-17`, `OD-36`, `OD-37` Approved (Awaiting Implementation Authorization)
**Budget Constraint:** ₹0 (No paid moderation/sentiment APIs; native MongoDB + Angular)
**Stack:** Angular 19 + Tailwind CSS v3 (separate `.ts`, `.html`, `.css`) | Node.js + Express.js (JavaScript ESM + JSDoc + Zod) | MongoDB + Mongoose (`rs0` transactions)

---

## 1. Scope & Strict Boundaries

### In Scope (Milestone 4.5)
1. **Verified `COMPLETED`-Only Eligibility (`OD-17`):** Only the matched Client (`project.clientId`) and accepted Freelancer (`project.acceptedFreelancerId`) of a `COMPLETED` `FreelanceProject` may submit one review each. Cancelled, disputed, open, or in-progress projects cannot be reviewed.
2. **Double-Blind Publication (`OD-17`):** Submitted reviews remain concealed (`blindStatus: 'BLIND_PENDING'`) from both the counterparty and the public until **either** both parties submit **or** **7 days** elapse from `completedAt` (`completedAt + 7 days`). Reviewers may edit while `BLIND_PENDING`; once `PUBLISHED`, reviews are immutable.
3. **Public/Anonymous Display, Replies & Aggregates (`OD-37`):** Supports verified-review badge (`COMPLETED` project), public vs anonymous-to-public reviewer display option (`displayMode`: `'PUBLIC' | 'ANONYMOUS'`), and a single sanitized plain-text reply from the reviewee on published written reviews. Only eligible `PUBLISHED` and visible (`isDeleted: false`) reviews contribute to `FreelancerProfile` and `ClientProfile` `ratingAverage` / `ratingCount`, recomputed atomically inside a MongoDB `rs0` transaction.
4. **Public & Workspace Review UI:**
   - Review submission & blind-status panel inside `/freelance/workspace/:projectId` when `projectStatus === 'COMPLETED'`.
   - Verified public reviews list & rating summary on `/freelance/freelancers/:username` (and Client summary in 4.7).
5. **Owner/Admin Review Moderation & Abuse Reporting:**
   - Authorized `OWNER` / `ADMIN` (`freelance:moderate`, `freelance:delete` with country scope) can `HIDE`, `RESTORE`, or soft-delete (`isDeleted: true`) abusive published reviews inside `/admin/freelance` (**Reviews** tab), recomputing target profile ratings atomically.
   - All moderation actions write immutable `AuditLog` entries and `OwnerNotification` alerts when performed by `ADMIN`.
6. **In-App Notifications (`OD-19`, `OD-34`):** Idempotent user notifications (`REVIEW_ELIGIBLE`, `REVIEW_SUBMITTED_BLIND`, `REVIEWS_REVEALED`, `REVIEW_MODERATED`) without exposing private contact data (`OD-18`).

### Out of Scope
- Private Jobs / Employer / Government Post reviews (`OD-14` remains separate future phase).
- Paid third-party trust/verification/AI moderation services (`₹0` constraint).
- Saved Freelance Projects, Global Search, and Alerts integration (**Milestone 4.6**).

---

## 2. Existing Foundation & Decisions

| Component | Current State (`a3ac3ee`) | Integration in 4.5 |
|---|---|---|
| `FreelanceProject` | `projectStatus: 'COMPLETED'`, `completedAt`, `clientId`, `acceptedFreelancerId` | Eligibility source of truth; enforces `OD-17` `COMPLETED`-only reviews. |
| `FreelancerProfile` | `ratingAverage` (default `0`), `ratingCount` (default `0`), `completedProjectsCount` | Updated atomically in `rs0` transaction on review reveal or moderation hide/restore/delete. |
| `ClientProfile` | `userId`, `countryCode`, `completedProjectsCount` | Add `ratingAverage` (default `0`) and `ratingCount` (default `0`). |
| `Notification` | `notifications` collection with 90-day TTL & `idempotencyKey` | Extend `NOTIFICATION_TYPES` for review events. |
| `AdminFreelanceManagement` | `/admin/freelance` with Profiles & Projects tabs | Add **Reviews** tab gated by `freelance:read` / `freelance:moderate` / `freelance:delete`. |

### Approved Decisions (`OD-17`, `OD-36`, `OD-37`)
- **Preserved Approved:** `OD-15`, `OD-16`, `OD-18`, `OD-19`, `OD-22`, `OD-23`, `OD-27`, `OD-30`–`OD-35`.
- **`OD-17` (APPROVED):** Publish when both participants submit, or **7 days** after `completedAt` if only one submits. Reviewers may edit before publication (`BLIND_PENDING`); published reviews are **immutable**.
- **`OD-36` (APPROVED):** Matched participants may report/flag a published review once (reason `>= 10` chars); `OWNER`/`ADMIN` (`freelance:moderate`, country-scoped) may `HIDE`/`RESTORE` with mandatory reason; hidden reviews do not contribute to rating aggregates.
- **`OD-37` (APPROVED):** Required integer rating `1–5` + sanitized plain text (`20–1500` chars, no HTML) + optional `1–5` sub-ratings (`communication`, `quality`, `timeliness`), verified-review functionality, public/anonymous-to-public display options, and reviewee replies to published written reviews. Only eligible published and visible reviews contribute to aggregates.

---

## 3. Data Model & Indexes (`FreelanceReview`)

- **Collection:** `freelance_reviews`
- **Fields:**
  - `projectId` (`ObjectId`, ref `FreelanceProject`, required)
  - `reviewerId` (`ObjectId`, ref `User`, required)
  - `revieweeId` (`ObjectId`, ref `User`, required)
  - `reviewerRole` (`'CLIENT' | 'FREELANCER'`, required)
  - `revieweeRole` (`'CLIENT' | 'FREELANCER'`, required)
  - `countryCode` (`String`, required — copied from `project.countryCode` for Admin country scope)
  - `rating` (`Number`, integer `1..5`, required)
  - `subRatings` (`{ communication?: Number, quality?: Number, timeliness?: Number }`)
  - `comment` (`String`, plain sanitized text `20..1500`)
  - `displayMode` (`'PUBLIC' | 'ANONYMOUS'`, default `'PUBLIC'` — hides reviewer name publicly while retaining verified status)
  - `replyText` (`String | null`, sanitized plain text max `1000`), `repliedAt` (`Date | null`)
  - `blindStatus` (`'BLIND_PENDING' | 'PUBLISHED' | 'HIDDEN'`, default `'BLIND_PENDING'`)
  - `revealAt` (`Date`, `completedAt + 7 days`)
  - `publishedAt` (`Date | null`)
  - `editCount` (`Number`, default `0`)
  - `flaggedBy` (`ObjectId | null`), `flagReason` (`String | null`), `flaggedAt` (`Date | null`)
  - `moderationReason` (`String | null`), `moderatedBy` (`ObjectId | null`), `moderatedAt` (`Date | null`)
  - `isDeleted` (`Boolean`, default `false`), `deletedAt` (`Date | null`)
- **Indexes:**
  1. `{ projectId: 1, reviewerId: 1 }` (**Unique** partial `{ isDeleted: false }` — one review per party per project).
  2. `{ revieweeId: 1, revieweeRole: 1, blindStatus: 1, isDeleted: 1, publishedAt: -1 }` (public profile reviews + rating aggregation).
  3. `{ blindStatus: 1, revealAt: 1, isDeleted: 1 }` (deadline reveal sweep).
  4. `{ countryCode: 1, blindStatus: 1, flaggedAt: -1, isDeleted: 1 }` (Admin/Owner moderation queue).

---

## 4. Implementation Tasks (`T4.5-01` – `T4.5-07`)

| Task ID | Description | Dependencies | Acceptance Criteria |
|---|---|---|---|
| **T4.5-01** | Create `FreelanceReview` model + indexes; add `ratingAverage`/`ratingCount` to `ClientProfile`; extend `NOTIFICATION_TYPES` and `OwnerNotification` triggers (`FREELANCE_REVIEW_MODERATED`, `FREELANCE_REVIEW_DELETED`). | `OD-17`, `OD-36`, `OD-37` | Model/indexes load cleanly; zero duplicate review indexes. |
| **T4.5-02** | Backend Review Submission, Pre-Reveal Edit & Double-Blind Reveal Service (`freelanceReview.service.js`): enforce `COMPLETED`-only, participant check, `BLIND_PENDING` concealment, and `rs0` transaction reveal (on 2nd review or expired `revealAt`) + atomic `ratingAverage`/`ratingCount` recalculation. | `T4.5-01` | Neither party can read counterparty's `BLIND_PENDING` review before reveal; double reveal cannot double-count ratings. |
| **T4.5-03** | Backend Public Reviews, Flagging & Admin/Owner Moderation APIs (`GET /api/v1/freelance/freelancers/:username/reviews`, `GET /api/v1/freelance/workspace/:projectId/reviews`, `POST .../reviews`, `PATCH .../reviews/:reviewId`, `POST .../reviews/:reviewId/flag`, `GET/PATCH/DELETE /api/v1/freelance/admin/reviews*`). | `T4.5-02` | `OD-13` `503 PORTAL_DISABLED` enforced on public endpoints; `OD-18` no contact leakage; `freelance:moderate`/`delete` + country scope enforced. |
| **T4.5-04** | Frontend `FreelanceService` review methods + Workspace Review Panel inside `/freelance/workspace/:projectId` (submit, blind status badge, reveal countdown, 1 pre-reveal edit, flag published review). | `T4.5-03` | Loading, empty, error, validation, and blind-state banners render cleanly across viewports. |
| **T4.5-05** | Frontend Public Freelancer Profile Reviews section on `/freelance/freelancers/:username` (verified star summary, breakdown, paginated published reviews, hidden/deleted excluded). | `T4.5-03` | Only `PUBLISHED` non-deleted reviews appear; zero private contact info exposed. |
| **T4.5-06** | Frontend Admin/Owner Reviews Moderation tab on `/admin/freelance` (filters by status/flagged/country, `Hide`/`Restore`/`Delete` modals with mandatory reason). | `T4.5-03` | RBAC-gated actions; profile rating summary updates immediately after moderation. |
| **T4.5-07** | Backend (`phase4.milestone4_5.test.js`) & Frontend (`phase4.milestone4_5.spec.ts`) tests, regression (`npm test`, `ng test`, `ng build`), responsive QA (`1440px`, `768px`, `390px`), and doc sync. | `T4.5-04`–`T4.5-06` | All unit/integration/build checks pass with 0 failures. |
