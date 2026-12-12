'use client';

import React, { useEffect, useState } from 'react';
import { CalendarDays, Copy, FileUp, History, Lock, Plus, RefreshCw, Search, Send, Unlock, UserPlus, Users } from 'lucide-react';
import { apiFetch, can } from '@/lib/api';
import LaborBudgetPanel from './LaborBudgetPanel';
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
  fmtDate,
  fmtMoney,
  fmtPct,
  inputCls,
  theadCls,
  thCls,
  useReasonPrompt,
} from './ui';

type Sub = 'EMPLOYEES' | 'SCHEDULE';
const STATIONS = ['FOH_SERVER', 'FOH_HOST', 'BOH_COOK', 'BOH_DISH', 'SHIFT_COORD'];
const STATION_LABEL: Record<string, string> = {
  FOH_SERVER: 'Server',
  FOH_HOST: 'Host',
  BOH_COOK: 'Cook',
  BOH_DISH: 'Dish',
  SHIFT_COORD: 'Shift Coord',
};

export default function WorkforceView({
  user,
  stores,
  selectedStoreId,
  selectedWeekId,
  showMessage,
}: {
  user: any;
  stores: any[];
  selectedStoreId: string;
  selectedWeekId: string;
  showMessage: (type: 'ok' | 'err', text: string) => void;
}) {
  const [sub, setSub] = useState<Sub>('SCHEDULE');
  const store = stores.find((s) => s.id === selectedStoreId);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SubTabs<Sub>
          value={sub}
          onChange={setSub}
          tabs={[
            { key: 'SCHEDULE', label: 'Weekly Schedule', icon: CalendarDays },
            { key: 'EMPLOYEES', label: 'Employees & Pay Rates', icon: Users },
          ]}
        />
        <div className="text-xs text-slate-500">
          Store <strong className="text-slate-900">#{store?.storeNo} {store?.city}</strong> — change the store and week in the header.
        </div>
      </div>
      {sub === 'EMPLOYEES' ? (
        <EmployeesPanel user={user} storeId={selectedStoreId} showMessage={showMessage} />
      ) : (
        <SchedulePanel user={user} storeId={selectedStoreId} weekId={selectedWeekId} showMessage={showMessage} />
      )}
    </div>
  );
}

// ============================================================================ Employees
function EmployeesPanel({ user, storeId, showMessage }: { user: any; storeId: string; showMessage: (t: 'ok' | 'err', s: string) => void }) {
  const [list, setList] = useState<any[]>([]);
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [titles, setTitles] = useState<any[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  async function load() {
    if (!storeId) return;
    try {
      const q = new URLSearchParams({ storeId, status });
      if (search.trim()) q.set('search', search.trim());
      setList(await apiFetch(`/workforce/employees?${q.toString()}`));
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }
  useEffect(() => {
    apiFetch('/master-data/job-titles').then(setTitles).catch(() => undefined);
  }, []);
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, status]);

  return (
    <>
      <Card
        title="Employees"
        subtitle="New hires start in ONBOARDING and can be scheduled once required onboarding items are complete."
        padded={false}
        actions={
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                load();
              }}
              className="flex items-center gap-1"
            >
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, ID or email" className="text-xs border border-slate-300 rounded-lg px-2 py-1.5 w-40" />
              <button className={btnGhost} aria-label="Search"><Search className="w-3.5 h-3.5" /></button>
            </form>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="text-xs border border-slate-300 rounded-lg px-2 py-1.5">
              {['ALL', 'ACTIVE', 'ONBOARDING', 'LEAVE', 'TERMINATED'].map((s) => (
                <option key={s} value={s}>{s === 'ALL' ? 'All statuses' : s}</option>
              ))}
            </select>
            {can(user, 'employee.manage') && (
              <button onClick={() => setShowAdd(true)} className={btnAccent}><UserPlus className="w-3.5 h-3.5" /> Add employee</button>
            )}
          </>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className={theadCls}>
              <tr>
                <th className={thCls}>Name</th>
                <th className={thCls}>Corporate ID</th>
                <th className={thCls}>Jobs &amp; rates</th>
                <th className={thCls}>Pay</th>
                <th className={thCls}>Hired</th>
                <th className={thCls}>Onboarding</th>
                <th className={thCls}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {list.length === 0 && <EmptyRow cols={7} text="No employees match." />}
              {list.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => setOpenId(e.id)}>
                  <td className="py-2.5 px-3">
                    <div className="font-bold text-slate-900">{e.name}</div>
                    <div className="text-[11px] text-slate-400">{e.email || e.phone || '—'}</div>
                  </td>
                  <td className="py-2.5 px-3 font-mono">{e.corporateId}</td>
                  <td className="py-2.5 px-3">
                    {e.jobs.map((j: any) => (
                      <span key={j.id} className="inline-block mr-1 mb-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-[11px]">
                        {j.jobDesc} {fmtMoney(j.payRate)}{j.tipped ? ' (tipped)' : ''}
                      </span>
                    ))}
                  </td>
                  <td className="py-2.5 px-3">{e.payType === 'SALARY' ? `${fmtMoney(e.weeklySalaries?.[0]?.amount)}/wk` : 'Hourly'}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">{fmtDate(e.hireDate)}</td>
                  <td className="py-2.5 px-3">{e._count?.onboardingTasks ? <span className="text-amber-700 font-bold">{e._count.onboardingTasks} open</span> : <span className="text-emerald-700">Complete</span>}</td>
                  <td className="py-2.5 px-3"><StatusBadge status={e.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {showAdd && (
        <AddEmployeeModal
          storeId={storeId}
          titles={titles}
          onClose={() => setShowAdd(false)}
          onSaved={(emp) => {
            setShowAdd(false);
            load();
            setOpenId(emp.id);
          }}
          showMessage={showMessage}
        />
      )}
      {openId && <EmployeeDetail id={openId} user={user} titles={titles} onClose={() => setOpenId(null)} onChanged={load} showMessage={showMessage} />}
    </>
  );
}

function AddEmployeeModal({
  storeId,
  titles,
  onClose,
  onSaved,
  showMessage,
}: {
  storeId: string;
  titles: any[];
  onClose: () => void;
  onSaved: (emp: any) => void;
  showMessage: (t: 'ok' | 'err', s: string) => void;
}) {
  const [f, setF] = useState<any>({ name: '', email: '', phone: '', hireDate: new Date().toISOString().slice(0, 10), payType: 'HOURLY', weeklySalary: '', corporateId: '' });
  const [jobs, setJobs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const emp = await apiFetch('/workforce/employees', {
        method: 'POST',
        body: JSON.stringify({
          ...f,
          storeId,
          weeklySalary: f.payType === 'SALARY' ? Number(f.weeklySalary) : undefined,
          jobs: Object.entries(jobs).map(([jobCode, rate]) => ({ jobCode, payRate: rate === '' ? undefined : Number(rate) })),
        }),
      });
      showMessage('ok', `${emp.name} added. Complete onboarding to schedule them.`);
      onSaved(emp);
    } catch (err: any) {
      showMessage('err', err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Add employee" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Full name"><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} /></Field>
          <Field label="Hire date"><input type="date" required value={f.hireDate} onChange={(e) => setF({ ...f, hireDate: e.target.value })} className={inputCls} /></Field>
          <Field label="Email"><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={inputCls} /></Field>
          <Field label="Phone"><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className={inputCls} /></Field>
          <Field label="Xformity corporate ID" hint="Leave blank to assign a temporary ID"><input value={f.corporateId} onChange={(e) => setF({ ...f, corporateId: e.target.value })} className={inputCls} /></Field>
          <Field label="Pay type">
            <select value={f.payType} onChange={(e) => setF({ ...f, payType: e.target.value })} className={inputCls}>
              <option value="HOURLY">Hourly</option>
              <option value="SALARY">Salaried (weekly)</option>
            </select>
          </Field>
        </div>
        {f.payType === 'SALARY' && (
          <Field label="Weekly salary ($)"><input type="number" step="0.01" required value={f.weeklySalary} onChange={(e) => setF({ ...f, weeklySalary: e.target.value })} className={inputCls} /></Field>
        )}
        <div>
          <div className="text-xs font-semibold text-slate-600 mb-1">Jobs {f.payType === 'HOURLY' && <span className="text-red-600">*</span>}</div>
          <div className="grid grid-cols-2 gap-2">
            {titles.map((t) => {
              const on = jobs[t.code] !== undefined;
              return (
                <div key={t.id} className={`flex items-center gap-2 p-2 rounded-lg border ${on ? 'border-amber-400 bg-amber-50/50' : 'border-slate-200'}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) => {
                      const next = { ...jobs };
                      if (e.target.checked) next[t.code] = '';
                      else delete next[t.code];
                      setJobs(next);
                    }}
                  />
                  <span className="text-xs flex-1">{t.name}{t.tipped ? ' (tipped)' : ''}</span>
                  {on && (
                    <input
                      type="number"
                      step="0.01"
                      placeholder={t.defaultRate.toFixed(2)}
                      value={jobs[t.code]}
                      onChange={(e) => setJobs({ ...jobs, [t.code]: e.target.value })}
                      className="w-20 px-1.5 py-1 rounded border border-slate-300 text-xs"
                      title="Hourly rate (blank = default)"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnGhost}>Cancel</button>
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Saving…' : 'Add employee'}</button>
        </div>
      </form>
    </Modal>
  );
}

function EmployeeDetail({
  id,
  user,
  titles,
  onClose,
  onChanged,
  showMessage,
}: {
  id: string;
  user: any;
  titles: any[];
  onClose: () => void;
  onChanged: () => void;
  showMessage: (t: 'ok' | 'err', s: string) => void;
}) {
  const [emp, setEmp] = useState<any>(null);
  const [contact, setContact] = useState<any>({});
  const [newStatus, setNewStatus] = useState('');
  const [statusReason, setStatusReason] = useState('');
  const [statusDate, setStatusDate] = useState(new Date().toISOString().slice(0, 10));
  const [rate, setRate] = useState<{ jobCode: string; payRate: string; reason: string; effectiveOn: string }>({ jobCode: '', payRate: '', reason: '', effectiveOn: new Date().toISOString().slice(0, 10) });
  const [salary, setSalary] = useState({ amount: '', effectiveOn: new Date().toISOString().slice(0, 10), notes: '' });

  async function load() {
    try {
      const e = await apiFetch(`/workforce/employees/${id}`);
      setEmp(e);
      setContact({ name: e.name, email: e.email || '', phone: e.phone || '', adpFileNo: e.adpFileNo || '' });
      setRate((r) => ({ ...r, jobCode: r.jobCode || e.jobs[0]?.jobCode || titles[0]?.code || '' }));
    } catch (e: any) {
      showMessage('err', e.message);
      onClose();
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function send(path: string, method: string, body: any, ok: string) {
    try {
      setEmp(await apiFetch(`/workforce/employees/${id}${path}`, { method, body: JSON.stringify(body) }));
      showMessage('ok', ok);
      onChanged();
      return true;
    } catch (e: any) {
      showMessage('err', e.message);
      return false;
    }
  }

  if (!emp) return null;
  const canManage = can(user, 'employee.manage');
  const canRates = can(user, 'employee.rates');
  const openTasks = emp.onboardingTasks.filter((t: any) => t.requiredBeforeSchedule && !t.completed);

  return (
    <Modal wide title={<span className="flex items-center gap-2">{emp.name} <StatusBadge status={emp.status} /></span>} onClose={onClose}>
      <div className="grid md:grid-cols-2 gap-5">
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-900">Contact &amp; IDs</div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Name"><input disabled={!canManage} value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} className={inputCls} /></Field>
              <Field label="ADP file #"><input disabled={!canManage} value={contact.adpFileNo} onChange={(e) => setContact({ ...contact, adpFileNo: e.target.value })} className={inputCls} /></Field>
              <Field label="Email"><input disabled={!canManage} value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} className={inputCls} /></Field>
              <Field label="Phone"><input disabled={!canManage} value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} className={inputCls} /></Field>
            </div>
            <div className="text-[11px] text-slate-500">Corporate ID {emp.corporateId} · #{emp.store.storeNo} {emp.store.city} · works in {emp.workState} · hired {fmtDate(emp.hireDate)}</div>
            {canManage && <button onClick={() => send('', 'PATCH', contact, 'Employee updated.')} className={btnGhost}>Save contact</button>}
          </div>

          {canManage && (
            <div className="p-3 rounded-xl border border-slate-200 space-y-2">
              <div className="text-xs font-bold text-slate-900">Change status</div>
              {openTasks.length > 0 && (
                <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                  {openTasks.length} required onboarding item(s) open — finish them in Payroll, Tip Audit &amp; HR before activating: {openTasks.map((t: any) => t.title.replace(/^\d+\.\s*/, '')).join('; ')}
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <select value={newStatus} onChange={(e) => setNewStatus(e.target.value)} className={inputCls}>
                  <option value="">New status…</option>
                  {['ONBOARDING', 'ACTIVE', 'LEAVE', 'TERMINATED'].filter((s) => s !== emp.status).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <input type="date" value={statusDate} onChange={(e) => setStatusDate(e.target.value)} className={inputCls} />
                <input placeholder={newStatus === 'TERMINATED' ? 'Reason (required)' : 'Reason'} value={statusReason} onChange={(e) => setStatusReason(e.target.value)} className={inputCls} />
              </div>
              <button
                disabled={!newStatus}
                onClick={async () => {
                  if (await send('/status', 'POST', { status: newStatus, effectiveOn: statusDate, reason: statusReason }, `Status changed to ${newStatus}.`)) {
                    setNewStatus('');
                    setStatusReason('');
                  }
                }}
                className={newStatus === 'TERMINATED' ? btnDanger : btnPrimary}
              >
                Apply status
              </button>
            </div>
          )}

          <div>
            <div className="text-xs font-bold text-slate-900 mb-1 flex items-center gap-1"><History className="w-3.5 h-3.5" /> Status history</div>
            <ul className="text-[11px] space-y-1 max-h-36 overflow-y-auto">
              {emp.statusHistory.map((h: any) => (
                <li key={h.id} className="flex gap-2">
                  <span className="text-slate-400 w-20 shrink-0">{fmtDate(h.effectiveOn)}</span>
                  <span>{h.fromStatus ? `${h.fromStatus} → ` : ''}<strong>{h.toStatus}</strong>{h.reason ? ` — ${h.reason}` : ''}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <div className="text-xs font-bold text-slate-900 mb-1">Jobs &amp; hourly rates</div>
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-100">
                {emp.jobs.map((j: any) => (
                  <tr key={j.id}>
                    <td className="py-1.5">{j.jobDesc} <span className="text-slate-400">({j.jobCode})</span></td>
                    <td className="py-1.5 text-right font-bold">{fmtMoney(j.payRate)}/hr{j.tipped ? ' tipped' : ''}</td>
                    <td className="py-1.5 text-right">
                      {canRates && emp.jobs.length > 1 && (
                        <button
                          onClick={() => {
                            if (confirm(`Remove ${j.jobDesc} from ${emp.name}?`)) {
                              apiFetch(`/workforce/employees/${id}/jobs/${j.jobCode}`, { method: 'DELETE' })
                                .then((x) => {
                                  setEmp(x);
                                  onChanged();
                                })
                                .catch((err) => showMessage('err', err.message));
                            }
                          }}
                          className="text-[11px] text-slate-400 hover:text-red-600"
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {emp.jobs.length === 0 && <tr><td className="py-1.5 text-slate-400">No hourly jobs.</td></tr>}
              </tbody>
            </table>
          </div>

          {canRates && (
            <div className="p-3 rounded-xl border border-slate-200 space-y-2">
              <div className="text-xs font-bold text-slate-900">Add job / change rate</div>
              <div className="grid grid-cols-2 gap-2">
                <select value={rate.jobCode} onChange={(e) => setRate({ ...rate, jobCode: e.target.value })} className={inputCls}>
                  {titles.map((t) => (
                    <option key={t.id} value={t.code}>{t.name} ({t.code})</option>
                  ))}
                </select>
                <input type="number" step="0.01" placeholder="New rate $/hr" value={rate.payRate} onChange={(e) => setRate({ ...rate, payRate: e.target.value })} className={inputCls} />
                <input type="date" value={rate.effectiveOn} onChange={(e) => setRate({ ...rate, effectiveOn: e.target.value })} className={inputCls} />
                <input placeholder="Reason (e.g. 90-day review)" value={rate.reason} onChange={(e) => setRate({ ...rate, reason: e.target.value })} className={inputCls} />
              </div>
              <button
                disabled={!rate.payRate}
                onClick={async () => {
                  if (await send('/jobs', 'PUT', { ...rate, payRate: Number(rate.payRate) }, 'Pay rate saved.')) setRate({ ...rate, payRate: '', reason: '' });
                }}
                className={btnPrimary}
              >
                Save rate
              </button>
            </div>
          )}

          <div>
            <div className="text-xs font-bold text-slate-900 mb-1 flex items-center gap-1"><History className="w-3.5 h-3.5" /> Pay rate history</div>
            <ul className="text-[11px] space-y-1 max-h-32 overflow-y-auto">
              {emp.rateHistory.length === 0 && <li className="text-slate-400">No changes recorded.</li>}
              {emp.rateHistory.map((h: any) => (
                <li key={h.id} className="flex gap-2">
                  <span className="text-slate-400 w-20 shrink-0">{fmtDate(h.effectiveOn)}</span>
                  <span>Job {h.jobCode}: {h.oldRate !== null ? `${fmtMoney(h.oldRate)} → ` : ''}<strong>{fmtMoney(h.newRate)}</strong>{h.reason ? ` — ${h.reason}` : ''}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="text-xs font-bold text-slate-900 mb-1">Weekly salary</div>
            <ul className="text-[11px] space-y-1">
              {emp.weeklySalaries.length === 0 && <li className="text-slate-400">Not salaried.</li>}
              {emp.weeklySalaries.map((s: any) => (
                <li key={s.id}>{fmtMoney(s.amount)}/week from {fmtDate(s.effectiveOn)}{s.endedOn ? ` to ${fmtDate(s.endedOn)}` : ' (current)'}{s.notes ? ` — ${s.notes}` : ''}</li>
              ))}
            </ul>
            {canRates && (
              <div className="grid grid-cols-3 gap-2 mt-2">
                <input type="number" step="0.01" placeholder="$/week" value={salary.amount} onChange={(e) => setSalary({ ...salary, amount: e.target.value })} className={inputCls} />
                <input type="date" value={salary.effectiveOn} onChange={(e) => setSalary({ ...salary, effectiveOn: e.target.value })} className={inputCls} />
                <button
                  disabled={!salary.amount}
                  onClick={async () => {
                    if (await send('/salary', 'POST', { ...salary, amount: Number(salary.amount) }, 'Salary saved.')) setSalary({ ...salary, amount: '' });
                  }}
                  className={btnGhost}
                >
                  Set salary
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ============================================================================ Schedule
function SchedulePanel({ user, storeId, weekId, showMessage }: { user: any; storeId: string; weekId: string; showMessage: (t: 'ok' | 'err', s: string) => void }) {
  const [data, setData] = useState<any>(null);
  const [editing, setEditing] = useState<{ shift?: any; employeeId: string; date: string } | null>(null);
  const [showImport, setShowImport] = useState(false);
  const reason = useReasonPrompt();

  async function load() {
    if (!storeId || !weekId) return;
    try {
      setData(await apiFetch(`/workforce/schedule/${storeId}/${weekId}`));
    } catch (e: any) {
      setData(null);
      showMessage('err', e.message);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, weekId]);

  async function post(path: string, body: any, ok: string) {
    try {
      const res = await apiFetch(`/workforce/schedule/${storeId}/${weekId}${path}`, { method: 'POST', body: JSON.stringify(body || {}) });
      // CSV import wraps the week view as { added, failed, results, schedule }.
      setData(Array.isArray(res.results) ? res.schedule : res);
      showMessage('ok', ok);
      return res;
    } catch (e: any) {
      showMessage('err', e.message);
      return null;
    }
  }

  if (!data) return <Card><div className="text-xs text-slate-400">Loading schedule…</div></Card>;
  const published = data.schedule.status === 'PUBLISHED';
  const canEdit = can(user, 'schedule.edit') && !published;
  const shiftsBy = (empId: string, day: string) => data.shifts.filter((s: any) => s.employeeId === empId && s.date.slice(0, 10) === day);
  const target = data.budget?.hasBudget ? data.budget.budget.laborPct : data.totals.targetLaborPct;
  const projected = data.budget?.hasBudget ? data.budget.scheduledLaborPct : data.totals.projectedLaborPct;

  return (
    <div className="space-y-4">
      <LaborBudgetPanel user={user} storeId={storeId} weekId={weekId} budget={data.budget} onChanged={load} showMessage={showMessage} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Scheduled hours" value={data.totals.hours.toLocaleString('en-US')} hint={`${data.totals.shifts} shift(s)`} />
        <StatCard label="Scheduled labor" value={fmtMoney(data.totals.laborCost)} />
        <StatCard
          label="Projected labor %"
          value={projected === null ? '—' : fmtPct(projected)}
          hint={
            projected === null
              ? 'Enter net sale on the weekly recap to compare'
              : `${data.budget?.hasBudget ? 'Of projected sales · budget' : 'Target'} ${fmtPct(target)}`
          }
          tone={projected !== null && projected > target ? 'bad' : 'default'}
        />
        <StatCard label="Overtime risk (>40h)" value={data.overtime.length} tone={data.overtime.length ? 'warn' : 'default'} hint={data.overtime.map((o: any) => `${o.name} ${o.hours}h`).join(', ') || undefined} />
      </div>

      <Card
        title={<span className="flex items-center gap-2">Schedule — {data.week.label} <StatusBadge status={data.schedule.status} /></span>}
        subtitle={published ? `Published ${fmtDate(data.schedule.publishedAt)}. Unpublish to make changes.` : 'Click a day to add a shift; click a shift to edit it.'}
        padded={false}
        actions={
          <>
            <button onClick={load} className={btnGhost}><RefreshCw className="w-3.5 h-3.5" /></button>
            {canEdit && (
              <>
                <button
                  onClick={async () => {
                    const r = await post('/copy-previous', {}, 'Copied last week.');
                    if (r?.skipped?.length) showMessage('err', `${r.skipped.length} shift(s) skipped: ${r.skipped[0]}`);
                  }}
                  className={btnGhost}
                >
                  <Copy className="w-3.5 h-3.5" /> Copy last week
                </button>
                <button onClick={() => setShowImport(true)} className={btnGhost}><FileUp className="w-3.5 h-3.5" /> Import CSV</button>
              </>
            )}
            {can(user, 'schedule.publish') &&
              (published ? (
                <button
                  onClick={async () => {
                    const r = await reason.ask('Unpublish schedule');
                    if (r) post('/unpublish', { reason: r }, 'Schedule unpublished.');
                  }}
                  className={btnGhost}
                >
                  <Unlock className="w-3.5 h-3.5" /> Unpublish
                </button>
              ) : (
                <button onClick={() => post('/publish', {}, 'Schedule published — managers notified.')} className={btnAccent}>
                  <Send className="w-3.5 h-3.5" /> Publish
                </button>
              ))}
          </>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className={theadCls}>
              <tr>
                <th className="py-2.5 px-3 min-w-[11rem]">Employee</th>
                {data.days.map((d: string) => {
                  const dt = new Date(d + 'T12:00:00Z');
                  const hrs = data.hours.find((h: any) => h.dayOfWeek === dt.getUTCDay());
                  return (
                    <th key={d} className="py-2 px-2 text-center min-w-[7.5rem]">
                      <div>{dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })} {d.slice(5)}</div>
                      <div className="text-[10px] font-normal normal-case text-slate-400">
                        {hrs ? (hrs.closed ? 'Closed' : hrs.open24h ? 'Open 24h' : `${hrs.opensAt}–${hrs.closesAt}`) : ''}
                      </div>
                      <div className="text-[10px] font-normal normal-case text-slate-500">{data.byDay[d] ? `${data.byDay[d].hours}h · ${fmtMoney(data.byDay[d].laborCost)}` : '—'}</div>
                    </th>
                  );
                })}
                <th className="py-2.5 px-3 text-right">Week</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.employees.length === 0 && <EmptyRow cols={9} text="No active employees at this store." />}
              {data.employees.map((e: any) => {
                const total = data.byEmployee[e.id];
                return (
                  <tr key={e.id} className="align-top">
                    <td className="py-2 px-3">
                      <div className="font-bold text-slate-900">{e.name}</div>
                      <div className="text-[10px] text-slate-400">{e.jobs.map((j: any) => j.jobDesc).join(', ') || 'Salaried'}</div>
                      {e.blockedReason && <div className="text-[10px] font-bold text-amber-700 flex items-center gap-0.5"><Lock className="w-3 h-3" />{e.blockedReason}</div>}
                    </td>
                    {data.days.map((d: string) => {
                      const cell = shiftsBy(e.id, d);
                      return (
                        <td key={d} className="py-1.5 px-1.5 border-l border-slate-100">
                          {cell.map((s: any) => (
                            <button
                              key={s.id}
                              disabled={!canEdit}
                              onClick={() => setEditing({ shift: s, employeeId: e.id, date: d })}
                              className="w-full text-left mb-1 px-2 py-1 rounded-lg bg-slate-900 text-white disabled:cursor-default hover:bg-slate-800"
                            >
                              <div className="font-bold text-[11px] text-amber-400">{s.startTime}–{s.endTime}</div>
                              <div className="text-[10px] text-slate-300">{STATION_LABEL[s.station] || s.station} · {s.scheduledHours}h</div>
                            </button>
                          ))}
                          {canEdit && cell.length === 0 && !e.blockedReason && (
                            <button onClick={() => setEditing({ employeeId: e.id, date: d })} className="w-full py-2 rounded-lg border border-dashed border-slate-300 text-slate-400 hover:border-amber-400 hover:text-amber-600" aria-label={`Add shift for ${e.name} on ${d}`}>
                              <Plus className="w-3.5 h-3.5 mx-auto" />
                            </button>
                          )}
                        </td>
                      );
                    })}
                    <td className={`py-2 px-3 text-right whitespace-nowrap ${total?.hours > 40 ? 'text-red-700 font-black' : 'font-bold'}`}>
                      {total ? `${total.hours}h` : '—'}
                      {total && <div className="text-[10px] font-normal text-slate-500">{fmtMoney(total.laborCost)}</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {editing && (
        <ShiftModal
          employee={data.employees.find((x: any) => x.id === editing.employeeId)}
          date={editing.date}
          shift={editing.shift}
          onClose={() => setEditing(null)}
          onSave={async (body) => {
            try {
              const res = editing.shift
                ? await apiFetch(`/workforce/shifts/${editing.shift.id}`, { method: 'PATCH', body: JSON.stringify(body) })
                : await apiFetch(`/workforce/schedule/${storeId}/${weekId}/shifts`, { method: 'POST', body: JSON.stringify({ ...body, employeeId: editing.employeeId, date: editing.date }) });
              setData(res);
              setEditing(null);
            } catch (e: any) {
              showMessage('err', e.message);
            }
          }}
          onDelete={
            editing.shift
              ? async () => {
                  try {
                    setData(await apiFetch(`/workforce/shifts/${editing.shift.id}`, { method: 'DELETE' }));
                    setEditing(null);
                  } catch (e: any) {
                    showMessage('err', e.message);
                  }
                }
              : undefined
          }
        />
      )}
      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          onImport={async (csv) => {
            const res = await post('/import', { csv }, 'Import finished.');
            return res;
          }}
        />
      )}
      {reason.node}
    </div>
  );
}

function ShiftModal({
  employee,
  date,
  shift,
  onClose,
  onSave,
  onDelete,
}: {
  employee: any;
  date: string;
  shift?: any;
  onClose: () => void;
  onSave: (body: any) => void;
  onDelete?: () => void;
}) {
  const [f, setF] = useState({
    startTime: shift?.startTime || '06:00',
    endTime: shift?.endTime || '14:00',
    station: shift?.station || 'FOH_SERVER',
    jobCode: shift?.jobCode || employee?.jobs?.[0]?.jobCode || '',
    notes: shift?.notes || '',
  });
  return (
    <Modal title={`${shift ? 'Edit' : 'Add'} shift — ${employee?.name} · ${date}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ ...f, shiftType: 'CUSTOM', jobCode: f.jobCode || undefined });
        }}
        className="space-y-3"
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start"><input type="time" required value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} className={inputCls} /></Field>
          <Field label="End" hint="An end before the start means an overnight shift"><input type="time" required value={f.endTime} onChange={(e) => setF({ ...f, endTime: e.target.value })} className={inputCls} /></Field>
          <Field label="Station">
            <select value={f.station} onChange={(e) => setF({ ...f, station: e.target.value })} className={inputCls}>
              {STATIONS.map((s) => (
                <option key={s} value={s}>{STATION_LABEL[s]}</option>
              ))}
            </select>
          </Field>
          <Field label="Job (sets the pay rate)">
            <select value={f.jobCode} onChange={(e) => setF({ ...f, jobCode: e.target.value })} className={inputCls}>
              {(employee?.jobs || []).map((j: any) => (
                <option key={j.jobCode} value={j.jobCode}>{j.jobDesc} — {fmtMoney(j.payRate)}/hr</option>
              ))}
              {(employee?.jobs || []).length === 0 && <option value="">Salaried</option>}
            </select>
          </Field>
        </div>
        <Field label="Notes"><input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className={inputCls} /></Field>
        <div className="flex justify-between gap-2">
          <div>{onDelete && <button type="button" onClick={onDelete} className={btnDanger}>Delete shift</button>}</div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={btnGhost}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save shift</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function ImportModal({ onClose, onImport }: { onClose: () => void; onImport: (csv: string) => Promise<any> }) {
  const [csv, setCsv] = useState('employee,date,start,end,station,jobCode\n');
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Modal wide title="Import shifts from CSV" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-slate-500">
          One shift per row. <strong>employee</strong> is the name or corporate ID; <strong>date</strong> is YYYY-MM-DD or MM/DD/YYYY; times are 24-hour HH:MM;
          station is one of {STATIONS.join(', ')}. Rows with problems are listed and skipped.
        </p>
        <input
          type="file"
          accept=".csv,text/csv"
          className="text-xs"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) setCsv(await f.text());
          }}
        />
        <textarea rows={8} value={csv} onChange={(e) => setCsv(e.target.value)} className={`${inputCls} font-mono`} />
        {result && (
          <div className="text-xs border border-slate-200 rounded-xl p-3 max-h-48 overflow-y-auto">
            <div className="font-bold mb-1">{result.added} added · {result.failed} skipped</div>
            {result.results.filter((r: any) => !r.ok).map((r: any) => (
              <div key={r.row} className="text-red-700">Row {r.row}: {r.message}</div>
            ))}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className={btnGhost}>Close</button>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setResult(await onImport(csv));
              setBusy(false);
            }}
            className={btnPrimary}
          >
            <FileUp className="w-3.5 h-3.5" /> {busy ? 'Importing…' : 'Import'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
