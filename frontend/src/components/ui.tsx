'use client';

/**
 * Small shared building blocks that reproduce the portal's existing look
 * (white rounded-2xl cards, slate borders, xs text, amber accents), so new
 * screens match the original tabs without repeating long class strings.
 */
import React from 'react';
import { X } from 'lucide-react';

export function fmtMoney(val: number | undefined | null): string {
  return Number(val || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export function fmtPct(val: number | undefined | null): string {
  return `${Number(val || 0).toFixed(2)}%`;
}

/** Raw yyyy-mm-dd, the value a native `<input type="date">` requires — never reformat this one for display. */
export function toDateInputValue(val: string | Date | undefined | null): string {
  if (!val) return '';
  const s = typeof val === 'string' ? val : val.toISOString();
  return s.slice(0, 10);
}

/** Display format: mm-dd-yyyy. Sliced directly off the ISO string (not `Date#toLocaleDateString`) so a UTC-midnight date never shifts a day from the viewer's timezone. */
export function fmtDate(val: string | Date | undefined | null): string {
  const iso = toDateInputValue(val);
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${m}-${d}-${y}`;
}

export function fmtDateTime(val: string | undefined | null): string {
  if (!val) return '—';
  const d = new Date(val);
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function Card({
  title,
  subtitle,
  actions,
  children,
  className = '',
  padded = true,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden ${className}`}>
      {(title || actions) && (
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            {title && <h2 className="font-bold text-sm text-slate-900">{title}</h2>}
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={padded ? 'p-5' : ''}>{children}</div>
    </div>
  );
}

export function StatCard({ label, value, hint, tone = 'default' }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: 'default' | 'warn' | 'bad' | 'good' }) {
  const toneCls =
    tone === 'bad' ? 'text-red-700' : tone === 'warn' ? 'text-amber-700' : tone === 'good' ? 'text-emerald-700' : 'text-slate-900';
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
      <div className="text-xs text-slate-500 font-semibold">{label}</div>
      <div className={`text-2xl font-black mt-1 ${toneCls}`}>{value}</div>
      {hint && <div className="text-[11px] text-slate-400 mt-1">{hint}</div>}
    </div>
  );
}

const BADGE_TONES: Record<string, string> = {
  APPROVED: 'bg-emerald-100 text-emerald-800',
  PAID: 'bg-emerald-100 text-emerald-800',
  POSTED: 'bg-blue-100 text-blue-800',
  ACTIVE: 'bg-emerald-100 text-emerald-800',
  PUBLISHED: 'bg-emerald-100 text-emerald-800',
  LOCKED: 'bg-emerald-100 text-emerald-800',
  REVIEWED: 'bg-blue-100 text-blue-800',
  SUBMITTED: 'bg-amber-100 text-amber-800',
  UPLOADED: 'bg-amber-100 text-amber-800',
  PENDING: 'bg-amber-100 text-amber-800',
  ONBOARDING: 'bg-amber-100 text-amber-800',
  LEAVE: 'bg-slate-200 text-slate-700',
  DRAFT: 'bg-slate-200 text-slate-700',
  REJECTED: 'bg-red-100 text-red-800',
  VOID: 'bg-red-100 text-red-800 line-through',
  TERMINATED: 'bg-red-100 text-red-800',
};

export function StatusBadge({ status, className = '' }: { status: string; className?: string }) {
  return (
    <span className={`px-2 py-0.5 rounded font-bold text-[11px] whitespace-nowrap ${BADGE_TONES[status] || 'bg-slate-100 text-slate-700'} ${className}`}>
      {status}
    </span>
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 bg-slate-950/60 flex items-start justify-center p-4 overflow-y-auto" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className={`bg-white rounded-2xl shadow-2xl border border-slate-200 w-full ${wide ? 'max-w-4xl' : 'max-w-lg'} my-10 max-h-[85vh] flex flex-col`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
          <h3 className="font-bold text-sm text-slate-900">{title}</h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-100 text-slate-500" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        {/* A long invoice/report can be taller than the viewport — the backdrop's own
            overflow-y-auto isn't reliably reachable by mouse-wheel once the page itself
            has no more room to scroll (confirmed: a real wheel scroll over the dialog
            moved the page, not the dialog, and left it stuck). Scrolling the content
            pane itself, bounded by max-h-[85vh] on the card above, always works. */}
        <div className="p-5 overflow-y-auto min-h-0">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block text-xs">
      <span className="font-semibold text-slate-600">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="block text-[11px] text-slate-400 mt-0.5">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-400';
export const btnPrimary =
  'px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs disabled:opacity-50 inline-flex items-center gap-1';
export const btnAccent =
  'px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-900 font-bold text-xs disabled:opacity-50 inline-flex items-center gap-1';
export const btnGhost =
  'px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs disabled:opacity-50 inline-flex items-center gap-1';
export const btnDanger =
  'px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs disabled:opacity-50 inline-flex items-center gap-1';
export const btnSuccess =
  'px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs disabled:opacity-50 inline-flex items-center gap-1';

export const thCls = 'py-2.5 px-3';
export const theadCls = 'bg-slate-50 text-slate-600 uppercase border-b border-slate-200';

export function EmptyRow({ cols, text }: { cols: number; text: string }) {
  return (
    <tr>
      <td colSpan={cols} className="py-8 text-center text-slate-400 text-xs">
        {text}
      </td>
    </tr>
  );
}

export function SubTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string; icon?: React.ComponentType<{ className?: string }>; badge?: number }[];
  value: T;
  onChange: (k: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map((t) => {
        const Icon = t.icon;
        const active = t.key === value;
        return (
          <button
            key={t.key}
            onClick={() => onChange(t.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition ${
              active ? 'bg-slate-900 text-amber-400 border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {Icon && <Icon className="w-3.5 h-3.5" />}
            {t.label}
            {!!t.badge && (
              <span className="ml-0.5 px-1.5 rounded-full bg-red-600 text-white text-[10px]">{t.badge}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Ask for a reason (used for void / reopen / unpublish). Resolves null when cancelled. */
export function useReasonPrompt() {
  const [state, setState] = React.useState<{ title: string; resolve: (v: string | null) => void } | null>(null);
  const [text, setText] = React.useState('');
  const ask = (title: string) =>
    new Promise<string | null>((resolve) => {
      setText('');
      setState({ title, resolve });
    });
  const close = (v: string | null) => {
    state?.resolve(v);
    setState(null);
  };
  const node = state ? (
    <Modal title={state.title} onClose={() => close(null)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) close(text.trim());
        }}
        className="space-y-3"
      >
        <Field label="Reason (recorded in the audit log)">
          <textarea autoFocus required rows={3} value={text} onChange={(e) => setText(e.target.value)} className={inputCls} />
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => close(null)} className={btnGhost}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={!text.trim()}>
            Confirm
          </button>
        </div>
      </form>
    </Modal>
  ) : null;
  return { ask, node };
}
