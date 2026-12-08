import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import type { Subscription } from 'rxjs';

import type { MatchupBundle, WeekGames } from '../api/api.models';
import { ShowdownApi } from '../api/showdown-api';

@Injectable({ providedIn: 'root' })
export class ShowdownStore {
  private readonly api = inject(ShowdownApi);

  readonly gameId = signal<string | null>(null);
  readonly bundle = signal<MatchupBundle | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  /** The upcoming week's games, for the side navigation. */
  readonly week = signal<WeekGames | null>(null);
  readonly weekError = signal<string | null>(null);

  /** Vegas implied team totals from the game's total and spread (positive spread = home favored). */
  readonly implied = computed<{ away: number; home: number } | null>(() => {
    const g = this.bundle()?.game;
    if (!g || g.total === null) return null;
    const spread = g.spread ?? 0;
    return { away: g.total / 2 - spread / 2, home: g.total / 2 + spread / 2 };
  });

  private matchupRequest: Subscription | null = null;
  private weekRequested = false;

  /** Load the upcoming week's games once; later calls reuse them. */
  loadWeek(): void {
    if (this.week() || this.weekRequested) return;
    this.weekRequested = true;
    this.api.upcomingWeek().subscribe({
      next: (w) => this.week.set(w),
      error: (err) => {
        this.weekRequested = false;
        this.weekError.set(describe(err));
      },
    });
  }

  selectGame(gameId: string): void {
    // Already showing (or fetching) this game.
    if (gameId === this.gameId() && (this.loading() || this.bundle()?.game.gameId === gameId)) return;
    this.gameId.set(gameId);
    this.loading.set(true);
    this.error.set(null);
    // Switching quickly: drop the previous request so a late response can't replace this game.
    this.matchupRequest?.unsubscribe();
    this.matchupRequest = this.api.matchup(gameId).subscribe({
      next: (b) => {
        this.bundle.set(b);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(describe(err));
        this.loading.set(false);
      },
    });
  }
}

function describe(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as { error?: string } | null;
    return body?.error ?? `${err.status} ${err.statusText}`;
  }
  return err instanceof Error ? err.message : String(err);
}
