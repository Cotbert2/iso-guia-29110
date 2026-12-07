import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { PortalTransport } from '../application/portal-use-cases';
import { firstValueFrom } from 'rxjs';

const sessionKey = 'iso-guia-29110.session';

function readSessionToken() {
  try {
    return sessionStorage.getItem(sessionKey) ?? '';
  } catch {
    return '';
  }
}

@Injectable({ providedIn: 'root' })
export class PortalApi implements PortalTransport {
  private readonly http = inject(HttpClient);
  private readonly apiBase =
    inject(DOCUMENT).querySelector<HTMLMetaElement>('meta[name="iso-api-base"]')?.content || '/api';
  private sessionToken = readSessionToken();

  get token(): string {
    return this.sessionToken;
  }

  set token(value: string) {
    this.sessionToken = value;
    try {
      if (value) sessionStorage.setItem(sessionKey, value);
      else sessionStorage.removeItem(sessionKey);
    } catch {
      // The current document can still use the in-memory token if storage is blocked.
    }
  }

  private get headers() {
    return new HttpHeaders(this.token ? { Authorization: `Bearer ${this.token}` } : {});
  }

  get<T>(path: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(`${this.apiBase}/${path}`, { headers: this.headers }));
  }

  write<T>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
    return firstValueFrom(
      this.http.request<T>(method, `${this.apiBase}/${path}`, { body, headers: this.headers }),
    );
  }

  download(path: string, body?: unknown): Promise<Blob> {
    return firstValueFrom(
      this.http.request(body === undefined ? 'GET' : 'POST', `${this.apiBase}/${path}`, {
        headers: this.headers,
        body,
        responseType: 'blob',
      }),
    );
  }
}
