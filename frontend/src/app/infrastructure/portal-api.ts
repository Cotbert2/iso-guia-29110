import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { PortalTransport } from '../application/portal-use-cases';
import { firstValueFrom } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class PortalApi implements PortalTransport {
  private readonly http = inject(HttpClient);
  token = '';

  private get headers() {
    return new HttpHeaders(this.token ? { Authorization: `Bearer ${this.token}` } : {});
  }

  get<T>(path: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(`/api/${path}`, { headers: this.headers }));
  }

  write<T>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
    return firstValueFrom(
      this.http.request<T>(method, `/api/${path}`, { body, headers: this.headers }),
    );
  }

  download(path: string, body?: unknown): Promise<Blob> {
    return firstValueFrom(
      this.http.request(body === undefined ? 'GET' : 'POST', `/api/${path}`, {
        headers: this.headers,
        body,
        responseType: 'blob',
      }),
    );
  }
}
