# Design Decisions

Decisions made while adding the platform features (November 2026), with the reasoning.

| # | Decision | Why |
|---|---|---|
| 1 | **Permissions layered on top of the existing `Role` enum** rather than replacing it. Custom roles carry a *base role*. | Hundreds of existing checks use `primaryRole` for store visibility and approval authority (FR-1.11, FR-1.24). Keeping the enum avoided rewriting proven Phase 1–5 logic; new features use permission keys. |
| 2 | System-role grants are written **only when the role is first created**. | Owner edits in the Role editor must survive restarts and re-seeds. New permission keys therefore have to be granted in the UI. |
| 3 | **Approval limits in a table**, seeded to $100 / $1,000 / unlimited. | Matches SRS FR-1.11 out of the box while letting the Owner change limits without a deploy. Pending items keep the level they were routed to. |
| 4 | **Void instead of delete** for approved paid outs/ins and for invoices; voided rows stay visible with who/why. | Audit trail. Deleting is still allowed for unapproved entries in an open week, as before. |
| 5 | Uploaded invoices start as **`UPLOADED` and do not count** until posted; manual invoices stay `POSTED` immediately. | Parsed PDFs can be wrong; a person confirms totals before they hit the recap. Existing manual entry behaves exactly as before. |
| 6 | **McLane and produce PDFs use the parsers from the previous HospitalityWebSite app**, read with Poppler's `pdftotext -layout` and tested against its real invoices to the cent. McLane totals and the food split come from the GL summary, not the line items. Other vendors use a generic reader; every upload stops for review with warnings. | The previous app had already proven these layouts; Node PDF libraries scramble McLane's columns. |
| 7 | Files stored on **local disk outside the web root**, served only through an authenticated, store-checked endpoint. `StorageService` is the only class that touches the disk. | Simple for a single-server deployment; swapping to S3/Azure Blob later changes one class. |
| 8 | Email via SMTP **only when `SMTP_HOST` is set**; otherwise in-app only. Email is sent for Director/Owner-level approvals, not every GM-level item. | Works in dev without a mail server; avoids flooding managers. Mail failures never block the action. |
| 9 | Reports return one shape (`columns` + `rows` + `totals`) used for screen, CSV and XLSX. Text cells starting with `= + - @` are prefixed with `'`. | One implementation per report; prevents spreadsheet formula injection. |
| 10 | Schedules are **locked when published**; edits require unpublishing with a reason. | Staff rely on a published schedule; changes should be deliberate and audited. |
| 11 | Inventory overrides (opening value, net sales) **require a reason** and are shown on screen and in the food-cost report. | Overrides change food cost %, a key KPI; they must be visible. |
| 12 | Moved from `prisma db push` to **versioned migrations** with a `0_init` baseline marked as applied. | Safe, repeatable upgrades of a database that already holds data. |
| 13 | E2E tests run against a **separate `dennys_ops_test` schema** rebuilt each run. | Tests can create and change data freely without touching development or production data. |
| 14 | New screens added as **portal tabs and admin sub-sections in the existing visual style**, with `?tab=` links, instead of re-architecting the portal into separate routes. | Keeps the existing look and every current workflow intact; tabs are now linkable from notifications and bookmarks. |
| 15 | Prisma CLI runs through `scripts/prisma.js`, which builds `DATABASE_URL` from `DB_*` variables. | The password never has to be written into a file. |
| 16 | Invoices belong to the **Denny's week of their delivery date** and can be moved or removed from a week (with a reason once posted) instead of being voided. | A delivery can arrive after the invoice date, and disputed invoices must leave the recap without losing the record. |
| 17 | McLane **line GL codes come from pairing each item row with the GL labels printed after it, in order**; where the counts differ by one or two, the pairing that makes the most GL groups add up to McLane's GL amounts wins. Invoice totals (food / non-food / misc) always come from McLane's GL summary. | McLane does not print the GL code on the item's own row. Amount-only matching produced false matches on the real invoices; label pairing reconciles 60–100% of GL groups to the cent. |
| 18 | Receipt OCR runs **locally** (Tesseract in WebAssembly with the English model bundled), and scan results only pre-fill the paid-out form. | No receipt images go to a third-party service; a person always confirms the amount, date and nature before saving. |
| 19 | **Only McLane and produce invoices change the weekly recap; credit memos subtract.** Other vendors stay in Accounts Payable (service/other vendors are also excluded from monthly food-cost purchases). | The recap only has McLane and Produce fields; adding a sanitation or beverage invoice to Produce misstated food cost, and posted credits were being ignored. |
| 20 | **Labor budgets block publishing, not drafting.** A manager can build a schedule over the labor budget (with a red warning) but cannot publish it until the Owner or Director approves; an approval allows labor up to the requested amount, and raising the budget also clears it. Weeks without a budget fall back to the store's target labor % with no approval. | Managers need to see the full picture before asking; approvals stay tied to a specific dollar amount, so later additions are caught. |
| 21 | **A Denny's year starts with the week containing January 1.** 2027 therefore starts 12-31-2026, and some years have 53 weeks. From 2027, periods run 4-4-5 weeks; 2026 keeps its 4-week periods. | Matches the company's forecast files and leaves no gap between years. |

## Out of scope for this change

The security items flagged as critical in the gap report (real TOTP MFA, server-side sessions/logout, password reset and invites, login lockout, CORS allow-list, helmet) were **not** part of this work and remain open.
