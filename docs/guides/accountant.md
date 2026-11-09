# Guide — Accountant

## Vendor invoices (Accounts Payable tab)
1. **Upload invoice** — choose the store and drop the McLane or produce PDF (or a CSV export). The invoice number, date, total and item lines are read automatically and matched to the order guide.
2. Open the invoice. Check the yellow **"Check before posting"** box: unread totals, lines that are not in the order guide, or lines that do not add up to the total.
3. Correct the header if needed (total, food portion, date, terms) and **Save changes**.
4. **Post to recap** — only posted invoices count in the weekly recap and food cost. Posting into a locked week is refused; ask the Director to reopen it.
5. When paid, enter the method, reference and date and **Record payment**.
6. A wrong or duplicate invoice is **voided** with a reason; if it was posted, it is taken back out of the recap.

Price changes over 2% against the order guide are highlighted in red on the invoice lines, with the dollar impact.

## AP aging
**Accounts Payable → AP Aging** shows unpaid posted invoices by vendor in current / 1–30 / 31–60 / 61–90 / 90+ day buckets. Due dates come from each vendor's payment terms (**Master Data → Vendors**). Export it from **Reports → Accounts Payable Aging**.

## Expenses
Approved expense requests appear for you to **Mark paid** and then **Book to GL**. Receipts are attached to each request (📎).

## Month end
- In **Inventory & Food Cost**, after the store submits its count, **Close month**. A closed month can only be changed after **Reopen** with a reason.
- Run **Reports → Monthly Food Cost** for all stores; overrides are listed in the last column.

## Master data you maintain
Vendors and account numbers, GL accounts, expense categories (and their GL mapping), and paid-out/paid-in natures — all under **Stores, Users & Audit → Master Data**.
