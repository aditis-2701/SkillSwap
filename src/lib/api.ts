export class ApiClientError extends Error {
  code: string;
  status: number;
  requestId?: string;

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

const DEMO_STORAGE_KEY = 'skillswap_demo_member';
const TOKEN_STORAGE_KEY = 'skillswap_auth_token';

function readStorage(key: string): string {
  try {
    return window.localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function writeStorage(key: string, value: string) {
  try {
    if (value) {
      window.localStorage.setItem(key, value);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage restrictions inside sandboxed contexts
  }
}

let activeDemoHeader = typeof window !== 'undefined' ? readStorage(DEMO_STORAGE_KEY) : '';
let activeAuthToken = typeof window !== 'undefined' ? readStorage(TOKEN_STORAGE_KEY) : '';

export function setApiDemoHeader(memberId: string) {
  activeDemoHeader = memberId;
  if (typeof window !== 'undefined') {
    writeStorage(DEMO_STORAGE_KEY, memberId);
  }
}

export function setApiAuthToken(token: string) {
  activeAuthToken = token;
  if (typeof window !== 'undefined') {
    writeStorage(TOKEN_STORAGE_KEY, token);
  }
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    ...(extra || {}),
  };
  if (activeAuthToken) {
    headers.Authorization = `Bearer ${activeAuthToken}`;
  } else if (activeDemoHeader) {
    headers['x-demo-member'] = activeDemoHeader;
  }
  return headers;
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = buildAuthHeaders({
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string> | undefined),
  });

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new ApiClientError(res.status, 'PARSE_ERROR', 'Unexpected server response.');
    }
  }

  if (!res.ok) {
    const err = (data.error || {}) as { code?: string; message?: string; requestId?: string };
    throw new ApiClientError(
      res.status,
      err.code || 'REQUEST_FAILED',
      err.message || `Request failed (${res.status})`,
      err.requestId,
    );
  }

  return data as T;
}

export async function apiDownload(path: string, filename: string): Promise<void> {
  const res = await fetch(path, {
    headers: buildAuthHeaders(),
    credentials: 'include',
  });
  if (!res.ok) {
    throw new ApiClientError(res.status, 'DOWNLOAD_FAILED', 'Unable to download file.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
