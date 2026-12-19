# API Reference — Platform Endpoints

Base URL: `http://localhost:4000/api`. All routes except `/health`, `/auth/login`, `/auth/signup` and `/master/public/stores` need `Authorization: Bearer <token>` from `POST /auth/login`. Routes marked with a permission return **403** without it. Errors are JSON `{ statusCode, message }`.

This page covers the endpoints added for the platform features. The original Phase 1–5 endpoints (`/recaps`, `/expenses`, `/inventory`, `/payroll`, `/financials`, `/performance`, `/memos`, `/master`) are unchanged except where noted.

## Health
| Method | Path | Notes |
|---|---|---|
| GET | `/health` | No login. `200 {status:"ok", database:"ok", dbLatencyMs, version, uptimeSeconds}` or `503`. |

## Identity & roles
| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/auth/me` | — | Now includes `roleName` and `permissions[]`. |
| GET | `/rbac/me` | — | `{roleKey, roleName, baseRole, permissions}` |
| GET | `/rbac/permissions` | `role.manage` or `user.manage` | Catalog |
| GET | `/rbac/roles` | `role.manage` or `user.manage` | Roles with `permissionKeys`, `userCount` |
| POST | `/rbac/roles` | `role.manage` | `{name, baseRole, description?, copyFromRoleId?}` |
| PATCH | `/rbac/roles/:id` | `role.manage` | `{name?, description?, baseRole?}` |
| PUT | `/rbac/roles/:id/permissions` | `role.manage` | `{permissionKeys: string[]}` replaces the set |
| DELETE | `/rbac/roles/:id` | `role.manage` | Custom roles with no users only |
| PATCH | `/rbac/users/:id/role` | `user.manage` | `{roleId}` |

## Approvals
| Method | Path | Notes |
|---|---|---|
| GET | `/approvals/queue?storeId=` | Items the caller can act on: `{effectiveRole, delegated, counts, items[]}`; `items[].kind` is `PAID_OUT`, `EXPENSE_REQUEST` or `VENDOR_INVOICE`. |
| GET | `/approvals/history?limit=` | Recent decisions in the caller's stores. |

Decide items with the existing `POST /recaps/paid-outs/:id/decide` and `POST /expenses/:id/decide` (`{decision: "APPROVED"|"REJECTED", comment?}`).

## Paid outs / paid ins (additions)
| Method | Path | Notes |
|---|---|---|
| PATCH | `/recaps/paid-outs/:id` | Edit a pending/rejected paid out; amount changes re-route and reset approval. |
| POST | `/recaps/paid-outs/:id/void` | `{reason}`. Kept on record, excluded from totals. Approved items need `paidout.void`. |
| PATCH | `/recaps/paid-ins/:id` | Edit. |
| POST | `/recaps/paid-ins/:id/void` | `{reason}` |

## Attachments
| Method | Path | Notes |
|---|---|---|
| POST | `/attachments/:objectType/:objectId` | Multipart field `file` (≤10 MB; PDF, JPG/PNG/WEBP/HEIC, CSV, XLSX). Types: `PAID_OUT`, `EXPENSE_REQUEST`, `VENDOR_INVOICE`, `WASTE_LOG`, `WORK_ORDER`. |
| GET | `/attachments?objectType=&objectId=` | List |
| GET | `/attachments/:id/download` | File bytes (store access checked) |
| DELETE | `/attachments/:id` | Uploader, Accountant, Director or Owner |

## Accounts payable
| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/invoices?storeId=&status=&vendor=&from=&to=` | `invoice.view` | |
| GET | `/invoices/:id` | `invoice.view` | Includes `lines`, `attachments`, `priceVariance`. |
| POST | `/invoices/upload` | `invoice.upload` | Multipart: `file` (PDF/CSV), `storeId`, optional `vendorName`, `invoiceNo`, `date`, `termsDays`. Creates status `UPLOADED`; duplicates (store + vendor + number) are rejected. |
| PATCH | `/invoices/:id` | `invoice.review` | Header edits while `UPLOADED`/`REVIEWED`. |
| POST | `/invoices/:id/review` | `invoice.review` | `UPLOADED → REVIEWED` |
| POST | `/invoices/:id/post` | `invoice.post` | `→ POSTED`; updates the weekly recap. Refused if the week is locked. |
| POST | `/invoices/:id/pay` | `invoice.pay` | `{paymentMethod, paymentRef?, paidOn?}` `POSTED → PAID` |
| POST | `/invoices/:id/void` | `invoice.void` | `{reason}`; a posted/paid invoice is removed from the recap. |
| GET | `/invoices/ap-aging?storeId=&asOf=` | `invoice.view` | Buckets: current, 1–30, 31–60, 61–90, 90+ days past due. |
| GET | `/invoices/week/:storeId/:weekId` | `invoice.view` | Invoices in one store's Denny's week, with the McLane / produce totals that feed its recap. |
| POST | `/invoices/:id/week` | `invoice.review` or `invoice.post` | `{weekId}` moves the invoice to another week; `{weekId: null}` removes it from its week. A `reason` is required for posted/paid invoices; locked weeks are refused. |

Manual invoices entered through `POST /inventory/invoices` are created as `POSTED`.

**PDF parsers** — McLane invoices and credit memos are detected automatically and read with the McLane parser (totals and the food / non-food / misc split come from the "Customer Account Summary" GL rows; credit memos keep the original invoice number). Produce invoices need `vendorName` set to a produce vendor because the vendor name is not printed on the PDF. Other PDFs use a generic reader. All PDFs are read with Poppler's `pdftotext -layout`; see the RUNBOOK.

**Lines and totals** — every invoice line is stored with item #, description, quantities, unit of measure, unit price, extended price and, for McLane, its GL code and category (FOOD / NON_FOOD / MISC). Invoice totals are kept as `foodAmount`, `nonFoodAmount` and `miscAmount` (McLane fees, discounts and surcharges), which add up to `total`.

**Weeks** — an invoice belongs to the Denny's week of its delivery date (or invoice date when there is none). Only posted/paid invoices count in that week's recap: McLane invoices feed McLane Total / McLane Food, produce vendors (type `PRODUCE` or "produce" in the name) feed Produce, and **credit memos subtract** from the same fields. Invoices from any other vendor stay in Accounts Payable and never change the recap; service/other vendors are also left out of the monthly food-cost purchases. `GET /invoices/week/...` returns each invoice's `recapBucket` and signed `recapEffect`.

**CSV invoice format** — a header row with any of: `Item #`, `Description`, `Qty Ordered`, `Qty Shipped`, `Unit Price`, `Ext Price` (aliases accepted), optionally `Invoice #`, `Date`, `Vendor` on the first data row.

## Reports
| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/reports` | `report.view` | Catalog with required parameters. |
| GET | `/reports/:key?format=json\|csv\|xlsx&…` | `report.view` (+ `report.export` for csv/xlsx) | Keys: `item-purchases` (from, to, storeId, groupBy = none\|week\|month\|year, category = FOOD\|NON_FOOD\|MISC), `weekly-recap` (weekId), `annual-summary` (storeId, year), `paid-outs` (from, to, storeId), `food-cost` (year, month), `ap-aging` (storeId, asOf), `scheduled-labor` (weekId). |

## Receipts (paid-out scanning)
| Method | Path | Permission | Notes |
|---|---|---|---|
| POST | `/receipts/scan` | `paidout.create` or `expense.create` | Multipart `file`: a text PDF or a photo (JPG/PNG/WEBP). Returns `{source: PDF_TEXT\|OCR, ocrConfidence, merchant, date, total, subtotal, tax, receiptNo, paymentMethod, items[], suggestedNatureId, warnings[]}`. Nothing is saved; the web app attaches the file to the paid out after it is created. |

## Labor & food cost budgets
| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/budgets/grid?storeIds=a,b&fromWeekId=&toWeekId=` | `budget.manage` | One row per store x week: saved budget, or the store's target % and a projected-sales suggestion (average of the last 4 recapped weeks). |
| PUT | `/budgets` | `budget.manage` | `{rows:[{storeId, weekId, projectedSales, laborPct, foodPct, notes?}]}`. Labor budget = sales x labor %, food budget = sales x food %. Locked weeks are refused. Managers are notified. |
| POST | `/budgets/forecasts/preview` | `budget.manage` | Multipart `file` (CSV) and optional `storeId`. Matches rows to Denny's weeks by start date and returns rows, errors, warnings and current budgets. Saves nothing. |
| POST | `/budgets/forecasts` | `budget.manage` | Multipart `file`, `storeId`, optional `replaceWeekIds` (comma separated) and `scenario` (`selected`, `conservative`, `base`, `optimistic`). Refused if any row has an error. Only the listed weeks' budgets change, keeping their labor and food %. |
| GET | `/budgets/forecasts` | `budget.manage` | Last 50 uploads and how many of their weeks are still in use. |
| DELETE | `/budgets/store/:storeId/week/:weekId` | `budget.manage` | Remove a week's budget. |
| GET | `/budgets/store/:storeId/week/:weekId` | store access | Budget, scheduled labor vs budget, approval state, and the week's actual sales / labor / food cost. |
| POST | `/budgets/store/:storeId/week/:weekId/request-approval` | `schedule.edit` or `schedule.publish` | `{reason}` — asks the Owner / Director to allow the scheduled labor that is over budget. |
| POST | `/budgets/approvals/:id/decide` | `budget.approve` | `{decision: APPROVED\|REJECTED, comment}` (comment required to reject). Approval allows labor up to the requested amount. |

`GET /workforce/schedule/:storeId/:weekId` now includes `budget` (the same labor status). Publishing a schedule whose labor is over the budget (or over the last approved amount) returns 400 until it is approved or the budget is raised. Over-budget requests appear in `GET /approvals/queue` as `kind: LABOR_BUDGET`. Report keys `budget-vs-actual` and `forecast-vs-actual` (fromWeekId, toWeekId, storeId).

## Notifications
| Method | Path | Notes |
|---|---|---|
| GET | `/notifications?unreadOnly=&limit=` | Caller's notifications, newest first. |
| GET | `/notifications/unread-count` | `{count}` |
| POST | `/notifications/:id/read` | |
| POST | `/notifications/read-all` | |

## Master data
| Method | Path | Permission |
|---|---|---|
| GET / PUT | `/master-data/approval-rules` | read: any · write: `approvalrule.manage` (`{rules:[{objectType, level, maxAmount}]}`) |
| GET / POST / PATCH | `/master-data/vendors`, `/master-data/vendors/:id` | write: `vendor.manage` |
| POST / DELETE | `/master-data/vendors/:id/accounts`, `/master-data/vendor-accounts/:id` | `vendor.manage` |
| GET / POST / PATCH | `/master-data/gl-accounts`, `/master-data/expense-categories`, `/master-data/job-titles` | write: `masterdata.manage` |
| GET / POST / PATCH | `/master-data/natures`, `/master-data/natures/:kind[/:id]` (`kind` = `paid-out`\|`paid-in`) | write: `masterdata.manage` |
| GET / PUT | `/master-data/stores/:id/hours` | write: `store.manage` (`{days:[{dayOfWeek, opensAt, closesAt, open24h, closed}]}`) |
| PATCH | `/master-data/stores/:id` | `store.manage` |

## Inventory (additions)
| Method | Path | Permission | Notes |
|---|---|---|---|
| PUT | `/inventory/count/:countId/lines/batch` | `inventory.count` | `{lines:[{itemId, location, subLocation?, boxes, packets}]}`; zero quantities remove a line. |
| POST | `/inventory/count/:countId/overrides` | `inventory.override` | `{openingOverride, openingOverrideReason, netSalesOverride, netSalesOverrideReason}`; `null` clears. |
| POST | `/inventory/count/:countId/close` | `inventory.close` | Count must be `SUBMITTED`. |
| POST | `/inventory/count/:countId/reopen` | `inventory.close` | `{reason}` |

`POST /inventory/count/:countId/lines` accepts an optional `subLocation`.

## Employees & scheduling
| Method | Path | Permission |
|---|---|---|
| GET | `/workforce/employees?storeId=&status=&search=` | `employee.view` |
| POST | `/workforce/employees` | `employee.manage` — `{name, storeId, email?, phone?, hireDate?, payType, jobs:[{jobCode, payRate?}], weeklySalary?}` |
| GET / PATCH | `/workforce/employees/:id` | view / `employee.manage` |
| POST | `/workforce/employees/:id/status` | `employee.manage` — `{status, effectiveOn?, reason?}` |
| PUT | `/workforce/employees/:id/jobs` | `employee.rates` — `{jobCode, payRate, effectiveOn?, reason?}` |
| DELETE | `/workforce/employees/:id/jobs/:jobCode` | `employee.rates` |
| POST | `/workforce/employees/:id/salary` | `employee.rates` — `{amount, effectiveOn?, notes?}` |
| GET | `/workforce/schedule/:storeId/:weekId` | `employee.view` or `schedule.edit` |
| POST | `/workforce/schedule/:storeId/:weekId/shifts` | `schedule.edit` — `{employeeId, date, startTime, endTime, station, jobCode?, notes?}` |
| PATCH / DELETE | `/workforce/shifts/:id` | `schedule.edit` |
| POST | `/workforce/schedule/:storeId/:weekId/publish` | `schedule.publish` |
| POST | `/workforce/schedule/:storeId/:weekId/unpublish` | `schedule.publish` — `{reason}` |
| POST | `/workforce/schedule/:storeId/:weekId/copy-previous` | `schedule.edit` |
| POST | `/workforce/schedule/:storeId/:weekId/import` | `schedule.edit` — `{csv}` with columns `employee,date,start,end,station,jobCode,notes` |

A published schedule is read-only (including through the older `POST /payroll/schedule`) until it is unpublished.
