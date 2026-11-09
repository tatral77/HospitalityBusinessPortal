'use client';

import React, { useEffect, useState } from 'react';
import {
  Users,
  FileSpreadsheet,
  DollarSign,
  UserCheck,
  CalendarClock,
  Download,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  FolderKanban,
  Upload,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

function fmtCurrency(val: number | undefined | null): string {
  const n = Number(val || 0);
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

interface Props {
  user: any;
  stores: any[];
  selectedStoreId: string;
  selectedWeekId: string;
  showMessage: (type: 'ok' | 'err', text: string) => void;
}

export default function PayrollModuleView({
  user,
  stores,
  selectedStoreId,
  selectedWeekId,
  showMessage,
}: Props) {
  const [subTab, setSubTab] = useState<
    'PAYROLL' | 'EMPLOYEES' | 'ADVANCES' | 'ONBOARDING' | 'SCHEDULE'
  >('PAYROLL');

  const [employees, setEmployees] = useState<any[]>([]);
  const [periods, setPeriods] = useState<any[]>([]);
  const [advances, setAdvances] = useState<any[]>([]);
  const [applicants, setApplicants] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [batchResults, setBatchResults] = useState<any[] | null>(null);

  // Mapping inline edit state (FR-3.05)
  const [adpFileEdits, setAdpFileEdits] = useState<Record<string, string>>({});

  // Advance form state (FR-3.10)
  const [advEmpId, setAdvEmpId] = useState('');
  const [advAmount, setAdvAmount] = useState('150');
  const [advInstallments, setAdvInstallments] = useState('3');
  const [advNotes, setAdvNotes] = useState('');

  // Schedule form state (FR-3.15)
  const [schEmpId, setSchEmpId] = useState('');
  const [schDate, setSchDate] = useState('2026-10-31');
  const [schShiftType, setSchShiftType] = useState('AM_6_TO_6');
  const [schStation, setSchStation] = useState('FOH_SERVER');
  const [schHours, setSchHours] = useState('12');

  // Xformity Import Modal (FR-3.03)
  const [showImportModal, setShowImportModal] = useState(false);
  const [xformityText, setXformityText] = useState(
    'XF-7916-1048 | Kayla Henderson | 5 | Server | 2.13 | 8 | 0 | 25.00 | 5.00',
  );

  useEffect(() => {
    if (!selectedStoreId) return;
    loadPhase3Data();
  }, [selectedStoreId, selectedWeekId]);

  async function loadPhase3Data() {
    try {
      const [empList, periodList, advList, appList, shiftList] = await Promise.all([
        apiFetch(`/payroll/employees?storeId=${selectedStoreId}`),
        apiFetch(`/payroll/store/${selectedStoreId}/periods`),
        apiFetch(`/payroll/store/${selectedStoreId}/advances`),
        apiFetch(`/payroll/store/${selectedStoreId}/applicants`),
        selectedWeekId
          ? apiFetch(`/payroll/store/${selectedStoreId}/week/${selectedWeekId}/schedule`)
          : Promise.resolve([]),
      ]);

      setEmployees(empList);
      setPeriods(periodList);
      setAdvances(advList);
      setApplicants(appList);
      setShifts(shiftList);

      const mapEdits: Record<string, string> = {};
      for (const e of empList) {
        mapEdits[e.id] = e.adpFileNo || '';
      }
      setAdpFileEdits(mapEdits);

      if (empList.length > 0 && !advEmpId) {
        setAdvEmpId(empList[0].id);
        setSchEmpId(empList[0].id);
      }
    } catch (err: any) {
      showMessage('err', err.message || 'Failed to load Phase 3 payroll data');
    }
  }

  const activePeriod = periods[0];

  async function handleSaveAdpMapping(employeeId: string) {
    try {
      await apiFetch(`/payroll/employees/${employeeId}/mapping`, {
        method: 'PATCH',
        body: JSON.stringify({
          adpFileNo: adpFileEdits[employeeId],
        }),
      });
      await loadPhase3Data();
      showMessage('ok', 'Xformity Corporate ID ↔ ADP File # mapping saved (FR-3.01 / FR-3.05).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleGenerateEpi(periodId: string) {
    try {
      const exp = await apiFetch(`/payroll/periods/${periodId}/export-epi`, {
        method: 'POST',
      });
      await loadPhase3Data();
      showMessage(
        'ok',
        `ADP EPI CSV generated for Co Code ${exp.companyCode} (Folder ${exp.storeFolder}, Batch ${exp.batchId}) (FR-3.08)!`,
      );
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleRunAllStoresBatch() {
    try {
      const res = await apiFetch('/payroll/batch-export-all', {
        method: 'POST',
        body: JSON.stringify({ adpWeekNo: 45 }),
      });
      setBatchResults(res);
      await loadPhase3Data();
      showMessage('ok', 'Executed Multi-Store Payroll Package across all 5 entities (FR-3.20)!');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  function downloadEpiCsv(exp: any) {
    const blob = new Blob([exp.csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `EPI_${exp.companyCode}_${exp.storeFolder}_${exp.batchId}.csv`;
    a.click();
  }

  async function handleImportXformity() {
    if (!activePeriod) return;
    try {
      const rows = xformityText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const [
            corporateId,
            name,
            jobCode,
            jobDesc,
            rate,
            regHours,
            otHours,
            chargedTips,
            cashTips,
          ] = line.split('|').map((s) => s?.trim() || '');
          return {
            corporateId,
            name,
            jobCode: jobCode || '5',
            jobDesc: jobDesc || 'Server',
            rate: Number(rate || 2.13),
            regHours: Number(regHours || 0),
            otHours: Number(otHours || 0),
            chargedTips: Number(chargedTips || 0),
            cashTips: Number(cashTips || 0),
          };
        });

      await apiFetch(`/payroll/periods/${activePeriod.id}/import-xformity`, {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      setShowImportModal(false);
      await loadPhase3Data();
      showMessage('ok', 'Xformity Payroll Detail imported and audited for tip-credit compliance (FR-3.03, FR-3.06).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleCreateAdvance(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/payroll/advances', {
        method: 'POST',
        body: JSON.stringify({
          storeId: selectedStoreId,
          employeeId: advEmpId,
          originalAmount: Number(advAmount),
          totalInstallments: Number(advInstallments),
          notes: advNotes,
        }),
      });
      setAdvNotes('');
      await loadPhase3Data();
      showMessage('ok', 'Employee cash advance scheduled for payroll deduction (FR-3.10).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleToggleTask(taskId: string, completed: boolean) {
    try {
      await apiFetch(`/payroll/onboarding-tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed }),
      });
      await loadPhase3Data();
      showMessage('ok', 'Onboarding checklist item updated (FR-3.12).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleAcceptApplicant(applicantId: string) {
    try {
      await apiFetch(`/payroll/applicants/${applicantId}/accept`, {
        method: 'POST',
      });
      await loadPhase3Data();
      showMessage(
        'ok',
        'Job offer accepted! Created employee record and initialized state onboarding checklist (FR-3.12, FR-3.21).',
      );
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleCreateShift(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/payroll/schedule', {
        method: 'POST',
        body: JSON.stringify({
          storeId: selectedStoreId,
          weekId: selectedWeekId,
          employeeId: schEmpId,
          date: schDate,
          shiftType: schShiftType,
          station: schStation,
          scheduledHours: Number(schHours),
        }),
      });
      await loadPhase3Data();
      showMessage('ok', '12-hour FOH/BOH shift scheduled (FR-3.15).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  const storeIgniteAvg =
    employees.length > 0
      ? Math.round(
          employees.reduce((acc, e) => acc + Number(e.igniteCompletionPct || 0), 0) /
            employees.length,
        )
      : 100;

  return (
    <div className="space-y-6">
      {/* Phase 3 Sub-Navigation Bar */}
      <div className="no-print bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            {
              key: 'PAYROLL',
              label: 'Consolidated Payroll, Tip Audit & ADP EPI (FR-3.02–3.09, 3.20)',
              icon: FileSpreadsheet,
            },
            {
              key: 'EMPLOYEES',
              label: 'Employee Master & ADP ID Mapping (FR-3.01, 3.05, 3.16)',
              icon: Users,
            },
            {
              key: 'ADVANCES',
              label: 'Cash Advance Ledger (FR-3.10)',
              icon: DollarSign,
            },
            {
              key: 'ONBOARDING',
              label: 'Onboarding (TX/OK/LA), I-9 Vault & Applicants (FR-3.12–3.14, 3.21)',
              icon: UserCheck,
            },
            {
              key: 'SCHEDULE',
              label: 'Weekly 12-Hr FOH/BOH Schedule (FR-3.15)',
              icon: CalendarClock,
            },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                onClick={() => setSubTab(t.key as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                  subTab === t.key
                    ? 'bg-slate-900 text-amber-300 shadow'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* =================================================================== */}
      {/* SUB-TAB 1: CONSOLIDATED PAYROLL, TIP AUDIT & ADP EPI (FR-3.02–3.20) */}
      {/* =================================================================== */}
      {subTab === 'PAYROLL' && activePeriod && (
        <div className="space-y-6">
          {/* Top Period Header & One-Click Multi-Store Batch Action (FR-3.02, FR-3.08, FR-3.20) */}
          <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-xs">
                  ADP Co Code: {activePeriod.entity?.adpCompanyCode}
                </span>
                <h2 className="text-lg font-extrabold">{activePeriod.label}</h2>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Entity: <strong className="text-white">{activePeriod.entity?.legalName}</strong> ·
                Store Folder:{' '}
                <strong className="text-amber-300">
                  {activePeriod.store?.storeNo?.padStart(6, '0')}
                </strong>{' '}
                · Register Gross: {fmtCurrency(activePeriod.grossPay)} · Employer Taxes:{' '}
                {fmtCurrency(activePeriod.employerTaxes)} (SUTA {activePeriod.sutaRate}%)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowImportModal(true)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs flex items-center gap-1.5 border border-slate-700"
              >
                <Upload className="w-3.5 h-3.5" /> Import Xformity Payroll Detail (FR-3.03)
              </button>
              <button
                onClick={() => handleGenerateEpi(activePeriod.id)}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow"
              >
                <Download className="w-3.5 h-3.5" /> Generate Store ADP EPI CSV (FR-3.08)
              </button>
              <button
                onClick={handleRunAllStoresBatch}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow"
              >
                <FolderKanban className="w-3.5 h-3.5" /> Run All 5 Stores Payroll Package (FR-3.20)
              </button>
            </div>
          </div>

          {/* Multi-Store Batch Output Folders (FR-3.20: 007916, 008615, 007631, 008594, 009318) */}
          {batchResults && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-slate-900">
                  All-Stores Payroll Package Output Folders (FR-3.20)
                </h3>
                <button
                  onClick={() => setBatchResults(null)}
                  className="text-xs text-slate-400 hover:text-slate-700"
                >
                  Close
                </button>
              </div>
              <div className="grid sm:grid-cols-5 gap-3 text-xs">
                {batchResults.map((b) => (
                  <div
                    key={b.storeFolder}
                    className={`p-3.5 rounded-xl border ${
                      b.status === 'SUCCESS'
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : 'bg-red-50 border-red-300'
                    }`}
                  >
                    <div className="font-mono font-black text-slate-900">
                      Folder /{b.storeFolder}/
                    </div>
                    <div className="text-[11px] text-slate-600">
                      ADP Co Code: <strong>{b.companyCode}</strong>
                    </div>
                    <div className="mt-2">
                      {b.status === 'SUCCESS' ? (
                        <>
                          <span className="px-2 py-0.5 rounded bg-emerald-200 text-emerald-900 font-bold text-[10px]">
                            EPI CSV READY
                          </span>
                          <div className="text-[11px] text-slate-600 mt-1">
                            Shortfall Make-Up: {fmtCurrency(b.auditSummary?.totalTipShortfallMakeUp)}
                          </div>
                          <button
                            onClick={() => downloadEpiCsv(b)}
                            className="mt-2 w-full py-1 rounded bg-slate-900 text-white font-bold text-[11px]"
                          >
                            Download {b.companyCode} CSV
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="px-2 py-0.5 rounded bg-red-200 text-red-900 font-bold text-[10px]">
                            BLOCKED (FR-3.05)
                          </span>
                          <div className="text-[11px] text-red-700 mt-1">{b.message}</div>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Consolidated Payroll & Minimum-Wage Tip-Credit Audit Table (FR-3.04, FR-3.06, FR-3.07) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Consolidated Payroll &amp; Minimum-Wage / Tip-Credit Audit Sheet (FR-3.04, FR-3.06,
                  FR-3.07)
                </h3>
                <p className="text-xs text-slate-500">
                  Tipped servers ($2.13/hr) must reach at least $7.25/hr ($5.12/hr tip credit =
                  $40.96 required per 8-hr shift). Shortfalls automatically generate a Make-Up
                  Earning line.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3">Employee &amp; Corp ID</th>
                    <th className="py-3 px-3">ADP File # (FR-3.05)</th>
                    <th className="py-3 px-3">Job Code &amp; Role (FR-3.07)</th>
                    <th className="py-3 px-3 text-right">Pay Rate</th>
                    <th className="py-3 px-3 text-right">Reg / OT Hrs</th>
                    <th className="py-3 px-3 text-right">Total Tips (Code T)</th>
                    <th className="py-3 px-3 text-right">Req. Tip Credit</th>
                    <th className="py-3 px-3 text-right">Tip Shortfall Make-Up</th>
                    <th className="py-3 px-3 text-right">Advance Ded.</th>
                    <th className="py-3 px-3">Audit Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(activePeriod.payrollLines || []).map((line: any) => {
                    const totalHrs = line.regHours + line.otHours;
                    const reqTipPool = line.tipped
                      ? Math.max(0, Math.round((line.minWageRequired - line.rate) * totalHrs * 100) / 100)
                      : 0;
                    const unmapped = !line.employee?.adpFileNo || line.hasUnmappedId;

                    return (
                      <tr
                        key={line.id}
                        className={
                          unmapped
                            ? 'bg-red-50/70'
                            : line.tipShortfall > 0
                              ? 'bg-amber-50/80'
                              : 'hover:bg-slate-50'
                        }
                      >
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{line.employee?.name}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            Corp ID: {line.employee?.corporateId}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          {unmapped ? (
                            <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 border border-red-300 font-bold text-[11px]">
                              UNMAPPED — BLOCKS EXPORT
                            </span>
                          ) : (
                            <span className="font-mono font-bold text-slate-800">
                              #{line.employee?.adpFileNo}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-bold">
                            {line.jobCode} - {line.jobDesc}
                          </span>
                          {line.tipped && (
                            <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold">
                              Tipped
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-bold">
                          {fmtCurrency(line.rate)}/hr
                        </td>
                        <td className="py-3 px-3 text-right">
                          <strong>{line.regHours}</strong> reg / <strong>{line.otHours}</strong> OT
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-700">
                          {fmtCurrency(line.totalTips)}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-600">
                          {line.tipped ? fmtCurrency(reqTipPool) : '—'}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {line.tipShortfall > 0 ? (
                            <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 border border-red-300 font-black">
                              +{fmtCurrency(line.tipShortfall)}
                            </span>
                          ) : (
                            <span className="text-slate-400">$0.00</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-amber-800">
                          {line.advanceDeduction > 0
                            ? `-${fmtCurrency(line.advanceDeduction)}`
                            : '$0.00'}
                        </td>
                        <td className="py-3 px-3">
                          {unmapped ? (
                            <span className="text-red-700 font-bold flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5" /> Map ID First
                            </span>
                          ) : line.tipShortfall > 0 ? (
                            <span className="text-amber-800 font-bold flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5" /> Shortfall Make-Up Added
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-bold flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Compliant
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Generated ADP EPI CSV Preview & Version History (FR-3.08) */}
          {activePeriod.epiExports?.length > 0 && (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Generated ADP EPI Import File — Version {activePeriod.epiExports[0].version} (Co
                    Code {activePeriod.epiExports[0].companyCode}, Folder /
                    {activePeriod.epiExports[0].storeFolder}/)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Matches ADP Workforce Now EPI CSV specification row for row (FR-3.08)
                  </p>
                </div>
                <button
                  onClick={() => downloadEpiCsv(activePeriod.epiExports[0])}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-xs flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Download EPI CSV
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-900 text-emerald-400 font-mono text-xs overflow-x-auto">
                {activePeriod.epiExports[0].csvContent}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 2: EMPLOYEE MASTER & ADP ID MAPPING (FR-3.01, 3.05, 3.16)   */}
      {/* =================================================================== */}
      {subTab === 'EMPLOYEES' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-base text-slate-900">
                Employee Master, Xformity ↔ ADP Mapping &amp; Ignite Training (FR-3.01, FR-3.05,
                FR-3.16)
              </h3>
              <p className="text-xs text-slate-500">
                Resolve unmapped Corporate IDs here to unblock ADP EPI exports. Store Ignite
                Completion Average: <strong>{storeIgniteAvg}%</strong> (System Benchmark: 87%).
              </p>
            </div>
          </div>

          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Employee</th>
                <th className="py-2.5 px-3">Work State</th>
                <th className="py-2.5 px-3">Xformity Corp ID</th>
                <th className="py-2.5 px-3">ADP File # (Editable FR-3.05)</th>
                <th className="py-2.5 px-3">Job Codes &amp; Rates (FR-3.07)</th>
                <th className="py-2.5 px-3">Ignite Training % (FR-3.16)</th>
                <th className="py-2.5 px-3 text-right">Save Mapping</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {employees.map((emp) => (
                <tr key={emp.id}>
                  <td className="py-2.5 px-3 font-bold text-slate-900">{emp.name}</td>
                  <td className="py-2.5 px-3 font-semibold">{emp.workState}</td>
                  <td className="py-2.5 px-3 font-mono">{emp.corporateId}</td>
                  <td className="py-2.5 px-3">
                    <input
                      type="text"
                      placeholder="Enter 6-digit ADP File #"
                      value={adpFileEdits[emp.id] || ''}
                      onChange={(e) =>
                        setAdpFileEdits({ ...adpFileEdits, [emp.id]: e.target.value })
                      }
                      className={`px-2.5 py-1 rounded border text-xs font-mono font-bold ${
                        !adpFileEdits[emp.id]
                          ? 'bg-red-50 border-red-400 text-red-900'
                          : 'bg-amber-50 border-amber-300 text-slate-900'
                      }`}
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex flex-wrap gap-1">
                      {(emp.jobs || []).map((j: any) => (
                        <span
                          key={j.id}
                          className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-semibold text-[11px]"
                        >
                          Job {j.jobCode} ({j.jobDesc}): ${j.payRate.toFixed(2)}/hr
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded font-bold ${
                        emp.igniteCompletionPct >= 87
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {emp.igniteCompletionPct}%
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      onClick={() => handleSaveAdpMapping(emp.id)}
                      className="px-3 py-1 rounded bg-slate-900 text-white font-bold text-[11px]"
                    >
                      Save ADP #
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 3: CASH ADVANCE LEDGER (FR-3.10)                            */}
      {/* =================================================================== */}
      {subTab === 'ADVANCES' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
          <div>
            <h3 className="font-bold text-base text-slate-900">
              Employee Cash Advance Ledger &amp; Scheduled Payroll Recovery (FR-3.10)
            </h3>
            <p className="text-xs text-slate-500">
              Advances are recovered across N pay dates and automatically added as deductions on the
              ADP EPI export file.
            </p>
          </div>

          <form
            onSubmit={handleCreateAdvance}
            className="grid sm:grid-cols-5 gap-3 p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs"
          >
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Employee</label>
              <select
                value={advEmpId}
                onChange={(e) => setAdvEmpId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white font-semibold"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Advance Amount ($)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={advAmount}
                onChange={(e) => setAdvAmount(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Pay Periods to Recover (3–6)
              </label>
              <input
                type="number"
                min="1"
                max="12"
                required
                value={advInstallments}
                onChange={(e) => setAdvInstallments(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                placeholder="Signed voucher ref"
                value={advNotes}
                onChange={(e) => setAdvNotes(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full py-1.5 px-3 rounded-lg bg-slate-900 text-white font-bold text-xs h-[32px]"
              >
                Schedule Advance
              </button>
            </div>
          </form>

          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Employee</th>
                <th className="py-2.5 px-3 text-right">Original Advance</th>
                <th className="py-2.5 px-3 text-right">Installments</th>
                <th className="py-2.5 px-3 text-right">Deduction / Pay Date</th>
                <th className="py-2.5 px-3 text-right">Outstanding Balance</th>
                <th className="py-2.5 px-3">Notes / Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {advances.map((adv) => (
                <tr key={adv.id}>
                  <td className="py-2.5 px-3 font-bold">{adv.employee?.name}</td>
                  <td className="py-2.5 px-3 text-right">{fmtCurrency(adv.originalAmount)}</td>
                  <td className="py-2.5 px-3 text-right">{adv.totalInstallments} periods</td>
                  <td className="py-2.5 px-3 text-right font-bold text-amber-800">
                    {fmtCurrency(adv.installmentAmount)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-black text-red-600">
                    {fmtCurrency(adv.remainingBalance)}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{adv.notes || adv.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 4: ONBOARDING BY STATE (TX/OK/LA), I-9 VAULT & APPLICANTS   */}
      {/* =================================================================== */}
      {subTab === 'ONBOARDING' && (
        <div className="space-y-6">
          {/* Applicants Queue (FR-3.21) */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <h3 className="font-bold text-base text-slate-900">
              Store Job Applicants Queue (FR-3.21 — Accepting an Offer Starts State Onboarding)
            </h3>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">Applicant</th>
                  <th className="py-2 px-3">Position</th>
                  <th className="py-2 px-3">Source</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {applicants.map((app) => (
                  <tr key={app.id}>
                    <td className="py-2.5 px-3 font-bold">
                      {app.name} ({app.phone})
                    </td>
                    <td className="py-2.5 px-3 font-semibold">{app.position}</td>
                    <td className="py-2.5 px-3 text-slate-500">{app.source}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[11px]">
                        {app.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {app.status !== 'OFFER_ACCEPTED' && (
                        <button
                          onClick={() => handleAcceptApplicant(app.id)}
                          className="px-3 py-1 rounded bg-emerald-600 text-white font-bold text-[11px]"
                        >
                          Accept Offer &amp; Start Onboarding
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* State-Specific Onboarding Checklists & Restricted I-9 Vault (FR-3.12, FR-3.14) */}
          <div className="space-y-4">
            {employees.map((emp) => {
              const incompleteCount = (emp.onboardingTasks || []).filter(
                (t: any) => t.requiredBeforeSchedule && !t.completed,
              ).length;

              return (
                <div
                  key={emp.id}
                  className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <span className="font-bold text-base text-slate-900">{emp.name}</span>
                      <span className="ml-2 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-xs">
                        State Rule: {emp.workState} (
                        {emp.workState === 'OK'
                          ? 'Requires Oklahoma OK-W-4'
                          : emp.workState === 'LA'
                            ? 'Requires Louisiana L-4'
                            : 'Texas — No State Tax Form'}
                        )
                      </span>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold ${
                        incompleteCount === 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {incompleteCount === 0
                        ? '✓ Eligible for FOH/BOH Schedule'
                        : `Blocked from Schedule (${incompleteCount} Required Item(s) Open — FR-3.12)`}
                    </span>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                    {(emp.onboardingTasks || []).map((t: any) => (
                      <label
                        key={t.id}
                        className={`p-3 rounded-xl border flex items-start justify-between gap-2 cursor-pointer ${
                          t.isI9Vault
                            ? 'bg-amber-50/60 border-amber-300'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={t.completed}
                            onChange={(e) => handleToggleTask(t.id, e.target.checked)}
                            className="mt-0.5"
                          />
                          <div>
                            <div className="font-semibold text-slate-900">{t.title}</div>
                            {t.isI9Vault && (
                              <div className="text-[10px] text-amber-800 font-bold flex items-center gap-1 mt-0.5">
                                <ShieldAlert className="w-3 h-3" /> Restricted I-9 Bucket (Separated
                                from Personnel File — FR-3.14)
                              </div>
                            )}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            t.completed
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {t.completed ? 'DONE' : 'OPEN'}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 5: WEEKLY FOH/BOH 12-HOUR SCHEDULE BUILDER (FR-3.15)        */}
      {/* =================================================================== */}
      {subTab === 'SCHEDULE' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
          <div>
            <h3 className="font-bold text-base text-slate-900">
              Weekly FOH / BOH 12-Hour Shift Schedule Builder (6am–6pm / 6pm–6am — FR-3.15)
            </h3>
            <p className="text-xs text-slate-500">
              Automatically blocks scheduling any employee who has incomplete required onboarding
              items (FR-3.12).
            </p>
          </div>

          <form
            onSubmit={handleCreateShift}
            className="grid sm:grid-cols-5 gap-3 p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs"
          >
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Employee</label>
              <select
                value={schEmpId}
                onChange={(e) => setSchEmpId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white font-semibold"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Shift Date</label>
              <input
                type="date"
                required
                value={schDate}
                onChange={(e) => setSchDate(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                12-Hr Shift Window
              </label>
              <select
                value={schShiftType}
                onChange={(e) => setSchShiftType(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white font-bold"
              >
                <option value="AM_6_TO_6">6:00 AM – 6:00 PM (Day)</option>
                <option value="PM_6_TO_6">6:00 PM – 6:00 AM (Night)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                FOH / BOH Station
              </label>
              <select
                value={schStation}
                onChange={(e) => setSchStation(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white"
              >
                <option value="FOH_SERVER">FOH Server</option>
                <option value="FOH_HOST">FOH Host</option>
                <option value="BOH_COOK">BOH Line Cook</option>
                <option value="BOH_DISH">BOH Utility / Dish</option>
                <option value="SHIFT_COORD">Shift Coordinator</option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full py-1.5 px-3 rounded-lg bg-slate-900 text-white font-bold text-xs h-[32px]"
              >
                Add Shift to Schedule
              </button>
            </div>
          </form>

          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Shift Window</th>
                <th className="py-2.5 px-3">Station</th>
                <th className="py-2.5 px-3">Employee</th>
                <th className="py-2.5 px-3 text-right">Scheduled Hours</th>
                <th className="py-2.5 px-3 text-right">Hourly Rate</th>
                <th className="py-2.5 px-3 text-right">Scheduled Labor $</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {shifts.map((sh) => (
                <tr key={sh.id}>
                  <td className="py-2.5 px-3">{sh.date?.slice(0, 10)}</td>
                  <td className="py-2.5 px-3 font-semibold">{sh.shiftType}</td>
                  <td className="py-2.5 px-3">{sh.station}</td>
                  <td className="py-2.5 px-3 font-bold">{sh.employee?.name}</td>
                  <td className="py-2.5 px-3 text-right">{sh.scheduledHours} hrs</td>
                  <td className="py-2.5 px-3 text-right">{fmtCurrency(sh.hourlyRate)}/hr</td>
                  <td className="py-2.5 px-3 text-right font-bold">{fmtCurrency(sh.laborCost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Xformity Import Modal (FR-3.03) */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900">
              Import Xformity Payroll Detail — Date Range (FR-3.03 &amp; FR-3.06)
            </h3>
            <p className="text-xs text-slate-600">
              Format:{' '}
              <code>
                CorpID | Name | JobCode | JobDesc | Rate | RegHrs | OTHrs | ChargedTips | CashTips
              </code>
            </p>
            <textarea
              rows={4}
              value={xformityText}
              onChange={(e) => setXformityText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleImportXformity}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold"
              >
                Import &amp; Run Tip-Credit Audit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

