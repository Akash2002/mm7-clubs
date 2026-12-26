# MM7 Games stats site — design

Written 9 Dec 2026, before the build. The three concepts (A club sheet, B matchday, C squad matrix) become the three pages of one site.

## Principles carried over from Football Elite

- Neutral near-black ground, hairline rules, panels flush on a ruled grid. No shadows, no floating cards.
- Text in tiers: dim labels, one bright value per row. Numbers in Martian Mono, everything else in Archivo.
- Orange is chrome only (selected tab, selected segment, selected row). Green and red carry meaning only: results, ratings, "more is better / more is worse".
- A figure appears once. Season totals come from EA; match-derived stats come from saved matches; the two never restate each other.
- No invented metrics. Every stat is either an EA field or a community-decoded event count; partly-decoded ones are marked with a small "~".
- Every control is a real link or button and has a key.

## Pages

### 1 · Overview (the club)

1. Masthead: crest, name, division, skill rating, best finish, and the form strip (up to the last 10 results, each opens its match).
2. Row of four blocks: Season (EA totals) · Attack · Defense · Passing. The last three are mirrored "MM7 | stat | opponents", per game, leader in green.
3. Row of four blocks: Club record (all time, promotions, streaks, past seasons) · Ball won and lost (pitch in thirds) · Discipline and set pieces · Decisions and positioning.
4. Members table: EA's season totals for all 8 members, including anyone with no saved match yet. Each row opens the player.

### 2 · Players (the squad matrix)

- One column per player who appeared in the chosen range, one row per stat, about 85 rows in nine groups.
- Chips choose groups: All · Attack · Passing · Defense · Discipline · Decisions. Switch: Per game · Per 90 · Total.
- Cell colour runs across the squad: green deepens where more is better, red where more is worse, no colour where neither.
- Last column is the average opposing human player, as the yardstick.
- Tick two to four players to compare: the matrix narrows to them and a shape chart (six axes, scaled to the squad's best) appears above it.
- A player's name opens their page.

### 3 · Player page

- Masthead: gamertag, pro name, overall, position, height, games in range, average rating, rating dots oldest to newest.
- Stat blocks in fixed order: Season totals (EA) · Output · Shooting · Passing · Carrying · Defending · Ball won and lost (pitch) · Discipline and set pieces · Positioning · Decisions. Each row shows the value and the player's rank in the squad.
- Match log: every saved match, rows tinted green or red relative to the player's own average rating; chips swap the stat columns; a row opens that match with the player selected.

### 4 · Matches

- Left: every saved match, grouped into sessions (a gap of more than three hours starts a new session) with the session's record.
- Right, for the picked match: scoreline and scorers; four mirrored blocks (Attack · Possession · Defense · Discipline and set pieces); a team switch with a sortable player table; the picked player's full stat sheet and pitch.
- Matches decided by a team quitting are flagged.

## Controls

- Range, top bar: Last session · Last 5 · Last 10 · All saved. Applies to everything derived from matches.
- Keys: `1` `2` `3` pages, `⌘K` or `/` find a player or match, `↑` `↓` move through matches, `Esc` closes.
- Phone: blocks stack, tables scroll sideways with the first column pinned, the match list and the match open as separate screens.

## Stat catalogue

| Group | Stats |
|---|---|
| Output | Rating, goals, assists, second assists, player of the match, minutes |
| Shooting | Shots, on target, off target, each split inside and outside the box, shots saved, accuracy, conversion, first-time goals, weak-foot goals, chip goals ~, "should have shot" ~ |
| Passing | Completed, attempted, accuracy; forward, backward, sideways; short, medium, long, crosses (each with accuracy); through balls, assists from through balls, first-time, switches, flair, offside passes, bad passes ~ |
| Carrying | Dribbles, carries, players beaten, skill-move beats, fouls won |
| Defending | Tackles won, attempted, success, standing, sliding, clean, dangerous; interceptions, opponents dispossessed, aerials won in attack and defense, crosses blocked, goals conceded, clean sheets |
| Ball won and lost | Won and lost in own, middle and final third |
| Discipline and set pieces | Fouls, yellow, red, penalties conceded, free kicks given away, corners conceded, corners taken, crosses attempted ~, offsides ~ |
| Positioning | In position, out of position, and the five severity levels |
| Decisions | Best option taken, good option taken, no good option, should have passed elsewhere, chose to pass, use the ball, pick your pass |
| Goalkeeping | Saves and six save types; shown only when someone has played in goal |

## Added 9 Dec 2026, after the first release

- Player page: the squad rank ("1st of 6") became a percentile, 1 to 99 with no percent sign, against players of the same position in the community's FC 27 dataset (about 3,600 players with five or more matches, 17–19 Sep 2026). Higher is always better; stats where more is worse are flipped. `collector/reference.ts` rebuilds the table.
- Shot zones (inside and outside the box, on and off target) and pass directions (backward, sideways, forward, with success rate) are drawn on a pitch and replace their rows. EA gives no coordinates, so these are zone and direction breakdowns, not maps.

## Added 12 Dec 2026

- Overview, Members: EA's lifetime figures only, with a Per game · Total switch that divides the counts by lifetime games (314 goals in 300 games reads 1.05). No per 90: EA gives no lifetime minutes.
- Players: one wide table, a row per player and a column per stat from the saved matches in range, grouped, name pinned, scrolls sideways, colour by column, every column sorts, opponent average as the last row. Tick boxes compare two to four players.
- Refresh button in the top bar (key R): asks the relay in `supabase/functions/mm7-refresh` to start a collection, shows the run's stage as a fill inside the button, then loads the new data.
- Table headers sort with an arrow before the label; a second click flips the direction.
- An open page refetches the data every two minutes and on return to the tab, and reloads itself when a newer build is published.

## Added 23 Dec 2026

- **A sample of other clubs** replaces both the community FC 27 dataset and comparisons within our own squad (which always put one of us at each end). `collector/sample.ts` does a random walk over EA's clubs: it starts from the all-time top 100, every club we have played and clubs found by name search, then keeps picking a club at random from everything seen, takes its last league and playoff matches and adds its opponents to the pool. EA has no list of all clubs (its leaderboards stop at 100), so this is the closest thing to a random sample it allows. Our club is left out, players are keyed per club and position, and no names are kept. Output: `public/data/reference.json`, the spread (51 quantiles) and mean of every stat per position, and per club. `.github/workflows/sample.yml` rebuilds it every Monday.
- **Players** are measured against sampled players in the same positions, mixed by how often they play each one: 60% of games in midfield and 40% up front means 60% against midfielders and 40% against forwards. The percentile (1–99, flipped where more is worse) drives the number colour in Football Elite's five bands: 80+ green, 60+ light green, 40–60 none, orange, under 20 red.
- **Strengths and weaknesses**: the stats in the top or bottom 30%, at most two per group, from a list of stats that matter. A count only counts if players in those positions average at least 0.25 a game, and a success rate needs 12+ attempts. On the Players tab as one card per player above the table; on the player page as two blocks that lead with what to do ("Shoot more") and show our figure, the sample's average and our percentile.
- **The club** is measured against the sampled clubs, each over its last league and playoff matches. Counts are per player per 90 minutes of human play, so a club of four and a club of nine compare fairly. Overview now leads with Keep doing · Work on · Results, then every stat against other clubs, then the members, then the season and record.
- **Last N matches** replaces Last session · Last 5 · Last 10 · All saved: a number in the top bar, empty for every saved match. On the Players tab and player pages it is each player's own last N matches, so everyone is compared over the same number of games; on Overview it is the club's last N.
- **Members** is one table: EA's lifetime totals next to per-game figures, plus counts worked out from EA's success rates (EA's "shot success" is goals per shot, so shots ≈ goals ÷ shot success; the same for pass and tackle attempts), marked "≈".
- **Refresh** works again. It never had a relay address in the published build, so it only reloaded data that was already published. The relay now lives in its own Supabase project (`pfgthbbfbtbcmgtfctel`) and asks EA for our latest matches directly, so no GitHub token is needed; the page adds new matches at once and the regular collection run saves them. The update workflow pings the relay so the free project is not paused.
- The match page no longer colours numbers: one match against season-long averages would exaggerate.
- **Column search** above every table (Players, Members, a player's match log, a match's player table): type part of a stat's name and only matching columns stay; commas add alternatives ("goals, pass accuracy"), a group name ("passing") brings the group. In the two tables that show a short set of columns it searches every stat. Esc clears.

## Added 26 Dec 2026

- **Sessions are back.** A session is a run of the club's matches with no gap of three hours or more; a player's session is the matches they played in it. The top bar's "Last N" counts in matches or sessions, so "last 1 sessions" is the old Last session range (each player's own on the Players tab).
- **Players tab** leads with one overview card per player: rating, form, record, eight headline stats coloured against the sample, last and best session, top strengths and weaknesses. The whole card opens the player. The every-stat table stays below.
- **Player page** opens with sessions: average rating per session, the picked session (the last one at first) next to the best one and the player's usual, and a table of every past session that unfolds into its matches. The best session is the highest average rating among sessions of three or more matches. Green and red here mean clearly better or worse than the player's own usual, not the sample. Sessions always use every saved match, whatever the range.

## Data

- A collector polls EA, saves each match's raw response once (by match id), and compiles one `db.json` the site reads. Raw responses keep every field, including undecoded event codes.
- EA serves only the last 10 matches per type, so history starts on the day collecting starts (8 Dec 2026).
- Team shots, passes and tackles count human players only; the site says so where it matters.
