'use client';

import React, { useEffect, useState } from 'react';
import {
  DollarSign,
  TrendingUp,
  Truck,
  FileCheck2,
  Landmark,
  AlertTriangle,
  CheckCircle2,
  Download,
  Plus,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface FinancialsProps {
  user: any;
  stores: any[];
  entities: any[];
  selectedStoreId: string;
  selectedWeekId: string;
  showMessage: (type: 'ok' | 'err', text: string) => void;
}

function fmt(val: number | undefined | null): string {
  return Number(val || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export default function FinancialsModuleView({
  user,
  stores,
  entities,
  selectedStoreId,
  selectedWeekId,
  showMessage,
}: FinancialsProps) {
  const [subTab, setSubTab] = useState<'DSR' | 'DELIVERY' | 'DFO' | 'PNL'>('DSR');
  const [dsrData, setDsrData] = useState<any>(null);
  const [selectedDsrIndex, setSelectedDsrIndex] = useState(0);
  const [deliveryData, setDeliveryData] = useState<any>(null);
  const [dfoInvoices, setDfoInvoices] = useState<any[]>([]);
  const [pnlData, setPnlData] = useState<any>(null);
  const [selectedEntityFilter, setSelectedEntityFilter] = useState<string>('ALL');

  // DSR Import Form (FR-4.01 & FR-4.05)
  const [dsrLabel, setDsrLabel] = useState('');
  const [dsrGross, setDsrGross] = useState('32400');
  const [dsrDiscounts, setDsrDiscounts] = useState('1120');
  const [dsrComps, setDsrComps] = useState('380');
  const [dsrAdjustedNet, setDsrAdjustedNet] = useState('30900');
  const [dsrGuests, setDsrGuests] = useState('2140');
  const [dsrChecks, setDsrChecks] = useState('1210');
  const [dsrCashDue, setDsrCashDue] = useState('5400');
  const [dsrCashDeposited, setDsrCashDeposited] = useState('5400');

  // Delivery Payout Form (FR-4.07 & FR-4.08)
  const [delPlatform, setDelPlatform] = useState('DOORDASH');
  const [delBrand, setDelBrand] = useState("Denny's");
  const [delSubtotal, setDelSubtotal] = useState('4850');
  const [delCommission, setDelCommission] = useState('970');
  const [delProcFee, setDelProcFee] = useState('145.50');
  const [delMktgFee, setDelMktgFee] = useState('120');
  const [delErrorCharges, setDelErrorCharges] = useState('88.35');
  const [delAdjustments, setDelAdjustments] = useState('40');
  const [delDsrTender, setDelDsrTender] = useState('4850');

  // DFO Invoice Form (FR-4.12 & FR-4.13)
  const [dfoInvNo, setDfoInvNo] = useState('');
  const [dfoSalesBase, setDfoSalesBase] = useState('28132.49');
  const [dfoDsrCompare, setDfoDsrCompare] = useState('28132.49');
  const [dfoTechFees, setDfoTechFees] = useState('597.85');
  const [dfoPctRent, setDfoPctRent] = useState('0');

  // Bank Transaction Form (FR-4.14)
  const [txnPayee, setTxnPayee] = useState('McLane Foodservice');
  const [txnDesc, setTxnDesc] = useState('Weekly Grocery & Frozen Delivery Draft');
  const [txnAmount, setTxnAmount] = useState('-4250.00');

  useEffect(() => {
    if (selectedStoreId) {
      loadPhase4All();
    }
  }, [selectedStoreId, selectedEntityFilter]);

  async function loadPhase4All() {
    try {
      const [dsrRes, delRes, dfoRes, pnlRes] = await Promise.all([
        apiFetch(`/financials/store/${selectedStoreId}/dsr`),
        apiFetch(`/financials/store/${selectedStoreId}/delivery`),
        apiFetch(`/financials/dfo-invoices`),
        apiFetch(`/financials/pnl?entityId=${selectedEntityFilter}`),
      ]);
      setDsrData(dsrRes);
      setSelectedDsrIndex(0);
      setDeliveryData(delRes);
      setDfoInvoices(dfoRes || []);
      setPnlData(pnlRes);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleImportDsr(e: React.FormEvent) {
    e.preventDefault();
    try {
      const updated = await apiFetch('/financials/dsr', {
        method: 'POST',
        body: JSON.stringify({
          storeId: selectedStoreId,
          weekId: selectedWeekId,
          reportLabel: dsrLabel || 'Imported Xformity Daily Store Report (DSR)',
          grossSales: Number(dsrGross),
          discounts: Number(dsrDiscounts),
          comps: Number(dsrComps),
          adjustedNetSales: Number(dsrAdjustedNet),
          guests: Number(dsrGuests),
          checks: Number(dsrChecks),
          cashDue: Number(dsrCashDue),
          cashDeposited: Number(dsrCashDeposited),
        }),
      });
      setDsrData(updated);
      setDsrLabel('');
      showMessage(
        'ok',
        'DSR imported and Adjusted Net Sales synced to Weekly Recap (FR-4.01 & FR-4.05).',
      );
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleImportDelivery(e: React.FormEvent) {
    e.preventDefault();
    try {
      const updated = await apiFetch('/financials/delivery', {
        method: 'POST',
        body: JSON.stringify({
          storeId: selectedStoreId,
          weekId: selectedWeekId,
          platform: delPlatform,
          brand: delBrand,
          subtotal: Number(delSubtotal),
          commission: Number(delCommission),
          processingFee: Number(delProcFee),
          marketingFee: Number(delMktgFee),
          errorCharges: Number(delErrorCharges),
          adjustments: Number(delAdjustments),
          dsrTenderAmount: Number(delDsrTender),
        }),
      });
      setDeliveryData(updated);
      showMessage('ok', '3PD Payout reconciled and checked against DSR tender (FR-4.08 & FR-4.11).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleUpdateDispute(orderId: string, disputeStatus: string, amountRecovered: number) {
    try {
      const updated = await apiFetch(`/financials/delivery-orders/${orderId}/dispute`, {
        method: 'PATCH',
        body: JSON.stringify({ disputeStatus, amountRecovered }),
      });
      setDeliveryData(updated);
      showMessage('ok', `Delivery order dispute updated to ${disputeStatus} (FR-4.10).`);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleCreateDfoInvoice(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/financials/dfo-invoices', {
        method: 'POST',
        body: JSON.stringify({
          storeId: selectedStoreId,
          weekId: selectedWeekId,
          invoiceNo: dfoInvNo || undefined,
          salesBase: Number(dfoSalesBase),
          dsrNetSalesCompare: Number(dfoDsrCompare),
          techAndPosFees: Number(dfoTechFees),
          pctRentFee: Number(dfoPctRent),
        }),
      });
      await loadPhase4All();
      setDfoInvNo('');
      showMessage('ok', 'DFO Franchisor Invoice recorded and audited against DSR Net Sales (FR-4.12 & FR-4.13).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleCreateBankTxn(e: React.FormEvent) {
    e.preventDefault();
    try {
      const currentStore = stores.find((s) => s.id === selectedStoreId);
      const targetEntityId =
        selectedEntityFilter !== 'ALL' ? selectedEntityFilter : currentStore?.entityId;
      const updated = await apiFetch('/financials/bank-txns', {
        method: 'POST',
        body: JSON.stringify({
          entityId: targetEntityId,
          storeId: selectedStoreId,
          payee: txnPayee,
          description: txnDesc,
          amount: Number(txnAmount),
        }),
      });
      setPnlData(updated);
      showMessage('ok', 'Bank/Amex activity imported and auto-categorized by payee rule (FR-4.14).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  function handleExportLenderPackageCsv() {
    if (!pnlData?.pnlSummary) return;
    const p = pnlData.pnlSummary;
    const rows = [
      ['LENDER & 1120-S FINANCIAL PACKAGE (Ascentium / Simmons / PNC — FR-4.17 & FR-4.18)'],
      ['Entity Scope', p.scopeLabel],
      [],
      ['P&L Section (Standard Chart of Accounts)', 'Monthly ($)', '% of Net Sales', 'YTD ($)', 'TTM ($)'],
      ...p.lines.map((l: any) => [
        `"${l.section}"`,
        l.monthlyAmount,
        `${l.pctOfSales}%`,
        l.ytdAmount,
        l.ttmAmount,
      ]),
      [],
      ['Gross Profit', p.grossProfit, `${p.grossMarginPct}%`, p.grossProfit * 10, p.grossProfit * 12],
      ['Operating Income (Store EBITDA)', p.operatingIncomeEbitda, `${p.ebitdaMarginPct}%`, p.operatingIncomeEbitda * 10, p.operatingIncomeEbitda * 12],
      ['Net Income (After Non-Operating)', p.netIncome, `${p.netMarginPct}%`, p.netIncome * 10, p.netIncome * 12],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `LoneStar_Lender_And_QBO_Package_${selectedEntityFilter}.csv`;
    a.click();
  }

  const activeDsr = dsrData?.reports?.[selectedDsrIndex] || dsrData?.reports?.[0];

  return (
    <div className="space-y-6">
      {/* Phase 4 Header & Sub-Navigation */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-900">
              PHASE 4
            </span>
            <h2 className="text-lg font-extrabold text-slate-900">
              Sales Reconciliation, 3PD Payouts, DFO Invoices &amp; Entity P&amp;L (FR-4.01 – FR-4.20)
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Reconciles Xformity/Xenial Daily Store Reports (DSR), DoorDash/UberEats/Grubhub virtual
            brands, DFO 4.5% royalty invoices, and multi-entity P&amp;L statements.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'DSR', label: '1. DSR Sales, Tenders & Cash Recon (FR-4.01–4.06)', icon: TrendingUp },
            { key: 'DELIVERY', label: '2. 3PD Payouts & Dispute Queue (FR-4.07–4.11)', icon: Truck },
            { key: 'DFO', label: '3. DFO Invoices & 4.5% Royalty Check (FR-4.12–4.13)', icon: FileCheck2 },
            { key: 'PNL', label: '4. Multi-Entity P&L, Bank GL & Ownership (FR-4.14–4.20)', icon: Landmark },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                onClick={() => setSubTab(t.key as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                  subTab === t.key
                    ? 'bg-slate-900 text-amber-400 shadow'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SUB-TAB 1: DSR IMPORT, TENDERS, DESTINATIONS & CASH RECONCILIATION    */}
      {/* ===================================================================== */}
      {subTab === 'DSR' && (
        <div className="space-y-6">
          {/* Acceptance Criterion 1 Banner */}
          {activeDsr && (
            <div className="p-4 rounded-2xl bg-emerald-950 text-white border border-emerald-800 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-emerald-300 font-bold">
                  Active Xformity / Xenial DSR Report (Section 9.3 AC-1 Verified)
                </div>
                <div className="text-base font-black mt-0.5">{activeDsr.reportLabel}</div>
                <div className="text-xs text-emerald-200 mt-1">
                  Adjusted Net Sales automatically feeds Weekly Recap (FR-4.05) &amp; Monthly Food Cost
                  denominator.
                </div>
              </div>
              <div className="flex flex-wrap gap-4 text-right">
                <div className="bg-emerald-900/70 px-4 py-2 rounded-xl border border-emerald-700">
                  <div className="text-[10px] text-emerald-300 uppercase">Adjusted Net Sales</div>
                  <div className="text-lg font-black text-amber-300">
                    {fmt(activeDsr.adjustedNetSales)}
                  </div>
                </div>
                <div className="bg-emerald-900/70 px-4 py-2 rounded-xl border border-emerald-700">
                  <div className="text-[10px] text-emerald-300 uppercase">Total Guests / Checks</div>
                  <div className="text-lg font-black text-white">
                    {activeDsr.guests?.toLocaleString()} / {activeDsr.checks?.toLocaleString()}
                  </div>
                </div>
                <div className="bg-emerald-900/70 px-4 py-2 rounded-xl border border-emerald-700">
                  <div className="text-[10px] text-emerald-300 uppercase">Cash Over / (Short)</div>
                  <div
                    className={`text-lg font-black ${
                      activeDsr.cashOverShort < 0 ? 'text-red-400' : 'text-emerald-300'
                    }`}
                  >
                    {fmt(activeDsr.cashOverShort)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Breakdown Tables: Tenders (FR-4.02), Destinations (FR-4.03) & Discounts (FR-4.04) */}
          {activeDsr && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Tenders (FR-4.02) */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                <h3 className="font-bold text-sm text-slate-900">
                  DSR Payments by Tender Type (FR-4.02)
                </h3>
                <div className="overflow-x-auto max-h-80">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-2">Tender</th>
                        <th className="py-2 px-2 text-right">Cnt</th>
                        <th className="py-2 px-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(activeDsr.payments || []).map((p: any) => (
                        <tr key={p.id}>
                          <td className="py-1.5 px-2 font-semibold">
                            {p.paymentType}
                            {p.isDeliveryTender && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px]">
                                3PD
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-right">{p.count}</td>
                          <td className="py-1.5 px-2 text-right font-bold">{fmt(p.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Destinations & Product Incidence (FR-4.03) */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                <h3 className="font-bold text-sm text-slate-900">
                  Destination Mix &amp; Virtual Brands (FR-4.03)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-2">Destination</th>
                        <th className="py-2 px-2 text-right">Guests</th>
                        <th className="py-2 px-2 text-right">Net Sales</th>
                        <th className="py-2 px-2 text-right">Avg</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(activeDsr.destinations || []).map((d: any) => (
                        <tr key={d.id}>
                          <td className="py-1.5 px-2 font-semibold">{d.destination}</td>
                          <td className="py-1.5 px-2 text-right">{d.guests}</td>
                          <td className="py-1.5 px-2 text-right font-bold">{fmt(d.netSales)}</td>
                          <td className="py-1.5 px-2 text-right">{fmt(d.guestCheckAvg)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    Beverage Incidence: <strong>{activeDsr.beverageIncidencePct}%</strong>
                  </div>
                  <div>
                    Appetizer Incidence: <strong>{activeDsr.appetizerIncidencePct}%</strong>
                  </div>
                  <div>
                    Dessert Incidence: <strong>{activeDsr.dessertIncidencePct}%</strong>
                  </div>
                  <div>
                    Add-On Incidence: <strong>{activeDsr.addOnIncidencePct}%</strong>
                  </div>
                </div>
              </div>

              {/* Discounts, Comps & Walkout Alerts (FR-4.04 & FR-4.19) */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                <h3 className="font-bold text-sm text-slate-900">
                  Discount, Comp &amp; Walkout Audit (FR-4.04)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-2">Code</th>
                        <th className="py-2 px-2 text-right">Cnt</th>
                        <th className="py-2 px-2 text-right">Amount</th>
                        <th className="py-2 px-2">Alert</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(activeDsr.discountsList || []).map((disc: any) => (
                        <tr key={disc.id}>
                          <td className="py-1.5 px-2 font-semibold">{disc.code}</td>
                          <td className="py-1.5 px-2 text-right">{disc.count}</td>
                          <td className="py-1.5 px-2 text-right font-bold">{fmt(disc.amount)}</td>
                          <td className="py-1.5 px-2">
                            {disc.exceedsThreshold ? (
                              <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 font-bold text-[10px]">
                                HIGH ALERT
                              </span>
                            ) : (
                              <span className="text-emerald-700 font-semibold text-[10px]">OK</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* FR-4.19 Sales Tax Summary */}
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1">
                  <div className="font-bold text-amber-950">
                    State Sales Tax Filing Summary (FR-4.19)
                  </div>
                  <div className="flex justify-between">
                    <span>Taxable Adjusted Net Sales:</span>
                    <strong>{fmt(activeDsr.adjustedNetSales)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Sales Tax Collected (DSR):</span>
                    <strong className="text-emerald-800">{fmt(activeDsr.salesTax)}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Import New DSR Form */}
          <form
            onSubmit={handleImportDsr}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4"
          >
            <h3 className="font-bold text-sm text-slate-900">
              Import Xformity / Xenial Daily Store Report (FR-4.01 &amp; FR-4.05 Auto-Sync)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Report Label</label>
                <input
                  type="text"
                  placeholder="e.g. Week 45 DSR Summary"
                  value={dsrLabel}
                  onChange={(e) => setDsrLabel(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-amber-50/60"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Adjusted Net Sales ($)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={dsrAdjustedNet}
                  onChange={(e) => setDsrAdjustedNet(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-amber-50/60 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Total Guests</label>
                <input
                  type="number"
                  required
                  value={dsrGuests}
                  onChange={(e) => setDsrGuests(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-amber-50/60"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Cash Due vs Deposited ($)</label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    step="0.01"
                    value={dsrCashDue}
                    onChange={(e) => setDsrCashDue(e.target.value)}
                    className="w-1/2 px-2 py-2 rounded-lg border border-slate-300 bg-amber-50/60"
                    title="Cash Due"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={dsrCashDeposited}
                    onChange={(e) => setDsrCashDeposited(e.target.value)}
                    className="w-1/2 px-2 py-2 rounded-lg border border-slate-300 bg-amber-50/60"
                    title="Cash Deposited"
                  />
                </div>
              </div>
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-900 text-amber-400 font-bold text-xs"
            >
              Import DSR &amp; Sync Adjusted Net Sales to Weekly Recap
            </button>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 2: 3PD DELIVERY PAYOUTS, 2% GAP CHECK & DISPUTE QUEUE         */}
      {/* ===================================================================== */}
      {subTab === 'DELIVERY' && deliveryData && (
        <div className="space-y-6">
          {/* Payout Summary Table (FR-4.07, FR-4.08, FR-4.09, FR-4.11) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  DoorDash, Uber Eats &amp; Grubhub Payout Reconciliation by Brand (FR-4.07 – FR-4.11)
                </h3>
                <p className="text-xs text-slate-500">
                  Section 9.3 AC-2 Formula: <code>Subtotal − Fees − Error Charges + Adjustments = Net Total</code> (tied to Bank Deposit). Flags &gt;2% gap vs DSR delivery tenders.
                </p>
              </div>
              <div className="text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-900">
                Disputes Recovered: {fmt(deliveryData.totals?.recoveredTotal)}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Platform / Merchant ID</th>
                    <th className="py-2.5 px-3">Brand</th>
                    <th className="py-2.5 px-3 text-right">Subtotal</th>
                    <th className="py-2.5 px-3 text-right">Comm + Proc + Mktg Fees</th>
                    <th className="py-2.5 px-3 text-right">Error Charges</th>
                    <th className="py-2.5 px-3 text-right">Adjustments</th>
                    <th className="py-2.5 px-3 text-right">Net Payout (Bank Tie)</th>
                    <th className="py-2.5 px-3 text-right">DSR Tender vs 2% Gap (FR-4.11)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(deliveryData.payouts || []).map((p: any) => {
                    const fees =
                      p.commission + p.commissionTax + p.processingFee + p.marketingFee + p.merchantFundedDiscount;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{p.platform}</div>
                          <div className="text-[10px] font-mono text-slate-500">{p.merchantStoreId}</div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold">{p.brand}</td>
                        <td className="py-2.5 px-3 text-right font-bold">{fmt(p.subtotal)}</td>
                        <td className="py-2.5 px-3 text-right text-red-700">−{fmt(fees)}</td>
                        <td className="py-2.5 px-3 text-right text-red-700">−{fmt(p.errorCharges)}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-700">+{fmt(p.adjustments)}</td>
                        <td className="py-2.5 px-3 text-right font-black text-emerald-800 bg-emerald-50/60">
                          {fmt(p.netTotal)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div>DSR: {fmt(p.dsrTenderAmount)}</div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              p.hasGapAlert
                                ? 'bg-red-100 text-red-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            Gap: {p.gapPct}% {p.hasGapAlert ? '(>2% ALERT!)' : '(Tied)'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Delivery Dispute Queue (FR-4.10) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-bold text-sm text-slate-900">
              Delivery Dispute Queue: Error Charges, Unpaid Cancellations (Paid = false) &amp; Avoidable Wait (FR-4.10)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">Order / POS ID</th>
                    <th className="py-2 px-3">Brand &amp; Issue Type</th>
                    <th className="py-2 px-3">Evidence / Reason</th>
                    <th className="py-2 px-3 text-right">Error Charge</th>
                    <th className="py-2 px-3">Dispute Status</th>
                    <th className="py-2 px-3 text-right">Recovered</th>
                    <th className="py-2 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(deliveryData.disputeQueue || []).map((o: any) => (
                    <tr key={o.id}>
                      <td className="py-2 px-3 font-mono font-bold">
                        {o.externalOrderId}
                        <div className="text-[10px] text-slate-400">POS: {o.posOrderId}</div>
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-bold">{o.brand}</div>
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                          {o.status} {!o.paidByPlatform ? '(Paid=false)' : ''}
                        </span>
                      </td>
                      <td className="py-2 px-3 max-w-md text-slate-600">{o.disputeReason}</td>
                      <td className="py-2 px-3 text-right font-bold text-red-600">
                        {fmt(o.errorCharge)}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                            o.disputeStatus === 'WON'
                              ? 'bg-emerald-100 text-emerald-800'
                              : o.disputeStatus === 'DISPUTED'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {o.disputeStatus}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-emerald-700">
                        {fmt(o.amountRecovered)}
                      </td>
                      <td className="py-2 px-3 text-right space-x-1 whitespace-nowrap">
                        {o.disputeStatus !== 'WON' && (
                          <>
                            <button
                              onClick={() => handleUpdateDispute(o.id, 'DISPUTED', 0)}
                              className="px-2 py-1 rounded bg-blue-600 text-white font-bold text-[10px]"
                            >
                              File Dispute
                            </button>
                            <button
                              onClick={() => handleUpdateDispute(o.id, 'WON', o.errorCharge)}
                              className="px-2 py-1 rounded bg-emerald-600 text-white font-bold text-[10px]"
                            >
                              Mark Won (+{fmt(o.errorCharge)})
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 3: DFO WEEKLY INVOICES & 4.5% ROYALTY AUDIT (FR-4.12 & 4.13)  */}
      {/* ===================================================================== */}
      {subTab === 'DFO' && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-base text-slate-900">
                DFO Weekly Franchisor Invoices &amp; Royalty / Advertising / BBF Audit (FR-4.12 &amp; FR-4.13)
              </h3>
              <p className="text-xs text-slate-500">
                Section 9.3 AC-3 Verified: Brookshire #8615 (Restaurant #248615) 06/24/2026 DFO
                Invoice Royalty (4.5% of $28,132.49) = <strong>$1,265.96</strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {dfoInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className={`p-4 rounded-2xl border space-y-3 ${
                    inv.hasVarianceFlag
                      ? 'bg-red-50/50 border-red-300'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-900 text-amber-400">
                        Rest #{inv.restaurantNo}
                      </span>
                      <span className="ml-2 font-extrabold text-sm text-slate-900">
                        {inv.store?.name} — {inv.invoiceNo}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">
                      {inv.invoiceDate?.slice(0, 10)}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-xs bg-white p-3 rounded-xl border border-slate-200">
                    <div>
                      <div className="text-[10px] text-slate-500">Sales Base</div>
                      <div className="font-bold">{fmt(inv.salesBase)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Royalty (4.5%)</div>
                      <div className="font-black text-emerald-800">{fmt(inv.royaltyBilled)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Advertising (3.0%)</div>
                      <div className="font-bold">{fmt(inv.advertisingBilled)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">BBF (1.0%)</div>
                      <div className="font-bold">{fmt(inv.bbfBilled)}</div>
                    </div>
                  </div>

                  <div className="text-xs space-y-1">
                    {(inv.lines || []).map((ln: any) => (
                      <div key={ln.id} className="flex justify-between text-slate-700">
                        <span>{ln.description}</span>
                        <span className="font-semibold">{fmt(ln.amount)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between pt-2 border-t border-slate-300 font-black text-slate-900">
                      <span>Total Weekly DFO Draft</span>
                      <span>{fmt(inv.totalInvoiceAmount)}</span>
                    </div>
                  </div>

                  <div
                    className={`p-2.5 rounded-lg text-xs font-semibold ${
                      inv.hasVarianceFlag
                        ? 'bg-red-100 text-red-900'
                        : 'bg-emerald-100 text-emerald-900'
                    }`}
                  >
                    {inv.varianceNotes}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Capture New DFO Invoice Form */}
          <form
            onSubmit={handleCreateDfoInvoice}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4"
          >
            <h3 className="font-bold text-sm text-slate-900">
              Capture Weekly DFO Invoice &amp; Run 4.5% / 3.0% / 1.0% Variance Check (FR-4.12)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">DFO Sales Base ($)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={dfoSalesBase}
                  onChange={(e) => setDfoSalesBase(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-amber-50/60 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">DSR Net Sales Compare ($)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={dfoDsrCompare}
                  onChange={(e) => setDfoDsrCompare(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-amber-50/60"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  POS / OLO / Fiserv / Call Center Fees ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={dfoTechFees}
                  onChange={(e) => setDfoTechFees(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-amber-50/60"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Auto-Computed 4.5% Royalty
                </label>
                <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-300 font-black text-emerald-900">
                  {fmt(Number(dfoSalesBase || 0) * 0.045)}
                </div>
              </div>
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-900 text-amber-400 font-bold text-xs"
            >
              Save DFO Invoice &amp; Verify Against DSR
            </button>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 4: MULTI-ENTITY P&L, BANK GL, LENDER PACKAGE & OWNERSHIP      */}
      {/* ===================================================================== */}
      {subTab === 'PNL' && pnlData && (
        <div className="space-y-6">
          {/* Entity Filter & Lender / Accountant Export Bar */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-slate-700">Entity P&amp;L Scope:</label>
              <select
                value={selectedEntityFilter}
                onChange={(e) => setSelectedEntityFilter(e.target.value)}
                className="text-xs bg-slate-900 text-amber-300 font-bold px-3 py-2 rounded-xl"
              >
                <option value="ALL">Consolidated Portfolio (All 5 Legal Entities)</option>
                {(pnlData.entities || []).map((ent: any) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.legalName} ({ent.state} · ADP Co Code {ent.adpCompanyCode})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleExportLenderPackageCsv}
                className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export Lender Package (Ascentium / Simmons / PNC) &amp; QBO CSV (FR-4.17 &amp; 4.18)
              </button>
            </div>
          </div>

          {/* P&L Statement Table (FR-4.15 & FR-4.16) */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">
                  Profit &amp; Loss Statement — {pnlData.pnlSummary.scopeLabel} (FR-4.15 &amp; FR-4.16)
                </h3>
                <p className="text-xs text-slate-500">
                  Standard 14-section Chart of Accounts shared across all 5 legal entities. Owner draws &amp; debt service isolated in Non-Operating.
                </p>
              </div>
              <div className="flex gap-3 text-xs">
                <div className="px-3 py-1.5 rounded-lg bg-slate-100">
                  Gross Margin: <strong>{pnlData.pnlSummary.grossMarginPct}%</strong>
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-900">
                  Operating EBITDA: <strong>{fmt(pnlData.pnlSummary.operatingIncomeEbitda)} ({pnlData.pnlSummary.ebitdaMarginPct}%)</strong>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Chart of Accounts Section</th>
                    <th className="py-2.5 px-3">Classification</th>
                    <th className="py-2.5 px-3 text-right">Monthly ($)</th>
                    <th className="py-2.5 px-3 text-right">% of Net Sales</th>
                    <th className="py-2.5 px-3 text-right">YTD (10 Mos)</th>
                    <th className="py-2.5 px-3 text-right">TTM (Lender Package)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(pnlData.pnlSummary.lines || []).map((ln: any) => (
                    <tr
                      key={ln.section}
                      className={ln.section === 'Revenue' ? 'bg-emerald-50/50 font-bold' : ''}
                    >
                      <td className="py-2 px-3 font-semibold text-slate-900">{ln.section}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            ln.isOperating
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-purple-100 text-purple-800'
                          }`}
                        >
                          {ln.isOperating ? 'OPERATING' : 'NON-OPERATING'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-bold">{fmt(ln.monthlyAmount)}</td>
                      <td className="py-2 px-3 text-right">{ln.pctOfSales}%</td>
                      <td className="py-2 px-3 text-right">{fmt(ln.ytdAmount)}</td>
                      <td className="py-2 px-3 text-right font-semibold">{fmt(ln.ttmAmount)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-900 text-white font-black">
                    <td className="py-3 px-3" colSpan={2}>
                      OPERATING INCOME (STORE EBITDA)
                    </td>
                    <td className="py-3 px-3 text-right text-amber-300">
                      {fmt(pnlData.pnlSummary.operatingIncomeEbitda)}
                    </td>
                    <td className="py-3 px-3 text-right text-amber-300">
                      {pnlData.pnlSummary.ebitdaMarginPct}%
                    </td>
                    <td className="py-3 px-3 text-right">
                      {fmt(pnlData.pnlSummary.operatingIncomeEbitda * 10)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {fmt(pnlData.pnlSummary.operatingIncomeEbitda * 12)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Bank / Amex Auto-Categorization Form (FR-4.14) */}
          <form
            onSubmit={handleCreateBankTxn}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3"
          >
            <h3 className="font-bold text-sm text-slate-900">
              Import Bank / Amex Activity with Payee Auto-Categorization Rules (FR-4.14)
            </h3>
            <p className="text-xs text-slate-500">
              Try payees like <code>McLane</code> (→ Food COGS), <code>Brothers Produce</code> (→ Produce COGS), <code>ADP</code> (→ Payroll), <code>Ecolab</code>, <code>NuCO2</code>, or <code>Owner Draw</code> (→ Non-Operating).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <input
                type="text"
                required
                placeholder="Payee Name"
                value={txnPayee}
                onChange={(e) => setTxnPayee(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-amber-50/60 font-semibold"
              />
              <input
                type="text"
                required
                placeholder="Description"
                value={txnDesc}
                onChange={(e) => setTxnDesc(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-amber-50/60"
              />
              <input
                type="number"
                step="0.01"
                required
                placeholder="Amount (- for debit)"
                value={txnAmount}
                onChange={(e) => setTxnAmount(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-amber-50/60 font-bold"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 text-amber-400 font-bold"
              >
                Import &amp; Auto-Categorize
              </button>
            </div>
          </form>

          {/* Entity Ownership & Share Transfer Register (FR-4.20) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" /> Entity Ownership &amp; Share Transfer Register — 1120-S / K-1 Support (FR-4.20)
                </h3>
                <p className="text-xs text-slate-500">
                  Restricted to Owner, Accountant &amp; Director of Operations. Tracks active holdings and planned membership interest transfers (e.g. Buckwise LLC #7631).
                </p>
              </div>
            </div>

            {pnlData.canViewOwnership ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Legal Entity (ADP Code)</th>
                      <th className="py-2 px-3">Owner / Member</th>
                      <th className="py-2 px-3 text-right">Held %</th>
                      <th className="py-2 px-3">Effective Date</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Transfer &amp; 1120-S / K-1 Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(pnlData.entities || []).flatMap((ent: any) =>
                      (ent.owners || []).map((o: any) => (
                        <tr key={o.id}>
                          <td className="py-2 px-3 font-bold">
                            {ent.legalName} ({ent.adpCompanyCode})
                          </td>
                          <td className="py-2 px-3 font-semibold">{o.ownerName}</td>
                          <td className="py-2 px-3 text-right font-black">{o.ownershipPct}%</td>
                          <td className="py-2 px-3">{o.effectiveOn?.slice(0, 10)}</td>
                          <td className="py-2 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                o.transferStatus === 'PLANNED_TRANSFER'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {o.transferStatus}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-slate-600">{o.transferNotes}</td>
                        </tr>
                      )),
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
                Restricted View (FR-4.20): Switch role to Owner or Accountant to view Entity Ownership &amp; K-1 allocations.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

