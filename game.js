/* Flick Shot — 60-second aim trainer.
   Pure vanilla JS. No network calls, no external assets.
   Loop: start -> countdown -> play (60s) -> results -> restart.
   Idle for 60s on the start or results screen returns to the start
   screen, so a booth station resets itself between players. */
(function () {
  "use strict";

  var ROUND_MS = 60000;
  var IDLE_MS = 60000;
  var COUNTDOWN_STEP_MS = 500;
  var MAX_SIZE = 88;   // px, target size at round start
  var MIN_SIZE = 44;   // px, target size at round end
  var SPAWN_START_MS = 900;
  var SPAWN_END_MS = 450;
  var LIFE_START_MS = 1200;
  var LIFE_END_MS = 800;
  var MISS_PENALTY = 25;

  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(window.location.search);
  var BOARD_MODE = params.get("board") === "1";

  var state = "start"; // start | countdown | playing | results | board
  var lastActivity = Date.now();
  var roundStart = 0;
  var timeLeftMs = ROUND_MS;
  var tickTimer = null;
  var spawnTimer = null;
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

  function ctx() {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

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

  var sfx = {
    hit: function () { tone(660, 70, "sine", 0.18); tone(990, 90, "sine", 0.12, 50); },
    miss: function () { tone(140, 140, "square", 0.08); },
    tick: function () { tone(440, 60, "sine", 0.12); },
    go: function () { tone(880, 140, "sine", 0.18); },
    end: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 160, "sine", 0.14, i * 110); });
    }
  };

  /* ---------- helpers ---------- */
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function progress() { return clamp((Date.now() - roundStart) / ROUND_MS, 0, 1); }
  function multiplier() { return 1 + Math.min(combo, 20) * 0.1; }

  function show(el) { el.hidden = false; }
  function hide(el) { el.hidden = true; }

  function setState(next) {
    state = next;
    hide($("screen-start"));
    hide($("screen-results"));
    hide($("screen-board"));
    if (next === "start") show($("screen-start"));
    if (next === "results") show($("screen-results"));
    if (next === "board") show($("screen-board"));
  }

  function updateHud() {
    $("hud-time").textContent = Math.ceil(timeLeftMs / 1000);
    $("hud-score").textContent = score.toLocaleString("en-US");
    $("hud-combo").textContent = "x" + multiplier().toFixed(1);
    $("hud-hits").textContent = hits;
    $("hud-time").classList.toggle("hot", timeLeftMs <= 10000 && state === "playing");
    $("hud-combo").classList.toggle("hot", combo >= 5);
  }

  function clearField() {
    var field = $("playfield");
    field.querySelectorAll(".target, .float-score").forEach(function (n) { n.remove(); });
  }

  function resetRound() {
    clearField();
    score = 0; hits = 0; shots = 0; combo = 0; bestCombo = 0;
    reactions = [];
    timeLeftMs = ROUND_MS;
    savedThisRound = false;
    updateHud();
  }

  /* ---------- targets ---------- */
  function spawnTarget() {
    if (state !== "playing") return;
    var field = $("playfield");
    var rect = field.getBoundingClientRect();
    var t = progress();
    var size = Math.round(lerp(MAX_SIZE, MIN_SIZE, t));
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

    var life = Math.round(lerp(LIFE_START_MS, LIFE_END_MS, t));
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

    var interval = Math.round(lerp(SPAWN_START_MS, SPAWN_END_MS, t));
    spawnTimer = window.setTimeout(spawnTarget, interval);
  }

  function floatScore(x, y, text) {
    var el = document.createElement("span");
    el.className = "float-score";
    el.textContent = text;
    el.style.left = x + "px";
    el.style.top = y + "px";
    $("playfield").appendChild(el);
    window.setTimeout(function () { el.remove(); }, 720);
  }

  function hitTarget(el, born, x, y, size) {
    if (el._gone()) return;
    el._markGone();
    shots++;
    hits++;
    var reaction = performance.now() - born;
    reactions.push(reaction);
    combo++;
    if (combo > bestCombo) bestCombo = combo;
    var base = Math.round(60 + 60 * (MAX_SIZE - size) / (MAX_SIZE - MIN_SIZE));
    var points = Math.round(base * multiplier());
    score += points;
    sfx.hit();
    el.classList.add("hit");
    window.setTimeout(function () { el.remove(); }, 140);
    floatScore(x, y, "+" + points);
    updateHud();
  }

  function missClick(ev) {
    if (state !== "playing") return;
    if (ev.target.closest(".target")) return;
    shots++;
    combo = 0;
    score = Math.max(0, score - MISS_PENALTY);
    sfx.miss();
    updateHud();
  }

  /* ---------- round flow ---------- */
  function startCountdown() {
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
    updateHud();
    spawnTarget();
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

  function endRound() {
    window.clearInterval(tickTimer);
    window.clearTimeout(spawnTimer);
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
    $("results-combo").textContent = "x" + (1 + Math.min(bestCombo, 20) * 0.1).toFixed(1) + " (" + bestCombo + ")";
    $("results-hits").textContent = hits + " / " + shots;

    var rankEl = $("results-rank");
    var form = $("name-form");
    var savedMsg = $("name-saved");
    hide(form);
    hide(savedMsg);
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
  }

  /* ---------- idle auto-reset (booth use) ---------- */
  function noteActivity() { lastActivity = Date.now(); }
  window.setInterval(function () {
    if ((state === "start" || state === "results") && Date.now() - lastActivity > IDLE_MS) {
      resetRound();
      setState("start");
      window.FlickShotBoard.renderAll();
      lastActivity = Date.now();
    }
  }, 1000);
  ["pointerdown", "keydown", "pointermove"].forEach(function (evt) {
    window.addEventListener(evt, noteActivity, { passive: true });
  });

  /* ---------- wiring ---------- */
  function wire() {
    $("btn-start").addEventListener("click", function () { ctx(); startCountdown(); });
    $("btn-again").addEventListener("click", function () { startCountdown(); });
    $("btn-menu").addEventListener("click", function () {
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
      window.FlickShotBoard.add({ name: name, score: score, hits: hits, accuracy: accuracy });
      savedThisRound = true;
      hide($("name-form"));
      show($("name-saved"));
      window.FlickShotBoard.renderAll();
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.code === "Space") {
        var tag = (ev.target && ev.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
        if (state === "start" || state === "results") {
          ev.preventDefault();
          ctx();
          startCountdown();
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
