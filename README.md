# Flick Shot — 60-Second Aim Trainer

A fast, booth-ready aim trainer built for **Category 3 (Event Mini Game)** of the
Cloud9 x JetBrains: Sky's the Limit Hackathon 2026.

**Play it:** https://sxpnet64.github.io/flick-shot/
**Booth leaderboard display:** https://sxpnet64.github.io/flick-shot/?board=1

## How to play

1. Click **Start — 60 seconds** (or press Space).
2. Targets pop up at random spots. Click them before they vanish.
3. Smaller targets are worth more points. Chain hits to raise your combo
   multiplier (up to x2.5 at 10 consecutive hits). A click that misses a
   target breaks your combo and costs 25 points.
4. Every 8 seconds a golden target appears — bigger, gone in 700 ms, worth
   a flat 250 points, no combo multiplier.
5. When the 60 seconds run out, the results screen shows your score, hit
   rate, average reaction time, and best combo, plus how far you are from
   your personal best. Top-10 scores can be saved with a player name.

## Booth-ready features

- **Full loop:** start → 60-second round → results → play again, with one click.
- **Clean reset between players:** the results screen returns to the start
  screen after 12 seconds without input (with a countdown shown), the start
  screen resets itself after 60 seconds, and a round with no click for 8
  seconds is abandoned — so nobody has to babysit the booth. A "Next player"
  button clears the station at once; leaving without confirming a name
  forfeits the score. Hitting "Play again" with an unsaved top-10 score
  saves it automatically under the typed name (or "Player").
- **Local leaderboard:** top 10 scores are stored in `localStorage` on the
  machine, no account and no network needed.
- **Big-screen mode:** open `?board=1` on a second monitor to show a live
  top-10 board. It refreshes every 5 seconds and whenever a score is saved.
- **Offline:** the game works with no network at all. All visuals are drawn
  in code/CSS and all sounds are synthesized with the WebAudio API, so there
  are no external assets to fail.
- **Difficulty curve:** targets spawn faster (800 ms → 500 ms) and shrink
  (80 px → 52 px) as the round goes on, tightening in stages so the opening
  15 seconds stay welcoming and the end stays competitive. A golden bonus
  target appears every 8 seconds for a flat 250 points.

## Run it locally

No build step, no dependencies, no server required:

```sh
# Option 1: open the file directly
open index.html

# Option 2: serve the folder
python3 -m http.server 8000
# then open http://localhost:8000
```

Works in any modern browser, mouse or touch. Keyboard: Space starts a round.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page shell: start screen, HUD, results screen, booth board |
| `style.css` | Cloud9 blue/white theme, responsive layout |
| `game.js` | Game loop: spawning, scoring, combo, timer, sounds, idle reset |
| `leaderboard.js` | localStorage top-10 leaderboard and `?board=1` display mode |
| `assets/favicon.svg` | Original target-mark favicon, drawn in SVG |
| `.idea/` | WebStorm project files (evidence of the JetBrains tooling used) |
| `METHODOLOGY.md` | How the game solves the Category 3 brief |
| `AI_SHOWCASE.md` | How JetBrains AI tooling (Junie / Air) was used to build it |

## JetBrains tools used

- **WebStorm** — the IDE the project was built in (`.idea/` is committed as
  evidence). Live Edit and the built-in debugger were used to tune the spawn
  curve and the target sizes while playing.
- **Junie** — JetBrains AI coding agent, used to scaffold the game loop and
  the leaderboard module, and to review the timing code.
- **JetBrains AI (Air)** — inline code completion while writing the scoring
  and sound-synthesis code.

See `AI_SHOWCASE.md` for the full workflow story, and `METHODOLOGY.md` for
the design reasoning.

## License

MIT — see [LICENSE](LICENSE).
