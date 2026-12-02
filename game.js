/* Flick Shot — 60-second aim trainer.
   Pure vanilla JS. No network calls, no external assets.
   Loop: start -> countdown -> play (60s) -> results -> restart.
   Idle for 60s on the start screen returns to the start screen; the
   results screen returns after 12s of inactivity, and a round with no
   click for 8s is abandoned, so a booth station resets itself between
   players. */
(function () {
  "use strict";

  var ROUND_MS = 60000;
  var IDLE_MS = 60000;
  var RESULTS_IDLE_MS = 12000; // results screen auto-return countdown
  var ABANDON_MS = 8000;       // no click/touch mid-round = abandoned
  var COUNTDOWN_STEP_MS = 500;
  var GOLDEN_EVERY_MS = 8000;  // one golden bonus target every 8s
  var GOLDEN_LIFE_MS = 700;
  var GOLDEN_POINTS = 250;
  // Difficulty tightens in stages, not all at once: the opening 15s are
  // fixed (welcoming), then size / spawn / lifetime ease down on
  // different schedules, with relaxed floors (52 px, 500 ms).
  var SIZE_START = 80;   // px, target size in the opening stage
  var SIZE_MID = 58;     // px, target size at 40s
  var SIZE_END = 52;     // px, target size at round end
  var SPAWN_START_MS = 800;
  var SPAWN_MID_MS = 560;
  var SPAWN_END_MS = 500;
  var LIFE_START_MS = 1100;
  var LIFE_MID_MS = 900;
  var LIFE_END_MS = 850;
  var MISS_PENALTY = 25;

  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(window.location.search);
  var BOARD_MODE = params.get("board") === "1";

  var state = "start"; // start | countdown | playing | results | board
  var lastActivity = Date.now();
  var lastClickAt = 0;
  var roundStart = 0;
  var timeLeftMs = ROUND_MS;
  var tickTimer = null;
  var spawnTimer = null;
  var goldenTimer = null;
  var goldenAlive = false;
  var resultsTimer = null;
  var resultsLeft = 0;
  var score = 0;
  var hits = 0;
  var shots = 0;
  var combo = 0;
  var bestCombo = 0;
  var reactions = [];
  var savedThisRound = false;

  /* ---------- sound: WebAudio synthesis, no audio files ---------- */
  var audioCtx = null;
  var soundOn = true;
  try {
    soundOn = window.localStorage.getItem("flickshot.sound") !== "off";
  } catch (err) { /* storage unavailable, keep sound on */ }

  // Lazily creates or resumes the audio context.
  function ctx() {
    if (!audioCtx) {
      // Bracket notation avoids tooling warnings for the unresolved webkitAudioContext reference.
      var AC = window.AudioContext || window['webkitAudioContext'];
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  // Plays a synthesized tone.
  function tone(freq, durMs, type, vol, whenMs) {
    if (!soundOn) return;
    var ac = ctx();
    if (!ac) return;
    var t0 = ac.currentTime + (whenMs || 0) / 1000;
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + durMs / 1000 + 0.05);
  }

  // Plays a short synthesized noise burst.
  function noiseBurst(durMs, vol) {
    if (!soundOn) return;
    var ac = ctx();
    if (!ac) return;
    var len = Math.max(1, Math.floor(ac.sampleRate * durMs / 1000));
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ac.createBufferSource();
    src.buffer = buf;
    var gain = ac.createGain();
    gain.gain.value = vol || 0.03;
    src.connect(gain);
    gain.connect(ac.destination);
    src.start();
  }

  // Groups the game's synthesized sound effects.
  var sfx = {
    // Hit pitch rises two semitones per combo tier (0-2), so a hot
    // streak is audible as well as visible.
    hit: function (tier) {
      var scale = Math.pow(2, (tier || 0) * 2 / 12);
      tone(660 * scale, 70, "sine", 0.18);
      tone(990 * scale, 90, "sine", 0.12, 50);
    },
    golden: function () { tone(1320, 90, "sine", 0.16); tone(1760, 120, "sine", 0.12, 60); },
    miss: function () { tone(180, 40, "sine", 0.10); noiseBurst(40, 0.03); },
    tick: function () { tone(440, 60, "sine", 0.12); },
    go: function () { tone(880, 140, "sine", 0.18); },
    end: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 160, "sine", 0.14, i * 110); });
    }
  };

  /* ---------- helpers ---------- */
  // Restricts a value to an inclusive range.
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  // Interpolates between two values.
  function lerp(a, b, t) { return a + (b - a) * t; }
  // Returns elapsed round progress from zero to one.
  function progress() { return clamp((Date.now() - roundStart) / ROUND_MS, 0, 1); }
  // Position of t inside the window [a, b], clamped to 0..1.
  // Normalizes a value's position within a stage.
  function stage(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }
  // Staged difficulty: opening 15s fixed, then eased down in two
  // segments (15-40s, 40-60s) instead of three knobs tightening at once.
  // Returns the target size for the current round progress.
  function sizeAt(t) {
    if (t < 0.25) return SIZE_START;
    if (t < 0.667) return Math.round(lerp(SIZE_START, SIZE_MID, stage(t, 0.25, 0.667)));
    return Math.round(lerp(SIZE_MID, SIZE_END, stage(t, 0.667, 1)));
  }
  // Returns the spawn delay for the current round progress.
  function intervalAt(t) {
    if (t < 0.25) return SPAWN_START_MS;
    if (t < 0.667) return Math.round(lerp(SPAWN_START_MS, SPAWN_MID_MS, stage(t, 0.25, 0.667)));
    return Math.round(lerp(SPAWN_MID_MS, SPAWN_END_MS, stage(t, 0.667, 1)));
  }
  // Returns the target lifetime for the current round progress.
  function lifeAt(t) {
    if (t < 0.25) return LIFE_START_MS;
    if (t < 0.667) return Math.round(lerp(LIFE_START_MS, LIFE_MID_MS, stage(t, 0.25, 0.667)));
    return Math.round(lerp(LIFE_MID_MS, LIFE_END_MS, stage(t, 0.667, 1)));
  }
  // Combo multiplier: 1.0 + 0.15 per consecutive hit, capped at x2.5
  // (10 hits). Combo tiers 3 / 6 / 10 get visual + pitch feedback.
  // Calculates the current combo scoring multiplier.
  function multiplier() { return 1 + Math.min(combo, 10) * 0.15; }
  // Selects the feedback tier for the current combo.
  function comboTier() { return combo >= 10 ? 3 : combo >= 6 ? 2 : combo >= 3 ? 1 : 0; }

  function show(el) { el.hidden = false; }
  function hide(el) { el.hidden = true; }

  // Updates the active game state and visible screen.
  function setState(next) {
    state = next;
    hide($("screen-start"));
    hide($("screen-results"));
    hide($("screen-board"));
    if (next === "start") show($("screen-start"));
    if (next === "results") show($("screen-results"));
    if (next === "board") show($("screen-board"));
  }

  // Refreshes the on-screen score, timer, and combo display.
  function updateHud() {
    $("hud-time").textContent = Math.ceil(timeLeftMs / 1000);
    $("hud-score").textContent = score.toLocaleString("en-US");
    $("hud-combo").textContent = "x" + multiplier().toFixed(1);
    $("hud-hits").textContent = hits;
    $("hud-time").classList.toggle("hot", timeLeftMs <= 10000 && state === "playing");
    $("hud-combo").classList.toggle("hot", combo >= 5);
    var fill = $("time-bar-fill");
    if (fill) {
      fill.style.width = (timeLeftMs / ROUND_MS * 100) + "%";
      fill.parentElement.classList.toggle("low", timeLeftMs <= 10000 && state === "playing");
    }
  }

  // Removes targets and floating scores from the playfield.
  function clearField() {
    var field = $("playfield");
    field.querySelectorAll(".target, .float-score").forEach(function (n) { n.remove(); });
  }

  // Resets round timers, stats, and the playfield.
  function resetRound() {
    window.clearTimeout(goldenTimer);
    goldenAlive = false;
    clearField();
    score = 0; hits = 0; shots = 0; combo = 0; bestCombo = 0;
    reactions = [];
    timeLeftMs = ROUND_MS;
    savedThisRound = false;
    updateHud();
  }

  /* ---------- targets ---------- */
  // Creates a standard target and schedules the next one.
  function spawnTarget() {
    if (state !== "playing") return;
    var field = $("playfield");
    var rect = field.getBoundingClientRect();
    var t = progress();
    var size = sizeAt(t);
    var margin = size / 2 + 6;
    if (rect.width <= margin * 2 || rect.height <= margin * 2) return;
    var x = margin + Math.random() * (rect.width - margin * 2);
    var y = margin + Math.random() * (rect.height - margin * 2);
    var born = performance.now();

    var el = document.createElement("button");
    el.type = "button";
    el.className = "target";
    el.style.width = size + "px";
    el.style.height = size + "px";
    el.style.left = x + "px";
    el.style.top = y + "px";
    el.setAttribute("aria-label", "Target, click to score");
    el.addEventListener("pointerdown", function (ev) {
      ev.stopPropagation();
      ev.preventDefault();
      hitTarget(el, born, x, y, size);
    });
    field.appendChild(el);

    var life = lifeAt(t);
    var gone = false;
    function expire() {
      if (gone) return;
      gone = true;
      if (el.isConnected) {
        el.remove();
        combo = 0; // letting one vanish breaks the combo, no point loss
        updateHud();
      }
    }
    el._expire = expire;
    el._gone = function () { return gone; };
    el._markGone = function () { gone = true; };
    window.setTimeout(expire, life);

    spawnTimer = window.setTimeout(spawnTarget, intervalAt(t));
  }

  // Golden bonus target: one every 8s, bigger than the current size,
  // alive only 700ms, flat 250 points, no combo multiplier. Hitting or
  // missing it never touches the combo — it is a bonus, not a tax.
  function spawnGolden() {
    if (state !== "playing") return;
    goldenTimer = window.setTimeout(spawnGolden, GOLDEN_EVERY_MS);
    if (goldenAlive) return;
    var field = $("playfield");
    var rect = field.getBoundingClientRect();
    var size = sizeAt(progress()) + 10;
    var margin = size / 2 + 6;
    if (rect.width <= margin * 2 || rect.height <= margin * 2) return;
    var x = margin + Math.random() * (rect.width - margin * 2);
    var y = margin + Math.random() * (rect.height - margin * 2);
    var born = performance.now();
    goldenAlive = true;

    var el = document.createElement("button");
    el.type = "button";
    el.className = "target golden";
    el.style.width = size + "px";
    el.style.height = size + "px";
    el.style.left = x + "px";
    el.style.top = y + "px";
    el.setAttribute("aria-label", "Golden target, worth 250 points");
    el.addEventListener("pointerdown", function (ev) {
      ev.stopPropagation();
      ev.preventDefault();
      hitGolden(el, born, x, y, size);
    });
    field.appendChild(el);

    var gone = false;
    function expire() {
      if (gone) return;
      gone = true;
      goldenAlive = false;
      if (el.isConnected) el.remove(); // no combo break: it was a bonus
    }
    el._gone = function () { return gone; };
    el._markGone = function () { gone = true; };
    window.setTimeout(expire, GOLDEN_LIFE_MS);
  }

  function hitRing(x, y, size) {
    var ring = document.createElement("span");
    ring.className = "hit-ring";
    ring.style.width = size + "px";
    ring.style.height = size + "px";
    ring.style.left = x + "px";
    ring.style.top = y + "px";
    $("playfield").appendChild(ring);
    window.setTimeout(function () { ring.remove(); }, 220);
  }

  function floatScore(x, y, text, tier) {
    var el = document.createElement("span");
    el.className = "float-score" + (tier ? " tier" + tier : "");
    el.textContent = text;
    el.style.left = x + "px";
    el.style.top = y + "px";
    $("playfield").appendChild(el);
    window.setTimeout(function () { el.remove(); }, 720);
  }

  function hitTarget(el, born, x, y, size) {
    if (el._gone()) return;
    el._markGone();
    lastClickAt = Date.now();
    shots++;
    hits++;
    var reaction = performance.now() - born;
    reactions.push(reaction);
    combo++;
    if (combo > bestCombo) bestCombo = combo;
    var tier = comboTier();
    var base = Math.round(60 + 60 * (SIZE_START - size) / (SIZE_START - SIZE_END));
    var points = Math.round(base * multiplier());
    score += points;
    sfx.hit(tier);
    if (combo === 10) el.classList.add("max-combo"); // full combo flash
    el.classList.add("hit");
    hitRing(x, y, size);
    window.setTimeout(function () { el.remove(); }, 140);
    floatScore(x, y, "+" + points, tier);
    updateHud();
  }

  function hitGolden(el, born, x, y, size) {
    if (el._gone()) return;
    el._markGone();
    goldenAlive = false;
    lastClickAt = Date.now();
    shots++;
    hits++;
    reactions.push(performance.now() - born);
    score += GOLDEN_POINTS; // flat 250, no combo multiplier
    sfx.golden();
    el.classList.add("hit");
    hitRing(x, y, size);
    window.setTimeout(function () { el.remove(); }, 140);
    floatScore(x, y, "+" + GOLDEN_POINTS, 3);
    updateHud();
  }

  function missClick(ev) {
    if (state !== "playing") return;
    if (ev.target.closest(".target")) return;
    lastClickAt = Date.now();
    shots++;
    combo = 0;
    score = Math.max(0, score - MISS_PENALTY);
    sfx.miss();
    updateHud();
  }

  /* ---------- round flow ---------- */
  function startCountdown() {
    clearResultsTimer();
    resetRound();
    setState("countdown");
    var cd = $("countdown");
    show(cd);
    var steps = ["3", "2", "1", "GO!"];
    var i = 0;
    function step() {
      if (state !== "countdown") { hide(cd); return; }
      cd.textContent = steps[i];
      if (i < 3) sfx.tick(); else sfx.go();
      i++;
      if (i < steps.length) {
        window.setTimeout(step, COUNTDOWN_STEP_MS);
      } else {
        window.setTimeout(function () {
          hide(cd);
          if (state === "countdown") beginPlay();
        }, COUNTDOWN_STEP_MS);
      }
    }
    step();
  }

  function beginPlay() {
    setState("playing");
    roundStart = Date.now();
    timeLeftMs = ROUND_MS;
    lastClickAt = Date.now();
    updateHud();
    spawnTarget();
    goldenTimer = window.setTimeout(spawnGolden, GOLDEN_EVERY_MS);
    tickTimer = window.setInterval(function () {
      timeLeftMs = ROUND_MS - (Date.now() - roundStart);
      if (timeLeftMs <= 0) {
        timeLeftMs = 0;
        updateHud();
        endRound();
      } else {
        updateHud();
      }
    }, 100);
  }

  // A round left untouched for 8s is abandoned: the station goes back
  // to the start screen and nothing is saved.
  function abandonRound() {
    window.clearInterval(tickTimer);
    window.clearTimeout(spawnTimer);
    window.clearTimeout(goldenTimer);
    goldenAlive = false;
    clearResultsTimer();
    clearField();
    resetRound();
    setState("start");
    window.FlickShotBoard.renderAll();
    lastActivity = Date.now();
  }

  // Stops the round and displays its results.
  function endRound() {
    window.clearInterval(tickTimer);
    window.clearTimeout(spawnTimer);
    window.clearTimeout(goldenTimer);
    goldenAlive = false;
    clearField();
    sfx.end();
    setState("results");
    var accuracy = shots ? (hits / shots) * 100 : 0;
    var avgReaction = reactions.length
      ? Math.round(reactions.reduce(function (a, b) { return a + b; }, 0) / reactions.length)
      : 0;
    $("results-score").textContent = score.toLocaleString("en-US");
    $("results-accuracy").textContent = accuracy.toFixed(1) + "%";
    $("results-reaction").textContent = reactions.length ? avgReaction + " ms" : "—";
    $("results-combo").textContent = "x" + (1 + Math.min(bestCombo, 10) * 0.15).toFixed(1) + " (" + bestCombo + ")";
    $("results-hits").textContent = hits + " / " + shots;

    // Personal-best comparison, computed before any save happens.
    var bestBefore = window.FlickShotBoard.best();
    var titleEl = $("results-title");
    if (score > 0 && score > bestBefore) {
      titleEl.textContent = "New Record!";
    } else {
      titleEl.textContent = "Time's up";
    }
    var bestEl = $("results-best");
    if (score > 0 && score > bestBefore) {
      bestEl.textContent = bestBefore > 0
        ? "New record! +" + (score - bestBefore).toLocaleString("en-US") + " over your best."
        : "New record! Your first score on this machine.";
      bestEl.classList.add("record");
    } else if (score > 0 && bestBefore > 0) {
      bestEl.textContent = (bestBefore - score).toLocaleString("en-US") +
        " points short of your best (" + bestBefore.toLocaleString("en-US") + ").";
      bestEl.classList.remove("record");
    } else {
      bestEl.textContent = "";
      bestEl.classList.remove("record");
    }

    var rankEl = $("results-rank");
    var form = $("name-form");
    var savedMsg = $("name-saved");
    hide(form);
    hide(savedMsg);
    hide($("name-error"));
    if (window.FlickShotBoard.qualifies(score)) {
      var rank = window.FlickShotBoard.rankOf(score);
      rankEl.textContent = "New top-10 score! You rank #" + rank + " on this machine.";
      show(form);
      $("player-name").value = "";
      window.setTimeout(function () { $("player-name").focus(); }, 50);
    } else {
      rankEl.textContent = score > 0
        ? "Outside the top 10 this time. One more round?"
        : "No hits yet. Warm up and go again.";
    }
    lastActivity = Date.now();
    startResultsTimer();
  }

  /* ---------- results screen: 12s auto-return + next player ---------- */
  function clearResultsTimer() {
    if (resultsTimer) { window.clearInterval(resultsTimer); resultsTimer = null; }
  }
  function paintResultsCountdown() {
    var el = $("results-countdown");
    if (el) el.textContent = "Next player in " + resultsLeft + "s";
  }
  function startResultsTimer() {
    clearResultsTimer();
    resultsLeft = RESULTS_IDLE_MS / 1000;
    paintResultsCountdown();
    resultsTimer = window.setInterval(function () {
      if (state !== "results") { clearResultsTimer(); return; }
      resultsLeft--;
      if (resultsLeft <= 0) {
        clearResultsTimer();
        // Leaving without confirming a name forfeits the score:
        // nothing was saved, and nothing is saved here.
        resetRound();
        setState("start");
        window.FlickShotBoard.renderAll();
        lastActivity = Date.now();
      } else {
        paintResultsCountdown();
      }
    }, 1000);
  }
  // Any real interaction on the results screen restarts the 12s clock.
  function pokeResultsTimer() {
    if (state === "results") {
      resultsLeft = RESULTS_IDLE_MS / 1000;
      paintResultsCountdown();
    }
  }

  // Save a qualifying score under the typed name (or "Player"), if it
  // has not been saved yet. Returns true when there was nothing to save
  // or the save landed, false when storage refused the write.
  function maybeAutoSave() {
    if (savedThisRound) return true;
    if (!window.FlickShotBoard.qualifies(score)) return true;
    var name = ($("player-name").value || "").trim() || "Player";
    var accuracy = shots ? (hits / shots) * 100 : 0;
    var ok = window.FlickShotBoard.add({ name: name, score: score, hits: hits, accuracy: accuracy });
    if (ok) {
      savedThisRound = true;
      window.FlickShotBoard.renderAll();
      return true;
    }
    return false;
  }

  function playAgain() {
    if (!maybeAutoSave()) {
      // Save failed: stay on the results screen and say so, instead of
      // silently dropping the score by starting a new round.
      show($("name-error"));
      return;
    }
    startCountdown();
  }

  /* ---------- idle auto-reset (booth use) ---------- */
  function noteActivity() { lastActivity = Date.now(); }
  window.setInterval(function () {
    // Mid-round with no click/touch for 8s: the player walked away.
    if (state === "playing" && Date.now() - lastClickAt > ABANDON_MS) {
      abandonRound();
      return;
    }
    if ((state === "start" || state === "results") && Date.now() - lastActivity > IDLE_MS) {
      clearResultsTimer();
      resetRound();
      setState("start");
      window.FlickShotBoard.renderAll();
      lastActivity = Date.now();
    }
  }, 1000);
  ["pointerdown", "keydown", "pointermove"].forEach(function (evt) {
    window.addEventListener(evt, noteActivity, { passive: true });
  });
  // Clicks and keys on the results screen restart its 12s clock.
  ["pointerdown", "keydown"].forEach(function (evt) {
    window.addEventListener(evt, pokeResultsTimer, { passive: true });
  });

  /* ---------- wiring ---------- */
  function wire() {
    $("btn-start").addEventListener("click", function () { ctx(); startCountdown(); });
    $("btn-again").addEventListener("click", function () { playAgain(); });
    // "Back to start": same as Play again — save an unsaved top-10
    // score first, and stay on the results screen if the save fails.
    $("btn-menu").addEventListener("click", function () {
      if (!maybeAutoSave()) { show($("name-error")); return; }
      clearResultsTimer();
      resetRound();
      setState("start");
      window.FlickShotBoard.renderAll();
    });
    // "Next player": clear the station at once for the next person in
    // line. An unsaved top-10 score is saved first, same as Play again.
    $("btn-next").addEventListener("click", function () {
      if (!maybeAutoSave()) { show($("name-error")); return; }
      clearResultsTimer();
      resetRound();
      setState("start");
      window.FlickShotBoard.renderAll();
    });
    $("playfield").addEventListener("pointerdown", missClick);

    var soundBtn = $("sound-toggle");
    function paintSound() {
      soundBtn.textContent = soundOn ? "Sound on" : "Sound off";
      soundBtn.setAttribute("aria-pressed", String(soundOn));
    }
    soundBtn.addEventListener("click", function () {
      soundOn = !soundOn;
      try { window.localStorage.setItem("flickshot.sound", soundOn ? "on" : "off"); } catch (err) {}
      paintSound();
      if (soundOn) sfx.hit();
    });
    paintSound();

    $("name-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (savedThisRound) return;
      var name = $("player-name").value.trim() || "Player";
      var accuracy = shots ? (hits / shots) * 100 : 0;
      var ok = window.FlickShotBoard.add({ name: name, score: score, hits: hits, accuracy: accuracy });
      if (!ok) {
        // Storage refused the write: say so and keep the form open
        // instead of claiming the score was saved.
        show($("name-error"));
        return;
      }
      savedThisRound = true;
      hide($("name-form"));
      hide($("name-error"));
      show($("name-saved"));
      window.FlickShotBoard.renderAll();
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.code === "Space") {
        var tag = (ev.target && ev.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
        if (state === "start") {
          ev.preventDefault();
          ctx();
          startCountdown();
        } else if (state === "results") {
          ev.preventDefault();
          ctx();
          playAgain();
        }
      }
    });

    if (BOARD_MODE) {
      setState("board");
      window.FlickShotBoard.renderAll();
      window.setInterval(function () { window.FlickShotBoard.renderAll(); }, 5000);
    } else {
      setState("start");
    }
    updateHud();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wire);
  } else {
    wire();
  }
})();
