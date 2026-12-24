/*
 * Falling blocks: the rules, and how to judge a place to drop a piece. No page access, so it works in Node too.
 *
 * A board is 20 rows of 10, top first, as a flat array: 0 for empty, or 1 to 7 for the piece a square came from.
 * For thinking, it becomes 20 numbers, one bit for each square of a row.
 */
(function (root) {
  "use strict";

  const ROWS = 20, COLS = 10, FULL = (1 << COLS) - 1;

  // Each piece as it comes in, then turned to the right.
  const SHAPES = [
    ["I", ["1111"]],
    ["O", ["11", "11"]],
    ["T", ["010", "111"]],
    ["S", ["011", "110"]],
    ["Z", ["110", "011"]],
    ["J", ["100", "111"]],
    ["L", ["001", "111"]],
  ];
  const turn = (rows) => [...rows[0]].map((_, c) => rows.map((row) => row[c]).reverse().join(""));

  /** The seven pieces, 1 to 7: { name, turns: [{ rows, w, h, masks, cells, bottom }] }, without turns that look the same. */
  const PIECES = [null, ...SHAPES.map(([name, rows]) => {
    const turns = [];
    for (let k = 0; k < 4; k++, rows = turn(rows)) {
      if (turns.some((t) => t.rows.join() === rows.join())) break;
      const cells = rows.flatMap((row, r) => [...row].flatMap((x, c) => (x === "1" ? [[r, c]] : [])));
      turns.push({ rows, w: rows[0].length, h: rows.length, cells, masks: rows.map((row) => [...row].reduce((m, x, c) => m | (x === "1" ? 1 << c : 0), 0)) });
    }
    return { name, turns };
  })];

  const masksOf = (board) => Array.from({ length: ROWS }, (_, r) => { let m = 0; for (let c = 0; c < COLS; c++) if (board[r * COLS + c]) m |= 1 << c; return m; });
  const empty = () => new Array(ROWS * COLS).fill(0);

  /** Is there room for a piece with its corner at this row and column? */
  function room(masks, t, row, col) {
    if (col < 0 || col + t.w > COLS || row < 0 || row + t.h > ROWS) return false;
    for (let r = 0; r < t.h; r++) if (masks[row + r] & (t.masks[r] << col)) return false;
    return true;
  }

  /** The row it comes to rest on when dropped down this column, or -1 if there's no room at the top. */
  function landing(masks, t, col) {
    if (!room(masks, t, 0, col)) return -1;
    let row = 0;
    while (room(masks, t, row + 1, col)) row++;
    return row;
  }

  /** Drop a piece: { board, row, cells, lines (the full rows, as they were numbered), before (the board with them still in) } or null. */
  function drop(board, piece, turnNo, col) {
    const t = PIECES[piece].turns[turnNo], row = landing(masksOf(board), t, col);
    if (row < 0) return null;
    const before = board.slice(), cells = t.cells.map(([r, c]) => (row + r) * COLS + col + c);
    cells.forEach((i) => { before[i] = piece; });
    const lines = [];
    for (let r = 0; r < ROWS; r++) if (before.slice(r * COLS, r * COLS + COLS).every(Boolean)) lines.push(r);
    const kept = [];
    for (let r = 0; r < ROWS; r++) if (!lines.includes(r)) kept.push(...before.slice(r * COLS, r * COLS + COLS));
    return { board: [...new Array(lines.length * COLS).fill(0), ...kept], row, cells, lines, before };
  }

  /* ---------- judging a drop ---------- */

  const bits = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };

  /** Empty squares with something above them. */
  function holes(masks) {
    let above = 0, n = 0;
    for (const m of masks) { n += bits(above & ~m); above |= m; }
    return n;
  }
  const height = (masks) => { const r = masks.findIndex(Boolean); return r < 0 ? 0 : ROWS - r; };

  /**
   * How good a board looks after a drop, by the six things Pierre Dellacherie's player looked at, with the
   * weights Islam El-Ashi found: how high the piece landed, squares of its own it cleared, how ragged the rows and
   * the columns are, holes, and how deep the wells are.
   */
  function judge(masks, t, row, cleared, own) {
    let rowTurns = 0, colTurns = 0, wells = 0;
    for (let r = 0; r < ROWS; r++) {
      const m = masks[r];
      const walled = (m << 1) | 1 | (1 << (COLS + 1));
      if (m) rowTurns += bits((walled ^ (walled >> 1)) & ((1 << (COLS + 1)) - 1));
      else rowTurns += 2;
      colTurns += bits((r ? masks[r - 1] : 0) ^ m);
    }
    colTurns += bits(masks[ROWS - 1] ^ FULL);
    for (let c = 0; c < COLS; c++) {
      let deep = 0;
      for (let r = 0; r < ROWS; r++) {
        const m = masks[r], open = !((m >> c) & 1);
        const left = c === 0 || (m >> (c - 1)) & 1, right = c === COLS - 1 || (m >> (c + 1)) & 1;
        if (open && left && right) wells += ++deep;
        else deep = 0;
      }
    }
    const landed = ROWS - row - t.h + (t.h - 1) / 2 + 1;
    return -4.500158825082766 * landed + 3.4181268101392694 * cleared * own - 3.2178882868487753 * rowTurns
      - 9.348695305445199 * colTurns - 7.899265427351652 * holes(masks) - 3.3855972247263626 * wells;
  }

  /** Every way to drop a piece: [{ turn, col, row, lines, masks, score }]. */
  function drops(masks, piece) {
    const out = [];
    PIECES[piece].turns.forEach((t, turnNo) => {
      for (let col = 0; col + t.w <= COLS; col++) {
        const row = landing(masks, t, col);
        if (row < 0) continue;
        const next = masks.slice();
        let lines = 0, own = 0;
        for (let r = 0; r < t.h; r++) next[row + r] |= t.masks[r] << col;
        for (let r = 0; r < t.h; r++) {
          if (next[row + r] !== FULL) continue;
          next.splice(row + r, 1);
          next.unshift(0);
          lines++;
          own += bits(t.masks[r]);
        }
        out.push({ turn: turnNo, col, row, lines, masks: next, score: judge(next, t, row, lines, own) });
      }
    });
    return out;
  }

  /** The ways to drop a piece, best first, looking one piece ahead when the next one is known. */
  function rank(board, piece, next = 0) {
    const list = drops(masksOf(board), piece);
    if (next) for (const d of list) {
      const after = drops(d.masks, next);
      d.score += after.length ? Math.max(...after.map((a) => a.score)) : -1e6; // nowhere to go
    }
    return list.sort((a, b) => b.score - a.score);
  }

  /** What a drop does, in words. */
  function describe(board, d) {
    const was = masksOf(board), before = holes(was), after = holes(d.masks), up = height(d.masks) - height(was);
    const out = [];
    if (d.lines) out.push(d.lines === 1 ? "Clears a line." : d.lines === 4 ? "Clears four lines at once!" : `Clears ${["", "", "two", "three"][d.lines]} lines.`);
    if (after > before) out.push(after - before === 1 ? "Leaves a hole." : `Leaves ${after - before} holes.`);
    else if (after < before) out.push(before - after === 1 ? "Opens up a hole." : `Opens up ${before - after} holes.`);
    else if (!d.lines) out.push("Fits without a hole.");
    if (up > 0 && !d.lines) out.push(`The pile gets ${up === 1 ? "one row" : `${up} rows`} higher.`);
    return out.join(" ");
  }

  /** All seven pieces in a random order: the next ones to come, so no piece stays away for long. */
  function bag(random = Math.random) {
    const out = [1, 2, 3, 4, 5, 6, 7];
    for (let i = 6; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }

  /** A mess to dig out of: `rows` rows at the bottom with gaps here and there, never a full one or a loose square on top. */
  function mess(rows = 10, random = Math.random) {
    const board = empty();
    let under = FULL;
    for (let r = ROWS - 1; r >= ROWS - rows; r--) {
      const thin = r < ROWS - rows + 3;
      let m = 0;
      while (!m || m === FULL || !(m & under)) {
        m = 0;
        for (let c = 0; c < COLS; c++) if (random() < (thin ? 0.5 : 0.72)) m |= 1 << c;
      }
      if (thin) m &= under; // the top is a skyline, not floating squares
      if (!m) m = under & -under;
      if (m === FULL) m &= ~1;
      for (let c = 0; c < COLS; c++) if ((m >> c) & 1) board[r * COLS + c] = 1 + Math.floor(random() * 7);
      under = m;
    }
    return board;
  }

  const isBoard = (b) => Array.isArray(b) && b.length === ROWS * COLS && b.every((v) => Number.isInteger(v) && v >= 0 && v <= 7);

  const Blocks = { ROWS, COLS, PIECES, empty, masksOf, room, landing, drop, drops, rank, describe, holes, height, bag, mess, isBoard };
  if (typeof module !== "undefined" && module.exports) module.exports = Blocks;
  else root.Blocks = Blocks;
})(typeof window !== "undefined" ? window : globalThis);
