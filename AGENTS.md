# AGENTS.md — AI Agent Operating Rules & Engineering Standards

This file governs all AI coding agents (including Google Antigravity) working on the **Global Career Platform** repository.

## 1. Phase-Gating Rules (Strict)

1. **One Approved Phase at a Time:** Execute only the currently approved phase defined in [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md).
2. **Do Not Jump Ahead:** Never begin Phase `N+1` without explicit Owner approval after Phase `N` completion.
3. **Respect Phase 0 Boundaries:** During Phase 0, produce documentation only. Do not create frontend components, backend APIs, database connections, `package.json`, or install dependencies.
4. **No Invented Approvals:** If a feature, policy, or integration is undecided, record it in [docs/OPEN_DECISIONS.md](docs/OPEN_DECISIONS.md) rather than assuming approval.

## 2. Zero-Budget Constraint (₹0)

- **Never** activate paid services, paid APIs, paid SaaS subscriptions, paid cloud hosting, or paid third-party SDKs.
- All libraries, databases, and tooling must be open-source or zero-cost local/community editions unless the Owner explicitly approves a budget change.

## 3. Fixed Technology & Code Conventions

### Frontend (Angular + Tailwind CSS)
- **Separate Files Mandatory:** Every Angular component must use separate `.ts`, `.html`, and `.css` files (`templateUrl` and `styleUrl`/`styleUrls`).
- **No Inline HTML Templates:** Never use inline `template: \`...\`` in component decorators.
- **Styling:** Use Tailwind CSS utility classes in `.html` templates; keep component `.css` files minimal for component-scoped styles.
- **SEO & Accessibility:** Use semantic HTML, proper heading hierarchy, `alt` attributes, and SSR-safe browser APIs (`isPlatformBrowser` guards).

### Backend (Node.js + Express.js)
- **JavaScript Only (NOT TypeScript):** All backend source files must use `.js` (ESM or CommonJS as finalized in Phase 1 setup, documented consistently). Never introduce `.ts` files in the backend.
- **JSDoc Mandatory:** Every module, route handler, service function, middleware, and Mongoose model helper must have JSDoc comments documenting parameters, return types, and thrown errors.
- **Zod Validation Mandatory:** Every incoming request (`body`, `query`, `params`) must be validated through Zod schemas before reaching controller/service logic.
- **API Prefix:** All REST endpoints must be mounted under `/api/v1/`.

### Database (MongoDB + Mongoose)
- **Normalization First:** Reference canonical entities (`ObjectId`) rather than duplicating mutable records (e.g., job alerts reference listings; applications reference jobs and candidates).
- **Concurrency & Integrity:** Use Mongoose optimistic concurrency (`versionKey`), atomic operators (`$inc`, `$set`, `$addToSet`), MongoDB transactions for multi-document state changes, and idempotency keys for sensitive mutations.
- **Soft Deletion:** Prefer `isDeleted` / `deletedAt` / `archivedAt` over hard deletes for user-facing and audited records.

## 4. Architecture & Security Guardrails

- **Modular Monolith:** Keep domain modules (`auth`, `rbac`, `locations`, `gov-portal`, `private-jobs`, `freelance`, `career-tools`, `blog`, `alerts`, `analytics`, `admin`) decoupled via clean internal service interfaces.
- **Owner Supremacy:** `OWNER` role permissions cannot be modified, restricted, or deleted by any `ADMIN`.
- **No Raw Secret Commits:** Never commit `.env` files, API keys, JWT secrets, or database URIs.
- **Consistency:** Any architectural change must be reflected across all affected documents in `docs/`.
