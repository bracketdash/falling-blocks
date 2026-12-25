/* Falling Blocks: the page. The rules and the judging are in blocks.js. */
(() => {
  "use strict";
  const B = window.Blocks;
  const { ROWS, COLS, PIECES } = B;
  const STORAGE_KEY = "falling-blocks";
  const MESS = 12; // rows: a pile it can dig itself out of, though it has to work at it
  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const rate = () => window.AnimationSpeed?.rate() ?? 1;
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden;

  /** A new game. `queue` has the piece in play, the next one, and the rest of the bag. */
  const fresh = (board = B.empty()) => ({ board, queue: [...B.bag(), ...B.bag()], lines: 0, pieces: 0 });
  function normalize(s) {
    if (!s || !B.isBoard(s.board) || !Array.isArray(s.queue) || s.queue.length < 2 || s.queue.length > 30 || !s.queue.every((p) => Number.isInteger(p) && p >= 1 && p <= 7)) return null;
    const n = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
    return { board: s.board, queue: s.queue, lines: n(s.lines), pieces: n(s.pieces) };
  }

  const saved = Playset.store.read(STORAGE_KEY) || {};
  let game = normalize(saved.game) || fresh();
  let history = Playset.store.history(60, saved.history, normalize);
  let again = saved.again === true; // make another mess when this one is cleared up
  let hints = saved.hints !== false; // show the best place
  let editing = false;
  let ranked = [];                  // the ways to drop this piece, best first
  let at = { turn: 0, col: 3 };     // where the player is holding it
  let mine = false;                 // has the player moved it?
  let selected = (ROWS - 1) * COLS; // the square the keyboard is on, when editing

  const save = () => Playset.store.write(STORAGE_KEY, { game, history: history.list, again, hints }, { shrink: () => history.halve() });
  const piece = () => PIECES[game.queue[0]];
  const isOver = () => !ranked.length;

  function think() {
    ranked = B.rank(game.board, game.queue[0], game.queue[1]);
    const t = piece().turns[0];
    at = { turn: 0, col: Math.floor((COLS - t.w) / 2) };
    mine = false;
  }

  /* ---------- playing ---------- */

  /** Drop the piece there; returns how long that takes to show, in milliseconds. */
  function dropAt(turn, col) {
    const d = B.drop(game.board, game.queue[0], turn, col);
    if (!d) return 0;
    history.push(game);
    const was = game.queue[0], queue = game.queue.slice(1);
    if (queue.length < 3) queue.push(...B.bag());
    game = { board: d.board, queue, lines: game.lines + d.lines.length, pieces: game.pieces + 1 };
    save();
    think();
    render();
    return show(d, was, turn, col);
  }
  const best = () => (ranked[0] ? dropAt(ranked[0].turn, ranked[0].col) : 0);

  let clean = 0; // a moment to enjoy it before the next mess
  const auto = Playset.autoplay($("auto"), {
    rate,
    step() {
      if (editing || isOver()) return undefined;
      const masks = B.masksOf(game.board), tidy = !B.holes(masks) && B.height(masks) <= 5;
      if (again && tidy && ++clean > 3) {
        clean = 0;
        makeMess(true);
        return 1100;
      }
      if (!tidy) clean = 0;
      return Math.max(230, best() * rate() + 60); // (the time it takes comes back at the speed it plays)
    },
    onChange(on) {
      if (on && editing) editing = false;
      if (on && isOver()) start(fresh());
      render();
    },
  });

  function start(next) {
    stopMoving();
    history.push(game);
    game = next;
    editing = false;
    save();
    think();
    render();
  }

  function makeMess(keepScore = false) {
    const next = fresh(B.mess(MESS));
    if (keepScore) Object.assign(next, { lines: game.lines, pieces: game.pieces, queue: game.queue });
    start(next);
    if (still()) return;
    // It comes up from below.
    rowEls.forEach((row, r) => {
      if (r >= ROWS - MESS) moving.push(row.animate([{ transform: `translateY(${MESS * 100}%)` }, { transform: "none" }], { duration: 500 / rate(), delay: ((r - ROWS + MESS) * 25) / rate(), easing: "ease-out", fill: "backwards" }));
    });
  }

  function hold(turn, col) {
    const turns = piece().turns, k = (turn + turns.length) % turns.length;
    at = { turn: k, col: Math.max(0, Math.min(COLS - turns[k].w, col)) };
    mine = true;
    auto.stop();
    render();
  }

  /* ---------- drawing ---------- */

  const rowEls = [], squares = [];
  for (let r = 0; r < ROWS; r++) {
    const row = document.createElement("div");
    row.className = "row";
    for (let c = 0; c < COLS; c++) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "square";
      el.dataset.i = r * COLS + c;
      row.append(el);
      squares.push(el);
    }
    boardEl.append(row);
    rowEls.push(row);
  }
  const layer = document.createElement("div"); // the pieces and rows on the move
  layer.className = "layer";
  boardEl.append(layer);

  let moving = [];
  function stopMoving() {
    moving.forEach((a) => a.cancel());
    moving = [];
    layer.replaceChildren();
  }

  function block(p, r, c, cls = "") {
    const el = document.createElement("span");
    el.className = `block p${p} ${cls}`;
    el.style.setProperty("--r", r);
    el.style.setProperty("--c", c);
    return el;
  }

  /** The board is already as it ends up: show the piece falling, the lines going, and what was above coming down. */
  function show({ row, lines, before, cells }, p, turn, col) {
    stopMoving();
    if (still()) return 0;
    const t = PIECES[p].turns[turn], speed = rate(), fall = (90 + row * 13) / speed, flash = lines.length ? 230 / speed : 0, settle = lines.length ? 150 / speed : 0;
    const falling = document.createElement("div");
    falling.className = "layer";
    t.cells.forEach(([r, c]) => falling.append(block(p, row + r, col + c)));
    layer.append(falling);
    moving.push(falling.animate([{ transform: `translateY(${-(row * 100) / ROWS}%)` }, { transform: "none" }], { duration: fall, easing: "cubic-bezier(.5,0,.9,.7)", fill: "both" }));
    if (!lines.length) {
      // The real squares wait until it lands on them.
      cells.forEach((i) => moving.push(squares[i].animate([{ visibility: "hidden" }, { visibility: "hidden" }], { duration: fall })));
      moving[0].onfinish = () => falling.remove();
      return fall;
    }
    // The old board stands in for the real one until the lines have gone.
    const old = document.createElement("div");
    old.className = "layer old";
    const mine = new Set(cells);
    before.forEach((v, i) => {
      if (!v) return;
      const r = Math.floor(i / COLS), el = block(v, r, i % COLS), below = lines.filter((l) => l > r).length;
      old.append(el);
      if (mine.has(i)) moving.push(el.animate([{ visibility: "hidden" }, { visibility: "hidden" }], { duration: fall }));
      if (lines.includes(r)) moving.push(el.animate([{ opacity: 1, transform: "none", filter: "brightness(1.7)" }, { opacity: 0, transform: "scale(0.2)", filter: "brightness(1.7)" }], { duration: flash, delay: fall + (i % COLS) * (6 / speed), easing: "ease-in", fill: "forwards" }));
      else if (below) moving.push(el.animate([{ transform: "none" }, { transform: `translateY(${below * 100}%)` }], { duration: settle, delay: fall + flash, easing: "ease-in", fill: "forwards" }));
    });
    layer.prepend(old);
    const total = fall + flash + settle;
    moving.push(falling.animate([{ visibility: "visible" }, { visibility: "hidden" }], { duration: 1, delay: fall, fill: "forwards" }));
    const last = boardEl.animate([{ opacity: 1 }, { opacity: 1 }], { duration: total });
    moving.push(last);
    last.onfinish = stopMoving;
    return total;
  }

  function render() {
    if (editing) stopMoving();
    const over = isOver(), top = ranked[0], free = !editing && !auto?.on && !over, showBest = free && hints;
    const goal = new Set(showBest ? B.drop(game.board, game.queue[0], top.turn, top.col).cells : []);
    const d = free && (mine || !hints) ? B.drop(game.board, game.queue[0], at.turn, at.col) : null, ghost = new Set(d ? d.cells : []);
    squares.forEach((el, i) => {
      const v = game.board[i];
      el.className = `square${v ? ` block p${v}` : ""}${goal.has(i) ? " goal" : ""}${ghost.has(i) ? ` ghost p${game.queue[0]}` : ""}`;
      el.tabIndex = editing && i === selected ? 0 : -1;
      const where = `Row ${Math.floor(i / COLS) + 1}, column ${(i % COLS) + 1}`;
      el.setAttribute("aria-label", `${where}: ${v ? "filled" : "empty"}${goal.has(i) ? ", best place" : ""}`);
      if (editing) el.setAttribute("aria-pressed", String(!!v)); else el.removeAttribute("aria-pressed");
    });
    boardEl.classList.toggle("is-editing", editing);
    boardEl.classList.toggle("is-over", over && !editing);
    drawPiece($("now"), game.queue[0], mine ? at.turn : 0);
    drawPiece($("next"), game.queue[1], 0);
    $("doing").hidden = $("hands").hidden = editing;
    $("picker").hidden = !editing;
    $("edit").textContent = editing ? "Done" : "Edit";
    $("edit").classList.toggle("ps-btn--primary", editing);
    $("undo").disabled = !history.canUndo();
    $("best").hidden = !hints;
    $("best").disabled = over || !!auto?.on;
    $("best").textContent = over ? "No room left" : bestText(top);
    ["left", "turn", "right", "drop"].forEach((id) => { $(id).disabled = over; });
    $("status").setAttribute("aria-live", auto?.on ? "off" : "polite");
    $("status").textContent = editing ? "Set up your board" : over ? "Piled up to the top" : `${game.lines.toLocaleString("en-US")} ${game.lines === 1 ? "line" : "lines"}`;
    $("hint").textContent = editing ? "Tap squares to fill or empty them, then pick your piece and the next one."
      : over ? `That was ${game.pieces.toLocaleString("en-US")} pieces. Undo, or start over.`
        : auto?.on || !hints ? `${game.pieces.toLocaleString("en-US")} ${game.pieces === 1 ? "piece" : "pieces"} so far.`
          : d ? `Yours: ${B.describe(game.board, ranked.find((x) => x.turn === at.turn && x.col === at.col)) || "Fits."}`
            : B.describe(game.board, top);
    document.querySelectorAll("#picker [data-piece]").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.piece === game.queue[b.dataset.slot === "now" ? 0 : 1])));
    $("again").checked = again;
    $("hints").checked = hints;
  }

  function bestText({ turn, col }) {
    const w = piece().turns[turn].w;
    return `Drop it in ${w === 1 ? `column ${col + 1}` : `columns ${col + 1} ${w === 2 ? "and" : "to"} ${col + w}`}`;
  }

  function drawPiece(el, p, turn) {
    const key = `${p},${turn}`;
    if (el.dataset.shows === key) return;
    el.dataset.shows = key;
    const t = PIECES[p].turns[turn];
    el.style.setProperty("--w", t.w);
    el.style.setProperty("--h", t.h);
    el.replaceChildren(...t.cells.map(([r, c]) => block(p, r, c)));
    el.setAttribute("aria-label", `${PIECES[p].name} piece`);
  }

  /* ---------- playing by hand, and setting up a board ---------- */

  function paint(i) {
    const board = game.board.slice();
    board[i] = board[i] ? 0 : 1 + (i % 7);
    history.push(game);
    game = { ...game, board };
    save();
    think();
    render();
  }

  boardEl.addEventListener("click", (e) => {
    const el = e.target.closest(".square");
    if (!el) return;
    const i = +el.dataset.i;
    if (editing) { selected = i; paint(i); return; }
    if (isOver()) return;
    const turn = mine || !hints ? at.turn : ranked[0].turn, w = piece().turns[turn].w;
    hold(turn, (i % COLS) - Math.floor((w - 1) / 2));
  });
  Playset.grid.keys(boardEl, { cells: () => squares, cols: COLS, skip: () => false });

  $("left").addEventListener("click", () => hold(at.turn, at.col - 1));
  $("right").addEventListener("click", () => hold(at.turn, at.col + 1));
  $("turn").addEventListener("click", () => turnIt());
  $("drop").addEventListener("click", () => { auto.stop(); if (mine || !hints || !ranked[0]) dropAt(at.turn, at.col); else hold(at.turn, at.col); });
  $("best").addEventListener("click", best);
  function turnIt() {
    const turns = piece().turns, now = turns[at.turn], then = turns[(at.turn + 1) % turns.length];
    hold(at.turn + 1, at.col + Math.floor((now.w - then.w) / 2));
  }

  document.addEventListener("keydown", (e) => {
    if (editing || isOver() || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    const onButton = e.target.closest("button, a, input, summary");
    const act = { ArrowLeft: () => hold(at.turn, at.col - 1), ArrowRight: () => hold(at.turn, at.col + 1), ArrowUp: turnIt, ArrowDown: () => { auto.stop(); dropAt(at.turn, at.col); } }[e.key]
      || (!onButton && e.key === " " ? () => { auto.stop(); dropAt(at.turn, at.col); } : !onButton && e.key === "Enter" && hints ? best : null);
    if (!act) return;
    e.preventDefault();
    act();
  });

  $("undo").addEventListener("click", () => {
    if (!history.canUndo()) return;
    auto.stop();
    stopMoving();
    game = history.undo();
    save();
    think();
    render();
  });
  $("edit").addEventListener("click", () => {
    auto.stop();
    editing = !editing;
    render();
  });
  $("start-over").addEventListener("click", () => { auto.stop(); start(fresh()); });
  $("mess").addEventListener("click", () => makeMess());
  $("again").addEventListener("change", (e) => { again = e.target.checked; save(); });
  $("hints").addEventListener("change", (e) => { hints = e.target.checked; save(); render(); });

  for (const slot of ["now", "next"]) {
    $(`pick-${slot}`).innerHTML = PIECES.map((p, k) => (p ? `<button type="button" role="radio" data-slot="${slot}" data-piece="${k}" aria-label="${p.name}"><span class="mini"></span></button>` : "")).join("");
    $(`pick-${slot}`).querySelectorAll("button").forEach((b) => drawPiece(b.firstChild, +b.dataset.piece, 0));
  }
  $("picker").addEventListener("click", (e) => {
    const b = e.target.closest("[data-piece]");
    if (!b) return;
    const queue = game.queue.slice();
    queue[b.dataset.slot === "now" ? 0 : 1] = +b.dataset.piece;
    game = { ...game, queue };
    save();
    think();
    render();
  });

  window.FallingBlocks = { get game() { return game; }, get ranked() { return ranked; }, start, fresh, best, auto, makeMess };
  think();
  render();
})();
