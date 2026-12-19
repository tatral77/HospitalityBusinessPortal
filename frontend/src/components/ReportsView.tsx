'use client';

import React, { useEffect, useState } from 'react';
import { BarChart3, FileDown, FileSpreadsheet, Play } from 'lucide-react';
import { apiDownload, apiFetch, can } from '@/lib/api';
import { Card, EmptyRow, Field, btnAccent, btnGhost, btnPrimary, fmtDate, fmtMoney, fmtPct, inputCls, theadCls } from './ui';

const DESCRIPTIONS: Record<string, string> = {
  'weekly-recap': 'Sales, labor, food cost, paid outs and cash for every store in one Denny\'s week.',
  'annual-summary': 'All 52 weeks for one store with sales, labor % and food %.',
  'paid-outs': 'Every paid out in a date range, including voided and rejected entries.',
  'food-cost': 'Monthly inventory food cost by store versus target, with overrides flagged.',
  'ap-aging': 'Posted, unpaid vendor invoices by days past due.',
  'scheduled-labor': 'Scheduled hours and labor dollars against net sales for a week.',
  'budget-vs-actual': 'Projected sales, labor and food cost budgets against scheduled labor and actual results, by store and week.',
  'forecast-vs-actual': 'The uploaded sales forecast (all scenarios) against recapped sales, by store and week.',
  'item-purchases': 'Quantity and spend for every item bought on posted invoices, with average, low, high and last price — by week, month or year.',
};

function formatCell(v: any, type?: string) {
  if (v === null || v === undefined || v === '') return '—';
  if (type === 'money') return fmtMoney(v);
  if (type === 'pct') return fmtPct(v);
  if (type === 'date') return fmtDate(v);
  if (type === 'number') return Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
  return String(v);
}

export default function ReportsView({
  user,
  stores,
  weeks,
  selectedStoreId,
  selectedWeekId,
  showMessage,
}: {
  user: any;
  stores: any[];
  weeks: any[];
  selectedStoreId: string;
  selectedWeekId: string;
  showMessage: (type: 'ok' | 'err', text: string) => void;
}) {
  const now = new Date();
  const [catalog, setCatalog] = useState<any[]>([]);
  const [key, setKey] = useState('weekly-recap');
  const [params, setParams] = useState<Record<string, string>>({
    weekId: selectedWeekId,
    storeId: selectedStoreId,
    year: String(now.getFullYear()),
    month: String(now.getMonth() + 1),
    from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10),
    to: now.toISOString().slice(0, 10),
    asOf: now.toISOString().slice(0, 10),
    groupBy: 'month',
    fromWeekId: selectedWeekId,
    toWeekId: selectedWeekId,
    category: '',
  });
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch('/reports').then(setCatalog).catch((e) => showMessage('err', e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    setParams((p) => ({ ...p, weekId: p.weekId || selectedWeekId, storeId: p.storeId || selectedStoreId }));
  }, [selectedWeekId, selectedStoreId]);

  const def = catalog.find((c) => c.key === key);
  const query = () => {
    const q = new URLSearchParams();
    for (const p of def?.params || []) if (params[p]) q.set(p, params[p]);
    return q;
  };

  async function run() {
    setLoading(true);
    try {
      setResult(await apiFetch(`/reports/${key}?${query().toString()}`));
    } catch (e: any) {
      setResult(null);
      showMessage('err', e.message);
    } finally {
      setLoading(false);
    }
  }

  async function exportAs(format: 'csv' | 'xlsx') {
    const q = query();
    q.set('format', format);
    try {
      await apiDownload(`/reports/${key}?${q.toString()}`, `${key}.${format}`);
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }

  const set = (k: string, v: string) => setParams({ ...params, [k]: v });
  const canExport = can(user, 'report.export');

  return (
    <div className="grid lg:grid-cols-[18rem_1fr] gap-6">
      <Card title={<span className="flex items-center gap-2"><BarChart3 className="w-4 h-4 text-amber-500" /> Reports</span>} padded={false}>
        <div className="divide-y divide-slate-100">
          {catalog.map((c) => (
            <button
              key={c.key}
              onClick={() => {
                setKey(c.key);
                setResult(null);
              }}
              className={`w-full text-left px-4 py-3 ${key === c.key ? 'bg-amber-50 border-l-4 border-amber-400' : 'hover:bg-slate-50 border-l-4 border-transparent'}`}
            >
              <div className="text-xs font-bold text-slate-900">{c.title}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{DESCRIPTIONS[c.key]}</div>
            </button>
          ))}
        </div>
      </Card>

      <div className="space-y-6 min-w-0">
        <Card title={def?.title || 'Report'} subtitle={DESCRIPTIONS[key]}>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
            {def?.params.includes('weekId') && (
              <Field label="Denny's week">
                <select value={params.weekId} onChange={(e) => set('weekId', e.target.value)} className={inputCls}>
                  {weeks.map((w) => (
                    <option key={w.id} value={w.id}>{w.label}</option>
                  ))}
                </select>
              </Field>
            )}
            {def?.params.includes('storeId') && (
              <Field label="Store">
                <select value={params.storeId} onChange={(e) => set('storeId', e.target.value)} className={inputCls}>
                  {key !== 'annual-summary' && <option value="ALL">All my stores</option>}
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>#{s.storeNo} {s.city}</option>
                  ))}
                </select>
              </Field>
            )}
            {def?.params.includes('year') && (
              <Field label="Year">
                <input type="number" value={params.year} onChange={(e) => set('year', e.target.value)} className={inputCls} />
              </Field>
            )}
            {def?.params.includes('month') && (
              <Field label="Month">
                <select value={params.month} onChange={(e) => set('month', e.target.value)} className={inputCls}>
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>{new Date(2026, i, 1).toLocaleString('en-US', { month: 'long' })}</option>
                  ))}
                </select>
              </Field>
            )}
            {def?.params.includes('from') && (
              <Field label="From">
                <input type="date" value={params.from} onChange={(e) => set('from', e.target.value)} className={inputCls} />
              </Field>
            )}
            {def?.params.includes('to') && (
              <Field label="To">
                <input type="date" value={params.to} onChange={(e) => set('to', e.target.value)} className={inputCls} />
              </Field>
            )}
            {def?.params.includes('fromWeekId') && (
              <Field label="From week">
                <select value={params.fromWeekId} onChange={(e) => set('fromWeekId', e.target.value)} className={inputCls}>
                  {weeks.map((w) => (
                    <option key={w.id} value={w.id}>{w.label}</option>
                  ))}
                </select>
              </Field>
            )}
            {def?.params.includes('toWeekId') && (
              <Field label="To week">
                <select value={params.toWeekId} onChange={(e) => set('toWeekId', e.target.value)} className={inputCls}>
                  {weeks.map((w) => (
                    <option key={w.id} value={w.id}>{w.label}</option>
                  ))}
                </select>
              </Field>
            )}
            {def?.params.includes('groupBy') && (
              <Field label="Break down by">
                <select value={params.groupBy} onChange={(e) => set('groupBy', e.target.value)} className={inputCls}>
                  <option value="none">Whole period</option>
                  <option value="week">Denny&apos;s week</option>
                  <option value="month">Month</option>
                  <option value="year">Year</option>
                </select>
              </Field>
            )}
            {def?.params.includes('category') && (
              <Field label="Category">
                <select value={params.category} onChange={(e) => set('category', e.target.value)} className={inputCls}>
                  <option value="">All</option>
                  <option value="FOOD">Food</option>
                  <option value="NON_FOOD">Non-food</option>
                  <option value="MISC">Misc</option>
                </select>
              </Field>
            )}
            {def?.params.includes('asOf') && (
              <Field label="As of">
                <input type="date" value={params.asOf} onChange={(e) => set('asOf', e.target.value)} className={inputCls} />
              </Field>
            )}
            <div className="flex flex-wrap gap-2 col-span-2 md:col-span-1">
              <button onClick={run} disabled={loading} className={btnPrimary}><Play className="w-3.5 h-3.5" /> {loading ? 'Running…' : 'Run'}</button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-slate-100">
            {canExport ? (
              <>
                <button onClick={() => exportAs('xlsx')} className={btnAccent}><FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel</button>
                <button onClick={() => exportAs('csv')} className={btnGhost}><FileDown className="w-3.5 h-3.5" /> Export CSV</button>
              </>
            ) : (
              <span className="text-[11px] text-slate-400">Your role can view reports but not export them.</span>
            )}
          </div>
        </Card>

        {result && (
          <Card title={result.title} subtitle={result.subtitle} padded={false}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className={theadCls}>
                  <tr>
                    {result.columns.map((c: any) => (
                      <th key={c.key} className={`py-2.5 px-3 whitespace-nowrap ${c.type && c.type !== 'text' && c.type !== 'date' ? 'text-right' : ''}`}>{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {result.rows.length === 0 && <EmptyRow cols={result.columns.length} text="No data for these filters." />}
                  {result.rows.map((r: any, i: number) => (
                    <tr key={i} className="hover:bg-slate-50">
                      {result.columns.map((c: any) => (
                        <td key={c.key} className={`py-2 px-3 whitespace-nowrap ${c.type && c.type !== 'text' && c.type !== 'date' ? 'text-right' : ''}`}>
                          {formatCell(r[c.key], c.type)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                {result.totals && result.rows.length > 0 && (
                  <tfoot className="bg-slate-50 font-black border-t border-slate-200">
                    <tr>
                      {result.columns.map((c: any, i: number) => (
                        <td key={c.key} className={`py-2.5 px-3 whitespace-nowrap ${c.type && c.type !== 'text' && c.type !== 'date' ? 'text-right' : ''}`}>
                          {i === 0 ? 'TOTAL' : result.totals[c.key] !== undefined ? formatCell(result.totals[c.key], c.type) : ''}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
