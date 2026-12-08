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
