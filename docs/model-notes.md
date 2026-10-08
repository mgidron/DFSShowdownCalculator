# Projection model notes

Summary of the single-game method from One Week Season's course *Maximizing Profits Through Single-Game Breakdowns*. This is my own paraphrase of the method, not the article's text. The notes map each step to how this app implements it.

## The method, step by step

1. **Read the Vegas environment, but don't take it literally.** The total and spread describe the game environment (shootout or slugfest, who's favored). Books set lines to balance action, not to predict the mean, so the scoring distribution can be "barbell" shaped. Props are built off player averages and nudged by the total, so pace and volume edges aren't fully priced in.
   - *App:* total and spread are editable inputs. Implied team totals drive TD expectation.

2. **Estimate plays per team from pace and time of possession. This is the biggest edge.**
   - seconds per play = average time of possession ÷ average plays.
   - A game has 60 minutes. If both teams average more than 30 minutes of possession, minutes are "missing", so give the favorite slightly more of them (e.g. 31.5 vs 28.5). If both average under 30, there are "extra" plays.
   - expected plays = projected TOP ÷ seconds per play.
   - *App:* the pipeline exports each team's TOP per game (from play-by-play drive times), plays per game and seconds per play. The engine allocates 60 minutes by each team's TOP share, tilted toward the favorite by the spread, and divides by seconds per play. The result is the default **Plays** input, which stays editable.

3. **Distribute plays into volume.**
   - dropbacks = plays × pass %; attempts = dropbacks − sacks.
   - targets = attempts × target share; receptions = targets × catch rate; yards = receptions × yards per catch.
   - carries = run plays × carry share; rush yards = carries × yards per rush.
   - Showdown needs the backup RBs and the WR4/WR5 too, not just the starters.
   - Depth of target matters, so air yards / aDOT are shown as context.
   - **Cap RB touches** at the player's highest touch total over about the last year of games, unless the coaching staff changed. Some teams use committees no matter the game script.
   - *App:* this is exactly the Google Sheet chain (the sheet linked in the course is "Xandamere's Market Share Calculator"). The pipeline exports `max_touches` as the most touches in any game this season (the app uses no last-season data), and the UI flags any RB whose projected touches exceed it. Shares, pace and efficiency cover each team's last 4 games (`--games`); catch rate, yards per catch and yards per rush are blended with the position average by sample size.

4. **Adjust for game flow by modelling several scenarios.** This is the subjective part. Build a baseline, then alternatives such as "favorite blows them out" (favorite runs more, underdog passes more) or "underdog keeps it close" (underdog RB gets more work). Compare who benefits in each.
   - *App:* **scenario tabs** per game (Baseline, Close game, Favorite blowout, Underdog upset). Each tab is its own set of overrides on top of the recent-games defaults. Presets shift pass % and plays; everything else is edited by hand.

5. **Treat the defensive matchup as context, not a formula input.** Defensive efficiency vs. pass and run, line matchups (pressure and sacks hurt perimeter WRs and help short-area TE/RB/slot targets), and WR vs. CB matchups. The author doesn't build these into the sheet; they're used to break ties.
   - *App:* the DraftKings Points Allowed table: DK points each defense has allowed per game to QB, RB, WR, TE and K over its last 4 games, with league ranks (1 = toughest), plus the defense's pressure rate and the pressure rate allowed by the offensive line it faces. Nothing in it changes the projection automatically.

6. **Touchdowns are noisy, so use red zone usage.** Some players (often TEs) get a larger share in the red zone than their overall share; others get less.
   - *App:* team TDs come from the implied total. Passing TDs are a 50/50 blend of that Vegas number and pass attempts × the QB's **TD%** (passing TDs ÷ attempts over the recent games, shrunk toward the league rate; the team's rate if the QB has thrown too little). TD% is an editable team input, so passing TDs follow the QB and the game script. Receiver TDs are allocated by a blend of RZ target share and overall target share, rushing TDs by RZ carry share. The table highlights players whose RZ share differs sharply from their overall share.

7. **Think about correlation.** A QB plus his receivers rise together. In a shootout both sides go big, so "bring-back" exposure matters. Narrow target trees concentrate upside.
   - *App:* the stacks panel shows each week's top scorers across both rosters. Scenario comparison shows who benefits together.

8. **Form your own view before looking at lines, and use bankroll discipline.** This is process advice with no model input.

## Data sources the course lists, and where the app gets them

| Course source | App source (nflverse via nflreadpy) |
|---|---|
| Time of possession (TeamRankings) | play-by-play drive time of possession, summed per team-game |
| Plays per game, pass play % (TeamRankings) | team stats (attempts + sacks + carries) |
| Market share and catch % (lineups.com) | player stats targets/carries ÷ team totals, receptions ÷ targets |
| Air yards (Next Gen Stats) | player stats `receiving_air_yards` → aDOT |
| Defensive DVOA (Football Outsiders) | proprietary, so replaced with DraftKings points allowed by position, from player stats |
| OL / DL (Football Outsiders) | pressure rate generated by the defense and allowed by the offensive line (PFR charting ÷ dropbacks) |
| Opponent rush attempts per game (TeamRankings) | team stats, opponent carries |
| QB TD% (PFR) | team stats and player stats, passing TDs ÷ attempts |
| Red zone usage (PFR) | play-by-play, `yardline_100 <= 20` |
