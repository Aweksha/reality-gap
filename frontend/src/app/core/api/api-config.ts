import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';
import { environment } from '../../../environments/environment';

/**
 * Base URL of the published public data, resolved against the page's base href
 * (for example https://user.github.io/reality-gap/data). No URL is hard-coded.
 */
export const API_URL = new InjectionToken<string>('API_URL', {
  providedIn: 'root',
  factory: () => new URL(environment.dataUrl, inject(DOCUMENT).baseURI).href.replace(/\/+$/, ''),
});
