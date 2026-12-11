import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApiStatus } from './api-status';
import { API_URL } from '../../../core/api/api-config';

describe('ApiStatus', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ApiStatus],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: 'http://api.test' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shows the /health response', () => {
    const fixture = TestBed.createComponent(ApiStatus);
    fixture.detectChanges();

    const req = http.expectOne('http://api.test/health');
    expect(req.request.method).toBe('GET');
    req.flush({ status: 'healthy', service: 'REALity Gap API', version: '0.1.0' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Data service healthy');
  });

  it('shows a readable error with a retry button when the API is down', () => {
    const fixture = TestBed.createComponent(ApiStatus);
    fixture.detectChanges();

    http.expectOne('http://api.test/health').error(new ProgressEvent('error'));
    fixture.detectChanges();

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(fixture.nativeElement.textContent).toContain("can't reach the data service");

    button.click();
    http.expectOne('http://api.test/health').flush({ status: 'healthy', service: 'x', version: '1' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Data service healthy');
  });
});
