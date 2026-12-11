import { Injectable, computed, signal } from '@angular/core';
import { Answers } from './answers';
import { PublicDataSnapshot } from './public-data-snapshot';

/**
 * Holds the user's answers in memory only (FE-3): no localStorage, no cookies,
 * nothing sent anywhere. Reloading the page clears it.
 */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly answersState = signal<Partial<Answers>>({});
  private readonly dataState = signal<Partial<PublicDataSnapshot>>({});
  private readonly completeState = signal(false);

  readonly answers = this.answersState.asReadonly();
  readonly data = this.dataState.asReadonly();
  readonly complete = this.completeState.asReadonly();

  /** Answers and data, once the questionnaire is finished. */
  readonly finished = computed(() =>
    this.completeState()
      ? { answers: this.answersState() as Answers, data: this.dataState() as PublicDataSnapshot }
      : null,
  );

  saveAnswers(patch: Partial<Answers>): void {
    this.answersState.update(current => ({ ...current, ...patch }));
  }

  saveData(patch: Partial<PublicDataSnapshot>): void {
    this.dataState.update(current => ({ ...current, ...patch }));
  }

  markComplete(): void {
    this.completeState.set(true);
  }

  /** FE-10: "Start over" clears everything the user entered. */
  startOver(): void {
    this.answersState.set({});
    this.dataState.set({});
    this.completeState.set(false);
  }
}
