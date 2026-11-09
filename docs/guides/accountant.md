# Guide — Accountant

## Vendor invoices (Accounts Payable tab)
1. **Upload invoice** — choose the store and drop the PDF (or a CSV export).
   - **McLane** invoices and credit memos are recognized automatically. The total and the food / non-food split come from McLane's GL summary, which is shown on the invoice.
   - **Produce** invoices: choose the produce vendor in the upload form — the vendor name is not printed on the PDF.
2. Open the invoice. Check the yellow **"Check before posting"** box: unread totals, lines that are not in the order guide, or lines that do not add up to the total.
3. Correct the header if needed (total, food portion, date, terms) and **Save changes**.
4. **Post to recap** — only posted invoices count in the weekly recap and food cost. Posting into a locked week is refused; ask the Director to reopen it.
5. When paid, enter the method, reference and date and **Record payment**.
6. A wrong or duplicate invoice is **voided** with a reason; if it was posted, it is taken back out of the recap.

## Invoices and weeks
Each invoice belongs to the Denny's week of its delivery date. Once **posted**, McLane invoices make up the week's McLane Total and McLane Food, produce invoices make up Produce, and **credit memos reduce** them. Invoices from other vendors (Ecolab, NuCO2, Coca-Cola, repairs, ...) are tracked in Accounts Payable but never change the weekly recap; the *Effect on recap* column shows exactly what each invoice contributes. The **Weekly Recap** lists that week's invoices under *Vendor Invoices This Week*. If an invoice landed in the wrong week, **Move to another week** (⇄); to take it out of every recap without voiding it (for example during a billing dispute), **Remove from week** (⊖). A reason is required once an invoice is posted, and locked weeks cannot change. A removed invoice can be put back from the week picker on the invoice in Accounts Payable.

Price changes over 2% against the order guide are highlighted in red on the invoice lines, with the dollar impact.

## What was bought (item purchases)
Every posted invoice keeps its item lines (item #, quantity, unit, unit price, extended price, and food / non-food / misc). **Reports → Item Purchases** totals quantity and spend per item for any date range, by Denny's week, month or year, with average, low, high and last price — useful for spotting price increases and usage trends. Filter by store or by food / non-food. McLane invoice totals are split into food, non-food and misc (fees, discounts, fuel) exactly as McLane's GL summary shows.

## AP aging
**Accounts Payable → AP Aging** shows unpaid posted invoices by vendor in current / 1–30 / 31–60 / 61–90 / 90+ day buckets. Due dates come from each vendor's payment terms (**Master Data → Vendors**). Export it from **Reports → Accounts Payable Aging**.

## Expenses
Approved expense requests appear for you to **Mark paid** and then **Book to GL**. Receipts are attached to each request (📎).

## Month end
- In **Inventory & Food Cost**, after the store submits its count, **Close month**. A closed month can only be changed after **Reopen** with a reason.
- Run **Reports → Monthly Food Cost** for all stores; overrides are listed in the last column.

## Master data you maintain
Vendors and account numbers, GL accounts, expense categories (and their GL mapping), and paid-out/paid-in natures — all under **Stores, Users & Audit → Master Data**.
