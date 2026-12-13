# Global Career Platform — Phase 4.6 Implementation Blueprint
## Freelance Marketplace Discovery Integration: Saved Items, Global Search & Alerts

**Project:** Global Career Platform (`GLJobFinder`)
**Branch / Baseline:** `master` @ `a3ac3ee` (Phase 4.1–4.4 committed)
**Document Status:** APPROVED FOR PLANNING — `OD-38`, `OD-39` Approved (Awaiting Implementation Authorization)
**Budget Constraint:** ₹0 (Reuses existing `SavedItem`, `GlobalSearch`, `JobAlert`, `AlertSubscription`, and `Notification` engines)
**Stack:** Angular 19 + Tailwind CSS v3 | Node.js + Express.js (JavaScript ESM + JSDoc + Zod) | MongoDB + Mongoose

---

## 1. Scope & Strict Boundaries

### In Scope (Milestone 4.6)
1. **Saved Freelance Projects (`SavedItem` Extension):**
   - Extend `SavedItem` (`backend/src/models/savedItem.model.js`) `itemType` enum to support `FREELANCE_PROJECT` alongside `PRIVATE_JOB` and `GOV_POST`.
   - Allow authenticated users to save/unsave published `APPROVED` non-deleted `FreelanceProject` records from `/freelance/projects`, `/freelance/projects/:slug`, and `/freelance`.
   - Extend `/dashboard/saved-items` with a **Freelance Projects** filter tab, respecting `OD-13` when `FREELANCE` portal is disabled (hide from public APIs while preserving saved records).
2. **Global Search Integration (`/api/v1/search`, `/search`):**
   - Extend `globalSearch.service.js` and `SearchComponent` to include published, `APPROVED`, `OPEN`, non-expired, non-deleted `FreelanceProject` records (and optionally `APPROVED` public `FreelancerProfile` records) under type filters (`ALL`, `GOV`, `PRIVATE`, `FREELANCE_PROJECTS`, `FREELANCERS`), respecting `OD-13` portal availability and `OD-18` contact privacy.
3. **Freelance Alerts Integration (`/alerts` & `/admin/alerts`):**
   - Allow `PORTAL_SCOPES` `'FREELANCE'` alerts in `JobAlert` / `/admin/alerts` (enforcing `alerts:read`, `alerts:write`, `alerts:pin`) and surface active `FREELANCE` alerts in `/alerts` hub and rotating ticker when `FREELANCE` is enabled (`OD-13`).
   - Optional in-app alert matching for newly `APPROVED` & published `FreelanceProject` records when `AlertSubscription` includes `FREELANCE` portal preferences.

### Out of Scope
- Paid search engines (Algolia/Elasticsearch) or paid email/SMS alert blasts (`₹0` & `OD-19`).
- Freelancer/Client KPI dashboards & Owner Live Overview metrics (**Milestone 4.7**).

---

## 2. Existing Foundation & Decisions

| Component | Current State (`a3ac3ee`) | Integration in 4.6 |
|---|---|---|
| `SavedItem` | `itemType: ['PRIVATE_JOB', 'GOV_POST']`, unique `{ userId, itemType, itemId }` (soft-delete safe) | Add `'FREELANCE_PROJECT'` with `OD-13` `FREELANCE` portal check. |
| `GlobalSearch` | Searches `GovernmentPost` and `Job` | Add `FreelanceProject` & `FreelancerProfile` search branches with `OD-13` portal filtering. |
| `JobAlert` & `/alerts` | `portal` supports `FREELANCE` in `PORTAL_SCOPES`, currently focused on Gov/Private | Ensure `FREELANCE` alerts link cleanly to `/freelance/projects/:slug` and respect `OD-13`. |
| `SavedItemsComponent` | `/dashboard/saved-items` tabs for All / Private Jobs / Gov Posts | Add **Freelance Projects** tab + bookmark toggle on project cards/detail. |

### Approved Decisions (`OD-38`, `OD-39`)
- **`OD-38` (APPROVED):** Support `FREELANCE_PROJECT` in `SavedItem` (`saved_items`), respecting `OD-13` portal gating; do not add freelancer profile saving in this milestone.
- **`OD-39` (APPROVED):** Integrate approved public `FreelanceProject`s and public approved `FreelancerProfile`s into `/api/v1/search` and `/search` type filters, preserving `OD-13` and `OD-18` privacy restrictions.

---

## 3. Implementation Tasks (`T4.6-01` – `T4.6-06`)

| Task ID | Description | Dependencies | Acceptance Criteria |
|---|---|---|---|
| **T4.6-01** | Extend `SavedItem` model/validation/service (`savedItems.service.js`) to support `FREELANCE_PROJECT`, enforce `OD-13` when `FREELANCE` is disabled, and preserve records across disable/re-enable. | Milestone 4.5, `OD-38` | Duplicate saves prevented safely; `HIDDEN`/`DRAFT`/deleted projects cannot be saved; disabled portal hides saved items from public API. |
| **T4.6-02** | Extend `globalSearch.service.js` and validation for `FREELANCE_PROJECT` & `FREELANCER_PROFILE` using existing indexes (text/keyword, `countryCode`, `categoryId`, `workMode`), enforcing `OD-13` and `OD-18`. | Milestone 4.5, `OD-39` | Drafts, rejected, hidden, expired, and private contact fields never appear in search results. |
| **T4.6-03** | Verify & wire `FREELANCE` portal alerts in `alerts.service.js` (`/api/v1/alerts/hub`, `/api/v1/alerts/ticker`, `/api/v1/alerts/admin*`) with `alerts:read`/`write`/`pin` RBAC and `OD-13` exclusion when disabled. | Milestone 4.5 | Active `FREELANCE` alerts appear in `/alerts` and ticker only when `FREELANCE` is enabled. |
| **T4.6-04** | Frontend Save button on `ProjectDirectoryComponent` & `ProjectPublicDetailComponent` (guest Sign-In prompt) + **Freelance Projects** filter tab in `SavedItemsComponent` (`/dashboard/saved-items`). | `T4.6-01` | Save/unsave toggles atomically; guest receives clear Sign-In prompt. |
| **T4.6-05** | Frontend `SearchComponent` (`/search`) & `AlertsHubComponent` (`/alerts`) support for Freelance Projects / Freelancers filter chips and result cards linking to `/freelance/projects/:slug` & `/freelance/freelancers/:username`. | `T4.6-02`, `T4.6-03` | Unified search and alerts filter/paginate cleanly with loading/empty/error states. |
| **T4.6-06** | Backend (`phase4.milestone4_6.test.js`) & Frontend (`phase4.milestone4_6.spec.ts`) tests, regression, responsive QA, and doc sync. | `T4.6-04`, `T4.6-05` | All tests and production build pass with 0 failures. |
