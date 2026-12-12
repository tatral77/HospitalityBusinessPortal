'use client';

import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Send, Wallet } from 'lucide-react';
import { apiFetch, can } from '@/lib/api';
import { Field, Modal, btnDanger, btnGhost, btnPrimary, fmtDate, fmtMoney, fmtPct, inputCls } from './ui';

/**
 * The week's labor & food cost budget on the manager's schedule screen:
 * projected sales, labor budget vs scheduled labor, food cost budget, and the
 * request for Owner / Director approval when the schedule goes over budget.
 */
export default function LaborBudgetPanel({
  user,
  storeId,
  weekId,
  budget,
  onChanged,
  showMessage,
}: {
  user: any;
  storeId: string;
  weekId: string;
  budget: any;
  onChanged: () => void;
  showMessage: (type: 'ok' | 'err', text: string) => void;
}) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  if (!budget) return null;

  if (!budget.hasBudget) {
    return (
      <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
        <Wallet className="w-4 h-4 text-slate-400 shrink-0" />
        No labor &amp; food budget has been set for this week yet. Labor is compared with the store&apos;s target of{' '}
        {fmtPct(budget.targetLaborPct)} once net sales are entered. The Owner or Director of Operations sets budgets in{' '}
        <strong>Labor &amp; Food Cost Setting</strong>.
      </div>
    );
  }

  const b = budget.budget;
  const used = b.laborBudget > 0 ? Math.min(100, (budget.scheduledLabor / b.laborBudget) * 100) : 0;
  const over = budget.overBy > 0;
  const tone = budget.needsApproval ? 'bg-red-600' : over ? 'bg-amber-500' : used >= 90 ? 'bg-amber-400' : 'bg-emerald-500';
  const pending = budget.pendingApproval;
  const decision = budget.lastDecision;

  async function submit() {
    setBusy(true);
    try {
      await apiFetch(`/budgets/store/${storeId}/week/${weekId}/request-approval`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      showMessage('ok', 'Approval requested. The Owner and Director of Operations have been notified.');
      setAsking(false);
      setReason('');
      onChanged();
    } catch (e: any) {
      showMessage('err', e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`bg-white rounded-2xl border shadow-sm p-5 space-y-3 ${budget.needsApproval ? 'border-red-300' : 'border-slate-200'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-amber-500" /> Labor &amp; Food Cost Budget
          </h3>
          <p className="text-[11px] text-slate-500">
            Set by {b.setByName || 'the office'}{b.updatedAt ? ` on ${fmtDate(b.updatedAt)}` : ''}
            {b.notes ? ` · ${b.notes}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-4 text-xs">
          <div>
            <div className="text-slate-500">Projected sales</div>
            <div className="font-black text-slate-900 text-base">{fmtMoney(b.projectedSales)}</div>
          </div>
          <div>
            <div className="text-slate-500">Labor budget ({fmtPct(b.laborPct)})</div>
            <div className="font-black text-slate-900 text-base">{fmtMoney(b.laborBudget)}</div>
          </div>
          <div>
            <div className="text-slate-500">Food cost budget ({fmtPct(b.foodPct)})</div>
            <div className="font-black text-slate-900 text-base">{fmtMoney(b.foodBudget)}</div>
          </div>
        </div>
      </div>

      <div>
        <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
          <span>
            Scheduled labor {fmtMoney(budget.scheduledLabor)}
            {budget.scheduledLaborPct !== null && ` (${fmtPct(budget.scheduledLaborPct)} of projected sales)`}
          </span>
          <span className={over ? 'text-red-700' : 'text-emerald-700'}>
            {over ? `${fmtMoney(budget.overBy)} over budget` : `${fmtMoney(budget.remaining)} left`}
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-valuenow={Math.round(used)} aria-valuemin={0} aria-valuemax={100}>
          <div className={`h-full ${tone}`} style={{ width: `${Math.max(2, used)}%` }} />
        </div>
      </div>

      {budget.approvedLimit !== null && !budget.needsApproval && over && (
        <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          Approved up to {fmtMoney(budget.approvedLimit)} by {decision?.decidedByName}. You can publish this schedule.
        </div>
      )}

      {budget.needsApproval && (
        <div className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {pending
              ? `Over budget — approval requested ${fmtDate(pending.createdAt)} and waiting for the Owner or Director of Operations. Publishing is blocked until it is approved.`
              : `This schedule is ${fmtMoney(budget.scheduledLabor - budget.allowedLabor)} over the ${budget.approvedLimit ? 'approved amount' : 'labor budget'}. Get approval from the Owner or Director of Operations before publishing, or reduce the schedule.`}
          </span>
          {pending ? (
            <span className="inline-flex items-center gap-1 font-bold"><Clock className="w-3.5 h-3.5" /> Waiting</span>
          ) : (
            can(user, 'schedule.edit', 'schedule.publish') && (
              <button onClick={() => setAsking(true)} className={btnDanger}>
                <Send className="w-3.5 h-3.5" /> Request approval
              </button>
            )
          )}
        </div>
      )}

      {decision?.status === 'REJECTED' && !pending && budget.needsApproval && (
        <div className="text-[11px] text-slate-600">
          Last request was not approved by {decision.decidedByName}: {decision.decisionComment}
        </div>
      )}

      {asking && (
        <Modal title="Request approval for labor over budget" onClose={() => setAsking(false)}>
          <div className="space-y-3">
            <div className="text-xs text-slate-600 grid grid-cols-3 gap-2">
              <div>Budget<div className="font-bold text-slate-900">{fmtMoney(b.laborBudget)}</div></div>
              <div>Scheduled<div className="font-bold text-slate-900">{fmtMoney(budget.scheduledLabor)}</div></div>
              <div>Over by<div className="font-bold text-red-700">{fmtMoney(budget.scheduledLabor - b.laborBudget)}</div></div>
            </div>
            <Field label="Why does this week need more labor?">
              <textarea
                autoFocus
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Catering order Saturday, extra server and cook"
                className={inputCls}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button onClick={() => setAsking(false)} className={btnGhost}>Cancel</button>
              <button onClick={submit} disabled={busy || !reason.trim()} className={btnPrimary}>
                <Send className="w-3.5 h-3.5" /> Send request
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
