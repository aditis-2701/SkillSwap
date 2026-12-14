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

let activeDemoHeader = '';

export function setApiDemoHeader(memberId: string) {
  activeDemoHeader = memberId;
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (activeDemoHeader) {
    headers['x-demo-member'] = activeDemoHeader;
  }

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
