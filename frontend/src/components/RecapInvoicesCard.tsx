'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, ExternalLink, FileText, MinusCircle } from 'lucide-react';
import { apiFetch, can } from '@/lib/api';
import { EmptyRow, Field, Modal, StatusBadge, btnGhost, btnPrimary, fmtDate, fmtMoney, inputCls, theadCls } from './ui';

/**
 * Vendor invoices that belong to this store's Denny's week, shown on the
 * Weekly Recap. Posted/paid invoices feed the week's McLane and produce
 * figures; an invoice can be moved to another week or removed from this one.
 */
export default function RecapInvoicesCard({
  user,
  storeId,
  weekId,
  weeks,
  recapLocked,
  showMessage,
  onChanged,
  onOpenInvoice,
}: {
  user: any;
  storeId: string;
  weekId: string;
  weeks: any[];
  recapLocked: boolean;
  showMessage: (type: 'ok' | 'err', text: string) => void;
  onChanged: () => void;
  onOpenInvoice: (id: string) => void;
}) {
  const [data, setData] = useState<any>(null);
  const [moving, setMoving] = useState<{ inv: any; mode: 'MOVE' | 'REMOVE' } | null>(null);
  const [targetWeekId, setTargetWeekId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const canMove = can(user, 'invoice.review', 'invoice.post');

  async function load() {
    if (!storeId || !weekId) return;
    try {
      setData(await apiFetch(`/invoices/week/${storeId}/${weekId}`));
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, weekId]);

  async function submit() {
    if (!moving) return;
    setBusy(true);
    try {
      await apiFetch(`/invoices/${moving.inv.id}/week`, {
        method: 'POST',
        body: JSON.stringify({ weekId: moving.mode === 'REMOVE' ? null : targetWeekId, reason }),
      });
      showMessage(
        'ok',
        moving.mode === 'REMOVE'
          ? `Invoice ${moving.inv.invoiceNo} removed from this week.`
          : `Invoice ${moving.inv.invoiceNo} moved to ${weeks.find((w) => w.id === targetWeekId)?.label}.`,
      );
      setMoving(null);
      await load();
      onChanged();
    } catch (e: any) {
      showMessage('err', e.message);
    } finally {
      setBusy(false);
    }
  }

  const t = data?.totals;
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-amber-500" /> Vendor Invoices This Week
          </h3>
          <p className="text-xs text-slate-500">
            Invoices are placed in the Denny&apos;s week of their delivery (or invoice) date. Posted McLane invoices make up McLane Total and McLane
            Food, posted produce invoices make up Produce, and credit memos reduce them. Uploads still being reviewed, and invoices from other
            vendors (sanitation, repairs, beverages, ...), do not change the recap.
          </p>
        </div>
        {t && (
          <div className="flex flex-wrap gap-2 text-[11px] font-bold">
            <span className="px-2 py-1 rounded bg-slate-100">McLane {fmtMoney(t.mclaneTotal)}</span>
            <span className="px-2 py-1 rounded bg-slate-100">McLane food {fmtMoney(t.mclaneFood)}</span>
            <span className="px-2 py-1 rounded bg-slate-100">Produce {fmtMoney(t.produce)}</span>
            {t.credits > 0 && <span className="px-2 py-1 rounded bg-amber-100 text-amber-900">Credits −{fmtMoney(t.credits)}</span>}
            {t.notInRecap > 0 && <span className="px-2 py-1 rounded bg-slate-100 text-slate-500">{t.notInRecap} not in recap</span>}
            {t.awaitingReview > 0 && (
              <span className="px-2 py-1 rounded bg-amber-100 text-amber-900">{t.awaitingReview} awaiting review</span>
            )}
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className={theadCls}>
            <tr>
              <th className="py-2 px-2">Date</th>
              <th className="py-2 px-2">Vendor</th>
              <th className="py-2 px-2">Invoice #</th>
              <th className="py-2 px-2">Type</th>
              <th className="py-2 px-2 text-right">Total</th>
              <th className="py-2 px-2 text-right">Food</th>
              <th className="py-2 px-2">Status</th>
              <th className="py-2 px-2">Effect on recap</th>
              <th className="py-2 px-2 text-right no-print"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {!data && <EmptyRow cols={9} text="Loading…" />}
            {data && data.invoices.length === 0 && <EmptyRow cols={9} text="No vendor invoices are in this week." />}
            {data?.invoices.map((inv: any) => {
              const counts = !!inv.recapEffect;
              const e = inv.recapEffect;
              const effect = e
                ? inv.recapBucket === 'MCLANE'
                  ? `McLane ${e.total < 0 ? '−' : '+'}${fmtMoney(Math.abs(e.total))} (food ${e.food < 0 ? '−' : '+'}${fmtMoney(Math.abs(e.food))})`
                  : `Produce ${e.food < 0 ? '−' : '+'}${fmtMoney(Math.abs(e.food))}`
                : inv.status === 'VOID'
                  ? 'Voided'
                  : !inv.recapBucket
                    ? 'Not in recap (other vendor)'
                    : 'Counts once posted';
              return (
                <tr key={inv.id} className={inv.status === 'VOID' ? 'opacity-50' : ''}>
                  <td className="py-2 px-2 whitespace-nowrap">{fmtDate(inv.deliveryDate || inv.date)}</td>
                  <td className="py-2 px-2 font-semibold">{inv.vendorName}</td>
                  <td className="py-2 px-2 font-mono">{inv.invoiceNo}</td>
                  <td className="py-2 px-2">{inv.type}</td>
                  <td className={`py-2 px-2 text-right font-bold ${counts ? '' : 'text-slate-400'}`}>{fmtMoney(inv.total)}</td>
                  <td className={`py-2 px-2 text-right ${counts ? '' : 'text-slate-400'}`}>{fmtMoney(inv.foodAmount)}</td>
                  <td className="py-2 px-2"><StatusBadge status={inv.status} /></td>
                  <td className={`py-2 px-2 whitespace-nowrap ${e ? (e.total < 0 || e.food < 0 ? 'text-amber-800 font-semibold' : 'text-slate-800 font-semibold') : 'text-slate-400'}`}>
                    {effect}
                  </td>
                  <td className="py-2 px-2 text-right whitespace-nowrap no-print space-x-1">
                    <button onClick={() => onOpenInvoice(inv.id)} className="p-1 text-slate-400 hover:text-slate-900" title="Open invoice">
                      <ExternalLink className="w-3.5 h-3.5 inline" />
                    </button>
                    {canMove && inv.status !== 'VOID' && !recapLocked && (
                      <>
                        <button
                          onClick={() => {
                            setMoving({ inv, mode: 'MOVE' });
                            setTargetWeekId('');
                            setReason('');
                          }}
                          className="p-1 text-slate-400 hover:text-slate-900"
                          title="Move to another week"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5 inline" />
                        </button>
                        <button
                          onClick={() => {
                            setMoving({ inv, mode: 'REMOVE' });
                            setReason('');
                          }}
                          className="p-1 text-slate-400 hover:text-red-600"
                          title="Remove from this week"
                        >
                          <MinusCircle className="w-3.5 h-3.5 inline" />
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

      {moving && (
        <Modal
          title={moving.mode === 'REMOVE' ? `Remove invoice ${moving.inv.invoiceNo} from this week` : `Move invoice ${moving.inv.invoiceNo} to another week`}
          onClose={() => setMoving(null)}
        >
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              {moving.mode === 'REMOVE'
                ? 'The invoice stays in Accounts Payable but no longer belongs to any week, so it stops counting in this recap. You can put it back in a week from the invoice later.'
                : 'Posted invoices leave this week’s recap and are added to the new week’s recap.'}
            </p>
            {moving.mode === 'MOVE' && (
              <Field label="Move to week">
                <select value={targetWeekId} onChange={(e) => setTargetWeekId(e.target.value)} className={inputCls}>
                  <option value="">Choose a week…</option>
                  {weeks
                    .filter((w) => w.id !== weekId)
                    .map((w) => (
                      <option key={w.id} value={w.id}>{w.label}</option>
                    ))}
                </select>
              </Field>
            )}
            <Field label={`Reason${moving.inv.status === 'POSTED' || moving.inv.status === 'PAID' ? ' (required)' : ''}`}>
              <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} placeholder="e.g. Delivered the following Thursday" />
            </Field>
            <div className="flex justify-end gap-2">
              <button onClick={() => setMoving(null)} className={btnGhost}>Cancel</button>
              <button
                disabled={busy || (moving.mode === 'MOVE' && !targetWeekId)}
                onClick={submit}
                className={btnPrimary}
              >
                {moving.mode === 'REMOVE' ? 'Remove from week' : 'Move invoice'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
