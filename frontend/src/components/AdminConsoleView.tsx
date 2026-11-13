'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Clock, Plus, Save, ShieldCheck, Trash2, UserCog } from 'lucide-react';
import { apiFetch, can } from '@/lib/api';
import { Card, EmptyRow, Field, Modal, StatusBadge, SubTabs, btnAccent, btnGhost, btnPrimary, fmtMoney, inputCls, theadCls, thCls } from './ui';
import DashboardCardsPanel from './DashboardCardsPanel';

export type AdminSection = 'ROLES' | 'MASTER' | 'STORES' | 'CARDS';
type Notify = (type: 'ok' | 'err', text: string) => void;

export default function AdminConsoleView({
  user,
  section,
  stores,
  entities,
  showMessage,
  onStoresChanged,
  moduleCatalog,
  onCardsChanged,
}: {
  user: any;
  section: AdminSection;
  stores: any[];
  entities?: any[];
  showMessage: Notify;
  onStoresChanged: () => void;
  moduleCatalog?: { key: string; en: string }[];
  onCardsChanged?: () => void;
}) {
  if (section === 'ROLES') return <RolesPanel user={user} showMessage={showMessage} />;
  if (section === 'MASTER') return <MasterDataPanel user={user} stores={stores} showMessage={showMessage} />;
  if (section === 'CARDS') return <DashboardCardsPanel user={user} showMessage={showMessage} moduleCatalog={moduleCatalog || []} onSaved={onCardsChanged} />;
  return <StoresPanel user={user} stores={stores} entities={entities || []} showMessage={showMessage} onStoresChanged={onStoresChanged} />;
}

// ============================================================================ Roles & permissions
function RolesPanel({ user, showMessage }: { user: any; showMessage: Notify }) {
  const [roles, setRoles] = useState<any[]>([]);
  const [perms, setPerms] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [showNew, setShowNew] = useState(false);
  const canEdit = can(user, 'role.manage');

  async function load(keepSelected?: string) {
    try {
      const [r, p, u] = await Promise.all([apiFetch('/rbac/roles'), apiFetch('/rbac/permissions'), apiFetch('/auth/users')]);
      setRoles(r);
      setPerms(p);
      setUsers(u);
      const sel = r.find((x: any) => x.id === (keepSelected || selectedId)) || r[0];
      if (sel) {
        setSelectedId(sel.id);
        setDraft(new Set(sel.permissionKeys));
      }
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const role = roles.find((r) => r.id === selectedId);
  const modules = useMemo(() => {
    const m: Record<string, any[]> = {};
    for (const p of perms) (m[p.module] = m[p.module] || []).push(p);
    return m;
  }, [perms]);
  const dirty = role && (role.permissionKeys.length !== draft.size || role.permissionKeys.some((k: string) => !draft.has(k)));
  const roleUsers = role ? users.filter((u) => (role.isSystem ? !u.customRoleId && u.primaryRole === role.key : u.customRoleId === role.id)) : [];

  async function save() {
    try {
      await apiFetch(`/rbac/roles/${selectedId}/permissions`, { method: 'PUT', body: JSON.stringify({ permissionKeys: Array.from(draft) }) });
      showMessage('ok', `Permissions for ${role.name} saved. Users see the change on their next page load.`);
      load(selectedId);
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }

  async function assign(userId: string, roleId: string) {
    try {
      await apiFetch(`/rbac/users/${userId}/role`, { method: 'PATCH', body: JSON.stringify({ roleId }) });
      showMessage('ok', 'Role assigned.');
      load(selectedId);
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }

  return (
    <div className="grid lg:grid-cols-[17rem_1fr] gap-6">
      <Card
        title={<span className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-amber-500" /> Roles</span>}
        padded={false}
        actions={canEdit && <button onClick={() => setShowNew(true)} className={btnGhost}><Plus className="w-3.5 h-3.5" /> New</button>}
      >
        <div className="divide-y divide-slate-100">
          {roles.map((r) => (
            <button
              key={r.id}
              onClick={() => {
                setSelectedId(r.id);
                setDraft(new Set(r.permissionKeys));
              }}
              className={`w-full text-left px-4 py-2.5 ${r.id === selectedId ? 'bg-amber-50 border-l-4 border-amber-400' : 'hover:bg-slate-50 border-l-4 border-transparent'}`}
            >
              <div className="text-xs font-bold text-slate-900 flex items-center justify-between">
                {r.name}
                <span className="text-[10px] font-semibold text-slate-400">{r.userCount} user{r.userCount === 1 ? '' : 's'}</span>
              </div>
              <div className="text-[10px] text-slate-500">{r.isSystem ? 'System role' : `Custom · based on ${r.baseRole}`} · {r.permissionKeys.length} permissions</div>
            </button>
          ))}
        </div>
      </Card>

      {role && (
        <div className="space-y-6 min-w-0">
          <Card
            title={`${role.name} — permissions`}
            subtitle={role.description || (role.isSystem ? 'System role. Its store access and approval authority follow the built-in role.' : `Store access and approval authority follow ${role.baseRole}.`)}
            actions={
              canEdit && (
                <>
                  {!role.isSystem && role.userCount === 0 && (
                    <button
                      onClick={async () => {
                        if (!confirm(`Delete role ${role.name}?`)) return;
                        try {
                          await apiFetch(`/rbac/roles/${role.id}`, { method: 'DELETE' });
                          showMessage('ok', 'Role deleted.');
                          setSelectedId('');
                          load();
                        } catch (e: any) {
                          showMessage('err', e.message);
                        }
                      }}
                      className={btnGhost}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  )}
                  <button disabled={!dirty} onClick={() => setDraft(new Set(role.permissionKeys))} className={btnGhost}>Undo</button>
                  <button disabled={!dirty} onClick={save} className={btnAccent}><Save className="w-3.5 h-3.5" /> Save permissions</button>
                </>
              )
            }
          >
            <div className="grid md:grid-cols-2 gap-4">
              {Object.entries(modules).map(([mod, list]) => {
                const allOn = list.every((p) => draft.has(p.key));
                return (
                  <div key={mod} className="border border-slate-200 rounded-xl p-3">
                    <label className="flex items-center justify-between text-xs font-bold text-slate-900 mb-2">
                      {mod}
                      {canEdit && (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                          <input
                            type="checkbox"
                            checked={allOn}
                            onChange={(e) => {
                              const next = new Set(draft);
                              list.forEach((p) => (e.target.checked ? next.add(p.key) : next.delete(p.key)));
                              setDraft(next);
                            }}
                          />
                          All
                        </span>
                      )}
                    </label>
                    <div className="space-y-1.5">
                      {list.map((p) => (
                        <label key={p.key} className="flex items-start gap-2 text-xs">
                          <input
                            type="checkbox"
                            disabled={!canEdit}
                            checked={draft.has(p.key)}
                            onChange={(e) => {
                              const next = new Set(draft);
                              if (e.target.checked) next.add(p.key);
                              else next.delete(p.key);
                              setDraft(next);
                            }}
                            className="mt-0.5"
                          />
                          <span>
                            {p.label}
                            <span className="block text-[10px] text-slate-400 font-mono">{p.key}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card title={<span className="flex items-center gap-2"><UserCog className="w-4 h-4 text-slate-500" /> People with this role</span>} padded={false}>
            <table className="w-full text-xs text-left">
              <thead className={theadCls}>
                <tr>
                  <th className={thCls}>Name</th>
                  <th className={thCls}>Email</th>
                  <th className={thCls}>Change role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {roleUsers.length === 0 && <EmptyRow cols={3} text="No one has this role." />}
                {roleUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2 px-3 font-semibold">{u.name}</td>
                    <td className="py-2 px-3 text-slate-500">{u.email}</td>
                    <td className="py-2 px-3">
                      {can(user, 'user.manage') ? (
                        <select value={role.id} onChange={(e) => assign(u.id, e.target.value)} className="text-xs border border-slate-300 rounded px-2 py-1">
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>{r.name}</option>
                          ))}
                        </select>
                      ) : (
                        role.name
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {showNew && (
        <NewRoleModal
          roles={roles}
          onClose={() => setShowNew(false)}
          onCreated={(r) => {
            setShowNew(false);
            load(r.id);
          }}
          showMessage={showMessage}
        />
      )}
    </div>
  );
}

function NewRoleModal({ roles, onClose, onCreated, showMessage }: { roles: any[]; onClose: () => void; onCreated: (r: any) => void; showMessage: Notify }) {
  const [f, setF] = useState({ name: '', description: '', baseRole: 'GM', copyFromRoleId: '' });
  return (
    <Modal title="New custom role" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const r = await apiFetch('/rbac/roles', { method: 'POST', body: JSON.stringify({ ...f, copyFromRoleId: f.copyFromRoleId || undefined }) });
            showMessage('ok', `Role ${r.name} created.`);
            onCreated(r);
          } catch (err: any) {
            showMessage('err', err.message);
          }
        }}
        className="space-y-3"
      >
        <Field label="Role name"><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} placeholder="e.g. Area Coach" /></Field>
        <Field label="Description"><input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={inputCls} /></Field>
        <Field label="Base role" hint="Decides which stores the person sees and their approval authority.">
          <select value={f.baseRole} onChange={(e) => setF({ ...f, baseRole: e.target.value })} className={inputCls}>
            {['OWNER', 'DIR_OPS', 'ACCOUNTANT', 'GM', 'MUM', 'SHIFT_MGR', 'VIEWER'].map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </Field>
        <Field label="Start with permissions from">
          <select value={f.copyFromRoleId} onChange={(e) => setF({ ...f, copyFromRoleId: e.target.value })} className={inputCls}>
            <option value="">The base role</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnGhost}>Cancel</button>
          <button type="submit" className={btnPrimary}>Create role</button>
        </div>
      </form>
    </Modal>
  );
}

// ============================================================================ Master data
type MdTab = 'RULES' | 'VENDORS' | 'GL' | 'CATEGORIES' | 'NATURES' | 'JOBS';

function MasterDataPanel({ user, stores, showMessage }: { user: any; stores: any[]; showMessage: Notify }) {
  const [tab, setTab] = useState<MdTab>('RULES');
  return (
    <div className="space-y-4">
      <SubTabs<MdTab>
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'RULES', label: 'Approval Limits' },
          { key: 'VENDORS', label: 'Vendors' },
          { key: 'GL', label: 'GL Accounts' },
          { key: 'CATEGORIES', label: 'Expense Categories' },
          { key: 'NATURES', label: 'Paid-Out / Paid-In Natures' },
          { key: 'JOBS', label: 'Job Titles' },
        ]}
      />
      {tab === 'RULES' && <ApprovalRulesEditor user={user} showMessage={showMessage} />}
      {tab === 'VENDORS' && <VendorsEditor user={user} stores={stores} showMessage={showMessage} />}
      {tab === 'GL' && (
        <SimpleListEditor
          title="GL Accounts"
          endpoint="/master-data/gl-accounts"
          canEdit={can(user, 'masterdata.manage')}
          showMessage={showMessage}
          columns={[
            { key: 'code', label: 'Code', width: 'w-24' },
            { key: 'name', label: 'Name' },
            { key: 'section', label: 'Section' },
            { key: 'isOperating', label: 'Operating', type: 'bool' },
            { key: 'active', label: 'Active', type: 'bool' },
          ]}
          blank={{ code: '', name: '', section: 'Other Operating', isOperating: true, active: true }}
        />
      )}
      {tab === 'CATEGORIES' && <CategoriesEditor user={user} showMessage={showMessage} />}
      {tab === 'NATURES' && <NaturesEditor user={user} showMessage={showMessage} />}
      {tab === 'JOBS' && (
        <SimpleListEditor
          title="Job Titles"
          subtitle="Job codes match Xformity/ADP. The default rate is used when hiring unless a rate is entered."
          endpoint="/master-data/job-titles"
          canEdit={can(user, 'masterdata.manage')}
          showMessage={showMessage}
          columns={[
            { key: 'code', label: 'Code', width: 'w-20' },
            { key: 'name', label: 'Name' },
            { key: 'department', label: 'Dept', type: 'select', options: ['FOH', 'BOH', 'MGMT'] },
            { key: 'defaultRate', label: 'Default $/hr', type: 'number' },
            { key: 'tipped', label: 'Tipped', type: 'bool' },
            { key: 'active', label: 'Active', type: 'bool' },
          ]}
          blank={{ code: '', name: '', department: 'FOH', defaultRate: 0, tipped: false, active: true }}
        />
      )}
    </div>
  );
}

function ApprovalRulesEditor({ user, showMessage }: { user: any; showMessage: Notify }) {
  const [rules, setRules] = useState<any[]>([]);
  const canEdit = can(user, 'approvalrule.manage');
  async function load() {
    try {
      setRules(await apiFetch('/master-data/approval-rules'));
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const types = Array.from(new Set(rules.map((r) => r.objectType)));
  return (
    <Card
      title="Approval Limits"
      subtitle="An amount goes to the lowest level whose limit covers it. Owner approval has no limit. Changes apply to new entries; pending items keep their level."
      actions={
        canEdit && (
          <button
            onClick={async () => {
              try {
                setRules(
                  await apiFetch('/master-data/approval-rules', {
                    method: 'PUT',
                    body: JSON.stringify({
                      rules: rules.filter((r) => r.level !== 'OWNER').map((r) => ({ objectType: r.objectType, level: r.level, maxAmount: r.maxAmount === '' || r.maxAmount === null ? null : Number(r.maxAmount), active: r.active })),
                    }),
                  }),
                );
                showMessage('ok', 'Approval limits saved.');
              } catch (e: any) {
                showMessage('err', e.message);
              }
            }}
            className={btnAccent}
          >
            <Save className="w-3.5 h-3.5" /> Save limits
          </button>
        )
      }
    >
      <div className="grid md:grid-cols-2 gap-4">
        {types.map((t) => (
          <div key={t} className="border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="text-xs font-bold text-slate-900">{t === 'PAID_OUT' ? 'Paid outs' : 'Expense requests'}</div>
            {rules
              .filter((r) => r.objectType === t)
              .map((r) => (
                <div key={r.id} className="flex items-center gap-3 text-xs">
                  <span className="w-36 font-semibold">{r.level === 'GM' ? 'GM / MUM up to' : r.level === 'DIR_OPS' ? 'Director of Ops up to' : 'Owner'}</span>
                  {r.level === 'OWNER' ? (
                    <span className="text-slate-500">any amount above</span>
                  ) : (
                    <div className="flex items-center gap-1">
                      <span className="text-slate-400">$</span>
                      <input
                        type="number"
                        step="0.01"
                        disabled={!canEdit}
                        value={r.maxAmount ?? ''}
                        onChange={(e) => setRules(rules.map((x) => (x.id === r.id ? { ...x, maxAmount: e.target.value } : x)))}
                        className="w-28 px-2 py-1 rounded border border-slate-300 text-xs font-bold"
                      />
                    </div>
                  )}
                </div>
              ))}
          </div>
        ))}
      </div>
      {!canEdit && <p className="text-[11px] text-slate-400 mt-3">Only the Owner can change approval limits.</p>}
    </Card>
  );
}

function VendorsEditor({ user, stores, showMessage }: { user: any; stores: any[]; showMessage: Notify }) {
  const [vendors, setVendors] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>(null);
  const [acct, setAcct] = useState({ accountNo: '', storeId: '' });
  const canEdit = can(user, 'vendor.manage');
  async function load() {
    try {
      setVendors(await apiFetch('/master-data/vendors?includeInactive=true'));
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveVendor(e: React.FormEvent) {
    e.preventDefault();
    try {
      const body = { ...editing, termsDays: Number(editing.termsDays) };
      if (editing.id) await apiFetch(`/master-data/vendors/${editing.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      else await apiFetch('/master-data/vendors', { method: 'POST', body: JSON.stringify(body) });
      showMessage('ok', 'Vendor saved.');
      setEditing(null);
      load();
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  return (
    <Card
      title="Vendors"
      subtitle="Payment terms set each invoice's due date for AP aging. Account numbers are per store."
      padded={false}
      actions={canEdit && <button onClick={() => setEditing({ name: '', type: 'FOOD', termsDays: 14, contactName: '', phone: '', email: '', defaultGlCode: '', active: true })} className={btnAccent}><Plus className="w-3.5 h-3.5" /> Add vendor</button>}
    >
      <table className="w-full text-xs text-left">
        <thead className={theadCls}>
          <tr>
            <th className={thCls}>Vendor</th>
            <th className={thCls}>Type</th>
            <th className={thCls}>Terms</th>
            <th className={thCls}>Default GL</th>
            <th className={thCls}>Contact</th>
            <th className={thCls}>Accounts</th>
            <th className={thCls}>Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {vendors.map((v) => (
            <tr key={v.id} className={`hover:bg-slate-50 ${canEdit ? 'cursor-pointer' : ''}`} onClick={() => canEdit && setEditing({ ...v })}>
              <td className="py-2.5 px-3 font-bold">{v.name}</td>
              <td className="py-2.5 px-3">{v.type}</td>
              <td className="py-2.5 px-3">Net {v.termsDays}</td>
              <td className="py-2.5 px-3">{v.defaultGlCode || '—'}</td>
              <td className="py-2.5 px-3 text-slate-500">{[v.contactName, v.phone, v.email].filter(Boolean).join(' · ') || '—'}</td>
              <td className="py-2.5 px-3">{v.accounts.length}</td>
              <td className="py-2.5 px-3"><StatusBadge status={v.active ? 'ACTIVE' : 'INACTIVE'} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {editing && (
        <Modal title={editing.id ? `Edit ${editing.name}` : 'Add vendor'} onClose={() => setEditing(null)}>
          <form onSubmit={saveVendor} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Name"><input required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputCls} /></Field>
              <Field label="Type">
                <select value={editing.type} onChange={(e) => setEditing({ ...editing, type: e.target.value })} className={inputCls}>
                  {['FOOD', 'PRODUCE', 'SERVICE', 'OTHER'].map((t) => <option key={t}>{t}</option>)}
                </select>
              </Field>
              <Field label="Payment terms (days)"><input type="number" min={0} value={editing.termsDays} onChange={(e) => setEditing({ ...editing, termsDays: e.target.value })} className={inputCls} /></Field>
              <Field label="Default GL code"><input value={editing.defaultGlCode || ''} onChange={(e) => setEditing({ ...editing, defaultGlCode: e.target.value })} className={inputCls} /></Field>
              <Field label="Contact"><input value={editing.contactName || ''} onChange={(e) => setEditing({ ...editing, contactName: e.target.value })} className={inputCls} /></Field>
              <Field label="Phone"><input value={editing.phone || ''} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} className={inputCls} /></Field>
              <Field label="Email"><input type="email" value={editing.email || ''} onChange={(e) => setEditing({ ...editing, email: e.target.value })} className={inputCls} /></Field>
              <label className="flex items-center gap-2 text-xs mt-5"><input type="checkbox" checked={editing.active} onChange={(e) => setEditing({ ...editing, active: e.target.checked })} /> Active</label>
            </div>
            {editing.id && (
              <div className="border-t border-slate-200 pt-3 space-y-2">
                <div className="text-xs font-bold">Customer account numbers</div>
                {editing.accounts.map((a: any) => (
                  <div key={a.id} className="flex items-center justify-between text-xs">
                    <span className="font-mono">{a.accountNo}</span>
                    <span className="text-slate-500">{a.store ? `#${a.store.storeNo} ${a.store.city}` : 'All stores'}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiFetch(`/master-data/vendor-accounts/${a.id}`, { method: 'DELETE' });
                          setEditing({ ...editing, accounts: editing.accounts.filter((x: any) => x.id !== a.id) });
                          load();
                        } catch (err: any) {
                          showMessage('err', err.message);
                        }
                      }}
                      className="text-slate-400 hover:text-red-600"
                      aria-label={`Remove account ${a.accountNo}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input placeholder="Account #" value={acct.accountNo} onChange={(e) => setAcct({ ...acct, accountNo: e.target.value })} className={inputCls} />
                  <select value={acct.storeId} onChange={(e) => setAcct({ ...acct, storeId: e.target.value })} className={inputCls}>
                    <option value="">All stores</option>
                    {stores.map((s) => <option key={s.id} value={s.id}>#{s.storeNo}</option>)}
                  </select>
                  <button
                    type="button"
                    disabled={!acct.accountNo}
                    onClick={async () => {
                      try {
                        const a = await apiFetch(`/master-data/vendors/${editing.id}/accounts`, { method: 'POST', body: JSON.stringify(acct) });
                        setEditing({ ...editing, accounts: [...editing.accounts, a] });
                        setAcct({ accountNo: '', storeId: '' });
                        load();
                      } catch (err: any) {
                        showMessage('err', err.message);
                      }
                    }}
                    className={btnGhost}
                  >
                    Add
                  </button>
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className={btnGhost}>Cancel</button>
              <button type="submit" className={btnPrimary}>Save vendor</button>
            </div>
          </form>
        </Modal>
      )}
    </Card>
  );
}

function CategoriesEditor({ user, showMessage }: { user: any; showMessage: Notify }) {
  const [gls, setGls] = useState<any[]>([]);
  useEffect(() => {
    apiFetch('/master-data/gl-accounts').then(setGls).catch(() => undefined);
  }, []);
  return (
    <SimpleListEditor
      title="Expense Categories"
      subtitle="Shown on the expense request form; each maps to the GL account used when the Accountant books it."
      endpoint="/master-data/expense-categories"
      canEdit={can(user, 'masterdata.manage')}
      showMessage={showMessage}
      columns={[
        { key: 'name', label: 'Category' },
        { key: 'glAccountId', label: 'GL account', type: 'select', options: gls.map((g) => ({ value: g.id, label: `${g.code} ${g.name}` })) },
        { key: 'sortOrder', label: 'Order', type: 'number', width: 'w-20' },
        { key: 'active', label: 'Active', type: 'bool' },
      ]}
      blank={{ name: '', glAccountId: '', sortOrder: 0, active: true }}
    />
  );
}

function NaturesEditor({ user, showMessage }: { user: any; showMessage: Notify }) {
  const canEdit = can(user, 'masterdata.manage');
  return (
    <div className="grid xl:grid-cols-2 gap-6">
      <SimpleListEditor
        title="Paid-Out Natures"
        endpoint="/master-data/natures/paid-out"
        listEndpoint="/master-data/natures"
        listKey="paidOutNatures"
        canEdit={canEdit}
        showMessage={showMessage}
        columns={[
          { key: 'name', label: 'Name' },
          { key: 'code', label: 'Code' },
          { key: 'affectsFoodCost', label: 'Food cost', type: 'bool' },
          { key: 'affectsLabor', label: 'Labor', type: 'bool' },
          { key: 'requiresEmp', label: 'Needs employee', type: 'bool' },
          { key: 'active', label: 'Active', type: 'bool' },
        ]}
        blank={{ name: '', code: '', affectsFoodCost: false, affectsLabor: false, requiresEmp: false, active: true }}
      />
      <SimpleListEditor
        title="Paid-In Natures"
        endpoint="/master-data/natures/paid-in"
        listEndpoint="/master-data/natures"
        listKey="paidInNatures"
        canEdit={canEdit}
        showMessage={showMessage}
        columns={[
          { key: 'name', label: 'Name' },
          { key: 'code', label: 'Code' },
          { key: 'affectsFoodCost', label: 'Reduces food cost', type: 'bool' },
          { key: 'active', label: 'Active', type: 'bool' },
        ]}
        blank={{ name: '', code: '', affectsFoodCost: false, active: true }}
      />
    </div>
  );
}

interface Col {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'bool' | 'select';
  options?: (string | { value: string; label: string })[];
  width?: string;
}

/** Inline-editable table for small reference lists (create with POST, edit with PATCH :id). */
function SimpleListEditor({
  title,
  subtitle,
  endpoint,
  listEndpoint,
  listKey,
  columns,
  blank,
  canEdit,
  showMessage,
}: {
  title: string;
  subtitle?: string;
  endpoint: string;
  listEndpoint?: string;
  listKey?: string;
  columns: Col[];
  blank: any;
  canEdit: boolean;
  showMessage: Notify;
}) {
  const [rows, setRows] = useState<any[]>([]);
  const [dirty, setDirty] = useState<Record<string, any>>({});
  const [adding, setAdding] = useState<any>(null);

  async function load() {
    try {
      const data = await apiFetch(`${listEndpoint || endpoint}${listEndpoint ? '' : '?includeInactive=true'}`);
      setRows(listKey ? data[listKey] : data);
      setDirty({});
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint]);

  const cell = (row: any, c: Col, onChange: (v: any) => void) => {
    const v = row[c.key];
    if (!canEdit) {
      if (c.type === 'bool') return v ? 'Yes' : '—';
      if (c.type === 'select') {
        const opt = (c.options || []).find((o) => (typeof o === 'string' ? o : o.value) === v);
        return opt ? (typeof opt === 'string' ? opt : opt.label) : '—';
      }
      return c.type === 'number' && c.key.toLowerCase().includes('rate') ? fmtMoney(v) : String(v ?? '—');
    }
    if (c.type === 'bool') return <input type="checkbox" checked={!!v} onChange={(e) => onChange(e.target.checked)} />;
    if (c.type === 'select')
      return (
        <select value={v ?? ''} onChange={(e) => onChange(e.target.value)} className="w-full px-1.5 py-1 rounded border border-slate-300 text-xs">
          <option value="">—</option>
          {(c.options || []).map((o) => {
            const val = typeof o === 'string' ? o : o.value;
            return <option key={val} value={val}>{typeof o === 'string' ? o : o.label}</option>;
          })}
        </select>
      );
    return (
      <input
        type={c.type === 'number' ? 'number' : 'text'}
        step={c.type === 'number' ? '0.01' : undefined}
        value={v ?? ''}
        onChange={(e) => onChange(c.type === 'number' ? e.target.value : e.target.value)}
        className={`${c.width || 'w-full'} px-1.5 py-1 rounded border border-slate-300 text-xs`}
      />
    );
  };

  const normalize = (r: any) => {
    const out: any = {};
    for (const c of columns) out[c.key] = c.type === 'number' ? Number(r[c.key] || 0) : c.type === 'select' && r[c.key] === '' ? null : r[c.key];
    return out;
  };

  async function saveAll() {
    try {
      for (const [id, r] of Object.entries(dirty)) {
        await apiFetch(`${endpoint}/${id}`, { method: 'PATCH', body: JSON.stringify(normalize(r)) });
      }
      showMessage('ok', `${title} saved.`);
      load();
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }

  return (
    <Card
      title={title}
      subtitle={subtitle}
      padded={false}
      actions={
        canEdit && (
          <>
            <button onClick={() => setAdding({ ...blank })} className={btnGhost}><Plus className="w-3.5 h-3.5" /> Add</button>
            <button disabled={Object.keys(dirty).length === 0} onClick={saveAll} className={btnAccent}><Save className="w-3.5 h-3.5" /> Save</button>
          </>
        )
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className={theadCls}>
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={thCls}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {adding && (
              <tr className="bg-amber-50/60">
                {columns.map((c, i) => (
                  <td key={c.key} className="py-1.5 px-3">
                    {cell(adding, c, (v) => setAdding({ ...adding, [c.key]: v }))}
                    {i === columns.length - 1 && (
                      <span className="inline-flex gap-1 ml-2">
                        <button
                          onClick={async () => {
                            try {
                              await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(normalize(adding)) });
                              setAdding(null);
                              showMessage('ok', 'Added.');
                              load();
                            } catch (e: any) {
                              showMessage('err', e.message);
                            }
                          }}
                          className="px-2 py-0.5 rounded bg-slate-900 text-white font-bold text-[11px]"
                        >
                          Add
                        </button>
                        <button onClick={() => setAdding(null)} className="px-2 py-0.5 rounded bg-slate-100 text-[11px]">Cancel</button>
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            )}
            {rows.length === 0 && !adding && <EmptyRow cols={columns.length} text="Nothing here yet." />}
            {rows.map((r) => {
              const row = dirty[r.id] || r;
              return (
                <tr key={r.id} className={dirty[r.id] ? 'bg-amber-50/40' : ''}>
                  {columns.map((c) => (
                    <td key={c.key} className="py-1.5 px-3">
                      {cell(row, c, (v) => setDirty({ ...dirty, [r.id]: { ...row, [c.key]: v } }))}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ============================================================================ Stores & hours
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const BLANK_NEW_STORE = {
  storeNo: '',
  dennysRestaurantNo: '',
  name: '',
  city: '',
  state: '',
  address: '',
  phone: '',
  email: '',
  entityId: '',
};

function StoresPanel({ user, stores, entities, showMessage, onStoresChanged }: { user: any; stores: any[]; entities: any[]; showMessage: Notify; onStoresChanged: () => void }) {
  const [storeId, setStoreId] = useState(stores[0]?.id || '');
  const [settings, setSettings] = useState<any>(null);
  const [hours, setHours] = useState<any[]>([]);
  const [showAddStore, setShowAddStore] = useState(false);
  const [newStore, setNewStore] = useState({ ...BLANK_NEW_STORE, entityId: entities[0]?.id || '' });
  const canEdit = can(user, 'store.manage');

  async function createStore(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch('/master/stores', { method: 'POST', body: JSON.stringify(newStore) });
      showMessage('ok', `Store #${created.storeNo} created.`);
      setNewStore({ ...BLANK_NEW_STORE, entityId: entities[0]?.id || '' });
      setShowAddStore(false);
      onStoresChanged();
      setStoreId(created.id);
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }

  useEffect(() => {
    const s = stores.find((x) => x.id === storeId);
    if (!s) return;
    setSettings({
      name: s.name,
      phone: s.phone,
      email: s.email,
      hiringEmail: s.hiringEmail || '',
      gmName: s.gmName || '',
      address: s.address,
      targetLaborPct: s.targetLaborPct,
      targetFoodPct: s.targetFoodPct,
      status: s.status,
    });
    apiFetch(`/master-data/stores/${storeId}/hours`).then(setHours).catch((e) => showMessage('err', e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, stores]);

  const addStoreCard = canEdit && (
    <Card
      title={<span className="flex items-center gap-2"><Building2 className="w-4 h-4 text-emerald-600" /> Add Store</span>}
      actions={
        <button onClick={() => setShowAddStore((v) => !v)} className={btnAccent}>
          <Plus className="w-3.5 h-3.5" /> {showAddStore ? 'Cancel' : 'Add Store'}
        </button>
      }
    >
      {showAddStore && (
        <form onSubmit={createStore} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {([
            ['storeNo', 'Store #'],
            ['dennysRestaurantNo', "Denny's #"],
            ['name', 'Store name'],
            ['city', 'City'],
            ['state', 'State'],
            ['address', 'Address'],
            ['phone', 'Phone'],
            ['email', 'Email'],
          ] as const).map(([key, label]) => (
            <Field key={key} label={label}>
              <input
                required
                value={(newStore as any)[key]}
                onChange={(e) => setNewStore({ ...newStore, [key]: e.target.value })}
                className={inputCls}
              />
            </Field>
          ))}
          <Field label="Legal Entity">
            <select
              required
              value={newStore.entityId}
              onChange={(e) => setNewStore({ ...newStore, entityId: e.target.value })}
              className={inputCls}
            >
              <option value="">Choose…</option>
              {entities.map((en) => (
                <option key={en.id} value={en.id}>{en.legalName}</option>
              ))}
            </select>
          </Field>
          <div className="flex items-end">
            <button type="submit" className={btnAccent}>
              <Save className="w-3.5 h-3.5" /> Create Store
            </button>
          </div>
        </form>
      )}
    </Card>
  );

  const store = stores.find((x) => x.id === storeId);
  if (!store || !settings) {
    return (
      <div className="space-y-6">
        {addStoreCard}
        <Card><div className="text-xs text-slate-400">No stores yet.</div></Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {addStoreCard}
      <div className="flex flex-wrap gap-2">
        {stores.map((s) => (
          <button
            key={s.id}
            onClick={() => setStoreId(s.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${s.id === storeId ? 'bg-slate-900 text-amber-400 border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
          >
            #{s.storeNo} {s.city}
          </button>
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-6">
        <Card
          title={<span className="flex items-center gap-2"><Building2 className="w-4 h-4 text-amber-500" /> #{store.storeNo} settings</span>}
          subtitle={`${store.entity?.legalName} · Denny's #${store.dennysRestaurantNo}`}
          actions={
            canEdit && (
              <button
                onClick={async () => {
                  try {
                    await apiFetch(`/master-data/stores/${storeId}`, { method: 'PATCH', body: JSON.stringify({ ...settings, targetLaborPct: Number(settings.targetLaborPct), targetFoodPct: Number(settings.targetFoodPct) }) });
                    showMessage('ok', 'Store settings saved.');
                    onStoresChanged();
                  } catch (e: any) {
                    showMessage('err', e.message);
                  }
                }}
                className={btnAccent}
              >
                <Save className="w-3.5 h-3.5" /> Save
              </button>
            )
          }
        >
          <div className="grid grid-cols-2 gap-3">
            {[
              ['name', 'Store name'],
              ['gmName', 'General manager'],
              ['phone', 'Phone'],
              ['email', 'Store email'],
              ['hiringEmail', 'Hiring email'],
              ['address', 'Address'],
            ].map(([k, label]) => (
              <Field key={k} label={label}>
                <input disabled={!canEdit} value={settings[k] ?? ''} onChange={(e) => setSettings({ ...settings, [k]: e.target.value })} className={inputCls} />
              </Field>
            ))}
            <Field label="Target labor %"><input type="number" step="0.1" disabled={!canEdit} value={settings.targetLaborPct} onChange={(e) => setSettings({ ...settings, targetLaborPct: e.target.value })} className={inputCls} /></Field>
            <Field label="Target food cost %"><input type="number" step="0.1" disabled={!canEdit} value={settings.targetFoodPct} onChange={(e) => setSettings({ ...settings, targetFoodPct: e.target.value })} className={inputCls} /></Field>
            <Field label="Status">
              <select disabled={!canEdit} value={settings.status} onChange={(e) => setSettings({ ...settings, status: e.target.value })} className={inputCls}>
                {['ACTIVE', 'INACTIVE', 'CLOSED'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
        </Card>

        <Card
          title={<span className="flex items-center gap-2"><Clock className="w-4 h-4 text-amber-500" /> Hours of operation</span>}
          subtitle="Shown on the schedule grid and the public store directory."
          actions={
            canEdit && (
              <button
                onClick={async () => {
                  try {
                    setHours(await apiFetch(`/master-data/stores/${storeId}/hours`, { method: 'PUT', body: JSON.stringify({ days: hours }) }));
                    showMessage('ok', 'Store hours saved.');
                  } catch (e: any) {
                    showMessage('err', e.message);
                  }
                }}
                className={btnAccent}
              >
                <Save className="w-3.5 h-3.5" /> Save hours
              </button>
            )
          }
        >
          <table className="w-full text-xs">
            <tbody className="divide-y divide-slate-100">
              {hours.map((h, i) => {
                const set = (patch: any) => setHours(hours.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                return (
                  <tr key={h.dayOfWeek}>
                    <td className="py-2 font-semibold w-28">{DAYS[h.dayOfWeek]}</td>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <input type="time" disabled={!canEdit || h.open24h || h.closed} value={h.opensAt} onChange={(e) => set({ opensAt: e.target.value })} className="px-1.5 py-1 rounded border border-slate-300 text-xs disabled:opacity-40" />
                        <span className="text-slate-400">to</span>
                        <input type="time" disabled={!canEdit || h.open24h || h.closed} value={h.closesAt} onChange={(e) => set({ closesAt: e.target.value })} className="px-1.5 py-1 rounded border border-slate-300 text-xs disabled:opacity-40" />
                      </div>
                    </td>
                    <td className="py-2"><label className="flex items-center gap-1"><input type="checkbox" disabled={!canEdit} checked={h.open24h} onChange={(e) => set({ open24h: e.target.checked, closed: false })} /> 24h</label></td>
                    <td className="py-2"><label className="flex items-center gap-1"><input type="checkbox" disabled={!canEdit} checked={h.closed} onChange={(e) => set({ closed: e.target.checked, open24h: false })} /> Closed</label></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
