# Roles, Permissions and Access

Access is decided by three things:

1. **Permissions** — what a person may do (e.g. `invoice.post`). Checked on every protected API route by `PermissionsGuard` and used by the web app to show or hide tabs and buttons.
2. **Base role** — one of the seven built-in roles (`OWNER`, `DIR_OPS`, `ACCOUNTANT`, `GM`, `MUM`, `SHIFT_MGR`, `VIEWER`). It decides **which stores** a person sees and their **approval authority** for paid outs and expenses.
3. **Store assignments** — GMs, MUMs, Shift Managers and Viewers only see stores they are assigned to (with optional start/end dates). Owner, Director of Operations and Accountant see every store.

## System roles and custom roles

Each built-in role exists as a *system role* with a default set of permissions (see `backend/src/rbac/permission-catalog.ts`). The Owner can change those permissions in **Stores, Users & Audit → Roles & Permissions**; changes are kept across restarts and re-seeds.

A **custom role** (e.g. "Area Coach") is created from a base role and starts with that role's permissions (or a copy of another role's). Assigning a custom role to a user also sets the user's base role, so store visibility and approval authority follow it.

Safeguards:

- The Owner role always keeps `role.manage`, so the Owner can never be locked out.
- System roles cannot be deleted; a custom role cannot be deleted while anyone holds it.
- You cannot remove your own Owner role.
- Every change (create, rename, permission set, assignment) is written to the audit log.

## Permission catalog

| Module | Key | Default roles |
|---|---|---|
| Weekly Recap | `recap.view` | all |
| | `recap.edit` | Owner, Director, GM, MUM, Shift Mgr |
| | `recap.review` | Owner, Director, MUM |
| | `recap.lock` | Owner, Director |
| Paid Outs & Paid Ins | `paidout.create` | Owner, Director, GM, MUM, Shift Mgr |
| | `paidout.approve` | Owner, Director, GM, MUM (within their limit) |
| | `paidout.void` | Owner, Director |
| | `paidin.void` | Owner, Director, GM, MUM |
| Expenses | `expense.create` | all but Viewer |
| | `expense.approve` | Owner, Director, GM, MUM (within their limit) |
| | `expense.pay` | Owner, Accountant |
| Accounts Payable | `invoice.view` | all |
| | `invoice.upload` | store operators + Accountant |
| | `invoice.review` | Owner, Director, GM, MUM, Accountant |
| | `invoice.post` | Owner, Accountant, Director |
| | `invoice.pay` | Owner, Accountant |
| | `invoice.void` | Owner, Accountant, Director |
| Inventory | `inventory.count` | store operators |
| | `inventory.close` | Owner, Director, Accountant |
| | `inventory.override` | Owner, Director, Accountant |
| Reports | `report.view` | all |
| | `report.export` | Owner, Director, GM, MUM, Accountant |
| Employees & Scheduling | `employee.view` | store operators + Accountant |
| | `employee.manage` | Owner, Director, GM, MUM |
| | `employee.rates` | Owner, Director, Accountant, GM |
| | `schedule.edit` | store operators |
| | `schedule.publish` | Owner, Director, GM, MUM |
| Labor & Food Cost | `budget.manage` | Owner, Director |
| | `budget.approve` | Owner, Director |
| Administration | `user.manage` | Owner, Director |
| | `role.manage` | Owner |
| | `store.manage` | Owner, Director |
| | `masterdata.manage` | Owner, Director, Accountant |
| | `vendor.manage` | Owner, Director, Accountant |
| | `approvalrule.manage` | Owner |
| | `audit.view` | Owner, Director, Accountant |

## Approval limits

Approval levels for paid outs and expense requests come from **Master Data → Approval Limits** (`ApprovalRule` table). Defaults follow SRS FR-1.11: GM/MUM up to $100, Director of Operations up to $1,000, Owner above. An amount is routed to the lowest level whose limit covers it.

Rules that do not change with the limits:

- No one approves their own request (FR-1.24); the Owner's own entries are logged as owner-approved.
- Out-of-office delegates act with the delegator's higher role.
- A GM/Director entering an amount within their own limit is approved at entry.

## Adding a permission

1. Add an entry to `PERMISSIONS` in `backend/src/rbac/permission-catalog.ts` (key, module, label, default roles).
2. Protect the route: `@UseGuards(JwtAuthGuard, PermissionsGuard)` on the controller and `@RequirePermission('your.key')` on the handler, or call `rbac.assertPermission(user, 'your.key')` inside a service.
3. In the web app, gate UI with `can(user, 'your.key')` from `@/lib/api`.

On the next API start the key is added to the catalog. Existing system roles do **not** receive new keys automatically (so Owner edits are never overwritten); grant it in the Roles & Permissions screen.
