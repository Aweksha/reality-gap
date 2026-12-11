import { Component, OnInit, inject, signal } from '@angular/core';
import { HealthResponse, HealthService } from '../../../core/api/health';

type Status =
  | { kind: 'loading' }
  | { kind: 'ok'; health: HealthResponse }
  | { kind: 'error' };

/** Shows whether the public-data API is reachable, with a retry (FE-5, NFR-6). */
@Component({
  selector: 'app-api-status',
  templateUrl: './api-status.html',
  styleUrl: './api-status.scss',
})
export class ApiStatus implements OnInit {
  private readonly healthService = inject(HealthService);

  readonly status = signal<Status>({ kind: 'loading' });

  ngOnInit(): void {
    this.check();
  }

  check(): void {
    this.status.set({ kind: 'loading' });
    this.healthService.check().subscribe({
      next: health => this.status.set({ kind: 'ok', health }),
      error: () => this.status.set({ kind: 'error' }),
    });
  }
}
