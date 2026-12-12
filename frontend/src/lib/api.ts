const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('dennys_ops_token');
}

export function setToken(token: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem('dennys_ops_token', token);
}

export function clearToken() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('dennys_ops_token');
  localStorage.removeItem('dennys_ops_user');
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(data?.message)
      ? data.message.join(', ')
      : data?.message || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function errorFrom(res: Response): Promise<Error> {
  const data = await res.json().catch(() => ({}));
  const msg = Array.isArray(data?.message)
    ? data.message.join(', ')
    : data?.message || `Request failed (${res.status})`;
  return new Error(msg);
}

/** POST a multipart form (file uploads). `fields` become extra form fields. */
export async function apiUpload<T = any>(
  path: string,
  file: File,
  fields: Record<string, string | number | undefined | null> = {},
): Promise<T> {
  const form = new FormData();
  form.append('file', file);
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined && v !== null && v !== '') form.append(k, String(v));
  }
  const res = await fetch(`${API_BASE}${path}`, { method: 'POST', headers: authHeaders(), body: form });
  if (!res.ok) throw await errorFrom(res);
  return (await res.json()) as T;
}

/** Fetch an authenticated file (attachment, XLSX/CSV export) as a Blob. */
export async function apiBlob(path: string): Promise<{ blob: Blob; fileName: string | null }> {
  const res = await fetch(`${API_BASE}${path}`, { headers: authHeaders() });
  if (!res.ok) throw await errorFrom(res);
  const disp = res.headers.get('Content-Disposition') || '';
  const m = disp.match(/filename="([^"]+)"/);
  return { blob: await res.blob(), fileName: m ? m[1] : null };
}

/** Download an authenticated file to the user's computer. */
export async function apiDownload(path: string, fallbackName = 'download') {
  const { blob, fileName } = await apiBlob(path);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Open an authenticated file (PDF/image) in a new browser tab. */
export async function apiOpen(path: string) {
  const { blob } = await apiBlob(path);
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** True when the signed-in user (from /auth/me) holds any of the permission keys. */
export function can(user: any, ...keys: string[]): boolean {
  const perms: string[] = user?.permissions || [];
  return keys.some((k) => perms.includes(k));
}

