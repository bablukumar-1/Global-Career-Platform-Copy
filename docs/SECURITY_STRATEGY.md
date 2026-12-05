# Security Strategy — Global Career Platform

## 1. Authentication & Session Security

- **Password Hashing:** `argon2` (or `bcrypt` with cost factor ≥ 12) for all user passwords.
- **JWT Strategy:**
  - Short-lived Access Token (e.g., 15 minutes) sent in `Authorization: Bearer <token>`.
  - Long-lived Refresh Token (e.g., 7 days) stored in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie, with server-side token rotation and revocation support.
- **Account Lockout / Brute-Force Protection:** Exponential backoff / temporary lockout after repeated failed login attempts, combined with IP-based rate limiting.

## 2. Input Validation & Injection Prevention

- **Zod Boundary Validation:** Every Express route validates `params`, `query`, and `body` with strict Zod schemas (stripping unknown keys by default via `.strict()` or `.strip()`).
- **NoSQL Injection Prevention:**
  - Strict Zod type checks prevent `$gt`, `$ne`, or `$where` object injection in query/body payloads.
  - Explicit `express-mongo-sanitize` or key-stripping middleware for `$` and `.` in user-supplied keys.
- **XSS Prevention:**
  - Angular's built-in DOM sanitization for template bindings.
  - Server-side HTML sanitization (e.g., `sanitize-html`) for rich text fields (`government_posts.bodyHtml`, `blog_posts.contentHtml`) before storage.
  - Strict `Content-Security-Policy` (CSP) headers via `helmet`.

## 3. Transport & HTTP Security Headers

- `helmet` configured with HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.
- Strict CORS allowlist matching only configured frontend origins.
- Request body size limits (`express.json({ limit: '100kb' })`) to mitigate payload-based DoS.

## 4. Rate Limiting (Zero-Cost In-Memory / Store-Backed)

| Endpoint Tier | Limit Strategy |
| :--- | :--- |
| Public Read APIs (`/gov`, `/jobs`, `/blog`) | Generous IP-based window (e.g., 120 req/min) |
| Auth Endpoints (`/auth/login`, `/auth/register`, `/auth/forgot-password`) | Strict IP + email window (e.g., 10 req/15 min) |
| Analytics Ingestion (`/analytics/events`) | Per-IP + per-session throttling to prevent event flooding |
| Authenticated Mutations (`/apply`, `/proposals`) | Per-user rate limit + `Idempotency-Key` |

## 5. File Upload & External Link Safety

- Resumes and official attachments validate **MIME type + magic bytes** (not just file extension) and enforce strict size limits (e.g., 2 MB for resumes).
- Files are stored outside the public web root with randomized filenames; never executed on the server.
- External URLs (`officialSourceUrl`, `externalApplyUrl`, `portfolioItems.url`) must pass `http:`/`https:` protocol validation (blocking `javascript:` and `data:` URIs).

## 6. Secrets, Auditing & Dependency Hygiene

- All secrets (`JWT_SECRET`, `MONGO_URI`, `COOKIE_SECRET`) are loaded from environment variables and validated at startup with Zod; the server refuses to boot if required secrets are missing.
- Sensitive operations (`OWNER` settings changes, `ADMIN` permission changes, account suspensions, government post verifications) are logged in `audit_logs` with `actorId`, `ipAddress`, and `beforeSnapshot`/`afterSnapshot`.
- Regular `npm audit` checks during development phases (no paid security scanners required).
