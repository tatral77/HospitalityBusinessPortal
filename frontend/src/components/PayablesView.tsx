'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Ban, CheckCircle2, DollarSign, Eye, FileText, Hourglass, RefreshCw, Send, Upload } from 'lucide-react';
import { apiFetch, apiOpen, apiUpload, can } from '@/lib/api';
import {
  Card,
  EmptyRow,
  Field,
  Modal,
  StatCard,
  StatusBadge,
  SubTabs,
  btnAccent,
  btnDanger,
  btnGhost,
  btnPrimary,
  btnSuccess,
  fmtDate,
  fmtMoney,
  inputCls,
  theadCls,
  thCls,
  toDateInputValue,
  useReasonPrompt,
} from './ui';

type Sub = 'INVOICES' | 'AGING';

export default function PayablesView({
  user,
  stores,
  selectedStoreId,
  showMessage,
  openInvoiceId,
  onInvoiceOpened,
}: {
  user: any;
  stores: any[];
  selectedStoreId: string;
  showMessage: (type: 'ok' | 'err', text: string) => void;
  openInvoiceId?: string | null;
  onInvoiceOpened?: () => void;
}) {
  const [sub, setSub] = useState<Sub>('INVOICES');
  const [storeFilter, setStoreFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [invoices, setInvoices] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [aging, setAging] = useState<any>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);

  async function loadInvoices() {
    try {
      setInvoices(await apiFetch(`/invoices?storeId=${storeFilter}&status=${statusFilter}`));
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }
  async function loadAging() {
    try {
      setAging(await apiFetch(`/invoices/ap-aging?storeId=${storeFilter}`));
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }

  useEffect(() => {
    apiFetch('/master-data/vendors').then(setVendors).catch(() => undefined);
  }, []);
  useEffect(() => {
    loadInvoices();
    loadAging();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeFilter, statusFilter]);
  useEffect(() => {
    if (openInvoiceId) {
      setDetailId(openInvoiceId);
      onInvoiceOpened?.();
    }
  }, [openInvoiceId, onInvoiceOpened]);

  const counts = invoices.reduce(
    (acc, i) => {
      acc[i.status] = (acc[i.status] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const refreshAll = () => {
    loadInvoices();
    loadAging();
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Awaiting review" value={counts.UPLOADED || 0} tone={counts.UPLOADED ? 'warn' : 'default'} hint="Uploaded, not yet checked" />
        <StatCard label="Reviewed — ready to post" value={counts.REVIEWED || 0} />
        <StatCard label="Open payables" value={aging ? fmtMoney(aging.totals.total) : '—'} hint={aging ? `${aging.invoices.length} posted, unpaid invoice(s)` : undefined} />
        <StatCard label="Past due (30+ days)" value={aging ? fmtMoney(aging.totals.d31_60 + aging.totals.d61_90 + aging.totals.d90_plus) : '—'} tone={aging && aging.totals.d31_60 + aging.totals.d61_90 + aging.totals.d90_plus > 0 ? 'bad' : 'default'} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SubTabs<Sub>
          value={sub}
          onChange={setSub}
          tabs={[
            { key: 'INVOICES', label: 'Vendor Invoices', icon: FileText, badge: counts.UPLOADED },
            { key: 'AGING', label: 'AP Aging', icon: Hourglass },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <select value={storeFilter} onChange={(e) => setStoreFilter(e.target.value)} className="text-xs border border-slate-300 rounded-lg px-2 py-1.5 bg-white">
            <option value="ALL">All my stores</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>#{s.storeNo} {s.city}</option>
            ))}
          </select>
          <button onClick={refreshAll} className={btnGhost}><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
          {can(user, 'invoice.upload') && (
            <button onClick={() => setShowUpload(true)} className={btnAccent}><Upload className="w-3.5 h-3.5" /> Upload invoice</button>
          )}
        </div>
      </div>

      {sub === 'INVOICES' && (
        <Card
          title="Vendor Invoices & Credits"
          subtitle="Uploaded PDFs/CSVs wait for review. Only POSTED and PAID invoices count in the weekly recap and food cost."
          padded={false}
          actions={
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="text-xs border border-slate-300 rounded-lg px-2 py-1.5">
              {['ALL', 'UPLOADED', 'REVIEWED', 'POSTED', 'PAID', 'VOID'].map((s) => (
                <option key={s} value={s}>{s === 'ALL' ? 'All statuses' : s}</option>
              ))}
            </select>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className={theadCls}>
                <tr>
                  <th className={thCls}>Date</th>
                  <th className={thCls}>Store</th>
                  <th className={thCls}>Vendor</th>
                  <th className={thCls}>Invoice #</th>
                  <th className={thCls}>Type</th>
                  <th className={thCls}>Source</th>
                  <th className={`${thCls} text-right`}>Total</th>
                  <th className={`${thCls} text-right`}>Food</th>
                  <th className={thCls}>Due</th>
                  <th className={thCls}>Status</th>
                  <th className={thCls}></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {invoices.length === 0 && <EmptyRow cols={11} text="No invoices match these filters." />}
                {invoices.map((inv) => {
                  const overdue = inv.status === 'POSTED' && inv.dueDate && new Date(inv.dueDate) < new Date();
                  const warnings = Array.isArray(inv.parseWarnings) ? inv.parseWarnings.length : 0;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => setDetailId(inv.id)}>
                      <td className="py-2.5 px-3 whitespace-nowrap">{fmtDate(inv.date)}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">#{inv.store?.storeNo}</td>
                      <td className="py-2.5 px-3 font-semibold">{inv.vendorName}</td>
                      <td className="py-2.5 px-3 font-mono">{inv.invoiceNo}</td>
                      <td className="py-2.5 px-3">{inv.type}</td>
                      <td className="py-2.5 px-3 text-slate-500">{inv.source.replace('_', ' ')}</td>
                      <td className="py-2.5 px-3 text-right font-bold">{fmtMoney(inv.total)}</td>
                      <td className="py-2.5 px-3 text-right">{fmtMoney(inv.foodAmount)}</td>
                      <td className={`py-2.5 px-3 whitespace-nowrap ${overdue ? 'text-red-700 font-bold' : ''}`}>{fmtDate(inv.dueDate)}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <StatusBadge status={inv.status} />
                        {warnings > 0 && inv.status === 'UPLOADED' && (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 inline ml-1" aria-label={`${warnings} warning(s)`} />
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right"><Eye className="w-3.5 h-3.5 text-slate-400 inline" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {sub === 'AGING' && aging && (
        <Card title="Accounts Payable Aging" subtitle={`Posted, unpaid invoices by days past due · as of ${aging.asOf}`} padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className={theadCls}>
                <tr>
                  <th className={thCls}>Vendor</th>
                  <th className={`${thCls} text-right`}>Invoices</th>
                  <th className={`${thCls} text-right`}>Current</th>
                  <th className={`${thCls} text-right`}>1–30</th>
                  <th className={`${thCls} text-right`}>31–60</th>
                  <th className={`${thCls} text-right`}>61–90</th>
                  <th className={`${thCls} text-right`}>90+</th>
                  <th className={`${thCls} text-right`}>Total due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {aging.vendors.length === 0 && <EmptyRow cols={8} text="No open payables." />}
                {aging.vendors.map((v: any) => (
                  <tr key={v.vendorName}>
                    <td className="py-2.5 px-3 font-semibold">{v.vendorName}</td>
                    <td className="py-2.5 px-3 text-right">{v.invoiceCount}</td>
                    <td className="py-2.5 px-3 text-right">{fmtMoney(v.current)}</td>
                    <td className="py-2.5 px-3 text-right">{fmtMoney(v.d1_30)}</td>
                    <td className={`py-2.5 px-3 text-right ${v.d31_60 ? 'text-amber-700 font-bold' : ''}`}>{fmtMoney(v.d31_60)}</td>
                    <td className={`py-2.5 px-3 text-right ${v.d61_90 ? 'text-red-700 font-bold' : ''}`}>{fmtMoney(v.d61_90)}</td>
                    <td className={`py-2.5 px-3 text-right ${v.d90_plus ? 'text-red-700 font-black' : ''}`}>{fmtMoney(v.d90_plus)}</td>
                    <td className="py-2.5 px-3 text-right font-black">{fmtMoney(v.total)}</td>
                  </tr>
                ))}
              </tbody>
              {aging.vendors.length > 0 && (
                <tfoot className="bg-slate-50 font-black border-t border-slate-200">
                  <tr>
                    <td className="py-2.5 px-3">TOTAL</td>
                    <td className="py-2.5 px-3 text-right">{aging.invoices.length}</td>
                    <td className="py-2.5 px-3 text-right">{fmtMoney(aging.totals.current)}</td>
                    <td className="py-2.5 px-3 text-right">{fmtMoney(aging.totals.d1_30)}</td>
                    <td className="py-2.5 px-3 text-right">{fmtMoney(aging.totals.d31_60)}</td>
                    <td className="py-2.5 px-3 text-right">{fmtMoney(aging.totals.d61_90)}</td>
                    <td className="py-2.5 px-3 text-right">{fmtMoney(aging.totals.d90_plus)}</td>
                    <td className="py-2.5 px-3 text-right">{fmtMoney(aging.totals.total)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </Card>
      )}

      {showUpload && (
        <UploadModal
          stores={stores}
          vendors={vendors}
          defaultStoreId={storeFilter !== 'ALL' ? storeFilter : selectedStoreId}
          onClose={() => setShowUpload(false)}
          onUploaded={(inv) => {
            setShowUpload(false);
            refreshAll();
            setDetailId(inv.id);
          }}
          showMessage={showMessage}
        />
      )}
      {detailId && (
        <InvoiceDetail id={detailId} user={user} onClose={() => setDetailId(null)} onChanged={refreshAll} showMessage={showMessage} />
      )}
    </div>
  );
}

function UploadModal({
  stores,
  vendors,
  defaultStoreId,
  onClose,
  onUploaded,
  showMessage,
}: {
  stores: any[];
  vendors: any[];
  defaultStoreId: string;
  onClose: () => void;
  onUploaded: (inv: any) => void;
  showMessage: (type: 'ok' | 'err', text: string) => void;
}) {
  const [storeId, setStoreId] = useState(defaultStoreId || stores[0]?.id || '');
  const [vendorName, setVendorName] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [date, setDate] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    try {
      const inv = await apiUpload('/invoices/upload', file, { storeId, vendorName, invoiceNo, date });
      const w = Array.isArray(inv.parseWarnings) ? inv.parseWarnings.length : 0;
      showMessage('ok', `Invoice ${inv.invoiceNo} uploaded with ${inv.lines.length} line(s)${w ? ` and ${w} item(s) to check` : ''}.`);
      onUploaded(inv);
    } catch (err: any) {
      showMessage('err', err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Upload vendor invoice" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-xs text-slate-500">
          Upload the invoice PDF or a CSV export. <strong>McLane</strong> invoices and credit memos are recognized automatically, with totals and the
          food / non-food split taken from McLane&apos;s GL summary. For <strong>produce</strong> invoices, choose the produce vendor below — the vendor
          name is not printed on the PDF. Leave the other fields blank to use what is read from the file.
        </p>
        <Field label="Store">
          <select required value={storeId} onChange={(e) => setStoreId(e.target.value)} className={inputCls}>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>#{s.storeNo} — {s.city}, {s.state}</option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Vendor">
            <select value={vendorName} onChange={(e) => setVendorName(e.target.value)} className={inputCls}>
              <option value="">Detect from file</option>
              {vendors.map((v) => (
                <option key={v.id} value={v.name}>{v.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Invoice # (optional)">
            <input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className={inputCls} />
          </Field>
        </div>
        <Field label="Invoice date (optional)">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </Field>
        <div
          className="border-2 border-dashed border-slate-300 rounded-xl p-5 text-center cursor-pointer hover:border-amber-400 hover:bg-amber-50/40"
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) setFile(f);
          }}
        >
          <Upload className="w-5 h-5 text-slate-400 mx-auto" />
          <div className="text-xs font-semibold text-slate-700 mt-1">{file ? file.name : 'Drop a PDF or CSV here, or click to choose'}</div>
          <div className="text-[11px] text-slate-400">Up to 10 MB</div>
          <input ref={input} type="file" accept=".pdf,.csv,application/pdf,text/csv" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnGhost}>Cancel</button>
          <button type="submit" disabled={!file || busy} className={btnPrimary}>
            <Upload className="w-3.5 h-3.5" /> {busy ? 'Reading invoice…' : 'Upload & read'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function InvoiceDetail({
  id,
  user,
  onClose,
  onChanged,
  showMessage,
}: {
  id: string;
  user: any;
  onClose: () => void;
  onChanged: () => void;
  showMessage: (type: 'ok' | 'err', text: string) => void;
}) {
  const [inv, setInv] = useState<any>(null);
  const [edit, setEdit] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const [payMethod, setPayMethod] = useState('ACH Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const reason = useReasonPrompt();
  const [weeks, setWeeks] = useState<any[]>([]);
  const [weekChoice, setWeekChoice] = useState<string>('');

  useEffect(() => {
    apiFetch(`/master/weeks?year=${new Date().getFullYear()}`).then(setWeeks).catch(() => undefined);
  }, []);
  useEffect(() => {
    setWeekChoice(inv?.weekId || '');
  }, [inv?.weekId]);

  async function changeWeek() {
    const counts = inv.status === 'POSTED' || inv.status === 'PAID';
    let why: string | null = '';
    if (counts) {
      why = await reason.ask(weekChoice ? 'Move invoice to another week' : 'Remove invoice from its week');
      if (!why) return;
    }
    await act('/week', { weekId: weekChoice || null, reason: why }, weekChoice ? 'Invoice moved to the selected week.' : 'Invoice removed from its week.');
  }

  async function load() {
    try {
      const data = await apiFetch(`/invoices/${id}`);
      setInv(data);
      setEdit({
        vendorName: data.vendorName,
        invoiceNo: data.invoiceNo,
        date: toDateInputValue(data.date),
        total: data.total,
        foodAmount: data.foodAmount,
        termsDays: data.termsDays,
        reasonCode: data.reasonCode || '',
      });
    } catch (e: any) {
      showMessage('err', e.message);
      onClose();
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function act(path: string, body?: any, ok?: string) {
    setBusy(true);
    try {
      const data = await apiFetch(`/invoices/${id}${path}`, { method: path ? 'POST' : 'PATCH', body: JSON.stringify(body || {}) });
      setInv(data);
      if (ok) showMessage('ok', ok);
      onChanged();
    } catch (e: any) {
      showMessage('err', e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!inv) return null;
  const editable = ['UPLOADED', 'REVIEWED'].includes(inv.status) && can(user, 'invoice.review');
  const warnings: string[] = Array.isArray(inv.parseWarnings) ? inv.parseWarnings : [];
  const variance = inv.priceVariance;

  return (
    <Modal
      wide
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-amber-500" /> {inv.vendorName} {inv.type === 'CREDIT' ? 'credit' : 'invoice'} {inv.invoiceNo}
          <StatusBadge status={inv.status} />
        </span>
      }
    >
      <div className="space-y-4">
        {warnings.length > 0 && inv.status !== 'VOID' && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs space-y-1">
            <div className="font-bold flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> Check before posting</div>
            <ul className="list-disc pl-5">
              {warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
        {inv.status === 'VOID' && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">Voided {fmtDate(inv.voidedAt)}: {inv.voidReason}</div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="Vendor">
            <input disabled={!editable} value={edit.vendorName || ''} onChange={(e) => setEdit({ ...edit, vendorName: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Invoice #">
            <input disabled={!editable} value={edit.invoiceNo || ''} onChange={(e) => setEdit({ ...edit, invoiceNo: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Invoice date">
            <input type="date" disabled={!editable} value={edit.date || ''} onChange={(e) => setEdit({ ...edit, date: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Total">
            <input type="number" step="0.01" disabled={!editable} value={edit.total ?? ''} onChange={(e) => setEdit({ ...edit, total: e.target.value })} className={`${inputCls} font-bold`} />
          </Field>
          <Field label={`Food portion${inv.miscAmount ? ` · non-food ${fmtMoney(inv.nonFoodAmount)} · misc ${fmtMoney(inv.miscAmount)}` : ` · non-food ${fmtMoney(inv.nonFoodAmount)}`}`}>
            <input type="number" step="0.01" disabled={!editable} value={edit.foodAmount ?? ''} onChange={(e) => setEdit({ ...edit, foodAmount: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Terms (days)" hint={`Due ${fmtDate(inv.dueDate)}`}>
            <input type="number" disabled={!editable} value={edit.termsDays ?? ''} onChange={(e) => setEdit({ ...edit, termsDays: e.target.value })} className={inputCls} />
          </Field>
        </div>
        {inv.type === 'CREDIT' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-amber-50/60 border border-amber-200">
            <Field label="Credit reason">
              <select
                disabled={!editable}
                value={edit.reasonCode || ''}
                onChange={(e) => setEdit({ ...edit, reasonCode: e.target.value })}
                className={inputCls}
              >
                <option value="">Choose…</option>
                {['Add On', 'Damaged', 'Refusal', 'Route Return Shortage', 'Spoilage', 'Shortage', 'Mispick'].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Field>
            {inv.originalInvoiceNo && (
              <div className="text-xs text-slate-600 self-end pb-1.5">
                Adjusts invoice <strong className="font-mono">{inv.originalInvoiceNo}</strong>
              </div>
            )}
          </div>
        )}

        {inv.glSummary?.rows?.length > 0 && (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-bold flex flex-wrap gap-x-4 justify-between">
              <span>
                McLane GL summary
                {inv.glSummary.linesMatched && (
                  <span className="ml-2 font-normal text-slate-500">
                    · {inv.glSummary.linesMatched.reconciled} of {inv.glSummary.linesMatched.groups} GL groups match the item lines to the cent
                  </span>
                )}
              </span>
              <span className="font-semibold text-slate-600">
                Food {fmtMoney(inv.glSummary.food)} · Non-food {fmtMoney(inv.glSummary.nonFood)} · Misc {fmtMoney(inv.glSummary.misc)}
              </span>
            </div>
            <div className="max-h-48 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-500 uppercase">
                  <tr>
                    <th className="py-1.5 px-3">GL</th>
                    <th className="py-1.5 px-3">Name</th>
                    <th className="py-1.5 px-3 text-right">Amount</th>
                    <th className="py-1.5 px-3 text-right">Tax</th>
                    <th className="py-1.5 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inv.glSummary.rows.map((r: any, i: number) => (
                    <tr key={`${r.code}-${i}`}>
                      <td className="py-1 px-3 font-mono">{r.code}</td>
                      <td className="py-1 px-3">{r.name || <span className="text-amber-700 font-semibold">No label</span>}</td>
                      <td className="py-1 px-3 text-right">{fmtMoney(r.amount)}</td>
                      <td className="py-1 px-3 text-right">{fmtMoney(r.tax)}</td>
                      <td className="py-1 px-3 text-right font-bold">{fmtMoney(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 font-black border-t border-slate-200">
                  <tr>
                    <td className="py-1.5 px-3" colSpan={2}>Account Totals</td>
                    <td className="py-1.5 px-3 text-right">{fmtMoney(inv.glSummary.accountTotals?.amount)}</td>
                    <td className="py-1.5 px-3 text-right">{fmtMoney(inv.glSummary.accountTotals?.tax)}</td>
                    <td className="py-1.5 px-3 text-right">{fmtMoney(inv.glSummary.accountTotals?.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
          <span>Store #{inv.store?.storeNo} {inv.store?.city}</span>
          {inv.customerNumber && <span>Customer #{inv.customerNumber}</span>}
          {inv.deliveryDate && <span>Delivered {fmtDate(inv.deliveryDate)}</span>}
          <span>Week: {inv.week?.label || 'not in any week'}</span>
          <span>Source: {inv.source.replace('_', ' ')}</span>
          {inv.reviewedAt && <span>Reviewed {fmtDate(inv.reviewedAt)}</span>}
          {inv.postedAt && <span>Posted {fmtDate(inv.postedAt)}</span>}
          {inv.paidAt && <span>Paid {fmtDate(inv.paidAt)} · {inv.paymentMethod} {inv.paymentRef}</span>}
        </div>

        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-bold flex justify-between">
            <span>Item lines ({inv.lines.length})</span>
            {variance?.flaggedCount > 0 && (
              <span className="text-red-700">{variance.flaggedCount} price change(s) over {variance.thresholdPct}% · impact {fmtMoney(variance.totalDollarImpact)}</span>
            )}
          </div>
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-500 uppercase">
                <tr>
                  <th className="py-1.5 px-3">Item #</th>
                  <th className="py-1.5 px-3">Description</th>
                  <th className="py-1.5 px-3">Category</th>
                  <th className="py-1.5 px-3 text-right">Shipped</th>
                  <th className="py-1.5 px-3 text-right">Unit price</th>
                  <th className="py-1.5 px-3 text-right">Order guide</th>
                  <th className="py-1.5 px-3 text-right">Extended</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {inv.lines.length === 0 && <EmptyRow cols={7} text="No item lines (header-only invoice)." />}
                {inv.lines.map((l: any) => {
                  const v = variance?.lines.find((x: any) => x.lineId === l.id);
                  return (
                    <tr key={l.id} className={v?.flagged ? 'bg-red-50/60' : ''}>
                      <td className="py-1.5 px-3 font-mono">{l.vendorItemNo || l.item?.vendorItemNo || '—'}</td>
                      <td className="py-1.5 px-3">
                        {l.description || l.item?.description}
                        {!l.itemId && <span className="ml-1 text-[10px] font-bold text-amber-700">NOT IN GUIDE</span>}
                      </td>
                      <td className="py-1.5 px-3 whitespace-nowrap">
                        {l.category ? (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              l.category === 'FOOD' ? 'bg-emerald-100 text-emerald-800' : l.category === 'NON_FOOD' ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {l.category === 'NON_FOOD' ? 'Non-food' : l.category === 'FOOD' ? 'Food' : 'Misc'}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                        {l.glCode && <span className="ml-1 text-[10px] text-slate-400 font-mono">{l.glCode}</span>}
                      </td>
                      <td className="py-1.5 px-3 text-right whitespace-nowrap">
                        {l.qtyShipped}
                        {l.unitOfMeasure && <span className="text-slate-400"> {l.unitOfMeasure}</span>}
                      </td>
                      <td className="py-1.5 px-3 text-right">{fmtMoney(l.unitPrice)}</td>
                      <td className="py-1.5 px-3 text-right text-slate-500">
                        {l.item ? fmtMoney(l.item.casePrice) : '—'}
                        {v?.flagged && <span className="ml-1 font-bold text-red-700">{v.pct > 0 ? '+' : ''}{v.pct}%</span>}
                      </td>
                      <td className="py-1.5 px-3 text-right font-bold">{fmtMoney(l.extended)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {inv.attachments?.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {inv.attachments.map((a: any) => (
              <button key={a.id} onClick={() => apiOpen(`/attachments/${a.id}/download`).catch((e) => showMessage('err', e.message))} className={btnGhost}>
                <Eye className="w-3.5 h-3.5" /> {a.fileName}
              </button>
            ))}
          </div>
        )}

        {inv.status !== 'VOID' && can(user, 'invoice.review', 'invoice.post') && (
          <div className="flex flex-wrap items-end gap-2 p-3 rounded-xl border border-slate-200">
            <Field label="Denny's week this invoice belongs to">
              <select value={weekChoice} onChange={(e) => setWeekChoice(e.target.value)} className={`${inputCls} min-w-[16rem]`}>
                <option value="">Not in any week (removed)</option>
                {weeks.map((w) => (
                  <option key={w.id} value={w.id}>{w.label}</option>
                ))}
              </select>
            </Field>
            <button disabled={busy || weekChoice === (inv.weekId || '')} onClick={changeWeek} className={btnGhost}>
              {weekChoice ? 'Change week' : 'Remove from week'}
            </button>
          </div>
        )}

        {inv.status === 'POSTED' && can(user, 'invoice.pay') && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 items-end">
            <Field label="Payment method">
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className={inputCls}>
                <option>ACH Bank Transfer</option>
                <option>Check</option>
                <option>Corporate Card</option>
                <option>Vendor Auto-Draft</option>
              </select>
            </Field>
            <Field label="Reference">
              <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Check # / ACH trace" className={inputCls} />
            </Field>
            <Field label="Paid on">
              <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className={inputCls} />
            </Field>
            <button disabled={busy} onClick={() => act('/pay', { paymentMethod: payMethod, paymentRef: payRef, paidOn: payDate }, 'Payment recorded.')} className={btnSuccess}>
              <DollarSign className="w-3.5 h-3.5" /> Record payment
            </button>
          </div>
        )}

        <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-slate-200">
          <div>
            {inv.status !== 'VOID' && can(user, 'invoice.void') && (
              <button
                disabled={busy}
                onClick={async () => {
                  const r = await reason.ask(`Void invoice ${inv.invoiceNo}`);
                  if (r) act('/void', { reason: r }, 'Invoice voided.');
                }}
                className={btnDanger}
              >
                <Ban className="w-3.5 h-3.5" /> Void
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {editable && (
              <button disabled={busy} onClick={() => act('', edit, 'Invoice updated.')} className={btnGhost}>Save changes</button>
            )}
            {inv.status === 'UPLOADED' && can(user, 'invoice.review') && (
              <button disabled={busy} onClick={() => act('/review', undefined, 'Marked reviewed.')} className={btnPrimary}>
                <CheckCircle2 className="w-3.5 h-3.5" /> Mark reviewed
              </button>
            )}
            {['UPLOADED', 'REVIEWED'].includes(inv.status) && can(user, 'invoice.post') && (
              <button disabled={busy} onClick={() => act('/post', undefined, 'Posted — weekly recap updated.')} className={btnAccent}>
                <Send className="w-3.5 h-3.5" /> Post to recap
              </button>
            )}
          </div>
        </div>
      </div>
      {reason.node}
    </Modal>
  );
}
