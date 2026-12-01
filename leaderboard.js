/* Flick Shot — local leaderboard.
   Stored in localStorage, works fully offline. Top 10 entries.
   Board display mode (?board=1) re-reads storage every 5 seconds and
   on the storage event, so a second monitor updates live. */
(function () {
  "use strict";

  var KEY = "flickshot.board.v1";
  var MAX_ENTRIES = 10;

  function load() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(function (e) {
          return e && typeof e.score === "number" && typeof e.name === "string";
        })
        .sort(function (a, b) { return b.score - a.score; })
        .slice(0, MAX_ENTRIES);
    } catch (err) {
      return [];
    }
  }

  function save(entries) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
      return true;
    } catch (err) {
      return false;
    }
  }

  function qualifies(score) {
    if (typeof score !== "number" || score <= 0) return false;
    var board = load();
    return board.length < MAX_ENTRIES || score > board[board.length - 1].score;
  }

  function rankOf(score) {
    var board = load();
    var rank = 1;
    for (var i = 0; i < board.length; i++) {
      // Count ties as ahead: the new entry sorts after equal scores, so
      // its displayed rank must match its actual position on the board.
      if (board[i].score >= score) rank++;
    }
    return rank;
  }

  function add(entry) {
    var board = load();
    board.push({
      name: String(entry.name || "Player").slice(0, 12) || "Player",
      score: Math.round(entry.score),
      hits: entry.hits | 0,
      accuracy: Math.round(entry.accuracy * 10) / 10,
      date: new Date().toISOString().slice(0, 10)
    });
    board.sort(function (a, b) { return b.score - a.score; });
    board = board.slice(0, MAX_ENTRIES);
    // Return whether the write actually landed, so the UI can say so
    // instead of claiming "saved" when storage refused (private mode,
    // quota full). Callers must check this value.
    return save(board);
  }

  function best() {
    var board = load();
    return board.length ? board[0].score : 0;
  }

  function renderList(el, entries, emptyEl) {
    if (!el) return;
    el.innerHTML = "";
    if (!entries.length) {
      if (emptyEl) emptyEl.hidden = false;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;
    entries.forEach(function (entry, i) {
      var li = document.createElement("li");
      var rank = document.createElement("span");
      rank.className = "rank";
      rank.textContent = (i + 1) + ".";
      var name = document.createElement("span");
      name.className = "name";
      name.textContent = entry.name;
      var meta = document.createElement("span");
      meta.className = "meta";
      meta.textContent = entry.accuracy + "% hit";
      var score = document.createElement("span");
      score.className = "score";
      score.textContent = entry.score.toLocaleString("en-US");
      li.appendChild(rank);
      li.appendChild(name);
      li.appendChild(meta);
      li.appendChild(score);
      el.appendChild(li);
    });
  }

  function renderAll() {
    var board = load();
    renderList(document.getElementById("mini-board"), board.slice(0, 5),
      document.getElementById("mini-board-empty"));
    renderList(document.getElementById("big-board"), board,
      document.getElementById("big-board-empty"));
    var bestEl = document.getElementById("board-best");
    if (bestEl) {
      bestEl.textContent = board.length
        ? "Best score: " + board[0].score.toLocaleString("en-US") + " by " + board[0].name
        : "Best score: —";
    }
  }

  window.FlickShotBoard = {
    load: load,
    qualifies: qualifies,
    rankOf: rankOf,
    add: add,
    best: best,
    renderAll: renderAll
  };

  document.addEventListener("DOMContentLoaded", renderAll);
  window.addEventListener("storage", function (e) {
    if (e.key === KEY) renderAll();
  });
})();
