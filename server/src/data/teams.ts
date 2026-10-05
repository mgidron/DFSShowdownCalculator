/** DraftKings team abbreviations that differ from nflverse's. */
const DK_TO_NFLVERSE: Record<string, string> = {
  LAR: 'LA',
  JAC: 'JAX',
  WSH: 'WAS',
};

export function toNflverseTeam(abbrev: string): string {
  const upper = abbrev.trim().toUpperCase();
  return DK_TO_NFLVERSE[upper] ?? upper;
}

/** DraftKings lists defenses by nickname ("Bills"). */
export const DST_NICKNAMES: Record<string, string> = {
  cardinals: 'ARI', falcons: 'ATL', ravens: 'BAL', bills: 'BUF', panthers: 'CAR', bears: 'CHI',
  bengals: 'CIN', browns: 'CLE', cowboys: 'DAL', broncos: 'DEN', lions: 'DET', packers: 'GB',
  texans: 'HOU', colts: 'IND', jaguars: 'JAX', chiefs: 'KC', rams: 'LA', chargers: 'LAC',
  raiders: 'LV', dolphins: 'MIA', vikings: 'MIN', patriots: 'NE', saints: 'NO', giants: 'NYG',
  jets: 'NYJ', eagles: 'PHI', steelers: 'PIT', seahawks: 'SEA', '49ers': 'SF', buccaneers: 'TB',
  titans: 'TEN', commanders: 'WAS',
};

/** First names that sources spell differently ("Josh"/"Joshua"), folded to one form. */
const FIRST_NAME_ALIASES: Record<string, string> = {
  joshua: 'josh', matthew: 'matt', nicholas: 'nick', michael: 'mike', christopher: 'chris',
  william: 'will', daniel: 'dan', thomas: 'tom', benjamin: 'ben', cameron: 'cam', zachary: 'zach',
  alexander: 'alex', jonathan: 'jon', joseph: 'joe', anthony: 'tony', robert: 'rob', kenneth: 'ken',
  gabriel: 'gabe', samuel: 'sam', jeffrey: 'jeff', gregory: 'greg', hollywood: 'marquise',
};

/** Normalize a player name for matching across sources ("James Cook III" → "james cook"). */
export function normalizeName(name: string): string {
  const parts = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[.'’]/g, '')
    .replace(/-/g, ' ')
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '')
    .split(/\s+/)
    .filter(Boolean);
  if (parts[0]) parts[0] = FIRST_NAME_ALIASES[parts[0]] ?? parts[0];
  return parts.join(' ');
}
