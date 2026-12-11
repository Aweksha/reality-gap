import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApiStatus } from './api-status';
import { API_URL } from '../../../core/api/api-config';

const MANIFEST = { built_at: '2026-12-11T18:00:00+00:00', markets: 2, states_with_markets: ['TX'], tax_rules: { '2026': ['TX'] }, mortgage_rate: true };

describe('ApiStatus', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ApiStatus],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_URL, useValue: 'http://api.test' }],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shows when the public data was updated', () => {
    const fixture = TestBed.createComponent(ApiStatus);
    fixture.detectChanges();

    const req = http.expectOne('http://api.test/manifest.json');
    expect(req.request.method).toBe('GET');
    req.flush(MANIFEST);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Public data updated Dec 11, 2026');
  });

  it('shows a readable error with a retry when the data cannot load', () => {
    const fixture = TestBed.createComponent(ApiStatus);
    fixture.detectChanges();

    http.expectOne('http://api.test/manifest.json').error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("can't load the public data");

    fixture.nativeElement.querySelector('button').click();
    http.expectOne('http://api.test/manifest.json').flush(MANIFEST);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Public data updated');
  });
});
