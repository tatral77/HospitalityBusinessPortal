# Lone Star Hospitality — Multi-Store Denny's Operations Platform (SRS v1.1)

A full-stack multi-store hospitality operations, inventory, payroll, accounting, and compliance platform built from [`docs/Dennys_Operations_Platform_SRS_v1.1.md`](./docs/Dennys_Operations_Platform_SRS_v1.1.md) across **5 legal entities** and **5 Denny's stores** in Texas, Oklahoma, and Louisiana.

---

## Tech Stack

- **Frontend (`frontend/`)**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Backend (`backend/`)**: NestJS 10, TypeScript, Passport JWT Auth, RBAC, MFA & Immutable Audit Trail
- **Database (`backend/prisma/`)**: PostgreSQL (`schema=dennys_ops`) with Prisma ORM (`DB_PASS` loaded at runtime via environment variables)

---

## Portfolio Master Data (Seeded)

| Store # | Denny's Rest # | City / State | Legal Entity | ADP Co Code |
| :--- | :--- | :--- | :--- | :--- |
| **#7916** | `247916` | Brenham, TX | `HRSA LLC` | `0N3` |
| **#8615** | `248615` | Brookshire, TX | `CAH Investments Inc` | `0N4` |
| **#7631** | `247631` | College Station, TX | `Buckwise LLC` | `JW1` |
| **#8594** | `248594` | Tulsa, OK | `Buckwise Tulsa LLC` | `R4Z` |
| **#9318** | `249318` | Lake Charles, LA | `HNMM Investments LLC` | `RLU` |

---

## Implemented Modules (Phases 1 – 5)

1. **Phase 1 — Foundation, Public Website & Weekly Recap (`FR-1.01` – `FR-1.27`)**:
   - Public company website (`LoneStarHospitality.com`) with store directory, careers/hiring links, Log In (with MFA & Demo Role Switcher), and Sign Up request queue.
   - 52-Week Denny's Calendar (`Thursday 07:00 AM -> Thursday 07:00 AM`).
   - Weekly Restaurant Recap Workbook, 12 Paid-Out Natures, 3 Paid-In Natures, Daily Cash Deposit Log, 3-Tier Approval Thresholds (`<= $100` GM, `$100.01–$1,000` Director of Operations, `> $1,000` Owner) with self-approval prevention (`FR-1.24`), Staff Memos (`FR-1.25`), and 52-Week / Monthly Views.
2. **Phase 2 — Purchasing, McLane Order Guide & Monthly Food Cost (`FR-2.01` – `FR-2.18`)**:
   - McLane Order Guide & Brothers Produce Price Sheet (with case + partial dozen pricing).
   - Vendor Invoices & Credit Memos (`FR-2.05` – `FR-2.08`), Sheet-to-Shelf Monthly Inventory Count (`Freezer`, `Cooler`, `Dry Storage`, `Kitchen`, `Server Aisle`, `Produce`), Exact Food Cost % engine (`FR-2.12`), Suggested Order Builder, Waste/Spoilage Log, and Inter-Store Transfers.
3. **Phase 3 — Labor, Payroll, Tip-Credit Audit, ADP EPI & HR (`FR-3.01` – `FR-3.21`)**:
   - Employee master with Xformity Corporate ID <-> ADP File # mapping (`FR-3.01`, `FR-3.05`).
   - Multi-job payroll import, FLSA `$7.25/hr` minimum-wage tip-credit shortfall audit (`FR-3.06`, `FR-3.07`), versioned ADP EPI CSV generator per company code (`0N3`, `0N4`, `JW1`, `R4Z`, `RLU`), Cash Advance deduction ledger (`FR-3.10`), TX/OK/LA state-specific onboarding checklists (`FR-3.12`), restricted I-9 vault (`FR-3.14`), and 12-hour FOH/BOH shift scheduler (`FR-3.15`).
4. **Phase 4 — Sales Reconciliation, 3PD, DFO Invoices & Multi-Entity P&L (`FR-4.01` – `FR-4.20`)**:
   - Xformity/Xenial Daily Store Report (DSR) import, tender breakdown, destination mix (`Dine In`, `Carry Out`, `Online`, `Delivery`, `Burger Den`, `VR Melts`, `Banda Burrito`), discount/walkout alerts, and Cash Reconciliation.
   - DoorDash, Uber Eats, and Grubhub payout reconciliation (`Subtotal - Fees - Error Charges + Adjustments = Net Total`), >2% DSR tender gap alert, and Delivery Dispute Queue.
   - Weekly DFO Franchisor Invoice audit (`4.5%` Royalty, `3.0%` Advertising, `1.0%` BBF, POS/OLO/Fiserv & Pilot/Flying J % rent).
   - 14-Section Standard Chart of Accounts, Bank/Amex payee auto-categorization, Entity & Consolidated P&L, Lender Package export (`Ascentium`, `Simmons`, `PNC`), and Entity Ownership & Share Transfer Register (`FR-4.20`).
5. **Phase 5 — Brand Scorecard, Reviews, Audits, Facilities & M&A Growth (`FR-5.01` – `FR-5.20`)**:
   - Monthly Franchise Dashboard KPI Scorecard (`Quintile`, `AUV`, `BBI`, `RRA`, `Ignite %`) and Daypart Speed of Service (`Table Turn <= 40m`, `Ticket <= 11m`, `Cook <= 10m`).
   - Multi-Store Google Review Log & Theme Matrix, Steritech/RRA Audits, and Director of Operations GM Action Plan Tracker.
   - Equipment Register (30-month warranty tracking), Work Orders, McGriff Insurance Register (Equipment Breakdown & CAH TX Workers' Comp), Approved Vendor Directory (`NuCO2 case #8105719` cross-store pricing), Store Lease Register (`Pilot/Flying J` & `Detering Woodridge`), and Document Vault.
   - Local Store Marketing (`College Station #7631 4-Week Relaunch` & `Brenham #7916 Google Ads`), Denny's 360 Menu Pricing, and M&A Acquisition Pipeline (`Orange, TX` & `South Main / Houston, TX`).

---

## Platform Features (added Nov 2026)

- **Approvals queue** — paid outs, expense requests and uploaded invoices waiting on the signed-in user, including out-of-office delegations.
- **Configurable approval limits** — GM / Director / Owner limits for paid outs and expenses (defaults $100 / $1,000 / no limit).
- **Roles & permissions** — 34 permission keys across 7 system roles plus custom roles, edited in *Stores, Users & Audit → Roles & Permissions*. See [docs/RBAC.md](docs/RBAC.md).
- **Accounts payable** — upload McLane/produce invoices as PDF or CSV; lines are parsed and matched to the order guide, then reviewed → posted (counts in the recap) → paid, or voided. Price-variance flags and AP aging.
- **Attachments** — receipts on paid outs and expenses; invoice files kept with the invoice. Stored outside the web root (`backend/storage`).
- **Reports & exports** — weekly recap, 52-week summary, paid-out register, food cost, AP aging and scheduled labor, each exportable to Excel or CSV.
- **Notifications** — in-app bell plus email (when SMTP is configured) for approvals, decisions, submitted weeks, uploads and published schedules.
- **Employees & scheduling** — hire, status changes with history, job/pay-rate history, weekly salaries; weekly schedule grid with publish/unpublish lock, copy-last-week and CSV import.
- **Inventory controls** — sub-locations, whole-area batch counting, opening/net-sales overrides with reasons, close/reopen month.
- **Voids** — paid outs and paid ins are voided (kept for audit, removed from totals) instead of deleted once approved.
- **Master data** — vendors and account numbers, GL accounts, expense categories, paid-out/paid-in natures, job titles, store settings and hours.
- **Operations** — `GET /api/health`, versioned Prisma migrations, backup/restore scripts, unit + end-to-end tests. See [docs/RUNBOOK.md](docs/RUNBOOK.md).

---

## Quick Start

Requires Node 20+ and PostgreSQL. The API reads `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`, `DB_SCHEMA` from the environment (or `backend/.env`).

```bash
npm run install:all     # install backend + frontend
npm run db:setup        # generate client, apply migrations, seed demo data
npm run dev             # API on :4000 and web on :3000 together
```

Run the pieces separately if you prefer:

```bash
npm run start:dev --prefix backend   # API  http://localhost:4000/api
npm run dev --prefix frontend        # Web  http://localhost:3000
```

### Tests
```bash
npm test               # unit tests (no database)
npm run test:e2e       # end-to-end API tests against an isolated dennys_ops_test schema
```

### Verify All 5 Phases via Automated Acceptance Script
```powershell
cd backend
powershell -ExecutionPolicy Bypass -File .erify-all-phases.ps1
```

### Documentation
- [docs/RUNBOOK.md](docs/RUNBOOK.md) — setup, migrations, backups, environment variables, troubleshooting
- [docs/DEPLOY_RAILWAY.md](docs/DEPLOY_RAILWAY.md) — putting the portal online with Railway
- [docs/API.md](docs/API.md) — endpoint reference for the platform features
- [docs/RBAC.md](docs/RBAC.md) — roles, permissions and how access is decided
- [docs/DECISIONS.md](docs/DECISIONS.md) — design decisions and defaults
- [docs/guides/](docs/guides/) — role guides for Owner/Director, Accountant, GM/MUM and Shift Manager
