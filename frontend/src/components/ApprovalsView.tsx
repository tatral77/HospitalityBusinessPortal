'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, FileText, History, Paperclip, Receipt, RefreshCw, Wallet, XCircle , Clock } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import AttachmentsModal from './AttachmentsModal';
import { Card, EmptyRow, StatCard, StatusBadge, btnGhost, fmtDate, fmtDateTime, fmtMoney, theadCls, thCls } from './ui';

const KIND_META: Record<string, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  LABOR_BUDGET: { label: 'Labor budget', icon: Clock },
  PAID_OUT: { label: 'Paid Out', icon: Wallet },
  EXPENSE_REQUEST: { label: 'Expense', icon: Receipt },
  VENDOR_INVOICE: { label: 'Invoice', icon: FileText },
};

export default function ApprovalsView({
  user,
  stores,
  showMessage,
  onOpenInvoice,
  onOpenRecap,
}: {
  user: any;
  stores: any[];
  showMessage: (type: 'ok' | 'err', text: string) => void;
  onOpenInvoice: (id: string) => void;
  onOpenRecap: (storeId: string, weekId: string) => void;
}) {
  const [storeFilter, setStoreFilter] = useState('ALL');
  const [data, setData] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [attach, setAttach] = useState<{ type: string; id: string; title: string } | null>(null);
  const [kindFilter, setKindFilter] = useState('ALL');

  async function load() {
    try {
      const [q, h] = await Promise.all([
        apiFetch(`/approvals/queue?storeId=${storeFilter}`),
        apiFetch('/approvals/history?limit=25'),
      ]);
      setData(q);
      setHistory(h);
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeFilter]);

  async function decide(item: any, decision: 'APPROVED' | 'REJECTED') {
    const comment = comments[item.id]?.trim();
    if (decision === 'REJECTED' && !comment) {
      showMessage('err', 'Add a comment explaining the rejection.');
      return;
    }
    setBusyId(item.id);
    try {
      const path =
        item.kind === 'PAID_OUT'
          ? `/recaps/paid-outs/${item.id}/decide`
          : item.kind === 'LABOR_BUDGET'
            ? `/budgets/approvals/${item.id}/decide`
            : `/expenses/${item.id}/decide`;
      await apiFetch(path, { method: 'POST', body: JSON.stringify({ decision, comment }) });
      showMessage('ok', `${KIND_META[item.kind].label} ${fmtMoney(item.amount)} ${decision.toLowerCase()}.`);
      await load();
    } catch (e: any) {
      showMessage('err', e.message);
    } finally {
      setBusyId(null);
    }
  }

  const items = (data?.items || []).filter((i: any) => kindFilter === 'ALL' || i.kind === kindFilter);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Waiting on you" value={data?.counts.total ?? '—'} hint={data?.delegated ? `Includes items delegated to you (acting as ${data.effectiveRole})` : `Acting as ${data?.effectiveRole || user?.primaryRole}`} tone={data?.counts.total ? 'warn' : 'default'} />
        <StatCard label="Paid outs" value={data?.counts.paidOuts ?? '—'} />
        <StatCard label="Expense requests" value={data?.counts.expenses ?? '—'} />
        <StatCard label="Invoices to review / post" value={data?.counts.invoices ?? '—'} hint={data ? `Total value ${fmtMoney(data.counts.totalAmount)}` : undefined} />
      </div>

      <Card
        title={<span className="flex items-center gap-2"><ClipboardCheck className="w-4 h-4 text-amber-500" /> Approval Queue</span>}
        subtitle="Everything at or below your approval limit across your stores. Limits are set in Stores, Users & Audit → Master Data."
        padded={false}
        actions={
          <>
            <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} className="text-xs border border-slate-300 rounded-lg px-2 py-1.5">
              <option value="ALL">All types</option>
              <option value="PAID_OUT">Paid outs</option>
              <option value="EXPENSE_REQUEST">Expenses</option>
              <option value="LABOR_BUDGET">Labor over budget</option>
              <option value="VENDOR_INVOICE">Invoices</option>
            </select>
            <select value={storeFilter} onChange={(e) => setStoreFilter(e.target.value)} className="text-xs border border-slate-300 rounded-lg px-2 py-1.5">
              <option value="ALL">All my stores</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>#{s.storeNo} {s.city}</option>
              ))}
            </select>
            <button onClick={load} className={btnGhost}><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
          </>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className={theadCls}>
              <tr>
                <th className={thCls}>Type</th>
                <th className={thCls}>Store</th>
                <th className={thCls}>Item</th>
                <th className={thCls}>Requested by</th>
                <th className={`${thCls} text-right`}>Amount</th>
                <th className={thCls}>Level</th>
                <th className={thCls}>Comment</th>
                <th className={`${thCls} text-right`}>Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.length === 0 && <EmptyRow cols={8} text={data ? 'Nothing is waiting for your approval.' : 'Loading…'} />}
              {items.map((i: any) => {
                const meta = KIND_META[i.kind];
                const Icon = meta.icon;
                return (
                  <tr key={`${i.kind}-${i.id}`} className="hover:bg-slate-50 align-top">
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 font-bold text-slate-700"><Icon className="w-3.5 h-3.5 text-amber-500" />{meta.label}</span>
                      <div className="text-[10px] text-slate-400">{fmtDateTime(i.createdAt)}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-semibold">#{i.store.storeNo} {i.store.city}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800">{i.title}</div>
                      <div className="text-[11px] text-slate-500">{i.detail}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {i.requestedBy ? (
                        <>
                          {i.requestedBy.name}
                          <div className="text-[10px] text-slate-400">{i.requestedBy.primaryRole}</div>
                        </>
                      ) : '—'}
                      {i.selfRequested && <div className="text-[10px] font-bold text-red-600">Your own request</div>}
                    </td>
                    <td className="py-3 px-3 text-right font-black whitespace-nowrap">{fmtMoney(i.amount)}</td>
                    <td className="py-3 px-3"><StatusBadge status={i.level} /></td>
                    <td className="py-3 px-3 min-w-[10rem]">
                      {i.kind !== 'VENDOR_INVOICE' && (
                        <input
                          value={comments[i.id] || ''}
                          onChange={(e) => setComments({ ...comments, [i.id]: e.target.value })}
                          placeholder="Optional (required to reject)"
                          className="w-full px-2 py-1 rounded border border-slate-300 text-xs"
                        />
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap space-x-1">
                      {i.kind === 'VENDOR_INVOICE' ? (
                        <button onClick={() => onOpenInvoice(i.id)} className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px]">Open invoice</button>
                      ) : (
                        <>
                          {i.kind !== 'LABOR_BUDGET' && (
                            <button
                              onClick={() => setAttach({ type: i.kind, id: i.id, title: `Receipts — ${i.title}` })}
                              className="p-1 text-slate-400 hover:text-slate-800"
                              title="Receipts"
                            >
                              <Paperclip className="w-3.5 h-3.5 inline" />
                            </button>
                          )}
                          {i.kind === 'PAID_OUT' && (
                            <button onClick={() => onOpenRecap(i.storeId, i.weekId)} className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px]">Recap</button>
                          )}
                          <button
                            disabled={busyId === i.id || i.selfRequested}
                            onClick={() => decide(i, 'APPROVED')}
                            className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] disabled:opacity-40"
                            title={i.selfRequested? 'No one approves their own request ': 'Approve'}
                          >
                            <CheckCircle2 className="w-3 h-3 inline" /> Approve
                          </button>
                          <button
                            disabled={busyId === i.id}
                            onClick={() => decide(i, 'REJECTED')}
                            className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px] disabled:opacity-40"
                          >
                            <XCircle className="w-3 h-3 inline" /> Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={<span className="flex items-center gap-2"><History className="w-4 h-4 text-slate-500" /> Recent Decisions</span>} padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className={theadCls}>
              <tr>
                <th className={thCls}>When</th>
                <th className={thCls}>Type</th>
                <th className={`${thCls} text-right`}>Amount</th>
                <th className={thCls}>Level</th>
                <th className={thCls}>Decision</th>
                <th className={thCls}>Comment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {history.length === 0 && <EmptyRow cols={6} text="No decisions yet." />}
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="py-2 px-3 whitespace-nowrap">{fmtDate(h.decidedAt)}</td>
                  <td className="py-2 px-3">{KIND_META[h.objectType]?.label || h.objectType}</td>
                  <td className="py-2 px-3 text-right font-bold">{fmtMoney(h.amount)}</td>
                  <td className="py-2 px-3">{h.levelRequired}</td>
                  <td className="py-2 px-3"><StatusBadge status={h.decision} /></td>
                  <td className="py-2 px-3 text-slate-500">{h.comment || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {attach && (
        <AttachmentsModal
          objectType={attach.type}
          objectId={attach.id}
          title={attach.title}
          readOnly
          onClose={() => setAttach(null)}
          showMessage={showMessage}
        />
      )}
    </div>
  );
}
