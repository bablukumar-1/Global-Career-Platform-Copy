# Open Decisions & Unresolved Items

Per Phase 0 rules, **no undecided features or policies have been assumed or auto-approved**. The Owner must review and decide on the following items before the relevant implementation phase begins.

| ID | Category | Decision Needed | Options / Notes | Target Phase |
| :--- | :--- | :--- | :--- | :--- |
| **OD-01** | **Backend JS Module System** | CommonJS (`require`/`module.exports`) vs. ES Modules (`import`/`export` with `"type": "module"`). | ESM is modern and aligns well with Angular/tooling; CommonJS has zero friction with older Express plugins. | Phase 1 |
| **OD-02** | **Email Delivery (₹0 Budget)** | How should password resets and email alerts be sent at ₹0 cost? | Options: (A) Free Gmail/Brevo SMTP relay with daily limits, (B) Console/dev-only email in Phase 1 + in-app notifications only until SMTP is configured. | Phase 1 / Phase 6 |
| **OD-03** | **Initial Countries for Seed Data** | Which countries should be pre-seeded at launch? | Prompt examples include `IN`, `RU`, `AE`, `US`, `GB`. Confirm exact launch list and default country fallback. | Phase 1 / Phase 2 |
| **OD-04** | **Multi-Language / Localization (i18n)** | Will the UI and Government Portal launch in English-only or require multi-language content (e.g., Hindi, Russian, Arabic) from Day 1? | Multi-language requires localized slug/field strategies and RTL support for Arabic (`AE`). | Phase 1 / Phase 2 |
| **OD-05** | **Employer Verification Policy** | Can newly registered Employers publish private jobs immediately, or must an Admin/Owner verify them first? | Pre-moderation reduces spam; auto-publish with post-moderation speeds up growth. | Phase 3 |
| **OD-06** | **Freelance Marketplace Payments** | How are client-freelancer payments handled while budget is ₹0? | Deferred: Phase 4 can launch as a **direct-connect / proposal marketplace** without on-platform escrow/payments until a payment provider is approved. | Phase 4 |
| **OD-07** | **Expired Listing SEO Policy** | Should expired Government Posts and Private Jobs return `410 Gone` or remain accessible with a clear `"Expired / Closed"` banner? | Keeping expired gov posts (especially results/exam archives) often retains strong SEO traffic if clearly labeled. | Phase 2 / Phase 7 |
| **OD-08** | **File Storage Location** | Where should user-uploaded resumes and PDFs be stored at ₹0? | Local disk storage (outside web root) vs. free-tier object storage (e.g., Cloudflare R2 free tier, if Owner approves account setup). | Phase 1 / Phase 5 |
| **OD-09** | **Hosting & MongoDB Deployment Target** | Where will the app and MongoDB replica set be hosted when moving beyond local dev? | Needs Owner decision on zero-cost/free-tier hosting (e.g., MongoDB Atlas M0 + self-hosted VPS or free PaaS). | Phase 7 |
| **OD-10** | **Legal & Compliance Texts** | Jurisdiction, GDPR/DPDP cookie consent banner requirements, and official Government disclaimer wording. | Owner to provide or approve legal copy for `/privacy`, `/terms`, `/disclaimer`. | Phase 2 / Phase 7 |
