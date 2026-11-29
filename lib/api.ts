
export const API_URL: string =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';

export class ApiError extends Error {
  status: number;
  code?: string;
  field?: string;
  ticket?: string;

  constructor(status: number, message: string, extra?: { code?: string; field?: string; ticket?: string }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = extra?.code;
    this.field = extra?.field;
    this.ticket = extra?.ticket;
  }
}

export function isForbiddenWord(e: unknown): e is ApiError {
  return e instanceof ApiError && e.code === 'forbidden_word';
}

export interface ApiOptions {
  method?: string;
  body?: any;
  formData?: FormData;
  params?: Record<string, any>;
}

// Every response carries the current user as an X-Me header (base64 Me JSON,
// empty when signed out). AuthProvider (and any other interested consumer)
// registers here via onViewer.
//
// lastMeHeader dedupes: listeners are only notified when the header value
// actually changes, not on every response — notifying unconditionally can
// feed back into more API calls and flood the connection pool.
type ViewerListener = (me: unknown | null) => void;
const viewerListeners = new Set<ViewerListener>();
let lastMeHeader: string | null = null;

export function onViewer(fn: ViewerListener): () => void {
  viewerListeners.add(fn);
  return () => {
    viewerListeners.delete(fn);
    // Reset the dedup guard whenever a listener unsubscribes. If the
    // AuthProvider unmounts and remounts (e.g. React StrictMode double-invoke
    // or a future layout change), the next subscriber must be notified even
    // when it carries the same X-Me value as the previous notification.
    lastMeHeader = null;
  };
}

function decodeViewer(header: string): unknown | null {
  if (header === '') return null;
  try {
    const bytes = Uint8Array.from(atob(header), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export interface UploadSnapshot {
  count: number;
  loaded: number;
  total: number;
  finished: number;
}

type UploadEntry = { loaded: number; total: number; done: boolean };
const uploads = new Map<number, UploadEntry>();
const uploadListeners = new Set<() => void>();
let uploadSeq = 0;
let uploadSnapshot: UploadSnapshot | null = null;

function publishUploads() {
  if ([...uploads.values()].every((u) => u.done)) uploads.clear();
  let loaded = 0;
  let total = 0;
  let finished = 0;
  for (const u of uploads.values()) {
    if (u.done) finished++;
    loaded += u.done ? u.total : Math.min(u.loaded, u.total);
    total += u.total;
  }
  uploadSnapshot = uploads.size ? { count: uploads.size, finished, loaded, total } : null;
  for (const fn of uploadListeners) fn();
}

export function subscribeUploads(fn: () => void): () => void {
  uploadListeners.add(fn);
  return () => {
    uploadListeners.delete(fn);
  };
}

/** Combined, byte-weighted progress of every upload since the page was last idle; null when idle. */
export function getUploads(): UploadSnapshot | null {
  return uploadSnapshot;
}

/** Register an upload of `total` bytes in the combined progress; finished entries stay counted until all are done. */
export function trackUpload(total: number): { progress: (loaded: number) => void; done: () => void } {
  const id = ++uploadSeq;
  const entry: UploadEntry = { loaded: 0, total: Math.max(1, total), done: false };
  uploads.set(id, entry);
  publishUploads();
  return {
    progress(loaded) {
      entry.loaded = loaded;
      publishUploads();
    },
    done() {
      if (entry.done) return;
      entry.done = true;
      publishUploads();
    },
  };
}

function canvasSignal(): string {
  try {
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 40;
    const g = c.getContext('2d');
    if (!g) return '';
    g.textBaseline = 'top';
    g.font = '14px Arial';
    g.fillStyle = '#f60';
    g.fillRect(10, 1, 100, 20);
    g.fillStyle = '#069';
    g.fillText('fp', 2, 15);
    return c.toDataURL();
  } catch {
    return '';
  }
}

async function computeClientFp(): Promise<string> {
  const signals = [
    navigator.language,
    navigator.hardwareConcurrency,
    screen.width,
    screen.height,
    screen.colorDepth,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    navigator.platform,
    canvasSignal(),
  ].join('|');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(signals));
  return [...new Uint8Array(digest).slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Computed once at module load. crypto.subtle is missing outside secure contexts,
// in which case the fingerprint is '' and the header is skipped.
const clientFp: Promise<string> =
  typeof window === 'undefined' ? Promise.resolve('') : computeClientFp().catch(() => '');

// Never hold a request more than a few ms for the fingerprint; the backend
// falls back to the IP-only limit when the header is missing.
function getClientFp(): Promise<string> {
  return Promise.race([clientFp, new Promise<string>((resolve) => setTimeout(() => resolve(''), 5))]);
}

function sendForm(url: string, method: string, body: FormData, headers: Record<string, string>): Promise<Response> {
  let size = 0;
  body.forEach((v) => {
    size += typeof v === 'string' ? v.length : v.size;
  });
  const t = trackUpload(size);
  return new Promise<Response>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    xhr.withCredentials = true;
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) t.progress((e.loaded / e.total) * size);
    };
    xhr.onload = () => {
      const headers = new Headers();
      for (const line of xhr.getAllResponseHeaders().trim().split(/[\r\n]+/)) {
        const i = line.indexOf(':');
        if (i > 0) headers.append(line.slice(0, i).trim(), line.slice(i + 1).trim());
      }
      resolve(new Response(xhr.status === 204 ? null : xhr.responseText, { status: xhr.status, headers }));
    };
    xhr.onerror = xhr.onabort = () => reject(new Error('network'));
    xhr.send(body);
  }).finally(t.done);
}

function buildQuery(params?: Record<string, any>): string {
  if (!params) return '';
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      for (const v of value) {
        if (v === undefined || v === null) continue;
        qs.append(key, String(v));
      }
    } else {
      qs.append(key, String(value));
    }
  }
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export async function api<T = any>(path: string, opts: ApiOptions = {}): Promise<T> {
  const url = API_URL + path + buildQuery(opts.params);

  const headers: Record<string, string> = {};
  const fp = await getClientFp();
  if (fp) headers['X-Client-Fp'] = fp;

  let body: BodyInit | undefined;
  let method = opts.method;
  if (opts.formData) {
    body = opts.formData;
    method = method || 'POST';
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
    method = method || 'POST';
  } else {
    method = method || 'GET';
  }

  let res: Response;
  try {
    // credentials:'include' sends and stores the HttpOnly auth cookie, which is
    // the whole session now — no token is read or held in JS. The backend
    // slides the session forward by re-setting the cookie (Auth::maybeRenew).
    res = opts.formData
      ? await sendForm(url, method, opts.formData, headers)
      : await fetch(url, { method, headers, body, credentials: 'include' });
  } catch {
    throw new ApiError(0, 'Network error — could not reach the server');
  }

  // Learn who's signed in from ordinary responses. Auth endpoints set their own
  // user state (and their X-Me reflects the pre-action session), so skip them.
  if (!path.startsWith('/auth/')) {
    const meHeader = res.headers.get('X-Me');
    if (meHeader !== null && meHeader !== lastMeHeader) {
      lastMeHeader = meHeader;
      const viewer = decodeViewer(meHeader);
      for (const listener of viewerListeners) listener(viewer);
    }
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let data: any = undefined;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = undefined;
    }
  }

  if (!res.ok) {
    const message =
      data && typeof data.error === 'string' && data.error
        ? data.error
        : `Request failed (${res.status})`;
    throw new ApiError(res.status, message, {
      code: data && typeof data.code === 'string' ? data.code : undefined,
      field: data && typeof data.field === 'string' ? data.field : undefined,
      ticket: data && typeof data.totp_ticket === 'string' ? data.totp_ticket : undefined,
    });
  }

  return data as T;
}
