# Denny's Multi-Store Operations Platform — Software Requirements Specification (Phase-Wise)

Nov 9, 2026 · @HRSA LLC

## 1. Executive summary

The business runs 5 Denny's stores under 5 legal entities on spreadsheets, PDFs and about 15 vendor portals. A single web and mobile platform, built in 5 phases, should replace the manual Excel workbooks and tie every store's sales, labor, food cost, paid outs and compliance into one weekly and monthly view.

This specification is based on a review of the Denny's-related files on the Desktop as of November 9, 2026. About 5,800 files were scanned. Personal, family, immigration, home and non-Denny's ventures (Keke's, Laynes, Mishi's Kitchen, Hookah lounge) were excluded.

**What the platform must do, in order of value:**

1. Replace the **Weekly Restaurant Report** workbook with a store-level weekly recap (sales, labor, food cost, paid outs, paid ins, cash deposits) keyed to the Denny's week (Thursday 7:00 AM to Thursday 7:00 AM).
2. Replace the **Food Inventory Sheet** and **Order Guide** workbooks with a monthly count and food cost module fed by McLane and produce invoices.
3. Automate the **payroll pipeline**: Xformity payroll detail in, tip-credit audit, cash advances, ADP EPI import file out.
4. Reconcile **sales and fees**: daily store reports (DSR), DoorDash/Uber Eats/Grubhub payouts per brand, weekly DFO invoices, bank and Amex activity, into an entity P&L.
5. Track **brand performance and compliance**: franchise dashboard KPIs, Google reviews, Steritech/RRA findings, equipment, permits and documents.

| Item | Value |
| --- | --- |
| Document type | Software Requirements Specification (SRS), phase-wise |
| Prepared for | Director of Operations, Denny's franchise group |
| Prepared by | System analysis of Desktop files |
| Stores in scope | #7916, #8615, #7631, #8594, #9318 (+ pipeline stores) |
| Planned stack | NestJS API, Next.js web, React Native (Expo) mobile, PostgreSQL |
| Version | 1.1 draft (owner review added, section 14) |

## 2. Business context

Each store is its own legal entity with its own ADP company code, bank accounts and P&L, so the platform must be multi-entity from day one. Three virtual brands (Burger Den, MeltDown / VR Melts, Banda Burrito) run out of the Denny's kitchens and sell through separate delivery-platform logins.

### 2.1 Stores and entities

| Store # | City, State | Legal entity | ADP co. code | State payroll rules | Notes from files |
| --- | --- | --- | --- | --- | --- |
| 7916 | Brenham, TX | HRSA LLC | 0N3 | Texas | Owned real estate; kitchen remodel; 2024 equipment/spoilage claim |
| 8615 | Brookshire, TX | CAH Investments Inc | 0N4 | Texas | Inside Pilot/Flying J; percentage rent billed on DFO invoice |
| 7631 | College Station, TX | Buckwise LLC | JW1 | Texas | Acquired from prior franchisee; remodel due 12/31/2028 |
| 8594 | Tulsa, OK | Buckwise Tulsa LLC | R4Z | Oklahoma (OK-W-4) | Pilot/Flying J travel center; payroll started Oct 2026 |
| 9318 | Lake Charles, LA | HNMM Investments LLC | RLU | Louisiana | Acquired Mar 2026; best Google rating in portfolio |
| Pipeline | Orange, TX and South Main, Houston | To be formed | To be assigned | Texas | LOI and P&L review in progress |

### 2.2 External systems the business already uses

| Area | System | How data comes out today |
| --- | --- | --- |
| Point of sale | Xenial POS (via Cirrus Systems) | Daily Store Report (DSR) export to Excel |
| Labor and reporting | Xformity, through dennys.onelogin.com | Payroll Detail – Date Range, Day Part Sales, DSR exports to Excel |
| Payroll and HR | ADP Workforce Now | EPI CSV import; Payroll Register and Statistical Summary XLS; onboarding status CSV |
| Franchisor billing | DFO weekly invoice (Report Repository) | PDF: royalty, advertising, BBF, help desk, card fees, OLO, POS maintenance, rent |
| Food distribution | McLane Foodservice (DC 608 Lewisville) | Weekly PDF invoice; Order Guide worksheet (about 440 items) |
| Produce | Brothers Produce and local vendors | PDF invoices; produce price sheet |
| Delivery | DoorDash, Uber Eats, Grubhub (one login per brand) | Payout, detailed transaction, error-charge CSVs; PDF statements |
| Catering and phone orders | ezCater, ConverseNow call center, OLO | Store info sheets; DFO line items |
| Brand compliance | Steritech Brand Protection, RRA audit, Ignite training, Franchise Dashboard | PDF reports |
| Menu pricing | Denny's 360 shell pricing | Excel exports per store |
| Guest feedback | Google reviews | 60-day review reports (PDF) |
| Banking and cards | Brenham National Bank, Simmons, PNC, Stellar, American Express | XLS/CSV/QBO exports |
| Bookkeeping | Outside accountant | QBO files, 1120-S workbooks |
| Vendors and services | NuCO2, Ecolab, Coca-Cola, Solink cameras, Comcast, AT&T, hood and fire vendors | PDF invoices and contracts |

### 2.3 Business rules confirmed in the files

- **Denny's week:** Thursday 7:00 AM to the next Thursday 7:00 AM; Week 1 of 2026 ends 01/07/2026, and each week is +7 days.
- **Payroll:** bi-weekly, periods start on Thursday; pay date is the Thursday after period end.
- **Tip credit:** servers are paid $2.13/hour; tips must lift pay to at least $7.25/hour (Texas). Overtime is 1.5 × the full minimum wage.
- **Expense approval limits:** GM up to $100, Director of Operations up to $1,000, Owner above $1,000.
- **Coverage:** a GM may run two stores, or act as MUM (multi-unit manager) to support another store's GM.
- **Weekly food cost:** McLane Food + Produce + Cash Paid Out (Food) − McLane Paid In. McLane Non-Food is tracked but excluded.
- **Monthly food cost:** (Opening Inventory + Net Food Purchases − Closing Inventory) ÷ Monthly Sales.

## 3. Source file analysis

The Desktop holds about 360 Denny's spreadsheets and CSVs and several hundred PDFs. Together they already define most of the data model. Each file group below maps to a module in this specification.

| File group (Desktop location) | Volume | What it contains | Becomes module |
| --- | --- | --- | --- |
| Weekly Recap Sheet / Weekly\_Restaurant\_Report.xlsx | 1 workbook, 69 tabs | 52 week tabs: net sale, labor (system + cash), McLane total/food/non-food, produce, paid outs (15 rows, 13 natures), paid ins (5 rows), cash deposit over/short; Summary and 12 monthly tabs | M1 Weekly Recap |
| Inventory Sheets, Mclane Orders, Buckwise Tulsa LLC (Food\_Inventory\_Sheet, OrderGuideWorksheet, Produce\_Sheet) | 6 workbooks | Monthly count by Freezer / Cooler / Dry / Produce, counted in Box + Packet across 4 locations; order guide with item #, UOM, pack qty, case price; change flags (new item, price change, dropped item) | M2 Inventory and Food Cost |
| Mclane Orders/7916, Desktop Files/7631 Mclane order, Masterfile.xlsx | 11 invoices + order history | Line items with GL category (e.g. 5012 Cakes and Desserts), suggested vs confirmed qty by week, exception codes (shortage, damage, mispick) | M2 Purchasing |
| Desktop Files/ADP (HRSA PAYROLL, BuckWise LLC, HNMM LLC, Buckwise Tulsa LLC, CAH PAYROLL) | About 70 pay periods, 250+ files | Consolidated payroll (name, emp #, corp ID, job code, pay rate, reg/OT hours, tips); EPI CSV import (co code, batch, file #, temp rate, hours, tips code T); payroll register; statistical summary (taxes, SUTA rate) | M3 Payroll |
| ADP/HRSA PAYROLL/\*/Paid-outs.xlsx, Advance payments.xlsx, Paidouts/7916 | 10+ workbooks | Free-text paid outs per period (advance, cash labor, lawn care, customer refund); advance ledger repaid across 3–6 pay dates | M1 Paid Outs, M3 Advances |
| HNMM Hiring Package, Buckwise Tulsa LLC, Buckwise New employee paperwork, ADP onboarding CSVs | About 25 files | New hire checklist (8 items before first shift), state W-4s, I-9 rules, handbook acknowledgment, uniform deduction, drug test, open-check contract, training guide and completion record | M3 HR and Onboarding |
| Desktop Files/Denny's Misc/Schdules, CAH/Employee Scorecard 2024.xlsx | 4 workbooks | FOH/BOH weekly schedules (12-hour shifts 6am–6pm / 6pm–6am); per-server guests, net sales, GCA, discounts, voids, walkouts, add-on and beverage incidence | M3 Scheduling, M5 Scorecards |
| Desktop Files/Accounting/DSRs (3 entities, Jan–Aug 2026) | 23 workbooks | Archive Daily Store Report: sales by category, discounts, comps, net sales, tax, payment types (incl. each 3PD brand), cash due vs deposited, product mix incidence, destination mix, guest and check counts, discount codes, CPO adjustments, labor hours and dollars | M4 Sales and DSR |
| Third Party Reports, DoorDash Reports, DoorDash Dispute | 99 files | Per store × brand payout summary, detailed transactions, error charges and adjustments; avoidable wait and cancellation reports | M4 Delivery Reconciliation |
| CAH Investment P&L 2026/DFO Invoices, Accounting/DFO Invoices | 26+ weekly PDFs | Royalty 4.5%, advertising 3%, BBF 1% of sales, help desk, ConverseNow, Fiserv card fees, Verifone, OLO, Xenial POS maintenance, Pilot/Flying J percentage rent | M4 Franchisor Fees |
| P&L Ascentium, Detering Financials, HRSA LLC 2025 Financials, CAH Investment P&L 2026, Stellar Deposits, Amex exports | About 40 workbooks | Entity P&L with about 60 expense lines by vendor; balance sheets; bank and card activity | M4 Financials |
| Desktop Files/Franchise Dashboard, Google reviews 60 Days, steritech inspections, Fire Safety audit | About 30 PDFs and reports | Quintile, AUV, comp sales/traffic, BBI, Google rating, complaints/10K, RRA, Ignite %, speed of service by daypart, 3PD sales, review themes, brand protection scores | M5 Performance and Compliance |
| College Station equipment log, FF&E guide, roof repair, equipment claim, walk-in cooler claim, Lake Charles repair estimate | About 15 workbooks | Equipment by unit (maker, cost, date, invoice), oven warranties, vendor phone list, approved FF&E suppliers, repair estimates, spoilage valuation | M5 Facilities and Equipment |
| Denny's Misc/Menu prices 360 | 12 workbooks | Menu item PLU, category, new vs previous vs recommended price per store | M5 Menu Pricing |
| Business Deals and Projects, Madani Stores, Tulsa Denny's | About 500 files | LOIs, asset purchase agreements, TTM P&Ls, equipment lists, closing inventory, new-owner forms for delivery platforms | M5 New Store Onboarding |

### 3.1 Data quality and risk findings

- **Plain-text system credentials.** A loose text file on the Desktop holds the Denny's OneLogin user name and password in clear text. Move these to a password manager and rotate the password now; the platform must never store them this way.
- **Fee rate mismatch.** The HRSA Jan–Apr 2026 P&L labels royalty as 3% and advertising as 4.5%. The DFO invoices bill royalty at 4.5% and advertising at 3%, plus 1% BBF. The platform should take rates from the DFO invoice, not from labels.
- **Duplicate folders.** Organized\_Files (about 2,400 files) is largely a copy of Desktop Files. The same order guide and inventory sheet exist in 3–4 places with different dates.
- **Corporate ID corrections.** Several payroll files are re-saved “with correct Corporate IDs”, which shows the Xformity-to-ADP employee mapping is maintained by hand.
- **Free-text paid outs.** Paid-out workbooks use inconsistent columns (Description, Note, Explaination) and spellings, so totals by nature cannot be trusted without re-keying.
- **Folder date errors.** For example, an HNMM payroll folder is dated 08272027 instead of 08272026.
- **Contact data drift.** The Brenham store phone appears as 936-510-0146 (ezCater), 979-836-4800 (McLane, call center) and earlier 936-540-0146. One store master record is needed.

## 4. Current-state processes and pain points

Every core process today is a person downloading a file from one portal and re-keying it into a workbook. The Director of Operations is the integration layer for all 5 stores.

| Process | Frequency | Who | How it works today | Main pain points |
| --- | --- | --- | --- | --- |
| Weekly recap | Weekly, per store | GM, then Director of Operations | GM types net sale, labor, McLane, produce, paid outs into a week tab; Summary rolls up | One workbook per store; no approval; paid-out receipts not attached; cross-store view built by hand |
| Paid outs and paid ins | Daily | Shift manager | Cash taken from drawer; logged in POS as CPO and again in Excel | Double entry; free-text reasons; no limit check against GM $100 / DO $1,000 / Owner rule |
| Cash deposit | Daily | Manager | Deposit compared to DSR cash due | Over/short found weeks later (Brenham July 2026: −$76.80) |
| Ordering | Weekly | GM | McLane order guide build-to quantities; produce by phone | No link between usage, inventory and suggested order |
| Monthly inventory | Monthly | GM | Count 4 areas in Box/Packet on printed sheets; type into protected workbook; email to office | Price list copied by hand from new order guide; opening inventory carried over manually |
| Payroll | Bi-weekly | Director of Operations | Export Xformity Payroll Detail per store; build Consolidated Payroll; map corp ID to ADP file #; add tips; create EPI CSV; upload to ADP | 5 stores × 26 periods = 130 manual runs a year; ID mapping errors; tip-credit check done separately |
| Cash advances | Per request | GM, Director of Operations | Advance paid out of drawer; recovered over later checks in a side workbook | No link to payroll deductions; balances checked by eye |
| Onboarding | Per hire | GM | Paper packet by state; ADP onboarding tracked by CSV | Incomplete items (policies, uploads) found late |
| Delivery reconciliation | Monthly | Director of Operations, accountant | Log in to 3 platforms × up to 4 brands × 5 stores; download CSVs; compare to DSR | Up to 60 logins and exports per cycle; error charges and cancellations disputed by hand |
| Franchisor fees | Weekly | Accountant | Download DFO invoice PDF from Report Repository | Fees deducted from card receipts are invisible until booked |
| P&L | Monthly / half-year | Accountant, Director of Operations | Bank and Amex statements classified line by line into Excel P&L | Late; inconsistent line names between entities; lender packages rebuilt each time |
| Brand compliance | Per audit | Director of Operations | Read dashboard, Steritech and review PDFs; write action plans | Critical findings (Brenham RRA: 7 critical items, 4+ months open) not tracked to closure |
| Facilities | As needed | GM, Director of Operations | Equipment logs, warranty dates and vendor phone numbers in spreadsheets | Breakdowns cause spoilage and closure claims (one walk-in cooler failure: about $59,000 gross loss, $35,000 estimated recovery) |

## 5. Target solution

One platform (working name: Restaurant Portal on LoneStarHospitality.com) with a web portal for the office and a mobile app for store managers. Data enters once, through a single import layer, and every module reads the same store, week and employee records.

&#91;embedded content: solution architecture · 7 sources, 5 modules, 2 apps\]

File import comes first for every source, because none of the current systems offer franchisees an open API; scheduled pulls are added later where a source allows it.

### 5.1 Roles and permissions

| Role | Stores visible | Can do | Approval limit |
| --- | --- | --- | --- |
| Owner | All | Everything, incl. user admin, unlock locked periods, P&L, bank data | Above $1,000 |
| Director of Operations | All | Review and lock weekly recaps, run payroll, imports, KPIs, audits, tasks | Up to $1,000 |
| Accountant | All (financial screens) | DFO, bank, delivery reconciliation, P&L, exports; read-only operations | None |
| GM | Assigned store(s), incl. 2 stores | Weekly recap, paid outs, deposits, counts, orders, onboarding, schedules, tasks | Up to $100 |
| MUM | Own store + supported store for a set period | Same as GM on the supported store; review that store's submissions | Up to $100 |
| Shift Manager | One store | Paid outs, paid ins, deposits, inventory counting | Must be approved by GM |
| Viewer (lender, auditor) | Selected stores, time-limited | Read-only selected reports | None |

### 5.2 Module map

| Module | Replaces | Phase |
| --- | --- | --- |
| M1 Weekly Recap | Weekly\_Restaurant\_Report.xlsx, Paid-outs.xlsx | 1 |
| M2 Inventory and Food Cost | Food\_Inventory\_Sheet, OrderGuideWorksheet, Produce\_Sheet, Masterfile order review | 2 |
| M3 Payroll and HR | Consolidated Payroll, EPI CSV build, Advance payments.xlsx, paper onboarding, schedule sheets | 3 |
| M4 Sales and Financials | DSR files, 3PD CSV downloads, DFO PDFs, Excel P&Ls | 4 |
| M5 Performance and Compliance | Franchise Dashboard reports, review reports, Steritech PDFs, equipment logs | 5 |

## 6. Phase 1 — Foundation and Weekly Recap

Phase 1 replaces the Weekly Restaurant Report workbook and sets up the master data every later phase depends on. Target: 10 weeks. Exit gate: all 5 stores submit 4 consecutive weekly recaps in the platform and the workbook is retired.

### 6.1 Scope

- Company, entity, store and user master data
- Sign-in with company email, roles and permissions, store assignment (incl. dual-store GM and MUM)
- Denny's calendar (week numbers, periods, months)
- Weekly Recap: sales, labor, food cost inputs, paid outs, paid ins, cash deposits
- Paid-out approval workflow with limits
- Owner and Director of Operations dashboard for all stores
- Mobile app for GMs (entry, receipt photos, approvals)

### 6.2 Functional requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1.01 | Maintain entities (legal name, EIN on file, state, ADP company code, bank accounts) and stores (store #, Denny's restaurant #, address, phone, email, entity, opening date, status). | Must |
| FR-1.02 | Maintain users with role, home store and any number of additional stores; support a GM covering 2 stores and a MUM assignment with start and end dates. | Must |
| FR-1.03 | Sign in with company email (e.g. @LoneStarHospitality.com) using the same account on web and mobile; enforce MFA for Owner, Director of Operations and Accountant. | Must |
| FR-1.04 | Generate the Denny's calendar: a week runs Thursday 7:00 AM to Thursday 7:00 AM; Week 1 of 2026 ends 01/07/2026; each week +7 days; weeks map to calendar months for monthly reports. Calendar is configurable per year. | Must |
| FR-1.05 | Weekly Recap entry per store and week: Net Sale, Weekly Labor $ (in system), McLane Total Order, McLane Food, Produce Order. | Must |
| FR-1.06 | Calculate automatically: Cash Paid Labor (sum of paid outs with nature Cash Paid Labor), Total Labor $, Labor %, McLane Non-Food (Total − Food), Cash Paid Out Food, Less McLane Paid In, Total Food Cost, Food %, Non-Food %, Total Food + Non-Food %, Total Operating Cost and Operating Cost % of Net Sale. | Must |
| FR-1.07 | Paid Outs log: date (must fall inside the week), amount, nature, description, employee (required when nature is Advance Pay), receipt photo. No row limit (the workbook allowed 15). | Must |
| FR-1.08 | Paid-out natures as a managed list, seeded with: Food Paid out, Non-Food, Advance Pay, Cash back to Customer, Bonus, Maintenance, Pay Difference, Cash Paid Labor, Landscaping, Office Supply, Employee Effort Tip, Other. | Must |
| FR-1.09 | Paid Ins log: date, amount, nature (Mclane Paid In, Other Paid In, Other), description, notes. | Must |
| FR-1.10 | Cash Deposit log per day: deposit due, deposit made, over/(short) calculated, comment required when short. | Must |
| FR-1.11 | Approval workflow for paid outs and other expenses: up to $100 approved by GM; $100.01–$1,000 routed to Director of Operations; above $1,000 routed to Owner. Approver, time and comment are recorded. | Must |
| FR-1.12 | Week status: Draft → Submitted (by GM) → Reviewed (by Director of Operations) → Locked. Locked weeks can be reopened only by Director of Operations or Owner, with a reason. | Must |
| FR-1.13 | Summary view per store: all 52 weeks with sales, labor, food cost and paid-out totals by nature; select by Denny's week number; jump to any week. | Must |
| FR-1.14 | Monthly view: every paid out and paid in listed by its own date within the calendar month, with totals. | Must |
| FR-1.15 | Portfolio dashboard for Owner and Director of Operations: all stores side by side for a selected week, with flags when labor % or food cost % exceeds a store target. | Must |
| FR-1.16 | Import history from existing Weekly\_Restaurant\_Report.xlsx files so 2026 weeks already entered are not re-keyed. | Should |
| FR-1.17 | Export any week, month or year to Excel and PDF in the same layout as today's workbook. | Should |
| FR-1.18 | Reminders: notify the GM on Friday morning if the prior week is not submitted, and the Director of Operations on Monday if any store is still open. | Should |
| FR-1.19 | Audit trail on every create, edit, approval and unlock (who, when, old value, new value). | Must |

**Additions from owner review (v1.1)**

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1.20 | Public website at LoneStarHospitality.com: home page (company, stores, careers, contact) with Log In and Sign Up buttons leading to the Restaurant Portal. | Must |
| FR-1.21 | Sign Up creates a pending account; the Owner or Admin (Director of Operations) approves it and assigns role and stores. No portal access until approved. | Must |
| FR-1.22 | Company email accounts for Owner, Accountant, Admin (Director of Operations) and staff; the same identity signs in to the website, portal and mobile app (single sign-on through a standard protocol (OIDC/SAML), kept independent of the email provider so the provider can change without re-creating portal users or data). | Must |
| FR-1.23 | Expense management beyond cash paid outs: any user submits an expense or purchase request (store, vendor, category, amount, invoice or receipt). Approval follows FR-1.11 limits. The Accountant records payment method, date and reference. Status: Submitted → Approved → Paid → Booked. Each role sees only its own duties: GM submits and approves up to $100, Accountant pays and books, Owner approves above $1,000 and sees all. | Must |
| FR-1.24 | No one approves their own request; it goes to the next level up. A requester who is the Owner is logged as owner-approved with a note. Approvers can set an out-of-office delegate. | Must |
| FR-1.25 | Staff memos: the Director of Operations publishes memos to one, several or all stores, signed with name and title; GMs must acknowledge reading them; memos can be exported to PDF for posting. | Should |
| FR-1.26 | Store master holds store phone, store email, hiring/applications email, GM and secondary contact; it is the single source for vendor forms (ezCater, call center, Grubhub, Uber Eats new-owner forms). | Must |
| FR-1.27 | Legacy paid-out import: load 2024–2026 paid-out workbooks, map free-text reasons to paid-out natures, sort by date, and filter by entry type before saving. | Should |

### 6.3 Acceptance criteria

- Totals for a sample week match the existing workbook to the cent for the same inputs.
- A paid out dated outside the selected week is rejected.
- A $250 paid out entered by a GM cannot be marked approved until the Director of Operations approves it.
- A GM assigned to 2 stores sees and submits both; a GM with one store cannot see others.

### 6.4 Deliverables

Web portal (Next.js), GM mobile app (React Native / Expo), API (NestJS), PostgreSQL schema for master data, calendar and weekly recap, import tool for the existing workbook, user guide for GMs.

## 7. Phase 2 — Purchasing, Inventory and Food Cost

Phase 2 replaces the Food Inventory Sheet, Order Guide and Produce Sheet workbooks and feeds actual purchases into the weekly recap. Target: 8 weeks. Exit gate: every store completes one month-end count in the app and the food cost % matches a hand check within 0.1 point.

### 7.1 Scope

- Item master from the McLane Order Guide and produce price list
- Invoice and credit capture (McLane, produce, other food vendors)
- Monthly inventory count on tablet or phone
- Monthly food cost % and non-food usage %
- Suggested order from build-to levels and usage

### 7.2 Functional requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-2.01 | Import the McLane OrderGuideWorksheet.xlsx (item #, description, build-to qty, order qty, unit of measure such as CA-6EA, case price). Parse pack qty from the UOM. | Must |
| FR-2.02 | On each new order guide, flag new items, price changes (keep the old price for hover/history) and items no longer on the guide; keep price history per item. | Must |
| FR-2.03 | Assign each item a home storage area (Freezer, Cooler, Dry Storage, Produce) and category (food / non-food, GL category such as 5012 Cakes and Desserts). | Must |
| FR-2.04 | Produce items carry a case unit and price and a partial unit and price (e.g. EA-6, LB-5, DZ, GAL). Office users update produce prices; store users cannot. | Must |
| FR-2.05 | Record McLane invoices: invoice #, date, PO, total, food portion, non-food portion (Total − Food), line items when imported. Upload the PDF and extract header and lines. | Must |
| FR-2.06 | Record credit memos (McLane and produce) as positive amounts with reason codes matching McLane exceptions: Add On, Damaged, Refusal, Route Return Shortage, Spoilage, Shortage, Mispick. | Must |
| FR-2.07 | Record produce invoices and credits by vendor and invoice #. | Must |
| FR-2.08 | Invoice totals flow into the Weekly Recap (McLane Total, McLane Food, Produce) by invoice date, replacing manual entry from Phase 1. | Must |
| FR-2.09 | Monthly count: one screen per storage area; each item counted in Box (whole or .25/.50/.75) and Packet across Freezer, Cooler, Kitchen and Server Aisle locations; produce in Case and Partial. Numbers only. | Must |
| FR-2.10 | Calculate Total Cases = boxes + packets ÷ pack qty, and Total Value = Total Cases × case price; produce value = cases × case price + partials × partial price. | Must |
| FR-2.11 | Opening inventory = prior month's closing Grand Total, carried automatically and locked. | Must |
| FR-2.12 | Calculate Net Food Purchases = McLane Food − McLane Food Credits + Produce − Produce Credits + Food Paid Outs − Food Paid Ins; Cost of Food Used = Opening + Net Purchases − Closing; Food Cost % = Cost of Food Used ÷ Monthly Sales; Non-Food Usage % likewise. Monthly sales come from the DSR in Phase 4, entered by hand until then. | Must |
| FR-2.13 | Validation before submit: Counted By on every area; warn on any line value above a set threshold or more than 3× last month (catches packets entered as boxes); warn if food cost % moves more than 2 points from last month. | Must |
| FR-2.14 | Allow counting offline on the mobile app and sync when back online. | Should |
| FR-2.15 | Printable count sheets in the same layout (landscape, headings on each page) for stores that count on paper. | Should |
| FR-2.16 | Suggested order per item = build-to level − on hand, adjusted by average weekly usage from the last 4 weeks; GM confirms quantities (as in Masterfile Order Review: suggested vs confirmed). Export in McLane order-guide format. | Should |
| FR-2.17 | Transfers between stores (product sent or received) recorded as paid in / paid out on both sides. | Could |
| FR-2.18 | Waste and spoilage log with photos, used for insurance claims (as in the 2024 Brenham spoilage list). | Should |

### 7.3 Acceptance criteria

- Biscuits CA-144EA: 2 boxes in Freezer + 36 packets in Kitchen = 2.25 cases.
- Lemons: 1 case at $49.55 + 2 dozen at $4.33 = $58.21.
- Opening $20,000 + net purchases $15,000 − closing $19,500 with $55,000 sales = 28.18% food cost.

## 8. Phase 3 — Labor, Payroll and HR

Phase 3 turns the bi-weekly payroll run into a reviewed, one-click export per entity and adds onboarding, advances and scheduling. Target: 10 weeks. Exit gate: two consecutive pay periods for all 5 entities produced from the platform, with ADP accepting every EPI file without manual edits.

### 8.1 Scope

- Employee master with Xformity corporate ID ↔ ADP file # mapping
- Payroll period import, review and tip-credit audit
- ADP EPI import file generation per company code
- Cash advance ledger linked to payroll deductions
- New-hire onboarding by state (TX, OK, LA)
- Weekly schedules and labor targets

### 8.2 Functional requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-3.01 | Employee master: name, store(s), Xformity emp # and corporate ID, ADP file # and associate ID, job codes with pay rate per job (e.g. 5 Server $2.13, 4 Cook $13.50, 51 Hourly GM $15.00, 55 Diamond Shift Coord.), hire date, status, work state. | Must |
| FR-3.02 | Generate pay periods: 14 days starting Thursday; pay date the Thursday after period end; ADP week # shown (e.g. Week 45, P/E 10/28/2026, pay 11/05/2026). | Must |
| FR-3.03 | Import the Xformity Payroll Detail – Date Range export per store (Store, Name, Corporate ID, Job Code, Pay Rate, Regular Hours, Overtime Hours, Charged Tips, Cash Tips, Total Tips). Phase 3b: pull it automatically from the portal on schedule. | Must |
| FR-3.04 | Show a Consolidated Payroll per store and period (one row per employee per job), with totals for hours, OT and tips. | Must |
| FR-3.05 | Flag any employee whose corporate ID has no ADP file # mapping, or whose pay rate differs from the master; block export until resolved. | Must |
| FR-3.06 | Minimum-wage and tip-credit audit per employee per workweek: for tipped jobs, (cash wage × hours + tips) ÷ hours must be at least the state minimum ($7.25 TX, OK and LA, configurable); overtime at 1.5 × minimum less the tip credit. Show the shortfall and add a make-up earning line. | Must |
| FR-3.07 | Handle employees with several job codes in one period (e.g. Host at $11.00 and Server at $2.13) on separate rows with the right rate each. | Must |
| FR-3.08 | Generate the ADP EPI CSV per company code (0N3, 0N4, JW1, R4Z, RLU) and batch: Co Code, Batch ID, File #, Temp Rate, Reg Hours, O/T Hours, Earnings 3 Code T with tip amount, other hours and earnings codes. Save under the period's folder and keep each version. | Must |
| FR-3.09 | Import the ADP Payroll Register and Statistical Summary back after the run to store gross pay, taxes and employer costs per period, used for the P&L in Phase 4. | Should |
| FR-3.10 | Cash advance ledger: an Advance Pay paid out from Phase 1 opens an advance for that employee; recovery scheduled over N pay dates; deductions added to the EPI file; outstanding balance per employee always visible. | Must |
| FR-3.11 | Cash Paid Labor (e.g. day labor at 8 hours) recorded with worker name and hours so it can be reported separately from payroll labor. | Should |
| FR-3.12 | Onboarding checklist by state, created when an offer is accepted: personal info form, federal W-4, state form (OK-W-4 for Tulsa; none for TX; LA L-4 for Lake Charles), I-9 Section 1 by day 1 and Section 2 within 3 business days, handbook acknowledgment, uniform deduction, drug test, open-check contract, direct deposit. Employee cannot be scheduled until required items are done. | Must |
| FR-3.13 | Import ADP onboarding status CSV (Form I-9, Tax Withholding, Emergency Contacts, Company Policies, Payment Options, Review Documents, Upload Documents) and show incomplete items per store. | Should |
| FR-3.14 | Document storage per employee with restricted access; I-9 copies kept apart from the personnel file; retention dates tracked. | Must |
| FR-3.15 | Weekly schedule builder for FOH and BOH by day and shift (e.g. 6am–6pm, 6pm–6am), with scheduled hours and labor $ against a sales forecast and labor % target. | Should |
| FR-3.16 | Training tracking: Ignite completion %, training guide sign-off and completion record per employee, with store completion % shown against the system average (87%). | Should |
| FR-3.17 | Employee performance notes and write-ups with manager and employee signature. | Could |
| FR-3.18 | Server scorecard from POS data: guests, net sales, guest check average, discounts, voids, walkouts, add-on, appetizer, beverage and dessert incidence. | Could |

**Additions from owner review (v1.1)**

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-3.19 | Collect payroll exports from email: messages with subject "Payroll Export" sent to the company payroll mailbox are read on schedule, and attachments are saved by pay period and store, one folder per email. | Should |
| FR-3.20 | Each pay period produces, per store folder (007916, 008615, 007631, 008594, 009318): the store payroll Excel with a minimum-wage audit sheet marking compliant and non-compliant rows, and the store's ADP CSV with mapped columns. One action runs all stores. | Must |
| FR-3.21 | Job applications per store: applications sent to the store hiring email or the website careers page create an applicant record; an accepted offer starts the onboarding checklist in FR-3.12. | Could |

### 8.3 Acceptance criteria

- For a sample HRSA period, the generated EPI file matches the file ADP accepted for that period, row for row.
- A server with 8 hours and $30 tips in a day is shown short of the $40.96 daily tip requirement, and the weekly audit flags any shortfall.
- An employee with an unmapped corporate ID stops the export with a clear message.

## 9. Phase 4 — Sales Reconciliation and Financials

Phase 4 reconciles what the POS says was sold against what each payment channel actually paid, books franchisor fees, and produces a monthly P&L per entity. Target: 12 weeks. Exit gate: the accountant closes one month for all 5 entities from the platform, and the P&L ties to bank deposits within $100 per store.

### 9.1 Scope

- Daily Store Report (DSR) import and sales dashboard
- Delivery-platform reconciliation for each store × brand × platform
- DFO weekly invoice capture and fee classification
- Bank and credit-card transaction import and categorization
- Entity and consolidated P&L, and lender-ready packages

### 9.2 Functional requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-4.01 | Import the Xformity/Xenial Archive Daily Store Report (daily or date range) per store: sales by category, gross sales, discounts, comps, coupons, voided items, net sales, CPO sales adjustments, adjusted net sales, sales tax, credit tips received and paid. | Must |
| FR-4.02 | Store payments by type from the DSR: Cash, Visa, Master Card, Amex, Discover, Debit, Gift Card, WebPayment, and each delivery tender (Door Dash, Doordash VRB / VRBUR / VRM, Uber Eats, Uber Eats VR / VRBUR / VRM, GrubHub). | Must |
| FR-4.03 | Store destination mix (Dine In, Carry Out, Online, Delivery, Burger Den, VR Melts, Banda Burrito) with guest count, check count and averages; product mix incidence (beverage, appetizer, dessert, add-ons). | Must |
| FR-4.04 | Store discount and comp codes (e.g. AARP 15%, Military, Police, MGR Meals, EMP MEAL DIS, Rewards in-store/online, Walk Out) with count and amount; alert when walkouts or manager meals exceed a threshold. | Should |
| FR-4.05 | Adjusted Net Sales from the DSR replaces manual Net Sale entry in the Weekly Recap and the Monthly Sales figure in food cost. | Must |
| FR-4.06 | Cash reconciliation per day: DSR cash due vs Phase 1 cash deposit vs bank deposit; flag over/short and unmatched deposits. | Must |
| FR-4.07 | Import DoorDash Financial Payout Summary, Detailed Transactions and Error Charges and Adjustments CSVs per store and brand (Denny's, Burger Den, MeltDown, Banda). Map Merchant store ID to store #. | Must |
| FR-4.08 | For each payout, show subtotal, tax, commission, commission tax, payment processing fee, marketing fees, customer discounts (merchant-funded vs DoorDash-funded), error charges, adjustments and net total; tie net total to the bank deposit. | Must |
| FR-4.09 | Import Uber Eats and Grubhub statements (CSV where offered, else PDF extraction) into the same structure. | Should |
| FR-4.10 | Delivery dispute queue: list error charges, cancellations with Paid = false, and avoidable wait orders by store and brand, with status (open, disputed, won, lost) and amount recovered. | Should |
| FR-4.11 | Delivery sales by platform × brand × store per week, compared with DSR delivery tenders; flag a gap greater than 2%. | Must |
| FR-4.12 | Capture the weekly DFO invoice per restaurant (e.g. 248615): line items for Royalty (4.5%), Advertising (3%), Additional BBF Investment (1%), Help Desk, ConverseNow call center, Fiserv debit and PIN fees, TransArmor, Verifone, OLO subscription and transaction fees per brand, Xenial POS hardware and software maintenance, Pilot/Flying J percentage rent. | Must |
| FR-4.13 | Check DFO royalty, advertising and BBF amounts against DSR net sales for the same week and flag variances. | Should |
| FR-4.14 | Import bank (XLS/CSV) and Amex activity per account; auto-categorize by payee rules (e.g. McLane → Food COGS, Brothers Produce → Produce COGS, ADP → Payroll, Ecolab → Cleaning, NuCO2 → CO2) with manual override. Owner draws and loan payments go to non-operating. | Must |
| FR-4.15 | Standard chart of accounts shared by all entities, matching today's P&L lines: Revenue, COGS, Denny's Corporate Fees, Payroll and Benefits, Occupancy, Utilities, Insurance, Technology and POS, Advertising, Platform and Processing Fees, Software, Supplies and Maintenance, Other Operating, Non-Operating. | Must |
| FR-4.16 | Monthly and year-to-date P&L per entity with % of net sales; consolidated P&L for all entities; balance sheet items entered or imported. | Must |
| FR-4.17 | Lender package export (P&L, % of sales, TTM, balance sheet, equipment list) in Excel and PDF, as prepared for Ascentium, Simmons and PNC. | Should |
| FR-4.18 | Export to the accountant: QBO/CSV journal per entity and month; 1120-S support workbook. | Should |
| FR-4.19 | Sales tax summary per store and month from DSR tax lines for filing. | Should |

**Additions from owner review (v1.1)**

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-4.20 | Ownership register per entity: owners, percentage held, effective date, transfer history and documents. Used for 1120-S/K-1 support, lender packages and franchisor filings. Visible to Owner and Accountant only. | Should |

### 9.3 Acceptance criteria

- Brenham July 2026 DSR import shows Adjusted Net Sales $132,984.00, guests 9,181 and cash over/short −$76.80.
- For one DoorDash payout, subtotal − fees − error charges + adjustments equals the net total and the matching bank deposit.
- The Brookshire 06/24/2026 DFO invoice royalty equals 4.5% of $28,132.49 ($1,265.96).

## 10. Phase 5 — Performance, Compliance, Facilities and Growth

Phase 5 tracks the brand scorecard, guest feedback and audit findings to closure, keeps equipment and documents in one place, and makes adding a new store a checklist. Target: 10 weeks. Exit gate: every open RRA/Steritech critical item and 1–3 star review theme has an owner and due date in the platform.

### 10.1 Functional requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-5.01 | Monthly KPI scorecard per store from the Franchise Dashboard: quintile, AUV, L12M sales, comp sales %, comp traffic %, off-premise growth %, BBI overall/food/service, Google rating, complaints per 10K guests, RRA score and critical count, Ignite completion %. Entered or imported each month, compared with DMA average and system top 20%. | Must |
| FR-5.02 | Speed of service by daypart (breakfast, lunch, dinner, late night): table turn, ticket time, cook time, Win the Weekend ticket time, against standards (turn ≤ 40 min, ticket ≤ 11 min, cook ≤ 10 min). | Should |
| FR-5.03 | Day-part sales pattern from Xformity Day Part Sales: hourly checks, sales and check average, compared week over week (as in the College Station Monday files), to guide staffing. | Should |
| FR-5.04 | Google review log per store: date, stars, text, service and food sub-scores, theme tags (slow service, cold food, manager conduct, server attitude, food safety/pests, cleanliness, to-go accuracy, value), response status. 60-day and 4-week averages with trend, and a cross-store theme matrix. | Must |
| FR-5.05 | Audit findings register for Steritech Brand Protection, RRA, fire and life safety, and health department: score, date, each finding with priority (first, second, third), repeat flag, corrective action, owner, due date, photo evidence and closure. | Must |
| FR-5.06 | Action plans: any KPI in red, critical finding or review theme can create a task assigned to a GM with due date, visible on the Director of Operations dashboard until closed. | Must |
| FR-5.07 | Equipment register per store: unit, maker, model, serial, cost, purchase date, invoice #, vendor, warranty end (e.g. oven 30 months from install), service history. Seed from the College Station equipment log and 7631/9318 equipment lists. | Must |
| FR-5.08 | Work orders: report a breakdown with photo, vendor dispatched, cost, downtime hours; link to the equipment record and to a paid out or invoice. | Should |
| FR-5.09 | Insurance claim file: incident, equipment, spoilage list (from Phase 2 waste log), lost sales days, documents, insurer, adjuster, deductible, amount claimed and recovered. | Should |
| FR-5.10 | Vendor directory: approved FF&E suppliers, repair vendors, service accounts (NuCO2, Ecolab, Comcast, AT&T, Coca-Cola, Solink, hood cleaning, fire protection) with account #, contact, contract end and price per store, so price differences across stores (e.g. NuCO2 case #8105719) are visible. | Should |
| FR-5.11 | Licenses and permits: health permit, sales tax permit, fire inspection, certificate of occupancy, food manager certificates, with expiry reminders at 60, 30 and 7 days. | Must |
| FR-5.12 | Document vault per entity and store: leases and assignments, asset purchase agreements, insurance policies and loss runs, franchise agreement and FDD, tax filings, with tags, search and role-based access. | Should |
| FR-5.13 | Menu pricing: import Denny's 360 shell-pricing exports (PLU, item, category, new price, previous, recommended, optional per store) and keep price history per store. | Could |
| FR-5.14 | Replaced by FR-5.19. Local store marketing calendar per store: campaign, channel (Google Business Profile, Facebook, Instagram, TikTok, LED sign), dates, budget, results. | Could |
| FR-5.15 | New store onboarding template: entity setup, ADP company code, bank accounts, McLane customer #, delivery-platform new-owner forms, Grubhub/ezCater/call-center store info, POS and Xformity access, equipment walk-through, opening inventory, first payroll. Used for the Orange and South Main acquisitions. | Should |
| FR-5.16 | Replaced by FR-5.20. Acquisition evaluation workspace: seller P&Ls (TTM), sales by destination, equipment list, LOI terms, proforma; compare against portfolio averages. | Could |

**Additions from owner review (v1.1)**

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-5.17 | Lease register per store: landlord (e.g. Pilot/Flying J, Detering Woodridge), tenant entity, term, renewal options, base and percentage rent, assignment status and consent documents, with reminders before key dates. | Must |
| FR-5.18 | Insurance register per entity: carrier, broker (e.g. McGriff), policy #, coverages (property, liability, equipment breakdown, spoilage, business income, workers' comp), limits, deductibles, premium, renewal date; linked to claims in FR-5.09; alert 60 days before renewal. | Must |
| FR-5.19 | Marketing per store (replaces FR-5.14): campaign plans with a phased launch sequence (e.g. 4-week post-remodel relaunch), channels, budget and spend, Google Ads clicks and cost, content drafts, agency contacts, and sales and guest-count change against the weeks before. | Should |
| FR-5.20 | Acquisition pipeline (replaces FR-5.16): one record per target store (e.g. Orange, South Main) with a checklist of seller information requested and received (sales history, lease, remodel obligations, P&Ls), LOI terms, status and documents; converts to a new store via FR-5.15 at closing. | Should |

## 11. Data model

Every transactional record carries a store and a Denny's week (and so an entity, period and month), which is what lets one database serve 5 legal entities. The core tables by phase:

| Table | Key fields | Phase |
| --- | --- | --- |
| entity | id, legal\_name, state, adp\_company\_code, ein\_last4, status | 1 |
| store | id, store\_no, dennys\_restaurant\_no, entity\_id, address, phone, email, opened\_on, status | 1 |
| user | id, email, name, mfa\_enabled, status | 1 |
| user\_store\_role | user\_id, store\_id, role (Owner, DirOps, Accountant, GM, MUM, ShiftMgr, Viewer), start\_on, end\_on | 1 |
| dennys\_week | id, year, week\_no, starts\_at (Thu 07:00), ends\_at, period\_no, month | 1 |
| weekly\_recap | store\_id, week\_id, net\_sale, labor\_system, mclane\_total, mclane\_food, produce, status, submitted\_by, reviewed\_by, locked\_at | 1 |
| paid\_out | id, store\_id, week\_id, date, amount, nature\_id, description, employee\_id, receipt\_file\_id, approval\_status, approved\_by | 1 |
| paid\_in | id, store\_id, week\_id, date, amount, nature\_id, description | 1 |
| cash\_deposit | store\_id, date, deposit\_due, deposit, over\_short, comment, bank\_txn\_id | 1 |
| approval | id, object\_type, object\_id, amount, level\_required, decided\_by, decision, decided\_at, comment | 1 |
| item | id, vendor\_item\_no, description, uom, pack\_qty, home\_area, category, gl\_code, active | 2 |
| item\_price | item\_id, vendor\_id, case\_price, partial\_unit, partial\_price, effective\_on, source\_guide\_date | 2 |
| vendor\_invoice | id, store\_id, vendor\_id, invoice\_no, date, total, food, non\_food, type (invoice/credit), reason\_code, file\_id | 2 |
| vendor\_invoice\_line | invoice\_id, item\_id, qty\_ordered, qty\_shipped, unit\_price, extended, exception\_code | 2 |
| inventory\_count | id, store\_id, month, opening\_value, closing\_value, monthly\_sales, food\_cost\_pct, non\_food\_pct, status | 2 |
| inventory\_count\_line | count\_id, item\_id, location (Freezer, Cooler, Dry, Kitchen, Server Aisle), boxes, packets, cases, value | 2 |
| employee | id, name, xformity\_emp\_no, corporate\_id, adp\_file\_no, adp\_associate\_id, hire\_date, status, work\_state | 3 |
| employee\_job | employee\_id, store\_id, job\_code, job\_desc, pay\_rate, tipped | 3 |
| pay\_period | id, entity\_id, start\_on, end\_on, pay\_date, adp\_week\_no | 3 |
| payroll\_line | pay\_period\_id, employee\_id, job\_code, rate, reg\_hours, ot\_hours, charged\_tips, cash\_tips, tip\_shortfall | 3 |
| epi\_export | pay\_period\_id, company\_code, batch\_id, file\_id, version, created\_by | 3 |
| advance | id, employee\_id, paid\_out\_id, amount, schedule, balance | 3 |
| onboarding\_task | employee\_id, task\_type, state, due\_on, completed\_on, file\_id | 3 |
| schedule\_shift | store\_id, employee\_id, date, start\_at, end\_at, station | 3 |
| dsr\_day | store\_id, date, gross\_sales, discounts, comps, net\_sales, adjusted\_net\_sales, tax, guests, checks, cash\_due | 4 |
| dsr\_payment / dsr\_destination / dsr\_discount | dsr\_day\_id, type, count, amount | 4 |
| delivery\_payout | store\_id, platform, brand, payout\_date, subtotal, commission, processing\_fee, marketing\_fee, error\_charges, adjustments, net\_total, bank\_txn\_id | 4 |
| delivery\_order | payout\_id, order\_id, pos\_order\_id, status, subtotal, fees, net | 4 |
| dfo\_invoice / dfo\_invoice\_line | store\_id, invoice\_no, date, sales\_base, line\_type, rate, amount | 4 |
| bank\_account / bank\_txn | entity\_id, date, amount, payee, gl\_account\_id, matched\_object | 4 |
| gl\_account | id, code, name, section, operating flag | 4 |
| kpi\_snapshot | store\_id, month, metric, value, dma\_avg, top20 | 5 |
| review | store\_id, source, date, stars, text, themes, response\_status | 5 |
| audit / audit\_finding | store\_id, type, date, score, finding, priority, repeat, owner, due\_on, closed\_on | 5 |
| task | id, store\_id, source\_type, source\_id, owner\_id, due\_on, status | 5 |
| equipment / work\_order | store\_id, maker, model, serial, cost, purchased\_on, warranty\_end / issue, vendor, cost, downtime\_hours | 5 |
| document / permit | entity\_id, store\_id, type, file\_id, expires\_on, tags | 5 |
| audit\_log | actor\_id, object\_type, object\_id, action, old\_value, new\_value, at | All |

**Tables added in v1.1:** expense\_request (store\_id, requester\_id, vendor, category, amount, file\_id, status, approved\_by, paid\_on, payment\_ref) · memo and memo\_ack (store\_ids, title, body, signed\_by, published\_at / user\_id, read\_at) · signup\_request (email, requested\_role, status, decided\_by) · applicant (store\_id, name, source, status) · entity\_owner (entity\_id, owner\_name, pct, effective\_on, ended\_on) · lease (store\_id, landlord, tenant\_entity\_id, start\_on, end\_on, renewal\_options, base\_rent, pct\_rent, assignment\_status) · insurance\_policy (entity\_id, carrier, broker, policy\_no, coverage, limit, deductible, premium, renews\_on) · campaign (store\_id, name, channel, starts\_on, ends\_on, budget, spend, results) · acquisition\_target (name, city, seller, status, loi\_terms, checklist).

## 12. Non-functional requirements, security and compliance

The platform will hold payroll, tax-ID and bank data for about 150 employees across 3 states, so security and access control are release blockers, not later improvements.

### 12.1 Security and privacy

| ID | Requirement |
| --- | --- |
| NFR-S1 | Role-based access by store and entity: a GM sees only assigned stores; payroll, bank and P&L data visible only to Owner, Director of Operations and Accountant. |
| NFR-S2 | MFA required for Owner, Director of Operations and Accountant; session timeout 30 minutes on web, device PIN or biometrics on mobile. |
| NFR-S3 | Encrypt data in transit (TLS 1.2+) and at rest; SSNs, dates of birth and bank account numbers stored encrypted at field level and shown masked (last 4). |
| NFR-S4 | Third-party portal credentials (OneLogin, ADP, DoorDash, Uber Eats, Grubhub, banks) never stored in files, code or plain environment variables; use a secrets vault with access logging. Rotate the OneLogin password found in the Desktop text file before go-live. |
| NFR-S5 | Employee documents (I-9 copies, IDs, W-4s) in a restricted bucket; I-9s kept separate from personnel files; retention: I-9 3 years after hire or 1 year after termination, whichever is later. |
| NFR-S6 | Full audit log on financial, payroll and approval actions, kept 7 years. |
| NFR-S7 | Daily encrypted database backups, 35-day retention, tested restore each quarter; recovery point 24 hours, recovery time 8 hours. |

### 12.2 Compliance rules the system must enforce

- Federal and state minimum wage and tip credit, configurable per state and effective date (TX, OK, LA today; new states when stores are added).
- Overtime over 40 hours per workweek; the workweek definition for payroll is set per entity and kept separate from the Denny's sales week.
- New-hire paperwork collected only after a job offer is accepted; I-9 timelines (Section 1 by day 1, Section 2 within 3 business days).
- Louisiana documents for HNMM; Oklahoma OK-W-4 for Buckwise Tulsa.
- Sales tax by store jurisdiction.

### 12.3 Performance, availability and usability

| ID | Requirement |
| --- | --- |
| NFR-P1 | Dashboard and weekly recap pages load in under 2 seconds for 5–20 stores; imports of a 1-month DSR or a 5-month DoorDash CSV finish in under 60 seconds. |
| NFR-P2 | 99.5% monthly availability; maintenance windows Tuesday 2:00–4:00 AM Central. |
| NFR-P3 | Scales to 20 stores and 10 entities without schema change (pipeline acquisitions). |
| NFR-U1 | Store screens usable on a phone by a GM in the restaurant: large inputs, yellow-cell style highlighting of entry fields, plain-language help on every field. |
| NFR-U2 | Spanish language option for store-level screens. |
| NFR-U3 | All times in America/Chicago; store-local time shown for any store outside Central time. |
| NFR-I1 | Every import keeps the original file, records who loaded it and when, and can be rolled back. |
| NFR-I2 | Every report exports to Excel and PDF. |

### 12.4 Technology

NestJS API, Next.js web portal, React Native (Expo) mobile app, PostgreSQL database, object storage for files, a job scheduler for imports and reminders. Database password and API keys come from the secrets vault (e.g. DB\_PASS supplied at runtime, never committed).

## 13. Roadmap, risks and open questions

The five phases run back to back over about 50 weeks; Phase 1 is highlighted because every later phase builds on its master data and calendar. Phases 2 and 3 can overlap if two developers are available.

&#91;embedded content: delivery roadmap · 5 phases, 5 gates\]

Each gate is a go-live decision: the old workbook or manual step for that phase is retired only when its gate is met.

### 13.1 Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Xformity, ADP and delivery platforms offer no open API to franchisees | Imports stay file-based | Design every integration as file import first; add browser automation (as the existing payroll-export skill does) only where it is stable |
| Export layouts change without notice (DSR, DoorDash CSV columns) | Imports fail or mis-map | Column-mapping profiles per source, header validation, keep the raw file, alert on unknown columns |
| GMs keep using Excel in parallel | Two sources of truth | Retire each workbook at its gate; mobile-first entry; Director of Operations stops accepting emailed sheets |
| Payroll errors after cut-over | Under- or over-payment, wage claims | Run parallel with the current process for 2 periods; tip-credit audit blocks export on shortfall |
| Sensitive data exposure | Legal and financial harm | Phase 1 ships with RBAC, MFA, encryption and secrets vault; credential clean-up on the Desktop before go-live |
| New stores added mid-project | Scope growth | Store and entity setup is data, not code (NFR-P3); onboarding template in Phase 5 |

### 13.2 Open questions

- [ ] Does the payroll workweek for overtime run Thursday to Wednesday, matching the pay period, or Thursday 7:00 AM like the sales week?
- [ ] Target labor % and food cost % per store for dashboard flags?
- [ ] Is the accountant's system QuickBooks Online, and should Phase 4 push journals directly or export files?
- [ ] Which bank accounts belong to which entity and store (Brenham National, Simmons, PNC, Stellar, Amex cards)?
- [ ] Should the Orange and South Main stores be set up in Phase 1 data even before closing?
- [ ] Is Spanish needed at launch for store screens?
- [ ] Who approves an expense when the Director of Operations is also the requester?

* [x] Denny's week start time

  Answered: Thursday 7:00 AM to the next Thursday 7:00 AM.
* [x] Company email provider for single sign-on

  Answered: the provider will change soon, so sign-on must not depend on any one provider (FR-1.22).
* [ ] Which mailbox receives the "Payroll Export" emails once the new company email is live?

### 13.3 Key formulas

```latex
\text{Weekly Food Cost} = \text{McLane Food} + \text{Produce} + \text{Cash Paid Out (Food)} - \text{McLane Paid In}
```

```latex
\text{Monthly Food Cost \%} = \frac{\text{Opening Inventory} + \text{Net Food Purchases} - \text{Closing Inventory}}{\text{Monthly Sales}}
```

```latex
\text{Tip shortfall per hour} = \max\left(0,\ \text{Min Wage} - \left(\text{Cash Wage} + \frac{\text{Tips}}{\text{Hours}}\right)\right)
```

## 14. Owner requirements traceability

Of 23 requirements the owner raised in earlier Denny's conversations, 10 were fully covered by version 1.0, 9 only partly, and 4 not at all. Version 1.1 adds 16 requirements (FR-1.20 to FR-1.27, FR-3.19 to FR-3.21, FR-4.20, FR-5.17 to FR-5.20) so every item below is now covered. The added rows appear under each phase as "Additions from owner review".

| # | Owner requirement (earlier conversations) | v1.0 coverage | v1.1 resolution |
| --- | --- | --- | --- |
| 1 | Company website LoneStarHospitality.com with a home page and Log In / Sign Up | Gap | FR-1.20, FR-1.21 |
| 2 | Company email accounts (Owner, Accountant, Admin = Director of Operations, staff); same email signs in to the Restaurant Portal | Partial (FR-1.03) | FR-1.22 |
| 3 | Restaurant Portal Weekly Recap of food, labor and paid outs, selected by Denny's week number | Covered | FR-1.05 to FR-1.14 |
| 4 | Mobile app alongside the website | Covered | Phase 1 deliverables |
| 5 | Stack: NestJS, Next.js, React Native with Expo, local PostgreSQL with password from DB\_PASS | Covered | Section 12.4 |
| 6 | Role-based expense management (Owner, Store GM, Accountant with different duties) inside the HospitalityWebSite project | Partial (cash paid outs only) | FR-1.23 |
| 7 | A GM may run 2 stores; a GM may act as MUM for another store | Covered | FR-1.02, roles table |
| 8 | Approval limits: GM up to $100, Director of Operations up to $1,000, Owner above $1,000 | Covered | FR-1.11; self-approval rule FR-1.24 |
| 9 | Denny's week Thursday 7:00 AM to Thursday 7:00 AM; Week 1 of 2026 starts January 1 | Covered | FR-1.04 (start time confirmed by owner: 7:00 AM) |
| 10 | Manager workbook: weekly sales, labor, food cost, structured paid-out log, 52-week summary | Covered | FR-1.05 to FR-1.14 |
| 11 | Payroll export automation: ERP login, report extraction, per-store folders, store Excel with minimum-wage audit sheet, store CSV with mapped columns | Partial | FR-3.20 |
| 12 | Download "Payroll Export" email attachments into per-email folders | Gap | FR-3.19 |
| 13 | Minimum-wage audit with tipped wage plus tips, multiple job codes, highlighted output | Covered | FR-3.06, FR-3.07 |
| 14 | Reorganize legacy paid-out records by date and filter by entry type | Partial (FR-1.16) | FR-1.27 |
| 15 | Local marketing plans (College Station relaunch, 4-week sequence) and Google Ads for Brenham | Partial (FR-5.14, Could) | FR-5.19 replaces FR-5.14 |
| 16 | Tulsa #8594 purchase: lease assignment on Pilot/Flying J property | Partial (document vault) | FR-5.17 |
| 17 | Tulsa insurance bound with McGriff; equipment breakdown coverage a priority; CAH carries Texas workers' comp | Partial (claims only) | FR-5.18 |
| 18 | Orange and South Main purchase: track seller sales, lease, remodel and financial info | Partial (FR-5.16, Could) | FR-5.20 replaces FR-5.16 |
| 19 | Store contact data and hiring emails per store (e.g. Dennys7631@gmail.com, Dennysbrenham@att.net) | Partial (FR-1.01) | FR-1.26, FR-3.21 |
| 20 | Louisiana employment documents for HNMM (Lake Charles) | Covered | FR-3.12 |
| 21 | Staff memos issued by the Director of Operations | Gap | FR-1.25 |
| 22 | Entity ownership changes (e.g. planned share transfer in Buckwise LLC) | Gap | FR-4.20 |
| 23 | Multi-store Google review summary and action plan | Covered | FR-5.04, FR-5.06 |

Source note: this check used the owner's saved notes from earlier chats, not full transcripts. Anything discussed but never saved should be added as a comment on this section.
