# Guide — Owner & Director of Operations

## Every morning
1. Check the **bell** (top right) for new items, then open **Approvals**. Everything at or below your limit across all stores is there — paid outs, expense requests and invoices waiting to be posted. Items delegated to you while someone is out of office are included.
2. Approve, or reject with a comment. You cannot approve your own requests (FR-1.24).
3. Open **Portfolio Dashboard** to see which stores have not submitted the week.

## Weekly close
1. In **Weekly Recap Workbook**, review each submitted store and mark it **Reviewed**.
2. **Lock** the week once all paid outs are decided. Reopening a locked week needs a reason.
3. Run **Reports → Weekly Recap — All Stores** and export to Excel if you need to share it.

## Fixing mistakes
- **Void** (🚫) an approved paid out or paid in instead of deleting it. It stays visible with your reason but no longer counts.
- Inventory: if a prior month was wrong, use **Overrides** on the count to correct the opening value or net sales — a reason is required and shows on the food-cost report.

## Labor & food cost budgets
1. Open the **Labor & Food Cost Setting** card.
2. Tick one or more stores (or **All stores**) and choose **From week** / **To week** (the same week twice for a single week), then **Load weeks**.
3. For each store and week enter **projected weekly sales**. A suggestion from the store's last 4 recapped weeks appears in grey — **Use suggestions** fills every empty row with it, and **Same sales all weeks** copies one week's figure across that store.
4. Set the **labor %** and **food cost %** (they start at each store's targets; **Apply to all** sets every row). The labor and food cost budgets are calculated as you type.
5. **Save**. Managers are notified and see the budget on their schedule.

### Upload a sales forecast
1. Name the file with the store number, for example `8594-2027.csv`, and press **Upload forecast**. Use CSV; in Excel choose Save As, then *CSV (Comma delimited)*.
2. Check the store and the weeks. Rows are matched by start date. Rows in red must be fixed in the file first.
3. If some weeks already have a budget, tick the ones to replace. Nothing is replaced unless you tick it.
4. **Save forecast**. The weeks open below with the forecast as the suggested sales. Pick a scenario, press **Use suggestions**, then **Save**.

Uploading a newer file replaces the forecast for its weeks; **Past uploads** keeps the history. **Reports → Sales Forecast vs Actual** compares the forecast with recapped sales.

When a manager's schedule goes over the labor budget they cannot publish it until you approve. Their request appears in **Approvals** (type *Labor budget*) with the budget, the scheduled labor, the overage and their reason. **Approve** allows labor up to that amount; **Reject** needs a comment telling them what to change. Raising the week's budget also lets them publish. **Reports → Labor & Food Budget vs Actual** compares plan with results.

## Owner-only settings
- **Stores, Users & Audit → Master Data → Approval Limits** — GM and Director limits for paid outs and expenses.
- **Roles & Permissions** — change what each role can do, or create a custom role (for example an "Area Coach" based on GM). Assign people to roles from the same screen.

## Directors also
- **Stores, Users & Audit → Store Settings & Hours** — targets (labor %, food %), contact details and opening hours (shown on the public site and the schedule).
- **Employees & Scheduling** — publish or unpublish any store's schedule.
