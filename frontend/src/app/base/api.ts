import { Injectable, signal } from '@angular/core';

/** An error answer of the server: `code` is its `error` word (see texts/fr.ts, errors). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

// STAND-IN for the login of person 1: the chosen test user is sent in this header.
// It works only when the server runs with APP_ENV=dev. See docs/stand-ins.md.
const DEV_USER_KEY = 'maalem.devUser';
const DEV_USER_HEADER = 'X-Dev-User';

interface Options {
  idempotencyKey?: string;
  form?: FormData;
}

@Injectable({ providedIn: 'root' })
export class Api {
  /** false after a request could not reach the server, true again after one works. */
  readonly online = signal(true);
  private readonly mediaUrls = new Map<string, Promise<string>>();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('offline', () => this.online.set(false));
      window.addEventListener('online', () => this.online.set(true));
    }
  }

  devUser(): string | null {
    return localStorage.getItem(DEV_USER_KEY);
  }

  setDevUser(id: number | null): void {
    if (id === null) localStorage.removeItem(DEV_USER_KEY);
    else localStorage.setItem(DEV_USER_KEY, String(id));
    this.mediaUrls.clear();
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>('GET', path);
  }

  post<T>(path: string, body?: unknown, options: Options = {}): Promise<T> {
    return this.request<T>('POST', path, body ?? {}, options);
  }

  patch<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('PATCH', path, body);
  }

  upload<T>(kind: 'photo' | 'voice', file: File): Promise<T> {
    const form = new FormData();
    form.append('kind', kind);
    form.append('file', file, file.name);
    return this.request<T>('POST', '/uploads', undefined, { form });
  }

  /** Photos and voice messages need the login, so they are fetched, then shown from memory. */
  mediaUrl(url: string): Promise<string> {
    let found = this.mediaUrls.get(url);
    if (!found) {
      found = fetch(url, { headers: this.headers() }).then(async (response) => {
        if (!response.ok) throw new ApiError(response.status, 'not_found');
        return URL.createObjectURL(await response.blob());
      });
      found.catch(() => this.mediaUrls.delete(url));
      this.mediaUrls.set(url, found);
    }
    return found;
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    const user = this.devUser();
    if (user) headers[DEV_USER_HEADER] = user;
    return headers;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    options: Options = {},
  ): Promise<T> {
    const headers = this.headers();
    if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
    let payload: BodyInit | undefined;
    if (options.form) {
      payload = options.form;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }

    let response: Response;
    try {
      response = await fetch(`/api/v1${path}`, {
        method,
        headers,
        body: payload,
        credentials: 'same-origin',
      });
    } catch {
      this.online.set(false);
      throw new ApiError(0, 'network');
    }
    if (response.status >= 502 && response.status <= 504) {
      this.online.set(false); // the proxy is there, the server is not
      throw new ApiError(response.status, 'network');
    }
    this.online.set(true);

    if (!response.ok) {
      let code = response.status === 422 ? 'invalid' : 'generic';
      try {
        const data = await response.json();
        if (typeof data?.error === 'string') code = data.error;
      } catch {
        // not JSON: keep the general code
      }
      throw new ApiError(response.status, code);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }
}

/** A new random key for the Idempotency-Key header (rule 18). */
export function newKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
