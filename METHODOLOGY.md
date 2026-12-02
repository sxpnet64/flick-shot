# Methodology — Flick Shot

## The problem (Category 3, Event Mini Game)

A Cloud9 booth at a live event needs a game that:

1. Anyone can understand in seconds, with no tutorial.
2. Finishes fast, so the queue keeps moving.
3. Resets cleanly between players, with no staff intervention.
4. Keeps working all day in a noisy hall, even if the venue Wi-Fi drops.
5. Gives fans a reason to compete and come back for one more round.

## The solution

**Flick Shot** is a 60-second aim trainer: targets pop up at random positions,
the player clicks them to score. One mouse button is the whole control scheme,
which the rules name as the ideal booth interaction.

### Why an aim trainer

The Category 3 brief explicitly names aim trainers and flick-shot tests as
examples of a skill that is genuinely useful to competitive players. Reaction
time and flick accuracy are measurable, trainable skills, and a 60-second test
gives a player a number they can immediately compare with their friends. That
comparison is what turns a one-off demo into a queue.

### Design decisions

| Decision | Reasoning |
| --- | --- |
| 60-second rounds | Under the 3-minute limit, short enough for a queue, long enough to feel like a real test. |
| Targets shrink and speed up in stages (80 px → 52 px, 800 ms → 500 ms) | A flat difficulty curve is either boring or brutal. The opening 15 seconds stay fixed, then the curve tightens in stages; the floors (52 px, 500 ms) keep the end competitive without turning cruel. |
| Smaller targets score more | Rewards precision, not just speed; mirrors how aim trainers weight hard shots. |
| Golden target every 8 seconds (flat 250 points, no combo multiplier) | A timed bonus target: bigger, gone in 700 ms, worth a flat 250 points. It breaks the "everything just gets smaller" pattern and gives every round a moment worth chasing. |
| Combo multiplier up to x2.5 at 10 hits, broken by a miss | Creates risk/reward tension and a reason to stay accurate under pressure. The cap is reachable in a normal round, so the reward is felt, not theoretical. |
| Miss costs 25 points | Random clicking must not beat careful aiming. |
| Results show score, hit rate, average reaction time, best combo, and the gap to your personal best | The score is the headline; reaction time is the skill the game trains, so it is shown, not hidden. "N points short of your best" is the reason to play one more round. |
| Local leaderboard (top 10, `localStorage`) | The brief calls offline local storage a major plus. No server, no account, no network dependency. |
| `?board=1` big-screen mode | The brief asks for a live top-10 board on a second monitor. It refreshes every 5 seconds and on every save. |
| 60-second idle auto-reset on the start screen, 12-second auto-return on the results screen, 8-second abandon mid-round | A booth station must recover by itself. The results screen counts down visibly so the next player knows when the station is theirs; a walk-away mid-round frees the station instead of burning the full minute. |
| Pure HTML + CSS + vanilla JS, zero external assets | Nothing to download, nothing to break. The game runs from a file, from GitHub Pages, or with the network unplugged. |
| WebAudio synthesized sounds | Sound effects with no copyrighted audio and no audio files to ship. |

### What was deliberately left out

- **No accounts, no online leaderboard.** A booth game must work when the
  Wi-Fi does not. Online sync would add a failure mode and a privacy burden
  for no benefit at a live event.
- **No Riot or Cloud9 official artwork.** All visuals are original shapes
  drawn in CSS/SVG. The Cloud9 blue/white palette is a style nod, not a copy
  of any official logo.
- **No tutorial.** If a game needs instructions at a booth, it is the wrong
  game. One sentence on the start screen is the whole explanation.

### Testing

- Full loop verified end to end: start → countdown → play → results →
  play again, and start → results → back to start.
- Leaderboard verified: qualifying scores save with a name, the top 10
  persists across reloads, and the `?board=1` display updates live.
- Offline verified: with the network disconnected, the game and the
  leaderboard both work (no external requests are made at all).
- Idle reset verified: 60 seconds without input on the start screen
  returns the game to the start screen; the results screen returns after
  12 seconds with a visible countdown; a round with no click for 8 seconds
  is abandoned with nothing saved.
- Golden target verified: one appears about every 8 seconds, is bigger than
  the current target size, vanishes after 700 ms, and pays a flat 250 points.
- Responsive: playable on desktop and on a 390 px wide phone layout.
- One CSS fix found during video recording ([hidden] override on the
  countdown and name form), fixed by hand — see `README.md`.

## Tools

Built without JetBrains tools, then checked in **WebStorm** (one inspection
fix) with comments added by **Junie**; JetBrains AI (Air) was not used.
One further one-line CSS fix ([hidden] override on the countdown and name
form) was found by hand while recording the demo video on 2026-12-02.
See `AI_SHOWCASE.md` for the honest account.
