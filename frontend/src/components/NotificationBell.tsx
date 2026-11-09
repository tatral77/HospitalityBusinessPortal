'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { fmtDateTime } from './ui';

/** Header bell: unread count (polled every 60s) and a dropdown of recent notifications. */
export default function NotificationBell({ onNavigate }: { onNavigate: (link: string) => void }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const refreshCount = useCallback(async () => {
    try {
      const res = await apiFetch('/notifications/unread-count');
      setCount(res.count || 0);
    } catch {
      /* signed out or offline: keep the last count */
    }
  }, []);

  useEffect(() => {
    refreshCount();
    const t = setInterval(refreshCount, 60000);
    return () => clearInterval(t);
  }, [refreshCount]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      setLoading(true);
      try {
        setItems(await apiFetch('/notifications?limit=30'));
      } finally {
        setLoading(false);
      }
    }
  }

  async function openItem(n: any) {
    if (!n.readAt) {
      await apiFetch(`/notifications/${n.id}/read`, { method: 'POST' }).catch(() => undefined);
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
      setCount((c) => Math.max(0, c - 1));
    }
    if (n.link) {
      setOpen(false);
      onNavigate(n.link);
    }
  }

  async function markAll() {
    await apiFetch('/notifications/read-all', { method: 'POST' });
    setItems((list) => list.map((x) => ({ ...x, readAt: x.readAt || new Date().toISOString() })));
    setCount(0);
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={toggle}
        className="relative text-xs px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center"
        title="Notifications"
        aria-label={`Notifications${count ? `, ${count} unread` : ''}`}
      >
        <Bell className="w-3.5 h-3.5 text-amber-400" />
        {count > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 z-50 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
            <span className="font-bold text-xs">Notifications</span>
            <button onClick={markAll} className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 flex items-center gap-1">
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {loading && <div className="p-4 text-xs text-slate-400">Loading…</div>}
            {!loading && items.length === 0 && <div className="p-6 text-center text-xs text-slate-400">You&apos;re all caught up.</div>}
            {items.map((n) => (
              <button
                key={n.id}
                onClick={() => openItem(n)}
                className={`w-full text-left px-4 py-3 hover:bg-slate-50 ${n.readAt ? '' : 'bg-amber-50/60'}`}
              >
                <div className="flex items-start gap-2">
                  {!n.readAt && <span className="mt-1 w-2 h-2 rounded-full bg-amber-500 shrink-0" />}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">{n.title}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-3">{n.body}</div>
                    <div className="text-[10px] text-slate-400 mt-1">{fmtDateTime(n.createdAt)}</div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
