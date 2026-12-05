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
