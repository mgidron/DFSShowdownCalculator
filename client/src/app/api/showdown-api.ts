import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';

import type { CurrentGameResponse, MatchupBundle } from './api.models';

@Injectable({ providedIn: 'root' })
export class ShowdownApi {
  private readonly http = inject(HttpClient);

  current(): Observable<CurrentGameResponse> {
    return this.http.get<CurrentGameResponse>('/api/current');
  }

  matchup(gameId: string): Observable<MatchupBundle> {
    return this.http.get<MatchupBundle>(`/api/games/${encodeURIComponent(gameId)}`);
  }

}
