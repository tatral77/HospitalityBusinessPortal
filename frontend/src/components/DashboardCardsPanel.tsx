'use client';

import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { apiFetch, can } from '@/lib/api';
import { Card, EmptyRow, btnAccent, theadCls, thCls } from './ui';

type Notify = (type: 'ok' | 'err', text: string) => void;

/**
 * One row per module in MODULE_CATALOG (never an arbitrary admin-typed key —
 * a card always maps to a real page, there's nothing else it could launch).
 * "Remove a card" means toggling it inactive, same soft-delete convention as
 * every other lookup table in Admin (Job Titles, GL Accounts, ...) — there's
 * no Add/Delete here on purpose.
 */
export default function DashboardCardsPanel({
  user,
  showMessage,
  moduleCatalog,
  onSaved,
}: {
  user: any;
  showMessage: Notify;
  moduleCatalog: { key: string; en: string }[];
  onSaved?: () => void;
}) {
  const [configByKey, setConfigByKey] = useState<Record<string, any>>({});
  const [dirty, setDirty] = useState<Record<string, any>>({});
  const canEdit = can(user, 'dashboardcards.manage');

  async function load() {
    try {
      const rows: any[] = await apiFetch('/master-data/dashboard-cards');
      setConfigByKey(Object.fromEntries(rows.map((r) => [r.key, r])));
      setDirty({});
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function rowFor(key: string) {
    const cfg = configByKey[key];
    const fallbackOrder = moduleCatalog.findIndex((m) => m.key === key);
    return {
      label: cfg?.label ?? '',
      active: cfg?.active ?? true,
      sortOrder: cfg?.sortOrder ?? (fallbackOrder === -1 ? 0 : fallbackOrder),
    };
  }

  function setField(key: string, patch: Record<string, any>) {
    setDirty({ ...dirty, [key]: { ...rowFor(key), ...dirty[key], ...patch } });
  }

  async function saveAll() {
    try {
      for (const [key, r] of Object.entries(dirty)) {
        await apiFetch(`/master-data/dashboard-cards/${key}`, {
          method: 'PATCH',
          body: JSON.stringify({ label: r.label || null, active: !!r.active, sortOrder: Number(r.sortOrder) || 0 }),
        });
      }
      showMessage('ok', 'Dashboard cards saved.');
      await load();
      onSaved?.();
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }

  return (
    <Card
      title="Dashboard Cards"
      subtitle="Hide a module from everyone's Dashboard, or rename what its card says. The module itself still works for anyone who navigates to it directly; this only controls the launcher tile."
      padded={false}
      actions={
        canEdit && (
          <button disabled={Object.keys(dirty).length === 0} onClick={saveAll} className={btnAccent}>
            <Save className="w-3.5 h-3.5" /> Save
          </button>
        )
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className={theadCls}>
            <tr>
              <th className={thCls}>Module</th>
              <th className={thCls}>Default label</th>
              <th className={thCls}>Label override</th>
              <th className={thCls}>Order</th>
              <th className={thCls}>Visible</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {moduleCatalog.length === 0 && <EmptyRow cols={5} text="Nothing here yet." />}
            {moduleCatalog.map((m) => {
              const row = dirty[m.key] ? { ...rowFor(m.key), ...dirty[m.key] } : rowFor(m.key);
              return (
                <tr key={m.key} className={dirty[m.key] ? 'bg-amber-50/40' : ''}>
                  <td className="py-1.5 px-3 font-mono text-[11px] text-slate-500">{m.key}</td>
                  <td className="py-1.5 px-3 text-slate-600">{m.en}</td>
                  <td className="py-1.5 px-3">
                    {canEdit ? (
                      <input
                        type="text"
                        placeholder={m.en}
                        value={row.label}
                        onChange={(e) => setField(m.key, { label: e.target.value })}
                        className="w-full px-1.5 py-1 rounded border border-slate-300 text-xs"
                      />
                    ) : (
                      row.label || '—'
                    )}
                  </td>
                  <td className="py-1.5 px-3">
                    {canEdit ? (
                      <input
                        type="number"
                        value={row.sortOrder}
                        onChange={(e) => setField(m.key, { sortOrder: e.target.value })}
                        className="w-16 px-1.5 py-1 rounded border border-slate-300 text-xs"
                      />
                    ) : (
                      row.sortOrder
                    )}
                  </td>
                  <td className="py-1.5 px-3">
                    {canEdit ? (
                      <input type="checkbox" checked={!!row.active} onChange={(e) => setField(m.key, { active: e.target.checked })} />
                    ) : (
                      row.active ? 'Yes' : 'No'
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
