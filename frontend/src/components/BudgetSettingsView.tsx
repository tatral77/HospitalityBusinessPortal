'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, CopyCheck, Lock, RefreshCw, Save, Search, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { dennysYearOf } from '@/lib/dennysYear';
import SalesForecastUpload, { SCENARIO_LABELS, Scenario } from './SalesForecastUpload';
import { Card, EmptyRow, Field, StatCard, btnAccent, btnGhost, btnPrimary, fmtMoney, inputCls, theadCls } from './ui';

type Row = {
  storeId: string;
  storeNo: string;
  storeName: string;
  weekId: string;
  weekLabel: string;
  weekNo: number;
  locked: boolean;
  saved: boolean;
  projectedSales: string;
  suggestedSales: number | null; // average of recent recaps, used when there is no forecast
  forecast: Record<Scenario, number> | null;
  laborPct: string;
  foodPct: string;
  notes: string;
  setByName: string | null;
  updatedAt: string | null;
  scheduledLabor: number;
  dirty: boolean;
};

const num = (v: string) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Labor & Food Cost Setting (Owner / Director of Operations): choose stores and
 * a week range, enter projected weekly sales, and set the labor % and food
 * cost % that become the week's labor and food cost budgets.
 */
export default function BudgetSettingsView({
  stores,
  weeks,
  selectedWeekId,
  showMessage,
}: {
  stores: any[];
  weeks: any[];
  selectedWeekId: string;
  showMessage: (type: 'ok' | 'err', text: string) => void;
}) {
  const currentYear = dennysYearOf();
  // This year plus the next three, so budgets can be set ahead.
  const yearOptions = [currentYear, currentYear + 1, currentYear + 2, currentYear + 3];
  const [year, setYear] = useState(currentYear);
  const [yearWeeks, setYearWeeks] = useState<any[]>(() => weeks.filter((w) => w.year === currentYear));
  const [storeIds, setStoreIds] = useState<string[]>([]);
  const [fromWeekId, setFromWeekId] = useState(selectedWeekId);
  const [toWeekId, setToWeekId] = useState(selectedWeekId);
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scenario, setScenario] = useState<Scenario>('selected');
  const [allLabor, setAllLabor] = useState('');
  const [allFood, setAllFood] = useState('');

  // The week to pre-select in a year: the current week for this year; for a
  // future year, the same week number as the one picked now (W50 -> W50).
  function defaultWeekFor(list: any[], forYear: number, refWeekNo?: number) {
    if (!list.length) return '';
    if (forYear === currentYear) {
      const now = Date.now();
      const cur = list.find((w) => new Date(w.startsAt).getTime() <= now && now < new Date(w.endsAt).getTime());
      if (cur) return cur.id;
    }
    return (list.find((w) => w.weekNo === refWeekNo) || list[0]).id;
  }

  useEffect(() => {
    let cancelled = false;
    const refWeekNo = yearWeeks.find((w) => w.id === fromWeekId)?.weekNo ?? weeks.find((w) => w.id === selectedWeekId)?.weekNo;
    apiFetch(`/master/weeks?year=${year}`)
      .then((list: any[]) => {
        if (cancelled) return;
        setYearWeeks(list);
        const keep = list.some((w) => w.id === fromWeekId) && list.some((w) => w.id === toWeekId);
        if (!keep) {
          const id = defaultWeekFor(list, year, refWeekNo);
          setFromWeekId(id);
          setToWeekId(id);
        }
      })
      .catch((e: any) => !cancelled && showMessage('err', e.message));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  function changeYear(y: number) {
    setYear(y);
    setRows([]);
    setLoaded(false);
  }

  const allSelected = storeIds.length === stores.length && stores.length > 0;
  const dirtyCount = rows.filter((r) => r.dirty && !r.locked).length;

  const suggestion = (r: Row) => r.forecast?.[scenario] ?? r.suggestedSales;
  const hasForecast = rows.some((r) => r.forecast);

  async function load(pick = { storeIds, fromWeekId, toWeekId }) {
    if (!pick.storeIds.length) {
      showMessage('err', 'Choose at least one store.');
      return;
    }
    setBusy(true);
    try {
      const q = new URLSearchParams({ storeIds: pick.storeIds.join(','), fromWeekId: pick.fromWeekId, toWeekId: pick.toWeekId || pick.fromWeekId });
      const res = await apiFetch(`/budgets/grid?${q.toString()}`);
      setRows(
        res.rows.map((r: any) => ({
          ...r,
          projectedSales: r.projectedSales === null ? '' : String(r.projectedSales),
          laborPct: String(r.laborPct ?? ''),
          foodPct: String(r.foodPct ?? ''),
          notes: r.notes || '',
          dirty: false,
        })),
      );
      setLoaded(true);
    } catch (e: any) {
      showMessage('err', e.message);
    } finally {
      setBusy(false);
    }
  }

  /** After a forecast is saved, show that store and those weeks. */
  function showForecast(r: { storeId: string; fromWeekId: string; toWeekId: string; year: number }) {
    if (dirtyCount && !confirm('The forecast is saved. Open its weeks now? Your unsaved budget changes below will be lost.')) return;
    const pick = { storeIds: [r.storeId], fromWeekId: r.fromWeekId, toWeekId: r.toWeekId };
    if (yearOptions.includes(r.year)) setYear(r.year);
    setStoreIds(pick.storeIds);
    setFromWeekId(pick.fromWeekId);
    setToWeekId(pick.toWeekId);
    load(pick);
  }

  const update = (i: number, patch: Partial<Row>) =>
    setRows((list) => list.map((r, j) => (j === i ? { ...r, ...patch, dirty: true } : r)));
  const updateWhere = (pred: (r: Row) => boolean, patch: (r: Row) => Partial<Row>) =>
    setRows((list) => list.map((r) => (pred(r) && !r.locked ? { ...r, ...patch(r), dirty: true } : r)));

  async function save() {
    const toSave = rows.filter((r) => r.dirty && !r.locked);
    const missing = toSave.filter((r) => !(num(r.projectedSales) > 0));
    if (missing.length) {
      showMessage('err', `Enter projected weekly sales for ${missing.map((r) => `#${r.storeNo} W${r.weekNo}`).join(', ')}.`);
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch('/budgets', {
        method: 'PUT',
        body: JSON.stringify({
          rows: toSave.map((r) => ({
            storeId: r.storeId,
            weekId: r.weekId,
            projectedSales: num(r.projectedSales),
            laborPct: num(r.laborPct),
            foodPct: num(r.foodPct),
            notes: r.notes,
          })),
        }),
      });
      showMessage('ok', `${res.saved} weekly budget(s) saved. Managers can see them on their schedules.`);
      await load();
    } catch (e: any) {
      showMessage('err', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeRow(r: Row) {
    if (!confirm(`Remove the budget for #${r.storeNo} ${r.weekLabel.slice(0, 3)}? The schedule will fall back to the store's target labor %.`)) return;
    try {
      await apiFetch(`/budgets/store/${r.storeId}/week/${r.weekId}`, { method: 'DELETE' });
      showMessage('ok', 'Budget removed.');
      await load();
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }

  const totals = useMemo(() => {
    let sales = 0;
    let labor = 0;
    let food = 0;
    for (const r of rows) {
      const s = num(r.projectedSales);
      if (!(s > 0)) continue;
      sales += s;
      labor += (s * (num(r.laborPct) || 0)) / 100;
      food += (s * (num(r.foodPct) || 0)) / 100;
    }
    return { sales: round2(sales), labor: round2(labor), food: round2(food) };
  }, [rows]);

  const storesInGrid = Array.from(new Set(rows.map((r) => r.storeId)));

  return (
    <div className="space-y-6">
      <SalesForecastUpload stores={stores} showMessage={showMessage} onSaved={showForecast} />

      <Card
        title={<span className="flex items-center gap-2"><Calculator className="w-4 h-4 text-amber-500" /> Labor &amp; Food Cost Setting</span>}
        subtitle="Choose stores and a week (or a range of weeks), enter projected weekly sales, and set the labor % and food cost %. The labor budget is what managers may schedule; going over it needs your approval."
      >
        <div className="grid lg:grid-cols-[1fr_auto] gap-5 items-end">
          <div>
            <div className="text-xs font-semibold text-slate-600 mb-1.5">Stores</div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setStoreIds(allSelected ? [] : stores.map((s) => s.id))}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${allSelected ? 'bg-slate-900 text-amber-400 border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
              >
                All stores
              </button>
              {stores.map((s) => {
                const on = storeIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer flex items-center gap-1.5 ${on ? 'bg-amber-50 border-amber-400 text-slate-900' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={(e) => setStoreIds(e.target.checked ? [...storeIds, s.id] : storeIds.filter((x) => x !== s.id))}
                    />
                    #{s.storeNo} {s.city}
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Year">
              <select value={year} onChange={(e) => changeYear(Number(e.target.value))} className={`${inputCls} w-24`}>
                {yearOptions.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </Field>
            <Field label="From week">
              <select value={fromWeekId} onChange={(e) => setFromWeekId(e.target.value)} className={`${inputCls} w-44`}>
                {yearWeeks.map((w) => (
                  <option key={w.id} value={w.id}>{weekOption(w)}</option>
                ))}
              </select>
            </Field>
            <Field label="To week">
              <select value={toWeekId} onChange={(e) => setToWeekId(e.target.value)} className={`${inputCls} w-44`}>
                {yearWeeks.map((w) => (
                  <option key={w.id} value={w.id}>{weekOption(w)}</option>
                ))}
              </select>
            </Field>
            <button onClick={() => load()} disabled={busy} className={btnPrimary}>
              <Search className="w-3.5 h-3.5" /> {loaded ? 'Reload' : 'Load weeks'}
            </button>
          </div>
        </div>
      </Card>

      {loaded && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Projected sales (all rows)" value={fmtMoney(totals.sales)} hint={`${rows.length} store-week(s)`} />
            <StatCard label="Labor budget" value={fmtMoney(totals.labor)} hint={totals.sales ? `${round2((totals.labor / totals.sales) * 100)}% of sales` : undefined} />
            <StatCard label="Food cost budget" value={fmtMoney(totals.food)} hint={totals.sales ? `${round2((totals.food / totals.sales) * 100)}% of sales` : undefined} />
            <StatCard label="Unsaved changes" value={dirtyCount} tone={dirtyCount ? 'warn' : 'default'} />
          </div>

          <Card
            title="Weekly budgets"
            subtitle="The grey amounts are suggestions: the uploaded sales forecast, or the average of the store's last 4 recapped weeks if there is none. Type over them, or use the buttons. Labor and food % start at the store's targets."
            padded={false}
            actions={
              <>
                <div className="flex items-center gap-1">
                  <input value={allLabor} onChange={(e) => setAllLabor(e.target.value)} placeholder="Labor %" className="w-20 px-2 py-1.5 rounded-lg border border-slate-300 text-xs" />
                  <button
                    onClick={() => allLabor !== '' && updateWhere(() => true, () => ({ laborPct: allLabor }))}
                    className={btnGhost}
                  >
                    Apply to all
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <input value={allFood} onChange={(e) => setAllFood(e.target.value)} placeholder="Food %" className="w-20 px-2 py-1.5 rounded-lg border border-slate-300 text-xs" />
                  <button
                    onClick={() => allFood !== '' && updateWhere(() => true, () => ({ foodPct: allFood }))}
                    className={btnGhost}
                  >
                    Apply to all
                  </button>
                </div>
                {hasForecast && (
                  <label className="flex items-center gap-1 text-xs font-semibold text-slate-600">
                    Forecast
                    <select value={scenario} onChange={(e) => setScenario(e.target.value as Scenario)} className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white">
                      {Object.entries(SCENARIO_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>{label}</option>
                      ))}
                    </select>
                  </label>
                )}
                <button
                  onClick={() =>
                    updateWhere(
                      (r) => r.projectedSales === '' && suggestion(r) !== null,
                      (r) => ({ projectedSales: String(suggestion(r)) }),
                    )
                  }
                  className={btnGhost}
                  title="Fill every empty projected-sales cell with its suggestion"
                >
                  <CopyCheck className="w-3.5 h-3.5" /> Use suggestions
                </button>
                <button onClick={() => load()} disabled={busy} className={btnGhost} aria-label="Reload">
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button onClick={save} disabled={busy || !dirtyCount} className={btnAccent}>
                  <Save className="w-3.5 h-3.5" /> Save {dirtyCount ? `(${dirtyCount})` : ''}
                </button>
              </>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className={theadCls}>
                  <tr>
                    <th className="py-2.5 px-3">Store</th>
                    <th className="py-2.5 px-3">Week</th>
                    <th className="py-2.5 px-3 w-36">Projected weekly sales ($)</th>
                    <th className="py-2.5 px-3 w-24">Labor %</th>
                    <th className="py-2.5 px-3 text-right">Labor budget</th>
                    <th className="py-2.5 px-3 w-24">Food cost %</th>
                    <th className="py-2.5 px-3 text-right">Food cost budget</th>
                    <th className="py-2.5 px-3 text-right">Scheduled labor</th>
                    <th className="py-2.5 px-3">Notes</th>
                    <th className="py-2.5 px-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.length === 0 && <EmptyRow cols={10} text="No weeks in that range." />}
                  {rows.map((r, i) => {
                    const sales = num(r.projectedSales);
                    const labor = sales > 0 ? round2((sales * (num(r.laborPct) || 0)) / 100) : null;
                    const food = sales > 0 ? round2((sales * (num(r.foodPct) || 0)) / 100) : null;
                    const firstOfStore = i === 0 || rows[i - 1].storeId !== r.storeId;
                    const over = labor !== null && r.scheduledLabor > labor + 0.004;
                    return (
                      <tr key={`${r.storeId}-${r.weekId}`} className={`${r.dirty ? 'bg-amber-50/50' : ''} ${r.locked ? 'opacity-60' : ''}`}>
                        <td className="py-2 px-3 whitespace-nowrap font-bold text-slate-900">
                          {firstOfStore ? (
                            <div>
                              {r.storeName}
                              {storesInGrid.length > 0 && (
                                <button
                                  onClick={() => {
                                    const v = r.projectedSales;
                                    if (v === '') return;
                                    updateWhere((x) => x.storeId === r.storeId, () => ({ projectedSales: v }));
                                  }}
                                  className="block text-[10px] font-semibold text-amber-700 hover:underline"
                                  title="Copy this week's projected sales to every week of this store"
                                >
                                  Same sales all weeks
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-300">″</span>
                          )}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {r.weekLabel.slice(0, 3)}
                          {r.locked && <Lock className="w-3 h-3 inline ml-1 text-slate-500" aria-label="Week locked" />}
                          {r.saved && !r.dirty && <div className="text-[10px] text-slate-400">by {r.setByName}</div>}
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            disabled={r.locked}
                            value={r.projectedSales}
                            placeholder={suggestion(r) !== null ? String(suggestion(r)) : 'e.g. 32000'}
                            onChange={(e) => update(i, { projectedSales: e.target.value })}
                            className="w-full px-2 py-1 rounded border border-amber-300 text-xs font-bold placeholder:font-normal placeholder:text-slate-400"
                          />
                          {r.forecast && num(r.projectedSales) !== r.forecast[scenario] && (
                            <button
                              onClick={() => update(i, { projectedSales: String(r.forecast![scenario]) })}
                              disabled={r.locked}
                              className="text-[10px] font-semibold text-amber-700 hover:underline disabled:no-underline disabled:text-slate-400"
                              title={`Use the ${SCENARIO_LABELS[scenario]} forecast for this week`}
                            >
                              Use forecast {fmtMoney(r.forecast[scenario])}
                            </button>
                          )}
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="number"
                            step="0.1"
                            min={0}
                            max={100}
                            disabled={r.locked}
                            value={r.laborPct}
                            onChange={(e) => update(i, { laborPct: e.target.value })}
                            className="w-full px-2 py-1 rounded border border-slate-300 text-xs"
                          />
                        </td>
                        <td className="py-2 px-3 text-right font-bold">{labor === null ? '—' : fmtMoney(labor)}</td>
                        <td className="py-1.5 px-3">
                          <input
                            type="number"
                            step="0.1"
                            min={0}
                            max={100}
                            disabled={r.locked}
                            value={r.foodPct}
                            onChange={(e) => update(i, { foodPct: e.target.value })}
                            className="w-full px-2 py-1 rounded border border-slate-300 text-xs"
                          />
                        </td>
                        <td className="py-2 px-3 text-right font-bold">{food === null ? '—' : fmtMoney(food)}</td>
                        <td className={`py-2 px-3 text-right ${over ? 'text-red-700 font-bold' : 'text-slate-500'}`}>
                          {r.scheduledLabor ? fmtMoney(r.scheduledLabor) : '—'}
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            disabled={r.locked}
                            value={r.notes}
                            onChange={(e) => update(i, { notes: e.target.value })}
                            placeholder="e.g. holiday weekend"
                            className="w-full min-w-[8rem] px-2 py-1 rounded border border-slate-300 text-xs"
                          />
                        </td>
                        <td className="py-2 px-3 text-right">
                          {r.saved && !r.locked && (
                            <button onClick={() => removeRow(r)} className="text-slate-400 hover:text-red-600" title="Remove budget">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

/** "W50 · 12-10-2026": week number and its Thursday start date (mm-dd-yyyy). */
function weekOption(w: any) {
  const d = new Date(w.startsAt);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `W${String(w.weekNo).padStart(2, '0')} · ${mm}-${dd}-${d.getUTCFullYear()}`;
}
