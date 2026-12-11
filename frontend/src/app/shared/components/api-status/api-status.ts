import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { DataManifest, DataStatusService } from '../../../core/api/health';

type Status = { kind: 'loading' } | { kind: 'ok'; manifest: DataManifest } | { kind: 'error' };

/** Shows when the public data was last updated, or that it can't be reached (FE-5, NFR-6). */
@Component({
  selector: 'app-api-status',
  imports: [DatePipe],
  templateUrl: './api-status.html',
  styleUrl: './api-status.scss',
})
export class ApiStatus implements OnInit {
  private readonly service = inject(DataStatusService);

  readonly status = signal<Status>({ kind: 'loading' });

  ngOnInit(): void {
    this.check();
  }

  check(): void {
    this.status.set({ kind: 'loading' });
    this.service.manifest().subscribe({
      next: manifest => this.status.set({ kind: 'ok', manifest }),
      error: () => this.status.set({ kind: 'error' }),
    });
  }
}
