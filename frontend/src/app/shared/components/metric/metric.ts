import { DatePipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { ApiSource } from '../../../core/api/api-types';
import { Explanation, Explanations, Provenance } from '../../../core/explain/explain';
import { formatValue } from '../../../core/explain/format';
import { isStale } from '../../../core/state/staleness';

let nextId = 0;

interface SourceLine {
  source: ApiSource;
  taxYear?: number;
  derivation?: string;
  stale: boolean;
}

/** One number with its "How we calculated this" panel (FR-DSH-4, NFR-10). */
@Component({
  selector: 'app-metric',
  imports: [DatePipe],
  templateUrl: './metric.html',
  styleUrl: './metric.scss',
})
export class Metric {
  readonly explanation = input.required<Explanation>();
  /** All explanations, to name the metric a calculated input comes from. */
  readonly all = input<Explanations>({});
  readonly total = input(false);

  readonly open = signal(false);
  readonly panelId = `metric-panel-${nextId++}`;
  readonly formatValue = formatValue;

  /** Every distinct public source behind this number, with its dates and tax year (T9). */
  readonly sources = computed<SourceLine[]>(() => {
    const seen = new Map<string, SourceLine>();
    for (const input of this.explanation().inputs) {
      const from = input.from;
      if (from.kind !== 'source') continue;
      const key = `${from.source.url}|${from.taxYear ?? ''}|${from.derivation ?? ''}`;
      if (!seen.has(key)) {
        seen.set(key, { source: from.source, taxYear: from.taxYear, derivation: from.derivation, stale: isStale(from.source) });
      }
    }
    return [...seen.values()];
  });

  readonly anyStale = computed(() => this.sources().some(s => s.stale));

  toggle(): void {
    this.open.update(o => !o);
  }

  provenance(from: Provenance): string {
    switch (from.kind) {
      case 'answer':
        return `Your answer (${from.step})`;
      case 'source':
        return from.taxYear ? `${from.source.name}, tax year ${from.taxYear}` : from.source.name;
      case 'assumption':
        return `Assumption: ${from.note}`;
      case 'derived':
        return from.note;
      case 'calculated':
        return `Calculated: ${this.all()[from.metric]?.label ?? 'see above'}`;
    }
  }
}
