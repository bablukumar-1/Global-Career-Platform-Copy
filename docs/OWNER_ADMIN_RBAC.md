# Owner & Admin RBAC Architecture

## 1. Governance Hierarchy

The platform enforces a strict **Owner-Supremacy** model:

1. **`OWNER` (Super Admin):**
   - Ultimate, non-revocable authority over the entire platform.
   - Only `OWNER` can create, modify, suspend, or revoke `ADMIN` accounts.
   - Only `OWNER` can modify global `settings`, `location_hierarchies`, and `roles`.
   - No `ADMIN` can view, edit, suspend, or impersonate the `OWNER`.
2. **`ADMIN` (Delegated Administrator):**
   - Starts with **zero permissions** by default (Deny-by-Default).
   - Receives only explicitly granted permission keys AND optional scope restrictions (`portals[]`, `countries[]`).
   - Every sensitive action performed by an `ADMIN` is recorded in `audit_logs`.
3. **Standard User Roles:**
   - `CANDIDATE` (Job seekers & government exam aspirants)
   - `EMPLOYER` (Private companies hiring talent)
   - `FREELANCER` (Independent service providers)
   - `CLIENT` (Individuals/organizations hiring freelancers)

## 2. Granular Permission Matrix (for Delegated Admins)

| Permission Key | Description |
| :--- | :--- |
| `gov:read`, `gov:write`, `gov:verify`, `gov:delete` | Manage & verify Government Posts, Scholarships, Admissions |
| `jobs:read`, `jobs:moderate`, `jobs:delete` | Moderate Private Jobs & Employer verification |
| `freelance:read`, `freelance:moderate`, `freelance:delete` | Moderate Freelance Projects & Proposals |
| `blog:read`, `blog:write`, `blog:publish`, `blog:delete` | Author and publish Career Blog articles |
| `alerts:read`, `alerts:write`, `alerts:pin` | Manage Job Alert ticker & pinned alerts |
| `locations:read`, `locations:write` | Add/edit location nodes within allowed countries |
| `users:read`, `users:suspend` | View standard users & suspend violating accounts (never `OWNER` or other `ADMIN`s) |
| `analytics:read` | View portal-wise and country-wise analytics |

### Scope Enforcement (`delegatedScope`)
An `ADMIN` can be restricted to specific portals and countries:
```json
{
  "roleCode": "ADMIN",
  "delegatedPermissions": ["gov:read", "gov:write", "gov:verify", "alerts:write"],
  "delegatedScope": {
    "portals": ["GOV"],
    "countries": ["IN", "AE"]
  }
}
```
If this Admin attempts to edit a `US` government post or a `PRIVATE` job, the RBAC middleware rejects the request with `403 Forbidden`.

## 3. Enforcement Flow in Express Middleware

```
Request → authenticate (verify JWT + load user status)
        → requireRole(['OWNER', 'ADMIN'])
        → authorizePermission('gov:verify', { checkCountryScope: true })
            ├─ If user.roleCode === 'OWNER' → ALLOW immediately
            └─ If user.roleCode === 'ADMIN'
                 ├─ Check permission key in user.delegatedPermissions
                 ├─ Check target portal in user.delegatedScope.portals
                 └─ Check target countryCode in user.delegatedScope.countries
```

## 4. Privilege Escalation Safeguards

- `POST /api/v1/auth/register` **hard-rejects** any `roleCode` other than `CANDIDATE`, `EMPLOYER`, `FREELANCER`, or `CLIENT`.
- The initial `OWNER` account is provisioned strictly via a one-time CLI/seed script during initial setup, never via public HTTP registration.
- `ADMIN`s cannot grant permissions they hold to other users; only `OWNER` can assign permissions.
- All permission grants/revocations write immutable `Before`/`After` snapshots to `audit_logs`.
