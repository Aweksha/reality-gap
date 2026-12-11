import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

/** Base URL of the read-only public-data API. Read from the environment file, never hard-coded. */
export const API_URL = new InjectionToken<string>('API_URL', {
  providedIn: 'root',
  factory: () => environment.apiUrl.replace(/\/+$/, ''),
});
