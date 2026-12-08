"""Export nflverse data for the Showdown projection app.

Pulls season data with nflreadpy and writes small, app-ready CSVs to
data/nflverse/<season>/ which the Node server reads at runtime.

Averages cover each team's most recent games of the season only (--games, default 4);
points allowed by position cover the last weeks of the season (--defense-weeks, default 4);
player_weekly.csv keeps every week of the season.

Usage:
    pipeline/.venv/bin/python pipeline/export_nflverse.py --season 2026
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import nflreadpy as nfl
import polars as pl

RZ_YARDLINE = 20


def dk_offense_points() -> pl.Expr:
    """DraftKings classic/showdown offensive scoring (QB/RB/WR/TE)."""
    c = lambda name: pl.col(name).fill_null(0)  # noqa: E731
    return (
        c("passing_yards") * 0.04
        + c("passing_tds") * 4
        - c("passing_interceptions")
        + pl.when(c("passing_yards") >= 300).then(3).otherwise(0)
        + c("rushing_yards") * 0.1
        + c("rushing_tds") * 6
        + pl.when(c("rushing_yards") >= 100).then(3).otherwise(0)
        + c("receptions")
        + c("receiving_yards") * 0.1
        + c("receiving_tds") * 6
        + pl.when(c("receiving_yards") >= 100).then(3).otherwise(0)
        + (c("passing_2pt_conversions") + c("rushing_2pt_conversions") + c("receiving_2pt_conversions")) * 2
        + c("special_teams_tds") * 6
        + c("fumble_recovery_tds") * 6
        - c("fumbles_lost_total")
    )


def dk_kicker_points() -> pl.Expr:
    c = lambda name: pl.col(name).fill_null(0)  # noqa: E731
    return (
        (c("fg_made_0_19") + c("fg_made_20_29") + c("fg_made_30_39")) * 3
        + c("fg_made_40_49") * 4
        + (c("fg_made_50_59") + c("fg_made_60_")) * 5
        + c("pat_made")
    )


def dk_points_allowed(pa: pl.Expr) -> pl.Expr:
    return (
        pl.when(pa == 0).then(10)
        .when(pa <= 6).then(7)
        .when(pa <= 13).then(4)
        .when(pa <= 20).then(1)
        .when(pa <= 27).then(0)
        .when(pa <= 34).then(-1)
        .otherwise(-4)
    )


def safe_div(num: pl.Expr, den: pl.Expr) -> pl.Expr:
    return pl.when(den > 0).then(num / den).otherwise(None)


def build(season: int, out_dir: Path, games: int = 4, defense_weeks: int = 4) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)

    print("loading schedules…")
    sched = nfl.load_schedules(season)
    print("loading player stats…")
    ps = nfl.load_player_stats(season).filter(pl.col("season_type") == "REG")
    print("loading team stats…")
    ts = nfl.load_team_stats(season).filter(pl.col("season_type") == "REG")
    print("loading snap counts…")
    snaps = nfl.load_snap_counts(season).filter(pl.col("game_type") == "REG")
    print("loading play-by-play…")
    pbp = nfl.load_pbp(season).filter(pl.col("season_type") == "REG")
    print("loading PFR defense…")
    adv_def = nfl.load_pfr_advstats(season, stat_type="def", summary_level="week").filter(
        pl.col("game_type") == "REG"
    )
    print("loading injuries…")
    injuries = nfl.load_injuries(season)
    print("loading players…")
    players = nfl.load_players().select("gsis_id", "pfr_id")

    through_week = int(ps["week"].max()) if ps.height else 0

    # Each team's most recent `games` games this season: the window every average below is taken over.
    recent = (
        ts.select("game_id", "team", "week")
        .with_columns(pl.col("week").rank("dense", descending=True).over("team").alias("_n"))
        .filter(pl.col("_n") <= games)
        .select("game_id", "team")
    )

    # ---- schedules -------------------------------------------------------
    sched_out = sched.filter(pl.col("game_type") == "REG").select(
        "game_id", "season", "week", "gameday", "weekday", "gametime",
        "away_team", "home_team", "away_score", "home_score",
        "spread_line", "total_line", "away_moneyline", "home_moneyline",
        "roof", "surface", "stadium_id", "stadium", "temp", "wind",
    )
    sched_out.write_csv(out_dir / "schedules.csv")

    # Points scored / allowed per team-game, from final scores.
    finished = sched_out.filter(pl.col("home_score").is_not_null())
    team_scores = pl.concat([
        finished.select(
            "game_id", "week", pl.col("home_team").alias("team"), pl.col("away_team").alias("opponent"),
            pl.col("home_score").alias("points_for"), pl.col("away_score").alias("points_against"),
        ),
        finished.select(
            "game_id", "week", pl.col("away_team").alias("team"), pl.col("home_team").alias("opponent"),
            pl.col("away_score").alias("points_for"), pl.col("home_score").alias("points_against"),
        ),
    ])

    # ---- red-zone usage from play-by-play --------------------------------
    plays = pbp.filter(pl.col("play_type").is_in(["pass", "run"]) & (pl.col("two_point_attempt") != 1))
    rz = plays.filter(pl.col("yardline_100") <= RZ_YARDLINE)
    rz_tgt = (
        rz.filter((pl.col("pass_attempt") == 1) & (pl.col("sack") != 1) & pl.col("receiver_player_id").is_not_null())
        .group_by("game_id", pl.col("receiver_player_id").alias("player_id"))
        .agg(pl.len().alias("rz_targets"))
    )
    rz_car = (
        rz.filter((pl.col("rush_attempt") == 1) & pl.col("rusher_player_id").is_not_null())
        .group_by("game_id", pl.col("rusher_player_id").alias("player_id"))
        .agg(pl.len().alias("rz_carries"))
    )
    team_rz = rz.group_by("game_id", pl.col("posteam").alias("team")).agg(
        ((pl.col("pass_attempt") == 1) & (pl.col("sack") != 1) & pl.col("receiver_player_id").is_not_null())
        .sum().alias("team_rz_targets"),
        ((pl.col("rush_attempt") == 1) & pl.col("rusher_player_id").is_not_null()).sum().alias("team_rz_carries"),
    )

    # ---- time of possession per team-game (sum of drive TOP) ------------
    top = (
        pbp.filter(pl.col("posteam").is_not_null() & pl.col("drive_time_of_possession").is_not_null())
        .select("game_id", pl.col("posteam").alias("team"), "fixed_drive", "drive_time_of_possession")
        .unique(subset=["game_id", "team", "fixed_drive"])
        .with_columns(
            pl.col("drive_time_of_possession").str.split(":").alias("_mmss")
        )
        .with_columns(
            (pl.col("_mmss").list.get(0).cast(pl.Int32) * 60 + pl.col("_mmss").list.get(1).cast(pl.Int32)).alias("top_sec")
        )
        .group_by("game_id", "team")
        .agg(pl.col("top_sec").sum())
    )

    # ---- team offense per game -------------------------------------------
    team_games = ts.select(
        "game_id", "week", "team", "opponent_team",
        pl.col("attempts").alias("team_attempts"),
        pl.col("targets").alias("team_targets"),
        pl.col("carries").alias("team_carries"),
        pl.col("passing_tds").alias("team_pass_tds"),
        pl.col("rushing_tds").alias("team_rush_tds"),
        pl.col("passing_interceptions").alias("team_ints"),
        pl.col("sacks_suffered").alias("team_sacks"),
    ).join(team_rz, on=["game_id", "team"], how="left").join(
        team_scores.select("game_id", "team", "points_for", "points_against"), on=["game_id", "team"], how="left"
    ).join(top, on=["game_id", "team"], how="left")

    # ---- player weekly ---------------------------------------------------
    snaps_ids = snaps.join(players, left_on="pfr_player_id", right_on="pfr_id", how="left").select(
        "game_id", pl.col("gsis_id").alias("player_id"), "offense_snaps", "offense_pct",
        pl.col("player").alias("snap_name"), pl.col("position").alias("snap_pos"), pl.col("team").alias("snap_team"),
    ).filter(pl.col("offense_snaps") > 0)

    offense_pos = ["QB", "RB", "FB", "WR", "TE", "K"]
    pw_all = (
        ps.filter(pl.col("position").is_in(offense_pos))
        .with_columns(
            pl.when(pl.col("position") == "K").then(dk_kicker_points()).otherwise(dk_offense_points()).alias("dk_points")
        )
        .select(
            "player_id", pl.col("player_display_name").alias("name"), "position", "team", "week", "game_id",
            pl.col("opponent_team").alias("opponent"),
            "attempts", "completions", "passing_yards", "passing_tds", "passing_interceptions",
            "carries", "rushing_yards", "rushing_tds",
            "targets", "receptions", "receiving_yards", "receiving_tds", "receiving_air_yards",
            "fumbles_lost_total", "fg_made", "fg_att", "pat_made", "dk_points",
        )
        # Players who logged snaps but no stats still count as a game played.
        .join(snaps_ids, on=["game_id", "player_id"], how="full", coalesce=True)
        .with_columns(
            pl.col("name").fill_null(pl.col("snap_name")),
            pl.col("position").fill_null(pl.col("snap_pos")),
            pl.col("team").fill_null(pl.col("snap_team")),
        )
        .filter(pl.col("position").is_in(offense_pos) & pl.col("player_id").is_not_null())
        .drop("snap_name", "snap_pos", "snap_team", "week", "opponent")
        .join(team_games.select("game_id", "team", "week", pl.col("opponent_team").alias("opponent")),
              on=["game_id", "team"], how="left")
        .join(rz_tgt, on=["game_id", "player_id"], how="left")
        .join(rz_car, on=["game_id", "player_id"], how="left")
        .with_columns(
            pl.col(c).fill_null(0)
            for c in [
                "attempts", "completions", "passing_yards", "passing_tds", "passing_interceptions",
                "carries", "rushing_yards", "rushing_tds", "targets", "receptions", "receiving_yards",
                "receiving_tds", "receiving_air_yards", "fumbles_lost_total", "fg_made", "fg_att", "pat_made", "dk_points",
                "offense_snaps", "rz_targets", "rz_carries",
            ]
        )
        .with_columns((pl.col("offense_pct").fill_null(0) * 100).round(1).alias("snap_pct"))
        .drop("offense_pct")
        .with_columns(pl.col("dk_points").round(2))
        .sort("team", "week", "dk_points", descending=[False, False, True])
    )
    pw = pw_all.join(recent, on=["game_id", "team"], how="semi")

    # ---- DST weekly ------------------------------------------------------
    c = lambda name: pl.col(name).fill_null(0)  # noqa: E731
    dst_all = (
        ts.join(team_scores.select("game_id", "team", "points_against"), on=["game_id", "team"], how="left")
        .with_columns(
            (
                c("def_sacks")
                + c("def_interceptions") * 2
                + c("fumble_recovery_opp") * 2
                + c("def_tds") * 6
                + c("special_teams_tds") * 6
                + c("def_safeties") * 2
                + (c("def_fg_blocks") + c("def_punt_blocks") + c("def_pat_blocks")) * 2
                + dk_points_allowed(c("points_against"))
            ).alias("dk_points")
        )
        .select(
            (pl.col("team") + "_DST").alias("player_id"),
            (pl.col("team") + " DST").alias("name"),
            pl.lit("DST").alias("position"),
            "team", "game_id", "week", pl.col("opponent_team").alias("opponent"),
            pl.col("dk_points").round(2),
        )
    )
    dst = dst_all.join(recent, on=["game_id", "team"], how="semi")
    # Weekly scores cover the full season (Top Scorers); averages below use the recent-games window.
    player_weekly = pl.concat([pw_all, dst_all], how="diagonal_relaxed")
    player_weekly.write_csv(out_dir / "player_weekly.csv")

    # ---- player season (inputs over the recent-games window) ---------------
    pw_team = pw.join(
        team_games.select("game_id", "team", "team_targets", "team_carries", "team_rz_targets", "team_rz_carries"),
        on=["game_id", "team"], how="left",
    )
    latest_team = pw_all.sort("week").group_by("player_id").agg(pl.col("team").last().alias("current_team"))
    # Touch cap: the most touches in any game this season (not just the window).
    max_touches = pw_all.group_by("player_id").agg(
        (pl.col("carries") + pl.col("receptions")).max().alias("max_touches")
    )
    # League efficiency by position over the same window, the fallback for players with a small sample.
    position_efficiency = {}
    for r in (
        pw.filter(pl.col("position").is_in(["QB", "RB", "WR", "TE"]))
        .group_by("position")
        .agg(
            pl.col("targets").sum(), pl.col("receptions").sum(), pl.col("receiving_yards").sum(),
            pl.col("carries").sum(), pl.col("rushing_yards").sum(),
        )
        .iter_rows(named=True)
    ):
        eff = {}
        if r["targets"]:
            eff["catch_rate"] = round(100 * r["receptions"] / r["targets"], 2)
        if r["receptions"]:
            eff["ypc"] = round(r["receiving_yards"] / r["receptions"], 2)
        if r["carries"]:
            eff["ypr"] = round(r["rushing_yards"] / r["carries"], 2)
        position_efficiency[r["position"]] = eff
    player_season = (
        pw_team.group_by("player_id")
        .agg(
            pl.col("name").last(), pl.col("position").last(),
            pl.len().alias("games"),
            pl.col("snap_pct").mean().round(1).alias("snap_pct"),
            *[pl.col(x).sum() for x in [
                "targets", "carries", "receptions", "receiving_yards", "rushing_yards", "receiving_tds",
                "rushing_tds", "receiving_air_yards", "attempts", "completions", "passing_yards", "passing_tds",
                "passing_interceptions", "rz_targets", "rz_carries", "team_targets", "team_carries",
                "team_rz_targets", "team_rz_carries",
            ]],
            pl.col("dk_points").mean().round(2).alias("dk_avg"),
            pl.col("dk_points").std().round(2).alias("dk_sd"),
        )
        .with_columns(
            (safe_div(pl.col("targets"), pl.col("team_targets")) * 100).round(1).alias("tgt_share"),
            (safe_div(pl.col("carries"), pl.col("team_carries")) * 100).round(1).alias("car_share"),
            (safe_div(pl.col("rz_targets"), pl.col("team_rz_targets")) * 100).round(1).alias("rz_tgt_share"),
            (safe_div(pl.col("rz_carries"), pl.col("team_rz_carries")) * 100).round(1).alias("rz_car_share"),
            (safe_div(pl.col("receptions"), pl.col("targets")) * 100).round(1).alias("catch_rate"),
            safe_div(pl.col("receiving_yards"), pl.col("receptions")).round(2).alias("yds_per_catch"),
            safe_div(pl.col("rushing_yards"), pl.col("carries")).round(2).alias("yds_per_rush"),
            (pl.col("rz_targets") / pl.col("games")).round(2).alias("rz_targets_pg"),
            safe_div(pl.col("receiving_air_yards"), pl.col("targets")).round(1).alias("adot"),
        )
        .join(latest_team, on="player_id", how="left")
        .join(max_touches, on="player_id", how="left")
        .drop("team_targets", "team_carries", "team_rz_targets", "team_rz_carries")
    )
    dst_season = dst.group_by("player_id").agg(
        pl.col("name").last(), pl.col("position").last(), pl.col("team").last().alias("current_team"),
        pl.len().alias("games"),
        pl.col("dk_points").mean().round(2).alias("dk_avg"),
        pl.col("dk_points").std().round(2).alias("dk_sd"),
    )
    pl.concat([player_season, dst_season], how="diagonal_relaxed").sort("current_team", "dk_avg", descending=[False, True]).write_csv(
        out_dir / "player_season.csv"
    )

    # ---- team season -----------------------------------------------------
    team_season = (
        team_games.join(recent, on=["game_id", "team"], how="semi")
        .group_by("team")
        .agg(
            pl.len().alias("games"),
            *[pl.col(x).sum() for x in [
                "team_attempts", "team_carries", "team_pass_tds", "team_rush_tds", "team_ints", "team_sacks",
                "points_for", "points_against", "top_sec",
            ]],
        )
        .with_columns(
            (pl.col("team_attempts") + pl.col("team_sacks") + pl.col("team_carries")).alias("_plays"),
            (pl.col("team_attempts") + pl.col("team_sacks")).alias("_dropbacks"),
        )
        .with_columns(
            (pl.col("_plays") / pl.col("games")).round(1).alias("plays_pg"),
            (pl.col("_dropbacks") / pl.col("_plays") * 100).round(1).alias("pass_pct"),
            (pl.col("top_sec") / pl.col("games") / 60).round(2).alias("top_min_pg"),
            (pl.col("top_sec") / pl.col("_plays")).round(2).alias("sec_per_play"),
            safe_div(pl.col("team_sacks"), pl.col("_dropbacks")).round(4).alias("sack_rate"),
            (pl.col("points_for") / pl.col("games")).round(1).alias("points_pg"),
            (pl.col("points_against") / pl.col("games")).round(1).alias("points_allowed_pg"),
            safe_div(pl.col("team_pass_tds") + pl.col("team_rush_tds"), pl.col("points_for")).round(4).alias("tds_per_point"),
            safe_div(pl.col("team_pass_tds"), pl.col("team_pass_tds") + pl.col("team_rush_tds")).round(3).alias("pass_td_share"),
            safe_div(pl.col("team_pass_tds"), pl.col("team_attempts")).round(4).alias("pass_td_rate"),
            safe_div(pl.col("team_ints"), pl.col("team_attempts")).round(4).alias("int_rate"),
        )
        .sort("team")
    )
    league = team_season.select(
        ((pl.col("team_pass_tds").sum() + pl.col("team_rush_tds").sum()) / pl.col("points_for").sum()).alias("tds_per_point"),
        (pl.col("team_pass_tds").sum() / (pl.col("team_pass_tds").sum() + pl.col("team_rush_tds").sum())).alias("pass_td_share"),
        (pl.col("team_pass_tds").sum() / pl.col("team_attempts").sum()).alias("pass_td_rate"),
        (pl.col("team_ints").sum() / pl.col("team_attempts").sum()).alias("int_rate"),
        (pl.col("points_for").sum() / pl.col("games").sum()).alias("points_pg"),
        (pl.col("team_sacks").sum() / pl.col("_dropbacks").sum()).alias("sack_rate"),
        (pl.col("top_sec").sum() / pl.col("_plays").sum()).alias("sec_per_play"),
    ).row(0, named=True)
    team_season.drop("_plays", "_dropbacks").write_csv(out_dir / "team_season.csv")

    # ---- pass-rush pressure (PFR charting) ---------------------------------
    # Per game: pressures by the defense, over the dropbacks of the offense it faced.
    pressure_games = adv_def.group_by("game_id", "team").agg(pl.col("def_pressures").sum().alias("pressures")).join(
        pbp.filter(pl.col("qb_dropback") == 1)
        .group_by("game_id", pl.col("defteam").alias("team"), pl.col("posteam").alias("offense"))
        .agg(pl.len().alias("dropbacks")),
        on=["game_id", "team"],
    )
    rate = (pl.col("pressures").sum() / pl.col("dropbacks").sum() * 100).round(1)
    def_pressure = (
        pressure_games.join(recent, on=["game_id", "team"], how="semi")
        .group_by("team")
        .agg(rate.alias("pressure_rate"))
    )
    ol_pressure = (
        pressure_games.join(recent, left_on=["game_id", "offense"], right_on=["game_id", "team"], how="semi")
        .group_by(pl.col("offense").alias("team"))
        .agg(rate.alias("pressure_allowed"))
    )
    # Sacks by the defense per game, over its own recent-games window.
    def_sacks = (
        ts.join(recent, on=["game_id", "team"], how="semi")
        .group_by("team")
        .agg(pl.col("def_sacks").fill_null(0).mean().round(1).alias("sacks_pg"))
    )

    # ---- team defense: DraftKings points allowed by position ---------------
    dvp_pos = ["QB", "RB", "WR", "TE", "K"]
    allowed = [f"{p.lower()}_allowed" for p in dvp_pos] + ["total_allowed"]
    # The last `defense_weeks` calendar weeks, so a bye shortens a team's window instead of reaching back.
    # The latest week with at least half the league in it: a lone Thursday game doesn't start a new week.
    defense_through = ts.group_by("week").len().filter(pl.col("len") >= 16)["week"].max() or through_week
    defense_from = max(defense_through - defense_weeks + 1, 1)
    defense = (
        pw_all.with_columns(pl.col("position").replace("FB", "RB"))
        .filter(pl.col("position").is_in(dvp_pos))
        .filter(pl.col("week").is_between(defense_from, defense_through))
        .group_by(pl.col("opponent").alias("team"), "game_id")
        .agg(
            *[pl.col("dk_points").filter(pl.col("position") == p).sum().alias(f"{p.lower()}_allowed") for p in dvp_pos],
            pl.col("dk_points").sum().alias("total_allowed"),
        )
        .group_by("team")
        .agg(pl.len().alias("games"), *[pl.col(x).mean().round(1) for x in allowed])
        # Ranks among the league: 1 = toughest defense (fewest points allowed).
        .with_columns(pl.col(x).rank("min").cast(pl.Int32).alias(x.replace("_allowed", "_rank")) for x in allowed)
        .join(def_pressure, on="team", how="left")
        .join(ol_pressure, on="team", how="left")
        .join(def_sacks, on="team", how="left")
        # Pressure ranks: 1 = most pressure generated by the defense, 1 = least allowed by the offensive line.
        # Sack rank: 1 = most sacks.
        .with_columns(
            pl.col("sacks_pg").rank("min", descending=True).cast(pl.Int32).alias("sacks_rank"),
            pl.col("pressure_rate").rank("min", descending=True).cast(pl.Int32).alias("pressure_rate_rank"),
            pl.col("pressure_allowed").rank("min").cast(pl.Int32).alias("pressure_allowed_rank"),
        )
        .sort("team")
    )
    defense.write_csv(out_dir / "team_defense.csv")

    # ---- injuries (latest report) ----------------------------------------
    reg_inj = injuries.filter(pl.col("game_type") == "REG")
    latest_inj_week = int(reg_inj["week"].max()) if reg_inj.height else 0
    reg_inj.filter(pl.col("week") == latest_inj_week).select(
        "week", "team", pl.col("gsis_id").alias("player_id"), pl.col("full_name").alias("name"), "position",
        "report_status", "report_primary_injury", "practice_status",
    ).write_csv(out_dir / "injuries.csv")

    manifest = {
        "season": season,
        "through_week": through_week,
        "window_games": games,
        "defense_from_week": defense_from,
        "defense_through_week": defense_through,
        "injury_week": latest_inj_week,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "league": {
            **{k: round(v, 4) for k, v in league.items()},
            "efficiency": position_efficiency,
        },
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(f"wrote {out_dir} (through week {through_week}, last {games} games per team)")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--season", type=int, required=True)
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parent.parent / "data" / "nflverse")
    parser.add_argument("--games", type=int, default=4, help="each team's most recent N games to average over")
    parser.add_argument("--defense-weeks", type=int, default=4, help="last N weeks of points allowed by position")
    args = parser.parse_args()
    build(args.season, args.out / str(args.season), args.games, args.defense_weeks)


if __name__ == "__main__":
    main()
