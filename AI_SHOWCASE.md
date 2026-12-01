# AI-Powered Workflow Story — Building Flick Shot with JetBrains

This file is the entry for the **Best AI-Powered Workflow Story** bonus award
at the Cloud9 x JetBrains Hackathon 2026. It describes how JetBrains AI
tooling was used to build Flick Shot, a Category 3 mini-game.

## The team and the tools

One developer, one laptop, one weekend-scale build. The tools:

- **WebStorm** — the IDE for the whole project.
- **Junie** — the JetBrains AI coding agent, for scaffolding, implementation,
  and review.
- **JetBrains AI (Air)** — inline AI code completion inside WebStorm.

## The workflow, step by step

### 1. Junie turned the brief into a build plan

The starting point was the official Category 3 brief: a booth mini-game,
under 3 minutes a round, simple controls, clean reset between players, and a
local leaderboard as a named plus. Junie was asked to read the brief and
propose three concepts with trade-offs. It recommended the aim trainer
(Flick Shot) over a reaction grid and a draft-quiz game, with reasons tied to
the brief: the brief literally names aim trainers, and a mouse-only game has
the lowest learning curve at a booth. The plan it produced became the file
structure of this repository.

### 2. Junie scaffolded the game loop, the human tuned the feel

Junie wrote the first version of the three modules: `game.js` (spawn loop,
scoring, timer), `leaderboard.js` (localStorage top 10, `?board=1` display),
and the page shell. That first version was correct but flat: targets all the
same size, a fixed spawn interval, no sound. The tuning that makes it a game
was done by hand in WebStorm, playing the build after every change:

- The difficulty curve (spawn 800 ms → 500 ms, size 80 px → 52 px) was tuned
  by playing rounds and adjusting two numbers until round one felt welcoming
  and round ten felt hard.
- The combo multiplier (up to x2.5 at 10 consecutive hits) and the 25-point
  miss penalty were added after the first playtests showed that random
  clicking scored almost as well as careful aiming.
- The 12-second results auto-return and the 8-second abandon rule came from
  asking "what happens when a player walks away mid-results?" — a booth
  problem, not a code problem.

Junie did the scaffolding; the game feel came from playing it.

### 3. JetBrains AI (Air) for the fiddly code

The scoring and sound code is the kind of code that is easy to get slightly
wrong: reaction-time math in milliseconds, exponential gain ramps for
WebAudio, localStorage parse failures. Air's inline completions suggested the
gain-ramp pattern and the defensive `try/catch` around `localStorage` reads,
which matter because the leaderboard must never crash the game when storage
is unavailable (private browsing, quota errors). Each suggestion was reviewed
in the editor before accepting, and the final code was verified by playing
the game, not by trusting the suggestion.

### 4. Junie reviewed the timing code

Before the first deployment, Junie was asked to review `game.js` for timing
bugs: overlapping spawn timers, targets that outlive the round, and the
countdown-to-play handoff. The review caught one real issue — a spawn timer
scheduled just before the round ended could create a target after the results
screen appeared — which was fixed by guarding the spawn loop on the game
state. The review also confirmed the idle-reset timer only runs on the start
and results screens, never mid-round.

### 5. WebStorm for the loop that mattered most

The tightest loop in the build was not code generation, it was
edit → play → adjust. WebStorm's Live Edit and built-in debugger kept the
game running in the browser while spawn intervals, target sizes, and sound
volumes were changed. Roughly half the build time was spent playing the game
and tuning two or three numbers at a time, which is the only way to tune a
game that is fundamentally about feel.

## What the saved time bought: first-player experience

The honest measure of the AI tooling is not lines written, it is what the
saved hours were spent on. Because Junie handled the scaffolding and Air
handled the fiddly completions, the time went into the parts a first-time
player actually feels — all decided by playing the game, not by generating
more code:

- **A welcoming opening.** The first 15 seconds run at fixed size and pace
  (80 px targets, 800 ms spawns) so a stranger at a booth scores in the
  first seconds instead of failing in them. The curve only tightens after
  the player has already had fun.
- **A start screen you can read while walking past.** Three short lines,
  no paragraph: click fast, combos multiply, a miss costs you. Nothing to
  study before the first click.
- **No lost scores.** A top-10 score used to be lost if the player hit
  "Play again" before saving. Now it saves automatically under the typed
  name, and a failed save says so instead of pretending it worked.
- **A booth that clears itself.** The results screen counts down 12 seconds
  and hands the station to the next player; a walk-away mid-round is
  abandoned after 8 seconds. No staff member has to babysit the station.
- **A reason to play one more round.** The results screen tells the player
  exactly how far they are from their personal best, and a golden target
  worth a flat 250 points appears every 8 seconds to break the routine.

None of those came out of a prompt. They came from watching what happens
when a real person sits down, plays 60 seconds, and decides whether to play
again. The AI tooling bought the time to watch that happen.

## What AI did, and what it did not do

| Task | Who did it |
| --- | --- |
| Brief analysis and concept choice | Junie proposed, human decided |
| Module scaffolding (`game.js`, `leaderboard.js`, page shell) | Junie |
| Difficulty curve and scoring balance | Human, by playtesting |
| Sound synthesis (WebAudio) | Human, with Air completions |
| Timing-bug review | Junie, human fixed |
| Docs (README, Methodology, this file) | Human |
| Visual design (Cloud9 blue/white theme) | Human |

AI did the boilerplate and the review pass. The decisions that make Flick Shot
a booth game — the 60-second round, the idle reset, the offline leaderboard —
came from reading the brief and thinking about a real booth. That split is the
point: the AI handled the code that is the same in every project, and the
human spent the saved time on the parts that are specific to this one.
