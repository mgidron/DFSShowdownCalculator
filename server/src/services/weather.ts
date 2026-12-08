import { STADIUMS } from '../data/stadiums.js';
import type { GameSummary, Weather, WeatherCondition } from '../types.js';

const CACHE_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; weather: Weather }>();

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const toCompass = (deg: number) => COMPASS[Math.round(deg / 45) % 8] ?? null;

interface OpenMeteoHourly {
  time: string[];
  temperature_2m: (number | null)[];
  precipitation_probability: (number | null)[];
  precipitation: (number | null)[];
  wind_speed_10m: (number | null)[];
  wind_direction_10m: (number | null)[];
  wind_gusts_10m: (number | null)[];
  weather_code: (number | null)[];
  is_day: (number | null)[];
}

/**
 * Kickoff-hour forecast from Open-Meteo (free, no key). Indoor stadiums skip the call.
 * nflverse gametimes are US Eastern, so we ask Open-Meteo for Eastern-time hours.
 */
export async function getWeather(
  game: GameSummary,
  final?: { temp: number | null; wind: number | null },
): Promise<Weather | null> {
  // nflverse sometimes leaves the home team's `stadium_id` on a neutral-site game, so the stadium name wins.
  const stadium = Object.values(STADIUMS).find((x) => x.name === game.stadium) ?? STADIUMS[game.stadiumId];
  const roof = game.roof ?? stadium?.roof ?? 'outdoors';
  const location = stadium ? `${stadium.name} · ${stadium.city}` : game.stadium;
  const base: Weather = {
    indoor: roof === 'dome' || roof === 'closed',
    roof: roof === 'closed' ? 'retractable (closed)' : roof,
    location,
    time: null,
    tempF: null,
    windMph: null,
    windGustMph: null,
    windDir: null,
    rainChancePct: null,
    rainInches: null,
    condition: null,
    night: false,
    source: 'none',
  };
  if (base.indoor) return base;

  // Games already played: nflverse records the observed conditions.
  if (final && (final.temp !== null || final.wind !== null)) {
    return { ...base, tempF: final.temp, windMph: final.wind, source: 'final' };
  }
  if (!stadium) return base;

  const cached = cache.get(game.gameId);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.weather;

  const params = new URLSearchParams({
    latitude: String(stadium.lat),
    longitude: String(stadium.lon),
    hourly:
      'temperature_2m,precipitation_probability,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,is_day',
    temperature_unit: 'fahrenheit',
    wind_speed_unit: 'mph',
    precipitation_unit: 'inch',
    timezone: 'America/New_York',
    start_date: game.gameday,
    // Through the next day so a late kickoff's game window isn't cut off at midnight.
    end_date: nextDay(game.gameday),
  });
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return base; // usually: kickoff is beyond the ~16-day forecast window
    const body = (await res.json()) as { hourly?: OpenMeteoHourly };
    const hourly = body.hourly;
    if (!hourly) return base;
    const kickoffHour = `${game.gameday}T${game.gametime.slice(0, 2)}:00`;
    const i = Math.max(0, hourly.time.indexOf(kickoffHour));
    const dir = hourly.wind_direction_10m[i];
    const rain = rainOverGame(hourly, i);
    const weather: Weather = {
      ...base,
      time: hourly.time[i] ?? null,
      tempF: round(hourly.temperature_2m[i]),
      windMph: round(hourly.wind_speed_10m[i]),
      windGustMph: round(hourly.wind_gusts_10m[i]),
      windDir: dir === null || dir === undefined ? null : toCompass(dir),
      ...rain,
      condition: conditionOverGame(hourly, i, rain.rainChancePct),
      night: hourly.is_day?.[i] === 0,
      source: 'forecast',
    };
    cache.set(game.gameId, { at: Date.now(), weather });
    return weather;
  } catch {
    return base;
  }
}

const round = (v: number | null | undefined) => (v === null || v === undefined ? null : Math.round(v));

/** Hours covered by a game: kickoff hour plus the next three. */
const GAME_HOURS = 4;

/** Rain chance (worst hour) and expected total rain from kickoff to the end of the game. */
function rainOverGame(hourly: OpenMeteoHourly, kickoff: number): Pick<Weather, 'rainChancePct' | 'rainInches'> {
  const probs = hourly.precipitation_probability.slice(kickoff, kickoff + GAME_HOURS).filter((v): v is number => v !== null);
  const amounts = hourly.precipitation.slice(kickoff, kickoff + GAME_HOURS).filter((v): v is number => v !== null);
  return {
    rainChancePct: probs.length ? Math.max(...probs) : null,
    rainInches: amounts.length ? Math.round(amounts.reduce((a, b) => a + b, 0) * 100) / 100 : null,
  };
}

/** Sky conditions from least to most disruptive; a game shows the roughest one it will see. */
const SEVERITY: WeatherCondition[] = ['clear', 'partly-cloudy', 'cloudy', 'fog', 'drizzle', 'rain', 'snow', 'storm'];

/** WMO weather code (as Open-Meteo reports it) → condition. */
function toCondition(code: number): WeatherCondition | null {
  if (code <= 1) return 'clear';
  if (code === 2) return 'partly-cloudy';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return null;
}

/** Rain chance at which a game counts as rainy even when no single hour's code says rain. */
const LIKELY_RAIN_PCT = 50;

function conditionOverGame(hourly: OpenMeteoHourly, kickoff: number, rainChancePct: number | null): WeatherCondition | null {
  let worst: WeatherCondition | null = null;
  const raise = (c: WeatherCondition) => {
    if (!worst || SEVERITY.indexOf(c) > SEVERITY.indexOf(worst)) worst = c;
  };
  for (const code of (hourly.weather_code ?? []).slice(kickoff, kickoff + GAME_HOURS)) {
    const c = code === null ? null : toCondition(code);
    if (c) raise(c);
  }
  // Hourly codes give the most likely sky, so a 70% chance of rain can still read "cloudy".
  if (rainChancePct !== null && rainChancePct >= LIKELY_RAIN_PCT) raise('rain');
  return worst;
}

function nextDay(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
