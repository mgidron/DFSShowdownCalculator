import { DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';

import { EdNumber } from './ed-number';
import { ShowdownStore } from './showdown.store';

@Component({
  selector: 'app-game-bar',
  imports: [DecimalPipe, EdNumber],
  template: `
    @if (store.bundle(); as b) {
      <div class="bar">
        <div>
          <span class="lbl">Total</span>
          <div class="big">
            <app-ed
              [value]="store.gameInputs()!.total"
              [step]="0.5"
              [changed]="store.overrides().total !== undefined"
              label="Game total"
              (valueChange)="store.setGame('total', $event)"
            />
          </div>
        </div>
        <div>
          <span class="lbl">Spread</span>
          <div class="big">
            {{ b.game.home }}
            <app-ed
              [value]="homeLine()"
              [step]="0.5"
              [changed]="store.overrides().spread !== undefined"
              [label]="b.game.home + ' spread'"
              (valueChange)="store.setGame('spread', -$event)"
            />
          </div>
        </div>
        @if (store.projection(); as p) {
          <div>
            <span class="lbl">{{ b.game.away }} implied</span>
            <div class="big">{{ p.impliedAway | number: '1.1-1' }}</div>
          </div>
          <div>
            <span class="lbl">{{ b.game.home }} implied</span>
            <div class="big">{{ p.impliedHome | number: '1.1-1' }}</div>
          </div>
          <div>
            <span class="lbl">Game proj pts</span>
            <div class="big">{{ p.dkTotal | number: '1.1-1' }}</div>
          </div>
        }
        <div class="weather">
          <span class="lbl">Weather · {{ b.weather?.location ?? b.game.stadium }}</span>
          @if (b.weather; as w) {
            <div class="wx">
              @if (w.indoor) {
                <span class="big">Indoor</span><span class="muted">{{ w.roof }}</span>
              } @else if (w.tempF !== null || w.windMph !== null) {
                @if (w.tempF !== null) {
                  <span class="big">{{ w.tempF }}°F</span>
                }
                @if (w.windMph !== null) {
                  <span [class.alert-wind]="w.windMph >= 15">
                    Wind {{ w.windMph }} mph {{ w.windDir ?? '' }}
                    @if (w.windGustMph) {
                      <span class="muted">(gusts {{ w.windGustMph }})</span>
                    }
                  </span>
                }
                @if (w.rainChancePct !== null) {
                  <span [class.alert-rain]="w.rainChancePct >= 40" title="Highest chance of rain in any hour from kickoff to the end of the game">
                    Rain {{ w.rainChancePct }}%
                    @if (w.rainInches) {
                      <span class="muted">({{ w.rainInches }} in)</span>
                    }
                  </span>
                }
                <span class="muted">{{ w.source === 'final' ? 'Final' : w.roof === 'retractable' ? 'Retractable roof' : 'Outdoor' }}</span>
              } @else {
                <span class="muted">Forecast not available yet</span>
              }
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: `
    .bar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px 32px;
      padding: 10px 16px;
      border-bottom: 1px solid #dee2e6;
      align-items: flex-start;
    }
    .big {
      font-weight: 600;
      font-size: 17px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .big app-ed ::ng-deep input {
      font-size: 15px;
      width: 4.5em;
    }
    .weather {
      margin-left: auto;
    }
    .wx {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 14px;
      align-items: baseline;
      font-size: 13px;
    }
    .muted {
      color: #6c757d;
    }
    .alert-wind,
    .alert-rain {
      color: #b02a37;
      font-weight: 600;
    }
    @media (max-width: 700px) {
      .weather {
        margin-left: 0;
      }
    }
  `,
})
export class GameBar {
  protected readonly store = inject(ShowdownStore);

  /** Betting convention for the home side: negative when the home team is favored. */
  protected readonly homeLine = computed(() => {
    const s = this.store.gameInputs()?.spread ?? 0;
    return s === 0 ? 0 : -s;
  });
}
