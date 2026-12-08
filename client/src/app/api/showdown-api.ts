import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';

import type { MatchupBundle, WeekGames } from './api.models';

@Injectable({ providedIn: 'root' })
export class ShowdownApi {
  private readonly http = inject(HttpClient);

  /** The earliest week with games still to be played. */
  upcomingWeek(): Observable<WeekGames> {
    return this.http.get<WeekGames>('/api/weeks/upcoming');
  }

  matchup(gameId: string): Observable<MatchupBundle> {
    return this.http.get<MatchupBundle>(`/api/games/${encodeURIComponent(gameId)}`);
  }
}
