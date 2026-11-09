# Gap Report: HospitalityBusinessPortal vs. HospitalityWebSite

**Date:** 2026-11-09
**This site (target):** `C:\Masood\SRSHospitalitySite\HospitalityBusinessPortal` (NestJS 10 + Prisma 5 backend in `backend/`, Next.js 15 frontend in `frontend/`)
**Compared against (reference):** `C:\Masood\website2\HospitalityWebSite` (NestJS 12 + Prisma 7 server in `server/`, Next.js 16 frontend in `src/`)

**Method:** I read the code directly and compared the two sites by area: API controllers and routes, Prisma models, frontend routes and screens, security code, tests, scripts and docs. "Missing" means this site has no matching code. "Partial" means a similar idea exists here but with much less behavior.

---

## 1. Summary

The two sites are built differently:

- **The reference site** focuses on the core weekly-recap, paid-out, invoice, inventory and scheduling workflows. It adds strong security, configurable roles and permissions, file handling, reports with Excel/CSV export, tests, and documentation.
- **This site** covers far more business modules: financials/DSR, delivery, P&L, payroll export, performance, facilities, growth and memos. Its foundations are much thinner, though: login, permissions, files, notifications, tests and admin screens.

So most of what this site is missing is **platform and foundation work**, not business modules.

| Priority | Missing / partial component | Area |
|---|---|---|
| 🔴 Critical | Real MFA (current check accepts any code) | Security |
| 🔴 Critical | Password reset, user invites, session revocation, login lockout | Security / Auth |
| 🔴 Critical | Security hardening (helmet, CSRF/origin check, argon2, encrypted secrets) | Security |
| 🟠 High | Configurable roles and permissions (RBAC) with scopes | Access control |
| 🟠 High | File uploads, attachment storage, and invoice PDF parsing | Documents / AP |
| 🟠 High | Invoice lifecycle (review → post → pay → void), AP aging, price variance | Accounts payable |
| 🟠 High | Reports module with XLSX/CSV export | Reporting |
| 🟠 High | Automated tests (reference has 13 end-to-end + 6 unit test files) | Quality |
| 🟡 Medium | In-app notifications plus email delivery | Communication |
| 🟡 Medium | Vendor, vendor-account, GL and expense-category management | Master data |
| 🟡 Medium | Configurable approval rules and an approvals queue | Workflow |
| 🟡 Medium | Employee management (create/edit, status history, job rates, salaries) | HR |
| 🟡 Medium | Schedule publish/unpublish/import and job titles | Scheduling |
| 🟡 Medium | Admin UI pages (users, roles, assignments, stores, master data, audit log) | Frontend |
| 🟡 Medium | Routed, linkable portal pages (this site uses one 3,000-line page) | Frontend |
| 🟢 Low | Health endpoint, DB backup/restore scripts, migrations, data import scripts | Operations |
| 🟢 Low | Role guides, runbook, API reference, decision log | Documentation |

---

## 2. Security & authentication (🔴 Critical)

| Component | Reference site | This site |
|---|---|---|
| **MFA** | Real TOTP (`otplib`), QR enrollment (`qrcode`), `/auth/mfa/verify`, `/auth/token/mfa`, MFA secret encrypted at rest (`crypto/encryption.service.ts`) | ⚠️ **Not real.** [auth.service.ts:61](../backend/src/auth/auth.service.ts) only rejects a code that is present and not 6 characters. Any 6-digit code works, and leaving the code out also passes. |
| **Password reset** | `/auth/password/forgot`, `/auth/password/reset`, `PasswordResetToken` model, email delivery | ❌ Missing |
| **User invites** | `/auth/invite/accept`, `Invite` model, multi-store invite scope | ❌ Missing (only a signup-request approval flow exists) |
| **Sessions** | Server-side `Session` model (hashed token), httpOnly cookie, `/auth/logout`, revocable | ❌ Partial: stateless 12-hour JWT, no logout or revocation |
| **Brute-force protection** | `LoginAttempt` model, `rate-limit.service.ts`, account lockout (`lockedUntil`) | ❌ Missing |
| **Password hashing** | argon2 | Partial: bcrypt (acceptable, but weaker than argon2) |
| **HTTP hardening** | `helmet`, `csrf-origin.middleware.ts`, `cookie-parser` | ❌ Missing. CORS is set to `origin: true` with credentials, which accepts **any** origin. |
| **Field encryption** | `crypto/encryption.service.ts` for secrets | ❌ Missing |

**Recommendation:** fix MFA first. Then add sessions with logout, lockout, password reset, helmet, and a restricted CORS allow-list.

---

## 3. Access control / RBAC (🟠 High)

| Component | Reference site | This site |
|---|---|---|
| Role model | Database-driven `Role`, `Permission`, `RolePermission`; roles can be created, edited and deleted | Fixed `Role` enum in the Prisma schema |
| Permission checks | `@RequirePermission(...)` decorator + `permissions.guard.ts`, fine-grained keys (e.g. `paidout.approve.gm`, `report.view.entity`) | Checks by role name written inside services |
| Scoping | `RoleAssignment` with entity/store scope, `scope-filter.service.ts`, coverage view (`/coverage`) | `UserStoreRole` (store-level only) |
| Role editor | `/roles/detailed`, `PUT /roles/:id/permissions`, live menu preview | ❌ Missing |
| Menu by permission | `/me/nav`, `/me/access`, `/me/dashboard` | ❌ Missing (tabs are decided in the frontend) |
| Per-module user access | `user-access` controller (module grants, admin grants, location summary) | ❌ Missing |
| User admin | `/users` CRUD, `/users/:id/access`, `/users/:id/disable` | Partial: list users, store assignments, delegate |

---

## 4. Documents, invoices & accounts payable (🟠 High)

| Component | Reference site | This site |
|---|---|---|
| File upload | Multipart upload, `storage/` module (local disk, behind a storage interface for swapping later) | ❌ None: no upload handling anywhere in `backend/src` |
| Paid-out receipts | `POST /paid-outs/:id/attachments`, `GET /attachments/:id`, `Attachment` model | ❌ Missing |
| Invoice PDF parsing | `mclane-parser.service.ts`, `produce-parser.service.ts`, `pdf-text.util.ts` (with unit tests) | ❌ Missing: invoices are typed in as JSON |
| Invoice lifecycle | upload → mark reviewed → post → pay → void | ❌ Partial: create and list only |
| AP aging | `/invoices/ap-aging`, `/reports/ap-aging` | ❌ Missing |
| Price variance | `/invoices/:id/price-variance` | ❌ Missing |
| GL summary per invoice | `InvoiceGlSummary` model | ❌ Missing |

---

## 5. Reporting & exports (🟠 High)

| Component | Reference site | This site |
|---|---|---|
| Reports module | `/reports/weekly-recap`, `annual-summary`, `paid-outs`, `food-cost`, `ap-aging` | Partial: recap summary/monthly and P&L exist, but there's no dedicated reports module |
| XLSX / CSV export | `exceljs`, `reports/export.util.ts` (`format=xlsx|csv`) | ❌ Missing. The `xlsx` package is installed but **not used** anywhere in `backend/src`. |
| Reports UI | `/portal/reports` | ❌ Missing |

---

## 6. Workflow, notifications & master data (🟡 Medium)

| Component | Reference site | This site |
|---|---|---|
| Approval rules | `ApprovalRule` model + `/approval-rules` (configurable thresholds) | Thresholds are hard-coded in services |
| Approvals queue | `/approvals/queue` + `/portal/approvals` page | Partial: decisions happen inside the Expenses/Recap tabs |
| Paid-out actions | approve, reject, **void**, edit | Partial: decide and delete (no void or audit-safe correction) |
| Paid-in actions | edit, **void** | Partial: create and delete |
| Week lifecycle | submit → close → **reopen** with period locks (9 e2e tests) | Partial: status update with locking |
| Notifications | `Notification` model, `/notifications`, unread count, mark read / read-all, `/portal/notifications` | ❌ Missing (Memos are a separate broadcast feature) |
| Email | `mail.service.ts` (`nodemailer`) for invites and password resets | ❌ Missing |
| Vendors | `Vendor`, `VendorAccount` CRUD | ❌ Partial: `ApprovedVendor` model only, no API |
| GL accounts / categories | `/gl-accounts`, `/categories` CRUD, seeded chart of accounts | ❌ Partial: `GlAccount` model only, no management API |
| Fiscal calendar | `/fiscal-weeks`, `/fiscal-weeks/current` | ✅ Covered by `/master/weeks` (but the frontend hard-codes `year=2026`) |
| Store admin | create/edit stores and entities, **store hours** | Partial: create/list, no edit, no store hours |

---

## 7. Employees & scheduling (🟡 Medium)

| Component | Reference site | This site |
|---|---|---|
| Employee CRUD | create/edit per store, `Employee` with email and phone | ❌ Partial: list + payroll mapping only |
| Employee status history | `/employees/:id/status`, `EmployeeStatusHistory` | ❌ Missing |
| Job titles | `/job-titles` CRUD | ❌ Missing (free-form `EmployeeJob`) |
| Pay rates | `EmployeeJobRate` + **rate history**, weekly salaries | ❌ Missing |
| Schedule | create shifts, edit/delete individual shifts, **publish/unpublish**, **import**, labor from job rates | Partial: get + post a schedule only |

---

## 8. Inventory (🟡 Medium, mostly covered)

This site's inventory is **broader** than the reference: waste, transfers, suggested orders and produce pricing. The reference still has:

- **Sub-locations** for count lines (walk-in, freezer, dry storage)
- **Opening-inventory override** and **net-sales override** for food cost
- **Batch line save** (`PUT lines/batch`) and month submit/close/reopen
- **Spreadsheet import scripts**: `import-order-guide.ts`, `import-inventory-sheet.ts`

---

## 9. Frontend (🟡 Medium)

| Component | Reference site | This site |
|---|---|---|
| Structure | Next.js App Router with separate, linkable routes (`/portal/stores/[unit]/week/[weekNo]`, `/invoices/[id]`, …) | One client-side page ([portal/page.tsx](../frontend/src/app/portal/page.tsx), about 3,000 lines) that switches between tabs by state |
| Auth pages | `/portal/login`, `/forgot-password`, `/reset-password`, `/invite/accept` | Login only (on the home page and portal) |
| Admin pages | users, users/[id], roles, roles/new, roles/[id], assignments, stores, master-data, locations-access, user-access, audit-log | Partial: one combined ADMIN tab |
| Shared layout | `PortalHeader`, `PortalSidebar`, store/week/month switchers, `StatusBadge` | ❌ Missing as reusable components |
| Server-side auth | `lib/session-cookie.ts`, `lib/auth.ts`, server actions (`actions.ts`) | Token kept on the client |
| Public site | Hero, About, Our Restaurants, **Community**, Careers, Contact, Footer, Modals | Has About, Stores, Careers, Contact; ❌ **no Community section** |

---

## 10. Quality, operations & documentation (🟢 Low effort, high value)

| Component | Reference site | This site |
|---|---|---|
| End-to-end tests | 13 files (auth-security, RBAC, period locks, inventory, scheduling, reports, invoice upload, …) with Vitest + Supertest | ❌ 0 tests |
| Unit tests | 6 `*.spec.ts` (parsers, CSRF middleware, …) | ❌ 0 |
| Lint | `oxlint` (server) + ESLint (web) | ❌ None configured |
| Migrations | 17 versioned Prisma migrations | ❌ `prisma db push` only (no migration history) |
| Health check | `GET /health` | ❌ Missing |
| Backup/restore | `scripts/backup-db.sh`, `restore-db.sh` | ❌ Missing |
| Seeding | split seeds: base, bootstrap-admin, demo, demo-users, GL accounts, permission matrix | Single `seed.ts` |
| One-command dev | root `npm run dev` starts web + API (`concurrently`) | Two separate `npm` commands |
| Docs | `API.md`, `RBAC.md`, `RUNBOOK.md`, `DECISIONS.md`, schedule/inventory analyses, role guides (accountant, director, GM/MUM, shift manager) | SRS v1.1 + README |

**Bug found during comparison:** `npm run start:prod` here runs `node dist/main`, but the build writes to `dist/src/main.js`. This happens because `tsconfig.json` also compiles `prisma/seed.ts`.

---

## 11. Where this site is ahead (not gaps, for context)

The reference site has **nothing comparable** for these modules from this site:

- **Financials:** daily sales reports (DSR) with payments, destinations and discounts; delivery payouts/orders with disputes; DFO invoices; P&L; bank transactions
- **Payroll:** pay periods, Xformity import, EPI export and batch export, advances, onboarding tasks, applicants
- **Performance:** KPI scorecard, speed of service, guest reviews and responses, store audits and findings, action plans
- **Facilities & risk:** equipment, work orders, insurance policies/claims, permits/licenses, leases, document vault
- **Growth:** marketing campaigns, menu pricing, acquisition targets and checklists
- **Memos** with acknowledgement tracking; **legacy paid-out import**

---

## 12. Suggested order of work

1. **Security fixes:** real TOTP MFA, restricted CORS, helmet, login rate-limit and lockout.
2. **Auth lifecycle:** server sessions + logout, password reset, invites, email service.
3. **Tests and migrations:** add Vitest/Supertest e2e for auth, recap locks and approvals; switch to `prisma migrate`.
4. **File storage + attachments:** receipts on paid-outs, then invoice PDF upload and parsing.
5. **RBAC:** permission-key guard, then database-driven roles and the role editor UI.
6. **Reports + XLSX/CSV export** (use the already-installed `xlsx` package, or `exceljs`).
7. **Master data & HR:** vendors, GL/categories, approval rules, employee CRUD, job titles and rates, schedule publish.
8. **Frontend restructure:** split the single portal page into routes, then add admin, notification, approval and report pages.
9. **Ops & docs:** health endpoint, backup scripts, runbook, role guides, Community section.
