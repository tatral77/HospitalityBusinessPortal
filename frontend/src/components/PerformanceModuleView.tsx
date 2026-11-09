'use client';

import React, { useEffect, useState } from 'react';
import {
  Award,
  Star,
  ClipboardCheck,
  Wrench,
  ShieldAlert,
  Megaphone,
  Building,
  CheckCircle2,
  AlertTriangle,
  Plus,
  FileText,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface PerformanceProps {
  user: any;
  stores: any[];
  selectedStoreId: string;
  selectedWeekId: string;
  showMessage: (type: 'ok' | 'err', text: string) => void;
}

function fmt(val: number | undefined | null): string {
  return Number(val || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export default function PerformanceModuleView({
  user,
  stores,
  selectedStoreId,
  showMessage,
}: PerformanceProps) {
  const [subTab, setSubTab] = useState<'SCORECARD' | 'REVIEWS_AUDITS' | 'FACILITIES' | 'GROWTH'>(
    'SCORECARD',
  );
  const [scorecardData, setScorecardData] = useState<any>(null);
  const [facilitiesData, setFacilitiesData] = useState<any>(null);
  const [growthData, setGrowthData] = useState<any>(null);

  // Action Plan Task Form (FR-5.06)
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSourceType, setTaskSourceType] = useState('KPI_RED');
  const [taskAssignedGm, setTaskAssignedGm] = useState('Carlos Mendez');
  const [taskDesc, setTaskDesc] = useState('');

  // Work Order Form (FR-5.08)
  const [woIssue, setWoIssue] = useState('');
  const [woVendor, setWoVendor] = useState('Brazos Valley Commercial Refrigeration');
  const [woCost, setWoCost] = useState('350');
  const [woDowntime, setWoDowntime] = useState('2.0');

  useEffect(() => {
    loadPhase5All();
  }, [selectedStoreId]);

  async function loadPhase5All() {
    try {
      const [sc, fac, gr] = await Promise.all([
        apiFetch('/performance/scorecard'),
        apiFetch('/performance/facilities'),
        apiFetch('/performance/growth'),
      ]);
      setScorecardData(sc);
      setFacilitiesData(fac);
      setGrowthData(gr);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleCreateActionTask(e: React.FormEvent) {
    e.preventDefault();
    try {
      const updated = await apiFetch('/performance/action-tasks', {
        method: 'POST',
        body: JSON.stringify({
          storeId: selectedStoreId,
          sourceType: taskSourceType,
          title: taskTitle,
          description: taskDesc,
          assignedGm: taskAssignedGm,
        }),
      });
      setScorecardData(updated);
      setTaskTitle('');
      setTaskDesc('');
      showMessage('ok', 'GM Action Plan Task created and published to Director of Operations board (FR-5.06).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleUpdateTaskStatus(taskId: string, status: string) {
    try {
      const updated = await apiFetch(`/performance/action-tasks/${taskId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setScorecardData(updated);
      showMessage('ok', `Action Plan task marked ${status}.`);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleCreateWorkOrder(e: React.FormEvent) {
    e.preventDefault();
    try {
      const updated = await apiFetch('/performance/work-orders', {
        method: 'POST',
        body: JSON.stringify({
          storeId: selectedStoreId,
          issueDescription: woIssue,
          vendorDispatched: woVendor,
          cost: Number(woCost),
          downtimeHours: Number(woDowntime),
        }),
      });
      setFacilitiesData(updated);
      setWoIssue('');
      showMessage('ok', 'Equipment Work Order logged (FR-5.08).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleToggleAcqChecklist(targetId: string, itemIndex: number) {
    try {
      const updated = await apiFetch(`/performance/acquisitions/${targetId}/checklist`, {
        method: 'PATCH',
        body: JSON.stringify({ itemIndex }),
      });
      setGrowthData(updated);
      showMessage('ok', 'Acquisition due-diligence / onboarding checklist updated (FR-5.20 & FR-5.15).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  return (
    <div className="space-y-6">
      {/* Phase 5 Header & Sub-Navigation */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-purple-100 text-purple-900">
              PHASE 5
            </span>
            <h2 className="text-lg font-extrabold text-slate-900">
              Brand Scorecard, Reviews, Audits, Equipment, Leases &amp; M&amp;A Growth (FR-5.01 – FR-5.20)
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Tracks Franchise KPI Quintiles, Speed of Service, Steritech/RRA findings, Equipment &amp;
            McGriff Insurance, Pilot/Flying J Leases, College Station Relaunch Marketing, and
            Orange/South Main Acquisitions.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'SCORECARD', label: '1. Brand KPI Scorecard & Speed of Service (FR-5.01–5.03)', icon: Award },
            { key: 'REVIEWS_AUDITS', label: '2. Google Reviews, Steritech Audits & Action Plans (FR-5.04–5.06)', icon: Star },
            { key: 'FACILITIES', label: '3. Equipment, McGriff Insurance, Leases & Vault (FR-5.07–5.18)', icon: Wrench },
            { key: 'GROWTH', label: '4. Marketing Relaunch, 360 Pricing & M&A Pipeline (FR-5.13–5.20)', icon: Megaphone },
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
      {/* SUB-TAB 1: FRANCHISE KPI SCORECARD & SPEED OF SERVICE (FR-5.01–5.03)  */}
      {/* ===================================================================== */}
      {subTab === 'SCORECARD' && scorecardData && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-base text-slate-900">
                Denny&apos;s Franchise Dashboard Monthly KPI Scorecard (FR-5.01)
              </h3>
              <p className="text-xs text-slate-500">
                Compared against DMA Average BBI (80.5%) and System Top 20% BBI (89.0%) + System Ignite Benchmark (87.0%).
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Store</th>
                    <th className="py-2.5 px-3 text-center">Quintile</th>
                    <th className="py-2.5 px-3 text-right">AUV</th>
                    <th className="py-2.5 px-3 text-right">Comp Sales %</th>
                    <th className="py-2.5 px-3 text-right">Off-Premise %</th>
                    <th className="py-2.5 px-3 text-right">BBI Overall (Food/Svc)</th>
                    <th className="py-2.5 px-3 text-right">Google ★</th>
                    <th className="py-2.5 px-3 text-right">RRA Score (Crit)</th>
                    <th className="py-2.5 px-3 text-right">Ignite %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(scorecardData.kpiSnapshots || []).map((k: any) => (
                    <tr key={k.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        #{k.store?.storeNo} — {k.store?.city}, {k.store?.state}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded font-black text-[11px] ${
                            k.quintile === 1
                              ? 'bg-emerald-100 text-emerald-900'
                              : k.quintile === 2
                                ? 'bg-blue-100 text-blue-900'
                                : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          Q{k.quintile}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold">{fmt(k.auv)}</td>
                      <td
                        className={`py-2.5 px-3 text-right font-bold ${
                          k.compSalesPct >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        +{k.compSalesPct}%
                      </td>
                      <td className="py-2.5 px-3 text-right text-blue-700 font-semibold">
                        +{k.offPremiseGrowthPct}%
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span
                          className={`font-black ${
                            k.bbiOverall >= k.dmaAvgBbi ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {k.bbiOverall}%
                        </span>{' '}
                        <span className="text-[10px] text-slate-500">
                          ({k.bbiFood}/{k.bbiService})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-amber-600">
                        ★ {k.googleRating}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="font-bold">{k.rraScore}%</span>
                        {k.rraCriticalCount > 0 && (
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-bold">
                            {k.rraCriticalCount} Crit
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span
                          className={`font-bold ${
                            k.igniteCompletionPct >= 87 ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {k.igniteCompletionPct}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Speed of Service & Daypart Sales Pattern (FR-5.02 & FR-5.03) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                Speed of Service by Daypart &amp; Xformity Day-Part Sales Pattern (FR-5.02 &amp; FR-5.03)
              </h3>
              <p className="text-xs text-slate-500">
                Standards enforced: Table Turn ≤ 40 min · Ticket Time ≤ 11 min · Cook Time ≤ 10 min.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">Store</th>
                    <th className="py-2 px-3">Daypart</th>
                    <th className="py-2 px-3 text-right">Table Turn (≤40m)</th>
                    <th className="py-2 px-3 text-right">Ticket Time (≤11m)</th>
                    <th className="py-2 px-3 text-right">Cook Time (≤10m)</th>
                    <th className="py-2 px-3 text-right">Win the Weekend</th>
                    <th className="py-2 px-3 text-right">Hourly Checks / Sales</th>
                    <th className="py-2 px-3 text-right">WoW %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(scorecardData.speedLogs || []).map((s: any) => (
                    <tr key={s.id}>
                      <td className="py-2 px-3 font-bold">#{s.store?.storeNo}</td>
                      <td className="py-2 px-3 font-semibold">{s.daypart}</td>
                      <td
                        className={`py-2 px-3 text-right font-bold ${
                          s.tableTurnMin > 40 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {s.tableTurnMin}m
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-bold ${
                          s.ticketTimeMin > 11 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {s.ticketTimeMin}m
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-bold ${
                          s.cookTimeMin > 10 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {s.cookTimeMin}m
                      </td>
                      <td className="py-2 px-3 text-right font-semibold">
                        {s.winTheWeekendTicketMin}m
                      </td>
                      <td className="py-2 px-3 text-right">
                        {s.hourlyChecks} chks / {fmt(s.hourlySales)}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-bold ${
                          s.wowChangePct >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {s.wowChangePct >= 0 ? `+${s.wowChangePct}%` : `${s.wowChangePct}%`}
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
      {/* SUB-TAB 2: GOOGLE REVIEWS, STERITECH AUDITS & ACTION PLANS            */}
      {/* ===================================================================== */}
      {subTab === 'REVIEWS_AUDITS' && scorecardData && (
        <div className="space-y-6">
          {/* Cross-Store Review Theme Matrix & Reviews (FR-5.04) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Multi-Store Google Review Log &amp; Theme Matrix (FR-5.04)
                </h3>
                <p className="text-xs text-slate-500">
                  Tracks guest sentiment across Slow Service, Cold Food, Cleanliness, To-Go Accuracy, and Value.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(scorecardData.themeMatrix || {}).map(([tag, count]: any) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 text-xs font-bold"
                  >
                    {tag}: {count}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(scorecardData.reviews || []).map((r: any) => (
                <div key={r.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      #{r.store?.storeNo} {r.store?.city} · {r.reviewerName}
                    </span>
                    <span
                      className={`font-black px-2 py-0.5 rounded ${
                        r.stars >= 4
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {'★'.repeat(r.stars)} ({r.stars}/5)
                    </span>
                  </div>
                  <p className="text-slate-700">{r.text}</p>
                  <div className="flex flex-wrap gap-1">
                    {(r.themeTags || []).map((t: string) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  {r.responseText && (
                    <div className="p-2 rounded bg-white border border-slate-200 text-slate-600">
                      <strong>GM/Owner Response:</strong> {r.responseText}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Steritech / RRA / Health Audits (FR-5.05) & Director of Ops Action Plans (FR-5.06) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="font-bold text-sm text-slate-900">
                Steritech Brand Protection, RRA, Fire &amp; Health Audits (FR-5.05)
              </h3>
              {(scorecardData.audits || []).map((a: any) => (
                <div key={a.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-slate-900">
                      #{a.store?.storeNo} — {a.auditType}
                    </span>
                    <span className="font-black text-emerald-800">
                      Score: {a.score}% ({a.criticalCount} Critical)
                    </span>
                  </div>
                  {(a.findings || []).map((f: any) => (
                    <div key={f.id} className="p-2.5 rounded bg-white border border-slate-200 space-y-1">
                      <div className="flex justify-between">
                        <span className="font-bold text-red-700">
                          Priority: {f.priority} {f.repeatFinding ? '(REPEAT)' : ''}
                        </span>
                        <span className="font-semibold text-slate-500">
                          Due: {f.dueOn?.slice(0, 10)} · {f.status}
                        </span>
                      </div>
                      <div>{f.findingText}</div>
                      <div className="text-slate-500">
                        <strong>Corrective Action:</strong> {f.correctiveAction}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            {/* Action Plan Board (FR-5.06) */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="font-bold text-sm text-slate-900">
                Director of Operations GM Action Plan Tracker (FR-5.06)
              </h3>
              <div className="space-y-2">
                {(scorecardData.actionTasks || []).map((t: any) => (
                  <div key={t.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                        #{t.store?.storeNo} · {t.sourceType}
                      </span>
                      <span className="font-bold text-slate-700">
                        Assigned GM: {t.assignedGm} · Due {t.dueOn?.slice(0, 10)}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900">{t.title}</div>
                    <div className="text-slate-600">{t.description}</div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-extrabold text-emerald-800">Status: {t.status}</span>
                      {t.status !== 'CLOSED' && (
                        <button
                          onClick={() => handleUpdateTaskStatus(t.id, 'CLOSED')}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold text-[10px]"
                        >
                          Mark Closed
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleCreateActionTask} className="pt-3 border-t border-slate-200 space-y-2 text-xs">
                <div className="font-bold text-slate-800">Assign New Action Plan Task to Store GM</div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Action Plan Title"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    className="px-2.5 py-1.5 rounded border border-slate-300 bg-amber-50/60"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Assigned GM"
                    value={taskAssignedGm}
                    onChange={(e) => setTaskAssignedGm(e.target.value)}
                    className="px-2.5 py-1.5 rounded border border-slate-300 bg-amber-50/60"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-amber-400 font-bold"
                >
                  + Create GM Action Plan Task
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 3: EQUIPMENT, MCGRIFF INSURANCE, LEASES, VENDORS & VAULT      */}
      {/* ===================================================================== */}
      {subTab === 'FACILITIES' && facilitiesData && (
        <div className="space-y-6">
          {/* Equipment Register & Work Orders (FR-5.07 & FR-5.08) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-bold text-sm text-slate-900">
              Store Equipment Register (30-Month Oven Warranty Tracking) &amp; Repair Work Orders (FR-5.07 &amp; FR-5.08)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">Store</th>
                    <th className="py-2 px-3">Unit / Maker / Model</th>
                    <th className="py-2 px-3">Serial #</th>
                    <th className="py-2 px-3 text-right">Cost</th>
                    <th className="py-2 px-3">Purchased</th>
                    <th className="py-2 px-3">Warranty End</th>
                    <th className="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(facilitiesData.equipments || []).map((eq: any) => (
                    <tr key={eq.id}>
                      <td className="py-2 px-3 font-bold">#{eq.store?.storeNo}</td>
                      <td className="py-2 px-3">
                        <div className="font-bold text-slate-900">{eq.unitName}</div>
                        <div className="text-[10px] text-slate-500">
                          {eq.maker} · {eq.modelNo} · Vendor: {eq.vendor}
                        </div>
                      </td>
                      <td className="py-2 px-3 font-mono">{eq.serialNo}</td>
                      <td className="py-2 px-3 text-right font-bold">{fmt(eq.cost)}</td>
                      <td className="py-2 px-3">{eq.purchasedOn?.slice(0, 10)}</td>
                      <td className="py-2 px-3 font-bold text-emerald-800">
                        {eq.warrantyEndOn?.slice(0, 10)}
                      </td>
                      <td className="py-2 px-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[10px]">
                          {eq.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form onSubmit={handleCreateWorkOrder} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 text-xs">
              <input
                type="text"
                required
                placeholder="Breakdown / Repair Issue Description"
                value={woIssue}
                onChange={(e) => setWoIssue(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-amber-50/60"
              />
              <input
                type="text"
                required
                placeholder="Vendor Dispatched"
                value={woVendor}
                onChange={(e) => setWoVendor(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-amber-50/60"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Est Cost ($)"
                value={woCost}
                onChange={(e) => setWoCost(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-amber-50/60"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 text-amber-400 font-bold"
              >
                + Dispatch Work Order (FR-5.08)
              </button>
            </form>
          </div>

          {/* Insurance Policies (McGriff / CAH Workers Comp — FR-5.18) & Store Leases (Pilot/Flying J — FR-5.17) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <h3 className="font-bold text-sm text-slate-900">
                Entity Insurance Register (McGriff · Equipment Breakdown · CAH TX Workers&apos; Comp — FR-5.18 &amp; FR-5.09)
              </h3>
              {(facilitiesData.insurancePolicies || []).map((pol: any) => (
                <div key={pol.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>
                      {pol.entity?.legalName} — {pol.carrier} ({pol.policyNo})
                    </span>
                    <span className="text-amber-800">Renews: {pol.renewsOn?.slice(0, 10)}</span>
                  </div>
                  <div className="font-semibold text-emerald-800">{pol.coverageType}</div>
                  <div className="text-slate-600">
                    Broker: {pol.broker} · Limit: {fmt(pol.limitAmount)} · Deductible: {fmt(pol.deductible)} · Annual Premium: {fmt(pol.annualPremium)}
                  </div>
                  <div className="text-[11px] text-slate-500">{pol.notes}</div>
                </div>
              ))}
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <h3 className="font-bold text-sm text-slate-900">
                Store Lease Register (Pilot/Flying J #8594 Tulsa Assignment &amp; Detering Woodridge — FR-5.17)
              </h3>
              {(facilitiesData.leases || []).map((ls: any) => (
                <div key={ls.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>
                      #{ls.store?.storeNo} {ls.store?.city} — Landlord: {ls.landlord}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[10px]">
                      {ls.assignmentStatus}
                    </span>
                  </div>
                  <div>
                    Tenant: <strong>{ls.tenantEntityName}</strong> · Base Rent: <strong>{fmt(ls.baseRentMonthly)}/mo</strong> · % Rent: {ls.pctRentRule}
                  </div>
                  <div className="text-slate-600">
                    Options: {ls.renewalOptions} · Doc: <code>{ls.consentDocName}</code>
                  </div>
                  <div className="text-[11px] font-semibold text-amber-800">{ls.keyDateReminder}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Approved Vendor Directory with Cross-Store Pricing (NuCO2 Case #8105719 — FR-5.10) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <h3 className="font-bold text-sm text-slate-900">
              Approved Vendor Directory &amp; Cross-Store Price Comparison (NuCO2 Case #8105719, Ecolab, Solink — FR-5.10)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {(facilitiesData.approvedVendors || []).map((v: any) => (
                <div key={v.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-bold text-slate-900">{v.vendorName}</div>
                  <div className="text-[11px] text-slate-500">
                    Acct: <code>{v.accountNo}</code> · {v.contactInfo}
                  </div>
                  <div className="space-y-1 pt-1 border-t border-slate-200">
                    {Object.entries(v.storePricing || {}).map(([stName, price]: any) => (
                      <div key={stName} className="flex justify-between">
                        <span>{stName}:</span>
                        <strong
                          className={
                            String(price).includes('Variance') ? 'text-red-600' : 'text-slate-900'
                          }
                        >
                          {price}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 4: MARKETING RELAUNCH, 360 PRICING & M&A ACQUISITION PIPELINE */}
      {/* ===================================================================== */}
      {subTab === 'GROWTH' && growthData && (
        <div className="space-y-6">
          {/* Local Store Marketing Campaigns (College Station 4-Week Relaunch & Brenham Google Ads — FR-5.19) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-bold text-base text-slate-900">
              Local Store Marketing Campaigns: College Station 4-Week Relaunch &amp; Brenham Google Ads (FR-5.19)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(growthData.campaigns || []).map((c: any) => (
                <div key={c.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="font-extrabold text-sm text-slate-900">{c.name}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold text-[10px]">
                      {c.status}
                    </span>
                  </div>
                  <div className="text-slate-600">
                    <strong>Channel:</strong> {c.channel}
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-slate-700">
                    <strong>Phased Sequence:</strong> {c.launchPhase}
                  </div>
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    <div>
                      <div className="text-[10px] text-slate-500">Budget / Spend</div>
                      <div className="font-bold">
                        {fmt(c.spendToDate)} / {fmt(c.budget)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Google Ads Clicks</div>
                      <div className="font-bold text-blue-700">
                        {c.googleAdsClicks?.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Sales Lift %</div>
                      <div className="font-black text-emerald-700">+{c.salesLiftPct}%</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Guest Count Lift</div>
                      <div className="font-black text-emerald-700">+{c.guestLiftPct}%</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* M&A Acquisition Pipeline & FR-5.15 New Store Onboarding Checklist (Orange TX & South Main TX — FR-5.20) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-base text-slate-900">
                M&amp;A Acquisition Pipeline &amp; New-Store Onboarding Workspace (Orange, TX &amp; South Main — FR-5.20 &amp; FR-5.15)
              </h3>
              <p className="text-xs text-slate-500">
                Tracks seller TTM sales, lease terms, remodel obligations, LOI terms, and interactive due-diligence / FR-5.15 onboarding checklists.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {(growthData.acquisitionTargets || []).map((t: any) => (
                <div key={t.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-extrabold text-sm text-slate-900">{t.targetName}</div>
                      <div className="text-slate-500">
                        Seller: {t.sellerName} · {t.city}, {t.state}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px]">
                      {t.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-white border border-slate-200">
                    <div>
                      <div className="text-[10px] text-slate-500">Seller TTM Sales</div>
                      <div className="font-bold text-slate-900">{fmt(t.ttmSales)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">TTM Store EBITDA</div>
                      <div className="font-bold text-emerald-700">{fmt(t.ttmStoreEbitda)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Proposed Price</div>
                      <div className="font-black text-slate-900">
                        {fmt(t.proposedPurchasePrice)}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1 text-slate-700">
                    <div>
                      <strong>LOI Terms:</strong> {t.loiTerms}
                    </div>
                    <div>
                      <strong>Lease Summary:</strong> {t.leaseSummary}
                    </div>
                    <div>
                      <strong>Remodel / PIP Obligations:</strong> {t.remodelObligations}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-200">
                    <div className="font-bold text-slate-900">
                      Seller Diligence &amp; FR-5.15 New-Store Cutover Checklist (Click to Toggle):
                    </div>
                    {(t.dueDiligenceChecklist || []).map((item: any, idx: number) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleToggleAcqChecklist(t.id, idx)}
                        className="w-full text-left p-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between hover:bg-slate-100"
                      >
                        <span>{item.item}</span>
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                            item.received
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.received ? 'RECEIVED / DONE' : 'PENDING'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

