'use client';

import React, { useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { fmtMoney, fmtPct } from './ui';

/** Budget vs actual for the week on the Weekly Recap (sales, labor, food cost). */
export default function RecapBudgetCard({ storeId, weekId, refreshKey }: { storeId: string; weekId: string; refreshKey?: any }) {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    if (!storeId || !weekId) return;
    apiFetch(`/budgets/store/${storeId}/week/${weekId}`)
      .then(setData)
      .catch(() => setData(null));
  }, [storeId, weekId, refreshKey]);

  if (!data?.hasBudget) return null;
  const b = data.budget;
  const a = data.actual || {};
  const rows = [
    { label: 'Net sales', budget: b.projectedSales, actual: a.netSale, higherIsGood: true },
    { label: `Labor (${fmtPct(b.laborPct)})`, budget: b.laborBudget, actual: a.totalLabor, pct: a.laborPct },
    { label: `Food cost (${fmtPct(b.foodPct)})`, budget: b.foodBudget, actual: a.totalFoodCost, pct: a.foodPct },
  ];
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
      <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 mb-3">
        <Wallet className="w-4 h-4 text-amber-500" /> Budget vs Actual
        <span className="text-[11px] font-normal text-slate-500">set by {b.setByName || 'the office'}</span>
      </h3>
      <div className="grid sm:grid-cols-3 gap-3">
        {rows.map((r) => {
          const hasActual = typeof r.actual === 'number' && r.actual !== 0;
          const diff = hasActual ? r.actual - r.budget : 0;
          const good = r.higherIsGood ? diff >= 0 : diff <= 0;
          return (
            <div key={r.label} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div className="text-slate-500 font-semibold">{r.label}</div>
              <div className="flex items-baseline justify-between mt-1">
                <span className="text-slate-500">Budget</span>
                <span className="font-bold text-slate-900">{fmtMoney(r.budget)}</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-slate-500">Actual</span>
                <span className="font-bold text-slate-900">
                  {hasActual ? fmtMoney(r.actual) : '—'}
                  {hasActual && r.pct !== undefined ? <span className="font-normal text-slate-500"> ({fmtPct(r.pct)})</span> : null}
                </span>
              </div>
              {hasActual && (
                <div className={`text-right font-bold mt-0.5 ${good ? 'text-emerald-700' : 'text-red-700'}`}>
                  {diff >= 0 ? '+' : '−'}
                  {fmtMoney(Math.abs(diff))} {r.higherIsGood ? (good ? 'above plan' : 'below plan') : good ? 'under budget' : 'over budget'}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
