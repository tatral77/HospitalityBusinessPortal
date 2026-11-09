'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Download, Eye, Paperclip, Trash2, Upload } from 'lucide-react';
import { apiDownload, apiFetch, apiOpen, apiUpload } from '@/lib/api';
import { Modal, btnPrimary, fmtDateTime } from './ui';

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.csv,.xlsx,application/pdf,image/*';

/** Receipts / documents for one record (paid out, expense, invoice, ...). */
export default function AttachmentsModal({
  objectType,
  objectId,
  title,
  readOnly = false,
  onClose,
  onChanged,
  showMessage,
}: {
  objectType: string;
  objectId: string;
  title: string;
  readOnly?: boolean;
  onClose: () => void;
  onChanged?: () => void;
  showMessage: (type: 'ok' | 'err', text: string) => void;
}) {
  const [files, setFiles] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function load() {
    try {
      setFiles(await apiFetch(`/attachments?objectType=${objectType}&objectId=${objectId}`));
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [objectType, objectId]);

  async function upload(file: File | undefined) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showMessage('err', 'Files must be 10 MB or smaller.');
      return;
    }
    setBusy(true);
    try {
      await apiUpload(`/attachments/${objectType}/${objectId}`, file);
      showMessage('ok', `${file.name} attached.`);
      await load();
      onChanged?.();
    } catch (e: any) {
      showMessage('err', e.message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  async function remove(id: string, name: string) {
    if (!confirm(`Delete ${name}? This cannot be undone.`)) return;
    try {
      await apiFetch(`/attachments/${id}`, { method: 'DELETE' });
      await load();
      onChanged?.();
    } catch (e: any) {
      showMessage('err', e.message);
    }
  }

  return (
    <Modal title={<span className="flex items-center gap-2"><Paperclip className="w-4 h-4 text-amber-500" /> {title}</span>} onClose={onClose}>
      <div className="space-y-3">
        {files.length === 0 && <p className="text-xs text-slate-500">No files attached yet.</p>}
        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
          {files.map((f) => (
            <li key={f.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-slate-800 truncate">{f.fileName}</div>
                <div className="text-[11px] text-slate-400">
                  {(f.sizeBytes / 1024).toFixed(0)} KB · {f.uploadedBy?.name || '—'} · {fmtDateTime(f.createdAt)}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {/pdf|image/.test(f.mimeType) && (
                  <button onClick={() => apiOpen(`/attachments/${f.id}/download`).catch((e) => showMessage('err', e.message))} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="View">
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                )}
                <button onClick={() => apiDownload(`/attachments/${f.id}/download`, f.fileName).catch((e) => showMessage('err', e.message))} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="Download">
                  <Download className="w-3.5 h-3.5" />
                </button>
                {!readOnly && (
                  <button onClick={() => remove(f.id, f.fileName)} className="p-1.5 rounded hover:bg-red-50 text-slate-400 hover:text-red-600" title="Delete">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {!readOnly && (
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-400">PDF, photo, CSV or Excel · up to 10 MB</span>
            <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            <button onClick={() => input.current?.click()} disabled={busy} className={btnPrimary}>
              <Upload className="w-3.5 h-3.5" /> {busy ? 'Uploading…' : 'Attach file'}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
