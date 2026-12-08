import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import type { GameSummary } from '../api/api.models';
import { kickoffTime } from './kickoff';
import { ShowdownStore } from './showdown.store';

interface DayGroup {
  gameday: string;
  games: GameSummary[];
}

/** Left-side navigation: every game of the upcoming week, grouped by day in kickoff order. */
@Component({
  selector: 'app-matchup-nav',
  imports: [DatePipe, RouterLink, RouterLinkActive],
  template: `
    <nav class="nav-root" aria-label="Matchups">
      <div class="brand">Showdown Matchup</div>

      @if (store.week(); as w) {
        <div class="week">
          <span class="week-name">Week {{ w.week }}</span>
          @if (w.games.length) {
            <span class="note">{{ range() }}</span>
          }
        </div>

        @for (d of days(); track d.gameday) {
          <div class="day lbl">{{ d.gameday + 'T12:00:00' | date: 'EEE MMM d' }}</div>
          <ul>
            @for (g of d.games; track g.gameId) {
              <li>
                <a
                  [routerLink]="['/games', g.gameId]"
                  routerLinkActive="active"
                  [attr.title]="g.away + ' at ' + g.home + ' · ' + g.stadium"
                >
                  <span class="teams">
                    <span>{{ g.away }} <span class="at">&#64;</span> {{ g.home }}</span>
                    <span class="time">{{ kickoff(g.gametime) }}</span>
                  </span>
                  <span class="line">
                    {{ favorite(g) }}@if (g.total !== null) { · O/U {{ g.total }} }
                  </span>
                </a>
              </li>
            }
          </ul>
        } @empty {
          <p class="note px-3">No games scheduled.</p>
        }
      } @else if (store.weekError(); as err) {
        <p class="note px-3 text-danger">Couldn't load this week's games: {{ err }}</p>
      } @else {
        <p class="note px-3">Loading games…</p>
      }
    </nav>
  `,
  styles: `
    :host {
      display: block;
    }
    .nav-root {
      padding-bottom: 16px;
    }
    .brand {
      font-weight: 700;
      font-size: 15px;
      padding: 14px 16px 10px;
      border-bottom: 1px solid #dee2e6;
    }
    .week {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      padding: 12px 16px 4px;
    }
    .week-name {
      font-weight: 700;
      font-size: 13px;
    }
    .day {
      padding: 12px 16px 4px;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0 8px;
    }
    a {
      display: block;
      padding: 6px 8px 6px 10px;
      border-left: 3px solid transparent;
      border-radius: 0 0.25rem 0.25rem 0;
      color: #212529;
      text-decoration: none;
      font-size: 13px;
    }
    a:hover {
      background: #f1f3f5;
    }
    a:focus-visible {
      outline: 2px solid rgba(13, 110, 253, 0.45);
      outline-offset: -2px;
    }
    a.active {
      background: #e9ecef;
      border-left-color: #495057;
      font-weight: 600;
    }
    .teams {
      display: flex;
      justify-content: space-between;
      gap: 8px;
    }
    .at {
      color: #6c757d;
      font-weight: 400;
    }
    .time {
      color: #6c757d;
      font-size: 11px;
      font-weight: 400;
      font-variant-numeric: tabular-nums;
    }
    .line {
      display: flex;
      align-items: center;
      gap: 6px;
      color: #6c757d;
      font-size: 11px;
      font-weight: 400;
    }
    /* Stacked above the matchup on narrow screens: fill the width with columns of games. */
    @media (max-width: 900px) {
      ul {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      }
    }
  `,
})
export class MatchupNav implements OnInit {
  protected readonly store = inject(ShowdownStore);

  protected readonly days = computed<DayGroup[]>(() => {
    const groups: DayGroup[] = [];
    for (const g of this.store.week()?.games ?? []) {
      const last = groups.at(-1);
      if (last?.gameday === g.gameday) last.games.push(g);
      else groups.push({ gameday: g.gameday, games: [g] });
    }
    return groups;
  });

  /** "Dec 10 – Dec 14" from the first and last game days. */
  protected readonly range = computed(() => {
    const days = this.days();
    if (!days.length) return '';
    const fmt = (d: string) =>
      new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const first = fmt(days[0]!.gameday);
    const last = fmt(days.at(-1)!.gameday);
    return first === last ? first : `${first} – ${last}`;
  });

  ngOnInit(): void {
    this.store.loadWeek();
  }

  protected readonly kickoff = kickoffTime;

  /** Favorite and line, e.g. "NE -5.5"; nflverse spread is positive when the home team is favored. */
  protected favorite(g: GameSummary): string {
    if (g.spread === null) return 'Line TBD';
    if (g.spread === 0) return 'Pick ’em';
    return g.spread > 0 ? `${g.home} -${g.spread}` : `${g.away} -${-g.spread}`;
  }
}
