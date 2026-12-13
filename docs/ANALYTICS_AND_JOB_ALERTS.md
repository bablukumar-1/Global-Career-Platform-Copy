# Analytics & Job Alert System Design

---

## Part A: Portal-Wise & Country-Wise Analytics

### 1. Core Measurement Rule
**A page view MUST NEVER be counted as a unique visitor.**
The analytics pipeline strictly separates:
- **Page Views:** Every route view event (`PAGE_VIEW`).
- **Sessions:** A continuous visit window (e.g., 30-minute inactivity timeout) identified by `sessionId`.
- **Unique Visitors:** Distinct `visitorId` values (anonymized first-party persistent token) within a given date/portal/country window.
- **Registered Users:** Authenticated events carrying a `userId`.
- **New vs. Returning Users:** Determined by whether `visitorId` has been seen prior to the current session (`isNewVisitor: true | false`).
- **Apply Clicks:** Explicit `APPLY_CLICK` events on Government/Private/Scholarship/Admission apply buttons.
- **Alert Clicks:** Explicit `ALERT_CLICK` events on the Top Ticker or Alerts Hub.
- **Popular Searches:** Normalized `SEARCH` query strings aggregated by portal and country.
- **Traffic Sources:** Extracted from `utmSource` or `referrerDomain` (`direct`, `organic_search`, `social`, `referral`).

### 2. Event Ingestion & Rollup Pipeline (₹0 Cost)

1. **Client-Side Tracker:** Angular router events & CTA click handlers send lightweight `POST /api/v1/analytics/events` payloads (batched or `navigator.sendBeacon`).
2. **Bot & Flood Protection:** Ignore known crawler user-agents (`Googlebot`, `Bingbot`, etc.) and rate-limit per `sessionId`/IP.
3. **Raw Storage (`analytics_events`):** Stores granular events with a 90-day TTL index.
4. **Daily Rollup (`daily_analytics`):** An in-process scheduled job runs periodically (and at midnight UTC) using MongoDB Aggregation Pipelines (`$group` with `$addToSet` on `visitorId` and `sessionId`, then `$size`) to compute exact daily `uniqueVisitorsCount`, `sessionsCount`, `newUsersCount`, `returningUsersCount`, `pageViews`, `applyClicksCount`, `alertClicksCount`, `topSearches`, and `trafficSources` per `(date, portal, countryCode)`.

---

## Part B: Job Alert System

### 1. Zero-Duplication Reference Model
Alerts in `job_alerts` **never duplicate** job descriptions, vacancies, or official URLs. Instead, each alert stores:
- `targetType` (`GOV_POST`, `PRIVATE_JOB`, `SCHOLARSHIP`, `ADMISSION`)
- `targetId` (`ObjectId` referencing the canonical listing)
- `title` (concise ticker headline)
- `portal`, `countryCode`, `categoryId`
- `priority` (`URGENT`, `HIGH`, `NORMAL`)
- `isPinned` (Boolean)
- `showInTicker` (Boolean)
- `startsAt`, `expiresAt`
- `clickCount` (atomic `$inc` on click)

When a user clicks an alert, the frontend navigates directly to the canonical listing URL and fires an `ALERT_CLICK` analytics event.

### 2. Top Rotating Job Alert Ticker
- Rendered in the global Angular shell at the top of the website across all portals.
- Fetches `GET /api/v1/alerts/ticker` (in-memory cached, invalidated immediately when Owner/Admin creates, pins, pauses, or deletes an alert).
- Sorting order: `isPinned: -1`, `priority` (`URGENT` → `HIGH` → `NORMAL`), `startsAt: -1`.
- Automatically excludes alerts where `now < startsAt` or `now > expiresAt`, or where the referenced listing is expired/deleted.
- Supports pause-on-hover and accessible controls for mobile and screen readers.

### 3. Owner-Controlled Management & Personalized User Alerts
- **Owner/Permitted Admin:** Can create, pin, set priority, schedule `startsAt`/`expiresAt`, and pause/archive ticker alerts from `/admin/alerts`.
- **Personalized User Alerts:** Authenticated users configure alert preferences (portals, countries, locations, categories, keywords) in `/dashboard/alerts`. When new verified Government Posts or Private Jobs match a user's preferences, the backend generates in-app `notifications` (and optional email digests if free SMTP is configured—see [OPEN_DECISIONS.md](OPEN_DECISIONS.md)).


---

## Phase 3 Implementation Sync (Live Overview & Alerts)

- **Live Owner Overview (`GET /api/v1/owner/overview`):** Implemented via bounded MongoDB `$facet` aggregations (`User`, `GovernmentPost`, `Job`, `JobApplication`, `AuditLog`). External apply clicks (`Job.applyClickCount` and `APPLICATION_LINK_OPENED`) are reported separately from confirmed `INTERNAL` `SUBMITTED` applications.
- **Alerts Hub (`/api/v1/alerts/hub`) & Curated `Alert` Model:** Combines active curated/pinned `Alert` documents (referencing published `GovernmentPost` or `Job` records) with live published listings, deduplicated and filtered by enabled portals and optional user `AlertSubscription` preferences.
- **Deferred to Phase 6:** Full `AnalyticsEvents` ingestion, bot filtering, and `DailyAnalytics` rollups remain deferred to Phase 6.


---

## Country-Wise Analytics & Owner Activity Alerts (Planning Classification)

### 1. Existing Implemented Metrics (Phase 3.5A-2)
- **Registered Users (`User.countryCode`):** Live Owner Overview (`GET /api/v1/owner/overview`) reports registered-user counts separately for India (`IN`), USA (`US`), UAE (`AE`), UK (`GB`), Russia (`RU`), `Other`, and `Unknown`.

### 2. Planned Phase 6 Expansion — Country-Wise Visitor Analytics (Not Yet Implemented)
- **Strict Separation:** Registered users (`User.countryCode`) and website visitors must remain **strictly separate** metrics (never mixed or double-counted).
- **Visitor Metrics:** Country-wise visitors, unique visitors, sessions, page views, and portal-wise breakdown.
- **Date Filters:** `Today`, `7 days`, `30 days`, `90 days`, and custom date range.
- **Privacy & ₹0 Budget:** Uses privacy-conscious country-level GeoIP detection (`OD-21`, e.g., local zero-cost GeoIP DB or proxy country header) without storing raw IP addresses or using paid analytics APIs.

### 3. Planned Phase 3 Enhancement — Owner Activity Alerts & Notification Center (Not Yet Implemented)
- **`OWNER`-Only Header Bell & `/admin/notifications`:**
  - Notification **Bell icon** with live **unread badge** on desktop and mobile Owner Dashboard navigation/header; clicking navigates directly to `/admin/notifications` (no dropdown or popover).
  - Full `/admin/notifications` page showing separate **Total Alerts** and **Unread Alerts** counts, **All** / **Unread** views, **Admin** & **Employer** role filters, **country / portal / date / action** filters, safe before/after diffs with affected-record navigation, and **Mark as Read** / **Mark All as Read**.
- **Architecture:** Reuses immutable `AuditLog` for `ADMIN` and `EMPLOYER` mutations only (never `CANDIDATE`, `FREELANCER`, or `CLIENT`), keeping read/unread state separate (`OD-20`), without duplicating audit history, exposing secrets, or using paid notification APIs.

---

## Phase 8 Planned Alert Matching & Opt-In Email Digest Architecture

- **Event-Driven In-App Matching (`OD-54`):** Publishing verified `GovernmentPost`, `Job`, or `FreelanceProject` records triggers asynchronous matching against active `AlertSubscription` preferences (`OD-13` portal-gated), creating idempotent 90-day TTL `Notification` entries.
- **Scheduled Opt-In Email Digests (`OD-02`, `OD-54`):**
  - **Frequency & Consent:** Explicit opt-in required (`emailDigestConsent: false`, `digestFrequency: 'OFF'` by default; supports `'DAILY'` / `'WEEKLY'` with user timezone & preferred UTC hour window). Immediate in-app notifications operate independently of digest frequency.
  - **Scheduling & Multi-Process Lock:** Built-in Node.js hourly scheduler with bounded restart catchup and atomic MongoDB lease lock (`AlertDigestLock`).
  - **Duplicate & Retry Safety:** Unique `digestRunKey` (`AlertDigestDelivery`, 90d TTL) + `lastDigestedAt` watermark + `sentListings` tracking ensure listings never repeat across digests or retries.
  - **Unsubscribe & Workflow Separation:** Signed HMAC one-click unsubscribe immediately disables digests without affecting essential transactional security emails (e.g. password resets). Never sends digest emails when SMTP is unconfigured or consent is absent.
