import { DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';

import type { Weather } from '../api/api.models';

import { ShowdownStore } from './showdown.store';
import { WeatherIcon, type WeatherIconKind } from './weather-icon';

@Component({
  selector: 'app-game-bar',
  imports: [DecimalPipe, WeatherIcon],
  template: `
    @if (store.bundle(); as b) {
      <div class="bar">
        <div>
          <span class="lbl">Total</span>
          <div class="big">{{ b.game.total ?? '—' }}</div>
        </div>
        <div>
          <span class="lbl">Spread</span>
          <div class="big">
            @if (b.game.spread === null) {
              —
            } @else {
              {{ b.game.home }} {{ homeLine() }}
            }
          </div>
        </div>
        @if (store.implied(); as i) {
          <div>
            <span class="lbl">{{ b.game.away }} implied</span>
            <div class="big">{{ i.away | number: '1.1-1' }}</div>
          </div>
          <div>
            <span class="lbl">{{ b.game.home }} implied</span>
            <div class="big">{{ i.home | number: '1.1-1' }}</div>
          </div>
        }
        @if (b.weather; as w) {
          <div class="wx-card wx-{{ wx().theme }}">
            <app-weather-icon class="wx-icon" [kind]="wx().icon" [size]="52" [label]="wx().label" />
            <div class="wx-body">
              <span class="lbl wx-where">Weather · {{ w.location }}</span>
              <div class="wx-headline">
                @if (w.indoor) {
                  <span class="wx-temp">Indoor</span>
                  <span class="wx-cond">{{ w.roof === 'dome' ? 'Dome' : 'Roof ' + w.roof }}</span>
                } @else if (w.tempF !== null || w.windMph !== null) {
                  @if (w.tempF !== null) {
                    <span class="wx-temp">{{ w.tempF }}°<small>F</small></span>
                  }
                  <span class="wx-cond">{{ wx().label }}</span>
                } @else {
                  <span class="wx-cond">Forecast not available yet</span>
                }
              </div>
              @if (!w.indoor && (w.windMph !== null || w.rainChancePct !== null)) {
                <div class="wx-facts">
                  @if (w.windMph !== null) {
                    <span class="fact" [class.alert]="w.windMph >= 15" [attr.title]="w.windMph >= 15 ? 'Wind of 15 mph or more can hurt passing and kicking' : null">
                      <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                        <path d="M1 6h9a2.5 2.5 0 1 0-2.5-2.5M1 10h12a2 2 0 1 1-2 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
                      </svg>
                      {{ w.windMph }} mph {{ w.windDir ?? '' }}
                      @if (w.windGustMph && w.windGustMph > w.windMph) {
                        <span class="sub">gusts {{ w.windGustMph }}</span>
                      }
                    </span>
                  }
                  @if (w.rainChancePct !== null) {
                    <span class="fact" [class.alert]="w.rainChancePct >= 40" title="Highest chance of rain in any hour from kickoff to the end of the game">
                      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                        <path d="M8 1.5C8 1.5 3 7.2 3 10.2a5 5 0 0 0 10 0C13 7.2 8 1.5 8 1.5z" fill="currentColor" />
                      </svg>
                      {{ w.rainChancePct }}%
                      @if (w.rainInches) {
                        <span class="sub">{{ w.rainInches }} in</span>
                      }
                    </span>
                  }
                  @if (w.source === 'final') {
                    <span class="sub">Recorded at kickoff</span>
                  } @else if (w.roof === 'retractable') {
                    <span class="sub">Retractable roof</span>
                  }
                </div>
              }
            </div>
          </div>
        }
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
      align-items: center;
    }
    .big {
      font-weight: 600;
      font-size: 17px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    /* Weather card: tinted to the conditions, icon on the left. */
    .wx-card {
      --wx-bg: #f8f9fa;
      --wx-edge: #dee2e6;
      margin-left: auto;
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 8px 16px 8px 12px;
      border-radius: 12px;
      border: 1px solid var(--wx-edge);
      background: var(--wx-bg);
      min-width: 300px;
    }
    .wx-sun {
      --wx-bg: linear-gradient(135deg, #fff8e1 0%, #ffe9b0 100%);
      --wx-edge: #f6d77a;
    }
    .wx-night {
      --wx-bg: linear-gradient(135deg, #eef0fb 0%, #d9def5 100%);
      --wx-edge: #bcc4ea;
    }
    .wx-cloud {
      --wx-bg: linear-gradient(135deg, #f5f7fa 0%, #e3e8ef 100%);
      --wx-edge: #cfd6e0;
    }
    .wx-rain {
      --wx-bg: linear-gradient(135deg, #eaf2ff 0%, #cfe1ff 100%);
      --wx-edge: #a9c8fb;
    }
    .wx-snow {
      --wx-bg: linear-gradient(135deg, #f4f9ff 0%, #e0eefc 100%);
      --wx-edge: #bcd7f5;
    }
    .wx-storm {
      --wx-bg: linear-gradient(135deg, #eeebf6 0%, #d6d0e8 100%);
      --wx-edge: #b8aed6;
    }
    .wx-indoor {
      --wx-bg: linear-gradient(135deg, #f4f6f4 0%, #e4ebe5 100%);
      --wx-edge: #c9d6cb;
    }
    .wx-body {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .wx-where {
      color: #495057;
    }
    .wx-headline {
      display: flex;
      align-items: baseline;
      gap: 8px;
    }
    .wx-temp {
      font-size: 24px;
      font-weight: 700;
      line-height: 1.1;
      font-variant-numeric: tabular-nums;
    }
    .wx-temp small {
      font-size: 13px;
      font-weight: 600;
      color: #495057;
      margin-left: 1px;
    }
    .wx-cond {
      font-size: 14px;
      font-weight: 600;
      color: #343a40;
    }
    .wx-facts {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      font-size: 12px;
    }
    .fact {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 1px 8px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.7);
      color: #343a40;
      font-weight: 600;
    }
    .fact svg {
      color: #6c757d;
    }
    .fact.alert {
      background: #fde2e4;
      color: #b02a37;
    }
    .fact.alert svg {
      color: #b02a37;
    }
    .sub {
      color: #6c757d;
      font-weight: 400;
    }
    @media (max-width: 700px) {
      .wx-card {
        margin-left: 0;
        min-width: 0;
        width: 100%;
      }
    }
  `,
})
export class GameBar {
  protected readonly store = inject(ShowdownStore);

  /** Betting convention for the home side: negative when the home team is favored. */
  protected readonly homeLine = computed(() => {
    const s = this.store.bundle()?.game.spread;
    if (s === null || s === undefined) return '';
    return s === 0 ? 'PK' : s > 0 ? `${-s}` : `+${-s}`;
  });

  /** Icon, card tint and wording for the forecast. */
  protected readonly wx = computed(() => describeWeather(this.store.bundle()?.weather ?? null));
}

type WxTheme = 'sun' | 'night' | 'cloud' | 'rain' | 'snow' | 'storm' | 'indoor' | 'none';

function describeWeather(w: Weather | null): { icon: WeatherIconKind; theme: WxTheme; label: string } {
  if (!w) return { icon: 'thermometer', theme: 'none', label: '' };
  if (w.indoor) return { icon: 'dome', theme: 'indoor', label: 'Indoor' };
  const night = w.night;
  switch (w.condition) {
    case 'clear':
      return night
        ? { icon: 'moon', theme: 'night', label: 'Clear night' }
        : { icon: 'sun', theme: 'sun', label: 'Sunny' };
    case 'partly-cloudy':
      return night
        ? { icon: 'partly-night', theme: 'night', label: 'Partly cloudy' }
        : { icon: 'partly-day', theme: 'sun', label: 'Partly cloudy' };
    case 'cloudy':
      return { icon: 'cloudy', theme: night ? 'night' : 'cloud', label: 'Cloudy' };
    case 'fog':
      return { icon: 'fog', theme: night ? 'night' : 'cloud', label: 'Fog' };
    case 'drizzle':
      return { icon: 'drizzle', theme: 'rain', label: 'Drizzle' };
    case 'rain':
      return { icon: 'rain', theme: 'rain', label: 'Rain' };
    case 'snow':
      return { icon: 'snow', theme: 'snow', label: 'Snow' };
    case 'storm':
      return { icon: 'storm', theme: 'storm', label: 'Thunderstorms' };
    default:
      return { icon: 'thermometer', theme: 'none', label: w.source === 'final' ? 'Final' : 'Outdoor' };
  }
}
