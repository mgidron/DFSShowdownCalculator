import { Component, input } from '@angular/core';

export type WeatherIconKind =
  | 'sun'
  | 'moon'
  | 'partly-day'
  | 'partly-night'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'storm'
  | 'dome'
  | 'thermometer';

/** Cloud outline on the 64×64 grid, flat along y = 46. */
const CLOUD = 'M18 46a10 10 0 0 1 0-20a14 14 0 0 1 26-4a11 11 0 0 1 3 24z';

/** Hand-drawn weather icons, inline SVG so they need no network and take the card's size. */
@Component({
  selector: 'app-weather-icon',
  template: `
    <svg viewBox="0 0 64 64" [attr.width]="size()" [attr.height]="size()" role="img" [attr.aria-label]="label()">
      @switch (kind()) {
        @case ('sun') {
          <g stroke="#F59E0B" stroke-width="4" stroke-linecap="round">
            <line x1="32" y1="4" x2="32" y2="12" /><line x1="32" y1="52" x2="32" y2="60" />
            <line x1="4" y1="32" x2="12" y2="32" /><line x1="52" y1="32" x2="60" y2="32" />
            <line x1="12.2" y1="12.2" x2="17.9" y2="17.9" /><line x1="46.1" y1="46.1" x2="51.8" y2="51.8" />
            <line x1="12.2" y1="51.8" x2="17.9" y2="46.1" /><line x1="46.1" y1="17.9" x2="51.8" y2="12.2" />
          </g>
          <circle cx="32" cy="32" r="13" fill="#FBBF24" stroke="#F59E0B" stroke-width="2" />
        }
        @case ('moon') {
          <path d="M40 8a24 24 0 1 0 16 38A20 20 0 0 1 40 8z" fill="#FDE68A" stroke="#D97706" stroke-width="2" stroke-linejoin="round" />
          <circle cx="50" cy="14" r="2" fill="#FCD34D" /><circle cx="56" cy="26" r="1.5" fill="#FCD34D" />
        }
        @case ('partly-day') {
          <g stroke="#F59E0B" stroke-width="3" stroke-linecap="round">
            <line x1="24" y1="4" x2="24" y2="9" /><line x1="6" y1="22" x2="11" y2="22" />
            <line x1="11.3" y1="9.3" x2="14.8" y2="12.8" /><line x1="36.7" y1="9.3" x2="33.2" y2="12.8" />
            <line x1="11.3" y1="34.7" x2="14.8" y2="31.2" />
          </g>
          <circle cx="24" cy="22" r="9" fill="#FBBF24" stroke="#F59E0B" stroke-width="2" />
          <path [attr.d]="cloud" transform="translate(6 8)" fill="#F1F5F9" stroke="#94A3B8" stroke-width="2" stroke-linejoin="round" />
        }
        @case ('partly-night') {
          <path d="M26 6a14 14 0 1 0 12 22A12 12 0 0 1 26 6z" fill="#FDE68A" stroke="#D97706" stroke-width="2" stroke-linejoin="round" />
          <path [attr.d]="cloud" transform="translate(6 8)" fill="#E2E8F0" stroke="#64748B" stroke-width="2" stroke-linejoin="round" />
        }
        @case ('cloudy') {
          <path [attr.d]="cloud" transform="translate(-6 -8) scale(0.85)" fill="#CBD5E1" stroke="#64748B" stroke-width="2" stroke-linejoin="round" />
          <path [attr.d]="cloud" transform="translate(4 4)" fill="#F1F5F9" stroke="#64748B" stroke-width="2" stroke-linejoin="round" />
        }
        @case ('fog') {
          <path [attr.d]="cloud" transform="translate(0 -8)" fill="#E2E8F0" stroke="#94A3B8" stroke-width="2" stroke-linejoin="round" />
          <g stroke="#94A3B8" stroke-width="3.5" stroke-linecap="round">
            <line x1="10" y1="46" x2="44" y2="46" /><line x1="18" y1="53" x2="54" y2="53" /><line x1="12" y1="60" x2="40" y2="60" />
          </g>
        }
        @case ('drizzle') {
          <path [attr.d]="cloud" transform="translate(0 -8)" fill="#E2E8F0" stroke="#64748B" stroke-width="2" stroke-linejoin="round" />
          <g stroke="#3B82F6" stroke-width="3" stroke-linecap="round">
            <line x1="22" y1="46" x2="21" y2="49" /><line x1="34" y1="46" x2="33" y2="49" /><line x1="46" y1="46" x2="45" y2="49" />
            <line x1="28" y1="55" x2="27" y2="58" /><line x1="40" y1="55" x2="39" y2="58" />
          </g>
        }
        @case ('rain') {
          <!-- Rain falling on an umbrella. -->
          <g stroke="#60A5FA" stroke-width="3" stroke-linecap="round">
            <line x1="12" y1="4" x2="10" y2="10" /><line x1="26" y1="2" x2="24" y2="8" />
            <line x1="40" y1="2" x2="38" y2="8" /><line x1="54" y1="4" x2="52" y2="10" />
            <line x1="5" y1="18" x2="3" y2="24" /><line x1="61" y1="18" x2="59" y2="24" />
          </g>
          <path
            d="M10 38A22 22 0 0 1 54 38Q48.5 33 43 38Q37.5 33 32 38Q26.5 33 21 38Q15.5 33 10 38Z"
            fill="#2563EB" stroke="#1E40AF" stroke-width="2" stroke-linejoin="round"
          />
          <path d="M32 16Q24 24 21 38M32 16Q40 24 43 38" fill="none" stroke="#1E40AF" stroke-width="1.5" opacity="0.6" />
          <path d="M32 38V55a4 4 0 0 1-8 0" fill="none" stroke="#1E3A8A" stroke-width="3" stroke-linecap="round" />
          <line x1="32" y1="12" x2="32" y2="16" stroke="#1E3A8A" stroke-width="3" stroke-linecap="round" />
        }
        @case ('snow') {
          <path [attr.d]="cloud" transform="translate(0 -8)" fill="#F1F5F9" stroke="#64748B" stroke-width="2" stroke-linejoin="round" />
          <g stroke="#60A5FA" stroke-width="2.5" stroke-linecap="round">
            @for (f of flakes; track $index) {
              <line [attr.x1]="f[0] - 4" [attr.y1]="f[1]" [attr.x2]="f[0] + 4" [attr.y2]="f[1]" />
              <line [attr.x1]="f[0] - 2" [attr.y1]="f[1] - 3.5" [attr.x2]="f[0] + 2" [attr.y2]="f[1] + 3.5" />
              <line [attr.x1]="f[0] - 2" [attr.y1]="f[1] + 3.5" [attr.x2]="f[0] + 2" [attr.y2]="f[1] - 3.5" />
            }
          </g>
        }
        @case ('storm') {
          <path [attr.d]="cloud" transform="translate(0 -10)" fill="#94A3B8" stroke="#475569" stroke-width="2" stroke-linejoin="round" />
          <path d="M36 34L25 50H33L28 62L44 43H36L41 34Z" fill="#FACC15" stroke="#CA8A04" stroke-width="2" stroke-linejoin="round" />
          <g stroke="#60A5FA" stroke-width="3" stroke-linecap="round">
            <line x1="18" y1="42" x2="16" y2="48" /><line x1="50" y1="42" x2="48" y2="48" />
          </g>
        }
        @case ('dome') {
          <path d="M6 46A26 22 0 0 1 58 46Z" fill="#E2E8F0" stroke="#475569" stroke-width="2" stroke-linejoin="round" />
          <g fill="none" stroke="#94A3B8" stroke-width="1.5">
            <path d="M32 24V46" /><path d="M32 24Q20 30 18 46" /><path d="M32 24Q44 30 46 46" />
            <path d="M12 36H52" />
          </g>
          <rect x="4" y="46" width="56" height="8" rx="2" fill="#475569" />
          <rect x="27" y="48" width="10" height="6" fill="#16A34A" />
        }
        @default {
          <!-- Thermometer: recorded conditions or no forecast yet. -->
          <rect x="26" y="6" width="12" height="38" rx="6" fill="#F8FAFC" stroke="#64748B" stroke-width="2" />
          <circle cx="32" cy="48" r="10" fill="#EF4444" stroke="#B91C1C" stroke-width="2" />
          <rect x="29.5" y="22" width="5" height="22" rx="2.5" fill="#EF4444" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    svg {
      display: block;
      overflow: visible;
    }
  `,
})
export class WeatherIcon {
  readonly kind = input.required<WeatherIconKind>();
  readonly size = input(48);
  readonly label = input('');

  protected readonly cloud = CLOUD;
  protected readonly flakes: [number, number][] = [
    [20, 48], [34, 46], [48, 48], [27, 58], [41, 58],
  ];
}
