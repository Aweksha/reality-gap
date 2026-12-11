import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, timeout } from 'rxjs';
import { API_URL } from './api-config';

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
}

/** Calls GET /health. The request carries no user data (NFR-1). */
@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  check(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(`${this.apiUrl}/health`).pipe(timeout(5000));
  }
}
