import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, timeout } from 'rxjs';
import { API_URL } from './api-config';

/** Summary written by the data build (backend/app/publish.py). */
export interface DataManifest {
  built_at: string;
  markets: number;
  states_with_markets: string[];
  tax_rules: Record<string, string[]>;
  mortgage_rate: boolean;
}

/** Reads manifest.json, published with the data. The request carries no user data (NFR-1). */
@Injectable({ providedIn: 'root' })
export class DataStatusService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  manifest(): Observable<DataManifest> {
    return this.http.get<DataManifest>(`${this.apiUrl}/manifest.json`).pipe(timeout(5000));
  }
}
