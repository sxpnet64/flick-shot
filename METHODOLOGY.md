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
| Targets shrink and speed up (88 px → 44 px, 900 ms → 450 ms) | A flat difficulty curve is either boring or brutal. The curve keeps round one welcoming and round ten competitive. |
| Smaller targets score more | Rewards precision, not just speed; mirrors how aim trainers weight hard shots. |
| Combo multiplier up to x3.0, broken by a miss | Creates risk/reward tension and a reason to stay accurate under pressure. |
| Miss costs 25 points | Random clicking must not beat careful aiming. |
| Results show score, hit rate, average reaction time, best combo | The score is the headline; reaction time is the skill the game trains, so it is shown, not hidden. |
| Local leaderboard (top 10, `localStorage`) | The brief calls offline local storage a major plus. No server, no account, no network dependency. |
| `?board=1` big-screen mode | The brief asks for a live top-10 board on a second monitor. It refreshes every 5 seconds and on every save. |
| 60-second idle auto-reset | A booth station must recover by itself. If nobody touches it for a minute on the start or results screen, it returns to the start screen. |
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
- Idle reset verified: 60 seconds without input on the start or results
  screen returns the game to the start screen.
- Responsive: playable on desktop and on a 390 px wide phone layout.

## Tools

Built in **WebStorm**, with **Junie** and **JetBrains AI (Air)** assisting.
See `AI_SHOWCASE.md` for the workflow story.
