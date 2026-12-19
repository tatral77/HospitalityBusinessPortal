'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, FileUp, History, Save } from 'lucide-react';
import { apiFetch, apiUpload } from '@/lib/api';
import { Card, Field, Modal, btnAccent, btnGhost, btnPrimary, fmtDate, fmtDateTime, fmtMoney, inputCls, theadCls } from './ui';

export type Scenario = 'selected' | 'conservative' | 'base' | 'optimistic';
export const SCENARIO_LABELS: Record<Scenario, string> = {
  selected: 'Selected',
  conservative: 'Conservative',
  base: 'Base',
  optimistic: 'Optimistic',
};

/**
 * Upload a sales forecast CSV for one store: preview the rows matched to Denny's
 * weeks, choose which existing budgets to replace, then save.
 */
export default function SalesForecastUpload({
  stores,
  showMessage,
  onSaved,
}: {
  stores: any[];
  showMessage: (type: 'ok' | 'err', text: string) => void;
  onSaved: (r: { storeId: string; fromWeekId: string; toWeekId: string; year: number }) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [replace, setReplace] = useState<string[]>([]);
  const [scenario, setScenario] = useState<Scenario>('selected');
  const [busy, setBusy] = useState(false);
  const [uploads, setUploads] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const loadUploads = () => apiFetch('/budgets/forecasts').then(setUploads).catch(() => undefined);
  useEffect(() => {
    loadUploads();
  }, []);

  async function check(f: File, storeId?: string) {
    setBusy(true);
    try {
      setPreview(await apiUpload('/budgets/forecasts/preview', f, { storeId }));
      setFile(f);
      setReplace([]);
    } catch (e: any) {
      showMessage('err', e.message);
    } finally {
      setBusy(false);
    }
  }

  function close() {
    setPreview(null);
    setFile(null);
    setReplace([]);
    setScenario('selected');
  }

  async function save() {
    if (!file || !preview?.store) return;
    setBusy(true);
    try {
      const r = await apiUpload('/budgets/forecasts', file, {
        storeId: preview.store.id,
        replaceWeekIds: replace.join(','),
        scenario,
      });
      showMessage(
        'ok',
        `Forecast saved for #${preview.store.storeNo}: ${r.weeks} week(s)${r.budgetsReplaced ? `, ${r.budgetsReplaced} budget(s) replaced` : ''}.`,
      );
      const year = preview.forecastYear;
      close();
      loadUploads();
      onSaved({ storeId: r.storeId, fromWeekId: r.fromWeekId, toWeekId: r.toWeekId, year });
    } catch (e: any) {
      showMessage('err', e.message);
    } finally {
      setBusy(false);
    }
  }

  const replaceable: string[] = preview ? preview.rows.filter((r: any) => r.budget && !r.locked && !r.error).map((r: any) => r.weekId) : [];

  return (
    <Card
      title={<span className="flex items-center gap-2"><FileUp className="w-4 h-4 text-amber-500" /> Sales forecast</span>}
      subtitle="Upload a store's yearly forecast (CSV). Its weekly sales become the suggestions below. You check everything before it is saved."
      actions={
        <>
          {uploads.length > 0 && (
            <button onClick={() => setShowHistory(!showHistory)} className={btnGhost} aria-expanded={showHistory}>
              <History className="w-3.5 h-3.5" /> Past uploads ({uploads.length})
            </button>
          )}
          <input
            ref={input}
            type="file"
            accept=".csv"
            className="hidden"
            aria-label="Sales forecast CSV file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = ''; // so the same file can be chosen again after a fix
              if (f) check(f);
            }}
          />
          <button onClick={() => input.current?.click()} disabled={busy} className={btnPrimary}>
            <FileUp className="w-3.5 h-3.5" /> {busy && !preview ? 'Reading…' : 'Upload forecast'}
          </button>
        </>
      }
      padded={showHistory}
    >
      {showHistory && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className={theadCls}>
              <tr>
                <th className="py-2 px-3">Store</th>
                <th className="py-2 px-3">File</th>
                <th className="py-2 px-3">Weeks starting</th>
                <th className="py-2 px-3 text-right">Selected total</th>
                <th className="py-2 px-3">Uploaded</th>
                <th className="py-2 px-3">In use</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {uploads.map((u) => (
                <tr key={u.id} className={u.activeWeeks ? '' : 'text-slate-400'}>
                  <td className="py-2 px-3 font-bold whitespace-nowrap">{u.storeName}</td>
                  <td className="py-2 px-3">{u.fileName}</td>
                  <td className="py-2 px-3 whitespace-nowrap">{fmtDate(u.firstWeek)} to {fmtDate(u.lastWeek)}</td>
                  <td className="py-2 px-3 text-right">{fmtMoney(u.selectedTotal)}</td>
                  <td className="py-2 px-3">{fmtDateTime(u.createdAt)} by {u.uploadedByName}</td>
                  <td className="py-2 px-3 whitespace-nowrap">{u.activeWeeks ? `${u.activeWeeks} of ${u.weeks} weeks` : 'Replaced'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {preview && (
        <Modal wide title={`Check forecast: ${preview.fileName}`} onClose={() => !busy && close()}>
          <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-4">
              <div className="w-64">
                <Field
                  label="Store"
                  hint={preview.storeFromFileName ? 'Taken from the file name. Check it is right.' : preview.store ? undefined : 'The file name has no store number. Choose the store.'}
                >
                  <select
                    value={preview.store?.id || ''}
                    disabled={busy}
                    onChange={(e) => file && e.target.value && check(file, e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Choose a store…</option>
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>#{s.storeNo} {s.city}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="text-xs text-slate-600">
                <div className="font-bold text-slate-900">
                  {preview.rows.length} week(s) · {preview.forecastYear} Selected total {fmtMoney(preview.totals.selected)}
                </div>
                {preview.priorYear && <div>{preview.priorYear} base {fmtMoney(preview.totals.priorBase)}</div>}
                {preview.skipped > 0 && <div>{preview.skipped} total or note row(s) skipped</div>}
              </div>
            </div>

            {preview.errorCount > 0 && (
              <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
                {preview.errorCount} row(s) have problems, marked in red below. Fix the file and upload it again. Nothing has been saved.
              </div>
            )}
            {preview.warnings.length > 0 && (
              <ul className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
                {preview.warnings.map((w: string) => (
                  <li key={w} className="flex gap-1.5"><AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {w}</li>
                ))}
              </ul>
            )}

            {replaceable.length > 0 && !preview.errorCount && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs flex flex-wrap items-center gap-3">
                <span>
                  <b>{replaceable.length} week(s) already have a budget.</b> Tick the ones to replace; their labor and food % stay the same.
                </span>
                <button onClick={() => setReplace(replace.length === replaceable.length ? [] : replaceable)} className={btnGhost}>
                  {replace.length === replaceable.length ? 'Untick all' : 'Tick all'}
                </button>
                <label className="flex items-center gap-1.5">
                  Replace with
                  <select value={scenario} onChange={(e) => setScenario(e.target.value as Scenario)} className="px-2 py-1 rounded border border-slate-300 bg-white">
                    {Object.entries(SCENARIO_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className={theadCls}>
                  <tr>
                    <th className="py-2 px-1.5">In the file</th>
                    <th className="py-2 px-1.5">Week</th>
                    {preview.priorYear && <th className="py-2 px-1.5 text-right">{preview.priorYear} base</th>}
                    <th className="py-2 px-1.5 text-right">Conservative</th>
                    <th className="py-2 px-1.5 text-right">Base</th>
                    <th className="py-2 px-1.5 text-right">Optimistic</th>
                    <th className="py-2 px-1.5 text-right">Selected</th>
                    {preview.priorYear && <th className="py-2 px-1.5 text-right">Change</th>}
                    <th className="py-2 px-1.5">Replace budget</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {preview.rows.map((r: any) => (
                    <tr key={r.line} className={r.error ? 'bg-red-50' : ''}>
                      <td className="py-1.5 px-1.5 whitespace-nowrap">{r.weekText}</td>
                      <td className="py-1.5 px-1.5">
                        {r.error ? <span className="text-red-700 font-semibold">Line {r.line}: {r.error}</span> : <b>{r.weekLabel.slice(0, 3)}</b>}
                      </td>
                      {preview.priorYear && <td className="py-1.5 px-1.5 text-right">{cell(r.priorBase)}</td>}
                      <td className="py-1.5 px-1.5 text-right">{cell(r.conservative)}</td>
                      <td className="py-1.5 px-1.5 text-right">{cell(r.base)}</td>
                      <td className="py-1.5 px-1.5 text-right">{cell(r.optimistic)}</td>
                      <td className="py-1.5 px-1.5 text-right font-bold">{cell(r.selected)}</td>
                      {preview.priorYear && <td className="py-1.5 px-1.5 text-right">{r.changePct === null ? '—' : `${r.changePct}%`}</td>}
                      <td className="py-1.5 px-1.5 whitespace-nowrap">
                        {!r.budget ? (
                          <span className="text-slate-400">None</span>
                        ) : r.locked ? (
                          <span className="text-slate-500">{fmtMoney(r.budget.projectedSales)} (locked)</span>
                        ) : (
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              aria-label={`Replace the ${r.weekLabel?.slice(0, 3)} budget of ${fmtMoney(r.budget.projectedSales)}`}
                              checked={replace.includes(r.weekId)}
                              disabled={!!r.error}
                              onChange={(e) => setReplace(e.target.checked ? [...replace, r.weekId] : replace.filter((x) => x !== r.weekId))}
                            />
                            {fmtMoney(r.budget.projectedSales)}
                          </label>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="sticky -bottom-5 -mx-5 -mb-5 px-5 py-3 bg-white border-t border-slate-200 flex justify-end gap-2">
              <button onClick={close} disabled={busy} className={btnGhost}>Cancel</button>
              <button onClick={save} disabled={busy || !preview.store || preview.errorCount > 0} className={btnAccent}>
                <Save className="w-3.5 h-3.5" />{' '}
                {busy ? 'Working…' : `Save forecast${replace.length ? ` and replace ${replace.length} budget(s)` : ''}`}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}

const cell = (v: number | null) => (v === null ? '—' : fmtMoney(v));
