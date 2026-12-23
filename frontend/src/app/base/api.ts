import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AuthService } from '../auth/auth.service';

/** An error answer of the server: `code` is its `error` word (see texts/fr.ts, errors). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

/** When the answer has no `error` word: from the proxy, or a check of the framework. */
const CODES: Record<number, string> = { 413: 'file_too_big', 422: 'invalid', 429: 'too_many' };

interface Options {
  idempotencyKey?: string;
  form?: FormData;
}

@Injectable({ providedIn: 'root' })
export class Api {
  /** false after a request could not reach the server, true again after one works. */
  readonly online = signal(true);
  private readonly auth = inject(AuthService);
  private readonly mediaUrls = new Map<string, Promise<string>>();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('offline', () => this.online.set(false));
      window.addEventListener('online', () => this.online.set(true));
    }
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

  delete<T>(path: string): Promise<T> {
    return this.request<T>('DELETE', path);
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
      found = fetch(url).then(async (response) => {
        if (!response.ok) throw new ApiError(response.status, 'not_found');
        return URL.createObjectURL(await response.blob());
      });
      found.catch(() => this.mediaUrls.delete(url));
      this.mediaUrls.set(url, found);
    }
    return found;
  }

  /** Every change of a signed-in user carries the CSRF token of the session. */
  private async csrfToken(): Promise<string> {
    try {
      return await firstValueFrom(this.auth.getCsrfToken());
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      if (status === 401) throw new ApiError(401, 'not_signed_in');
      if (status === 0 || status >= 502) this.online.set(false);
      throw new ApiError(status, status === 0 || status >= 502 ? 'network' : 'generic');
    }
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    options: Options = {},
  ): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (method !== 'GET' && this.auth.currentUser()) {
      headers['X-CSRF-Token'] = await this.csrfToken();
    }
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
      let code = CODES[response.status] ?? 'generic';
      try {
        const data = await response.json();
        if (typeof data?.error === 'string') code = data.error;
      } catch {
        // not JSON: keep the general code
      }
      if (code === 'bad_csrf_token') this.auth.forgetCsrfToken();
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
