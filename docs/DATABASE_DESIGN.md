# Database Design — Global Career Platform (MongoDB + Mongoose)

## 1. Design Principles

1. **Normalization First:** Core entities (`Users`, `Locations`, `Categories`, `Skills`, `Employers`, `Jobs`, `GovernmentPosts`) are stored in their own collections and linked via `ObjectId` references.
2. **Zero Listing Duplication:** Job Alerts, Saved Items, Applications, and Analytics Events reference canonical listing IDs (`targetType` + `targetId`) rather than copying job titles, dates, or descriptions.
3. **Strategic Embedding:** Only small, tightly coupled, bounded sub-documents that are never queried independently are embedded (e.g., `resumes.education[]`, `resumes.experience[]`, `governmentPosts.importantDates[]`, `governmentPosts.feeStructure[]`).
4. **Soft Deletion & Archival:** User-facing and audited records use `isDeleted: Boolean`, `deletedAt: Date`, `deletedBy: ObjectId`, and `archivedAt: Date` instead of physical removal.
5. **Optimistic Concurrency Control (OCC):** Mutable documents enable Mongoose `versionKey: '__v'` (and/or explicit `optimisticLock` checks on updates) so simultaneous edits fail cleanly with `409 Conflict` instead of silently overwriting data.
6. **Atomic Operations & Transactions:** Counters (`viewCount`, `applyClickCount`, `proposalCount`) use `$inc`. Multi-document state transitions (e.g., accepting a freelance proposal and closing a project, or user registration + role profile creation) run inside **MongoDB ACID Transactions**.
7. **Idempotency:** Sensitive mutations (`POST /applications`, `POST /proposals`, `POST /alerts`, admin role changes) support an `Idempotency-Key` header backed by a TTL-indexed `idempotency_keys` store to prevent duplicate submissions from retries or double-clicks.

---

## 2. Complete Collection Catalog (24+ Core Collections)

### A. Identity & Access Control

#### 1. `users`
- **Fields:** `_id`, `email` (lowercase, trimmed), `passwordHash`, `fullName`, `phone`, `roleId` (ref `roles`), `roleCode` (`OWNER`, `ADMIN`, `CANDIDATE`, `EMPLOYER`, `FREELANCER`, `CLIENT`), `delegatedPermissions[]` (for `ADMIN` only), `delegatedScope` (`{ portals[], countries[] }`), `isEmailVerified`, `status` (`ACTIVE`, `SUSPENDED`, `DELETED`), `lastLoginAt`, `isDeleted`, `deletedAt`, `__v`, `timestamps`.
- **Indexes:**
  - Unique: `{ email: 1 }`
  - Compound: `{ roleCode: 1, status: 1, isDeleted: 1 }`

#### 2. `roles`
- **Fields:** `_id`, `code` (`OWNER`, `ADMIN`, `CANDIDATE`, `EMPLOYER`, `FREELANCER`, `CLIENT`), `name`, `description`, `defaultPermissions[]`, `isSystemRole` (true, immutable for `OWNER`), `timestamps`.
- **Indexes:** Unique `{ code: 1 }`.

#### 3. `candidates`
- **Fields:** `_id`, `userId` (ref `users`), `headline`, `countryCode`, `locationId` (ref `locations`), `highestQualification`, `experienceYears`, `skills[]` (ref `skills`), `preferredCategories[]` (ref `categories`), `defaultResumeId` (ref `resumes`), `openToGovJobs`, `openToPrivateJobs`, `isDeleted`, `__v`, `timestamps`.
- **Indexes:** Unique `{ userId: 1 }`, Compound `{ countryCode: 1, isDeleted: 1 }`.

#### 4. `employers`
- **Fields:** `_id`, `userId` (ref `users`), `companyName`, `slug`, `logoUrl`, `website`, `industryCategoryId` (ref `categories`), `countryCode`, `locationId` (ref `locations`), `companySize`, `verificationStatus` (`PENDING`, `VERIFIED`, `REJECTED`), `verifiedAt`, `verifiedBy` (ref `users`), `isDeleted`, `__v`, `timestamps`.
- **Indexes:** Unique `{ userId: 1 }`, Unique `{ slug: 1 }`, Compound `{ verificationStatus: 1, countryCode: 1 }`.

#### 5. `freelancers`
- **Fields:** `_id`, `userId` (ref `users`), `username`, `title`, `bio`, `hourlyRate`, `currency`, `skills[]` (ref `skills`), `portfolioItems[]` (embedded bounded array: `{ title, url, description }`), `countryCode`, `locationId` (ref `locations`), `availabilityStatus`, `completedProjectsCount`, `isDeleted`, `__v`, `timestamps`.
- **Indexes:** Unique `{ userId: 1 }`, Unique `{ username: 1 }`, Compound `{ skills: 1, availabilityStatus: 1 }`.

#### 6. `clients`
- **Fields:** `_id`, `userId` (ref `users`), `displayName`, `companyName`, `countryCode`, `locationId` (ref `locations`), `postedProjectsCount`, `isDeleted`, `__v`, `timestamps`.
- **Indexes:** Unique `{ userId: 1 }`.

---

### B. Taxonomy & Global Locations

#### 7. `locations`
- **Fields:** `_id`, `countryCode` (ISO 3166-1 alpha-2, e.g., `IN`, `US`, `AE`, `RU`, `GB`), `levelKey` (e.g., `state`, `district`, `city`, `emirate`, `federal_district`, `region`, `county`), `levelDepth` (Number: `1`, `2`, `3`, `4`), `name`, `slug`, `parentId` (ref `locations`, null for level 1), `ancestorIds[]` (materialized path for fast subtree queries), `isActive`, `isDeleted`, `timestamps`.
- **Indexes:**
  - Unique compound: `{ countryCode: 1, parentId: 1, slug: 1 }`
  - Compound: `{ countryCode: 1, levelDepth: 1, isActive: 1 }`
  - Multikey: `{ ancestorIds: 1 }`

#### 8. `categories`
- **Fields:** `_id`, `name`, `slug`, `portalScope[]` (`GOV`, `PRIVATE`, `FREELANCE`, `BLOG`), `parentId` (ref `categories`, nullable), `isActive`, `isDeleted`, `timestamps`.
- **Indexes:** Unique `{ slug: 1 }`, Compound `{ portalScope: 1, isActive: 1 }`.

#### 9. `skills`
- **Fields:** `_id`, `name`, `normalizedName`, `slug`, `categoryId` (ref `categories`), `isActive`, `timestamps`.
- **Indexes:** Unique `{ normalizedName: 1 }`, Unique `{ slug: 1 }`.

---

### C. Core Portal Content

#### 10. `jobs` (Global Private Jobs)
- **Fields:** `_id`, `employerId` (ref `employers`), `title`, `slug`, `description`, `employmentType` (`FULL_TIME`, `PART_TIME`, `CONTRACT`, `INTERNSHIP`), `workMode` (`ONSITE`, `HYBRID`, `REMOTE`), `countryCode`, `locationId` (ref `locations`, nullable if global remote), `categoryId` (ref `categories`), `skillIds[]` (ref `skills`), `salaryMin`, `salaryMax`, `salaryCurrency`, `experienceMinYears`, `experienceMaxYears`, `applyMode` (`INTERNAL`, `EXTERNAL`), `externalApplyUrl`, `status` (`DRAFT`, `PUBLISHED`, `CLOSED`, `ARCHIVED`), `expiresAt`, `viewCount`, `applyClickCount`, `applicationCount`, `createdBy` (ref `users`), `isDeleted`, `deletedAt`, `__v`, `timestamps`.
- **Indexes:**
  - Unique: `{ slug: 1 }`
  - Compound: `{ status: 1, countryCode: 1, categoryId: 1, expiresAt: 1 }`
  - Compound: `{ employerId: 1, status: 1, isDeleted: 1 }`
  - Text index: `{ title: 'text', description: 'text' }`

#### 11. `government_posts`
Covers Government Jobs, Results, Admit Cards, Answer Keys, Exam Calendars, Syllabuses, and Official Notifications.
- **Fields:** `_id`, `postType` (`JOB`, `RESULT`, `ADMIT_CARD`, `ANSWER_KEY`, `EXAM_CALENDAR`, `SYLLABUS`, `NOTIFICATION`), `countryCode`, `locationIds[]` (ref `locations`, supports national or multi-region posts), `isNational` (Boolean), `departmentName`, `title`, `slug`, `shortSummary`, `bodyHtml` (sanitized), `categoryId` (ref `categories`), `qualificationTags[]`, `vacanciesCount`, `importantDates[]` (embedded: `{ label, date, isTentative }`), `applicationFeeDetails` (embedded), `officialSourceName`, `officialSourceUrl`, `officialPdfUrl`, `verifiedAt`, `verifiedBy` (ref `users`), `status` (`DRAFT`, `PUBLISHED`, `EXPIRED`, `ARCHIVED`), `expiresAt`, `viewCount`, `applyClickCount`, `createdBy` (ref `users`), `isDeleted`, `deletedAt`, `__v`, `timestamps`.
- **Indexes:**
  - Unique: `{ countryCode: 1, slug: 1 }`
  - Compound: `{ countryCode: 1, postType: 1, status: 1, publishedAt: -1 }`
  - Compound: `{ countryCode: 1, locationIds: 1, status: 1 }`

#### 12. `scholarships`
- **Fields:** `_id`, `countryCode`, `eligibleCountries[]`, `locationId` (ref `locations`), `providerName`, `title`, `slug`, `educationLevel`, `fundingType` (`FULL`, `PARTIAL`, `GRANT`), `amountDescription`, `deadlineAt`, `officialSourceName`, `officialSourceUrl`, `verifiedAt`, `verifiedBy` (ref `users`), `status`, `viewCount`, `applyClickCount`, `isDeleted`, `__v`, `timestamps`.
- **Indexes:** Unique `{ countryCode: 1, slug: 1 }`, Compound `{ status: 1, countryCode: 1, deadlineAt: 1 }`.

#### 13. `admissions`
- **Fields:** `_id`, `countryCode`, `locationId` (ref `locations`), `institutionName`, `title`, `slug`, `programLevel`, `entranceExamName`, `applicationStartAt`, `applicationEndAt`, `officialSourceName`, `officialSourceUrl`, `verifiedAt`, `verifiedBy` (ref `users`), `status`, `viewCount`, `applyClickCount`, `isDeleted`, `__v`, `timestamps`.
- **Indexes:** Unique `{ countryCode: 1, slug: 1 }`, Compound `{ status: 1, countryCode: 1, applicationEndAt: 1 }`.

#### 14. `projects` (Freelancing Marketplace)
- **Fields:** `_id`, `clientId` (ref `clients`), `title`, `slug`, `description`, `categoryId` (ref `categories`), `skillIds[]` (ref `skills`), `budgetType` (`FIXED`, `HOURLY`), `budgetMin`, `budgetMax`, `currency`, `status` (`OPEN`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`, `ARCHIVED`), `selectedProposalId` (ref `proposals`, nullable), `proposalCount`, `deadlineAt`, `isDeleted`, `__v`, `timestamps`.
- **Indexes:** Unique `{ slug: 1 }`, Compound `{ status: 1, categoryId: 1, createdAt: -1 }`.

#### 15. `proposals` (Freelance Bids)
- **Fields:** `_id`, `projectId` (ref `projects`), `freelancerId` (ref `freelancers`), `coverLetter`, `proposedAmount`, `currency`, `estimatedDays`, `status` (`SUBMITTED`, `SHORTLISTED`, `ACCEPTED`, `REJECTED`, `WITHDRAWN`), `isDeleted`, `__v`, `timestamps`.
- **Indexes:**
  - **Unique Compound (Duplicate Prevention):** `{ projectId: 1, freelancerId: 1 }` (one active proposal per freelancer per project).
  - Compound: `{ freelancerId: 1, status: 1 }`.

#### 16. `applications` (Private Job Applications)
- **Fields:** `_id`, `jobId` (ref `jobs`), `candidateId` (ref `candidates`), `resumeId` (ref `resumes`), `coverNote`, `status` (`APPLIED`, `REVIEWED`, `SHORTLISTED`, `REJECTED`, `HIRED`, `WITHDRAWN`), `statusHistory[]` (bounded audit trail), `isDeleted`, `__v`, `timestamps`.
- **Indexes:**
  - **Unique Compound (Duplicate Prevention):** `{ jobId: 1, candidateId: 1 }`.
  - Compound: `{ candidateId: 1, createdAt: -1 }`.

#### 17. `resumes`
- **Fields:** `_id`, `candidateId` (ref `candidates`), `title`, `templateKey`, `personalInfo` (embedded), `summary`, `experience[]` (embedded), `education[]` (embedded), `skillIds[]` (ref `skills`), `certifications[]` (embedded), `isDefault`, `isDeleted`, `__v`, `timestamps`.
- **Indexes:** Compound `{ candidateId: 1, isDeleted: 1 }`.

#### 18. `saved_items`
- **Fields:** `_id`, `userId` (ref `users`), `itemType` (`PRIVATE_JOB`, `GOV_POST`, `SCHOLARSHIP`, `ADMISSION`, `FREELANCE_PROJECT`, `BLOG_POST`), `itemId` (ObjectId), `timestamps`.
- **Indexes:**
  - **Unique Compound (Duplicate Prevention):** `{ userId: 1, itemType: 1, itemId: 1 }`.

#### 19. `blog_posts`
- **Fields:** `_id`, `title`, `slug`, `excerpt`, `contentHtml` (sanitized), `coverImageUrl`, `authorId` (ref `users`), `categoryId` (ref `categories`), `tags[]`, `countryCode` (optional), `relatedPortal` (`GOV`, `PRIVATE`, `FREELANCE`, `TOOLS`, `GENERAL`), `status` (`DRAFT`, `PUBLISHED`, `ARCHIVED`), `publishedAt`, `viewCount`, `isDeleted`, `__v`, `timestamps`.
- **Indexes:** Unique `{ slug: 1 }`, Compound `{ status: 1, publishedAt: -1 }`.

---

### D. Alerts, Notifications, Analytics, Settings & Audit

#### 20. `job_alerts` (Ticker & Highlighted Alerts — Zero Duplication)
- **Fields:** `_id`, `title` (short ticker headline), `targetType` (`GOV_POST`, `PRIVATE_JOB`, `SCHOLARSHIP`, `ADMISSION`), `targetId` (ObjectId reference to canonical listing), `portal` (`GOV`, `PRIVATE`), `countryCode`, `categoryId` (ref `categories`), `priority` (`URGENT`, `HIGH`, `NORMAL`), `isPinned` (Boolean), `showInTicker` (Boolean), `startsAt`, `expiresAt`, `clickCount`, `status` (`ACTIVE`, `PAUSED`, `EXPIRED`), `createdBy` (ref `users`), `isDeleted`, `__v`, `timestamps`.
- **Indexes:**
  - Compound: `{ status: 1, showInTicker: 1, isPinned: -1, priority: 1, startsAt: 1, expiresAt: 1 }`
  - Compound: `{ countryCode: 1, categoryId: 1, status: 1 }`

#### 21. `notifications` (User In-App Notifications & Personalized Alert Matches)
- **Fields:** `_id`, `userId` (ref `users`), `type` (`JOB_ALERT_MATCH`, `APPLICATION_STATUS`, `PROPOSAL_STATUS`, `SYSTEM`), `title`, `message`, `targetType`, `targetId`, `isRead`, `readAt`, `createdAt`.
- **Indexes:** Compound `{ userId: 1, isRead: 1, createdAt: -1 }`, TTL index on `createdAt` (e.g., 90 days) for read notifications.

#### 22. `analytics_events` (Raw Granular Event Stream)
- **Fields:** `_id`, `eventType` (`PAGE_VIEW`, `APPLY_CLICK`, `ALERT_CLICK`, `SEARCH`, `SIGNUP`), `portal` (`HOME`, `GOV`, `PRIVATE`, `FREELANCE`, `TOOLS`, `BLOG`, `ALERTS`), `countryCode`, `visitorId` (anonymized hashed/UUID cookie token), `sessionId` (session token), `userId` (ref `users`, nullable), `isNewVisitor` (Boolean), `path`, `searchQuery` (normalized, for `SEARCH`), `targetType`, `targetId`, `utmSource`, `referrerDomain`, `deviceType`, `createdAt`.
- **Indexes:**
  - Compound: `{ createdAt: -1, portal: 1, countryCode: 1, eventType: 1 }`
  - Compound: `{ sessionId: 1, createdAt: -1 }`
  - TTL Index: `{ createdAt: 1 }` (e.g., expire raw events after 90 days once rolled up into `daily_analytics`).

#### 23. `daily_analytics` (Aggregated Reporting Collection)
- **Fields:** `_id`, `date` (`YYYY-MM-DD`), `portal`, `countryCode`, `pageViews`, `sessionsCount`, `uniqueVisitorsCount`, `registeredUsersCount`, `newUsersCount`, `returningUsersCount`, `applyClicksCount`, `alertClicksCount`, `topSearches[]` (`{ query, count }`), `trafficSources[]` (`{ source, count }`), `updatedAt`.
- **Indexes:**
  - **Unique Compound:** `{ date: 1, portal: 1, countryCode: 1 }`.

#### 24. `settings` (Owner-Controlled Global Configuration)
- **Fields:** `_id`, `key` (e.g., `location_hierarchies`, `ticker_config`, `feature_flags`, `seo_defaults`), `value` (Mixed/Schema-validated), `updatedBy` (ref `users`), `__v`, `timestamps`.
- **Indexes:** Unique `{ key: 1 }`.

#### 25. `audit_logs` (Immutable Security & Governance Trail)
- **Fields:** `_id`, `actorId` (ref `users`), `actorRole`, `action` (e.g., `ADMIN_CREATED`, `PERMISSION_GRANTED`, `GOV_POST_VERIFIED`, `SETTING_UPDATED`), `resourceType`, `resourceId`, `beforeSnapshot`, `afterSnapshot`, `ipAddress`, `userAgent`, `createdAt`.
- **Indexes:** Compound `{ createdAt: -1, actorId: 1 }`, Compound `{ resourceType: 1, resourceId: 1, createdAt: -1 }`.

---

## 3. Preventing Duplicates & Conflicting Simultaneous Updates

| Risk | Prevention Mechanism |
| :--- | :--- |
| **Duplicate user accounts / profiles** | Unique index on `users.email`, `candidates.userId`, `employers.userId`, `freelancers.userId`, `clients.userId`. |
| **Duplicate applications or proposals** | Unique compound indexes `{ jobId: 1, candidateId: 1 }` on `applications` and `{ projectId: 1, freelancerId: 1 }` on `proposals`. |
| **Duplicate saved items** | Unique compound index `{ userId: 1, itemType: 1, itemId: 1 }` on `saved_items`. |
| **Duplicate location nodes** | Unique compound index `{ countryCode: 1, parentId: 1, slug: 1 }` on `locations`. |
| **Double-submit on slow networks** | `Idempotency-Key` header checked atomically before executing sensitive `POST` mutations. |
| **Simultaneous edits overwriting each other** | Optimistic Concurrency Control (`__v` version check on `findOneAndUpdate` with `{ _id, __v }` filter). Stale writes return `409 Conflict`. |
| **Race condition on accepting a freelance proposal** | MongoDB ACID transaction checks `project.status === 'OPEN'`, updates `project.status = 'IN_PROGRESS'`, marks winning proposal `ACCEPTED`, and rejects competing proposals atomically. |
| **Counter drift on concurrent views/clicks** | Atomic `$inc` updates (`{ $inc: { viewCount: 1 } }`), never read-modify-write in application memory. |


---

## Phase 3 Schema & Index Sync

### Added / Extended Collections in Phase 3
1. **`SavedItem` (`backend/src/models/savedItem.model.js`):**
   - Fields: `userId`, `itemType` (`JOB` | `GOV_POST`), `itemId` (`refPath: 'itemModel'`), `itemModel`, `portalCode` (`PRIVATE` | `GOV`), `savedAt`, `isDeleted`, `deletedAt`.
   - Indexes: `{ userId: 1, itemType: 1, itemId: 1 }` (`unique: true` — duplicate saves prevented even under concurrent requests; soft-deleted records reactivated in place), `{ userId: 1, isDeleted: 1, itemType: 1, savedAt: -1 }`.
2. **`Alert` (`backend/src/models/alert.model.js`):**
   - Fields: `title`, `targetType` (`GOV_POST` | `JOB`), `targetId` (`refPath: 'targetModel'`), `targetModel`, `portalCode` (`GOV` | `PRIVATE`), `countryCode`, `postType`, `isPinned`, `pinnedAt`, `isActive`, `expiresAt`, `createdBy`, `updatedBy`, `isDeleted`, `deletedAt`, OCC `__v`.
   - Indexes: `{ isActive: 1, isDeleted: 1, isPinned: -1, pinnedAt: -1, createdAt: -1 }`, `{ countryCode: 1, portalCode: 1, isDeleted: 1 }`, `{ targetType: 1, targetId: 1, isDeleted: 1 }`.
3. **`JobApplication` (`backend/src/models/jobApplication.model.js`):**
   - Extended with `employerId`, `employerNote` (never returned to candidates), `reviewedAt`, `reviewedBy`, and `statusHistory`.
   - Indexes: `{ userId: 1, jobId: 1 }` (`unique: true`), `{ userId: 1, lastActionAt: -1, isDeleted: 1 }`, `{ jobId: 1, applyMode: 1, status: 1, appliedAt: -1, isDeleted: 1 }`, `{ employerId: 1, applyMode: 1, appliedAt: -1, isDeleted: 1 }`.
4. **`User` (`backend/src/models/user.model.js`):**
   - Added optional `countryCode` (`OD-11`) and index `{ countryCode: 1, isDeleted: 1 }`.
5. **`GovernmentPost` (`backend/src/models/governmentPost.model.js`):**
   - Added `{ verificationStatus: 1, isDeleted: 1, publishedAt: -1 }` for cross-country/cross-type Global Search and Alerts Hub queries.
6. **Production Index Sync Note:** Ensure `syncIndexes()` (or explicit index migration) runs on deployment when `autoIndex` is disabled in production.

---

## Phase 6 Schema & Index Sync (Analytics & Platform Insights)

1. **`AnalyticsEvent` (`backend/src/models/analyticsEvent.model.js` -> `analytics_events`):**
   - Privacy-conscious first-party events (`PAGE_VIEW`, `LISTING_VIEW`, `APPLY_CLICK`, `ALERT_CLICK`, `SEARCH`, `TOOL_USE`, `RESUME_EXPORT`, `SAVE_ITEM`). Stores zero raw IPs, zero verbatim User-Agents, and zero user IDs/emails.
   - Indexes: `{ expiresAt: 1 }` (`expireAfterSeconds: 0` — 90-day TTL per `OD-49`), `{ dateKey: 1, portalCode: 1, countryCode: 1, eventType: 1 }`, `{ dateKey: 1, eventType: 1, searchKeyword: 1 }`.
2. **`DailyAnalytics` (`backend/src/models/dailyAnalytics.model.js` -> `daily_analytics`):**
   - Pre-aggregated UTC daily summaries computed via `$addToSet` (`visitorId`, `sessionId`) + `$size` so page views never inflate unique visitors.
   - Indexes: `{ dateKey: 1, portalCode: 1, countryCode: 1 }` (`unique: true`), `{ date: -1, portalCode: 1, countryCode: 1 }`, `{ expiresAt: 1 }` (`expireAfterSeconds: 0` — 730-day TTL per `OD-49`).
3. **`AnalyticsRollupLock` (`backend/src/models/analyticsRollupLock.model.js` -> `analytics_rollup_locks`):**
   - Atomic multi-process lease lock (`lockKey` unique, `lockedUntil` TTL index) preventing duplicate rollups across Node processes (`OD-50`).

---

## Phase 8 Schema & Index Sync (Alert Automation, Employer Trust & Support)

1. **`AlertSubscription` (`backend/src/models/alertSubscription.model.js`):**
   - Extended with `portals`, `categoryIds`, `digestFrequency`, `emailDigestConsent`, `emailDigestConsentedAt`, `digestTimezone`, `digestPreferredHour`, `lastDigestedAt` + `{ isActive: 1, emailDigestConsent: 1, digestFrequency: 1, lastDigestedAt: 1 }` index.
2. **`AlertDigestDelivery` & `AlertDigestLock` (`alert_digest_deliveries`, `alert_digest_locks`):**
   - `AlertDigestDelivery`: 90-day TTL + unique `digestRunKey` and listing-level deduplication.
   - `AlertDigestLock`: atomic multi-process lease lock (`lockKey` unique, `lockedUntil` TTL).
3. **`Employer` & `EmployerReview` (`employer_reviews`):**
   - `Employer` extended with `ratingAverage` and `ratingCount`.
   - `EmployerReview`: `{ employerId, jobId, applicationId, reviewerId, rating, comment, moderationStatus, reportCount, reportedBy, reports }`, unique `{ employerId: 1, reviewerId: 1, jobId: 1 }` (`unique: true`).
4. **`SupportInquiry` (`support_inquiries`):**
   - `{ name, email, category, portalCode, countryCode, referenceUrl, subject, message, submittedByUserId, status, resolutionNote, handledBy, handledAt }`, indexes on `{ status: 1, createdAt: -1 }`, `{ category: 1, status: 1 }`, `{ submittedByUserId: 1, createdAt: -1 }`.
