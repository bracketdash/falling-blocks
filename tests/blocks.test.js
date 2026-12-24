// Falling blocks: the rules, the judging, and how long it lasts. Run from the app's folder: npm test
const B = require("../blocks.js");
const { check, eq, section, done } = require("./check.js").suite();
const { ROWS, COLS, PIECES } = B;

const seeded = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const board = (...rows) => [...new Array((ROWS - rows.length) * COLS).fill(0), ...rows.join("").split("").map((c) => (c === "." ? 0 : 1))];

section("Pieces", () => {
  eq("seven, four squares each", PIECES.slice(1).map((p) => p.turns.every((t) => t.cells.length === 4)), Array(7).fill(true));
  eq("with this many different turns", PIECES.slice(1).map((p) => `${p.name}${p.turns.length}`), ["I2", "O1", "T4", "S2", "Z2", "J4", "L4"]);
  const rand = seeded(3);
  check("each bag has all seven", Array.from({ length: 50 }, () => B.bag(rand).sort().join()).every((b) => b === "1,2,3,4,5,6,7"));
});

/** The slow, plain way: slide the piece down a square at a time, looking at every square. */
function plainDrop(b, p, turnNo, col) {
  const t = PIECES[p].turns[turnNo];
  const free = (row) => t.cells.every(([r, c]) => row + r < ROWS && col + c < COLS && !b[(row + r) * COLS + col + c]);
  if (!free(0)) return null;
  let row = 0;
  while (free(row + 1)) row++;
  const rows = [];
  for (let r = 0; r < ROWS; r++) rows.push(b.slice(r * COLS, r * COLS + COLS));
  t.cells.forEach(([r, c]) => { rows[row + r][col + c] = p; });
  const kept = rows.filter((r) => r.some((v) => !v));
  while (kept.length < ROWS) kept.unshift(new Array(COLS).fill(0));
  return kept.flat();
}
function plainHoles(b) {
  let n = 0;
  for (let c = 0; c < COLS; c++) { let covered = false; for (let r = 0; r < ROWS; r++) { if (b[r * COLS + c]) covered = true; else if (covered) n++; } }
  return n;
}

section("Dropping", () => {
  const rand = seeded(9), bad = [];
  let n = 0, cleared = 0;
  for (let g = 0; g < 25; g++) {
    let b = g % 2 ? B.mess(10, rand) : B.empty();
    for (let k = 0; k < 60; k++) {
      const p = 1 + Math.floor(rand() * 7), list = B.drops(B.masksOf(b), p);
      if (!list.length) break;
      for (const d of list) {
        const got = B.drop(b, p, d.turn, d.col), want = plainDrop(b, p, d.turn, d.col);
        n++;
        if (JSON.stringify(got.board) !== JSON.stringify(want)) bad.push("board");
        if (JSON.stringify(B.masksOf(got.board)) !== JSON.stringify(d.masks)) bad.push("masks");
        if (got.lines.length !== d.lines || got.row !== d.row) bad.push("lines");
        if (B.holes(d.masks) !== plainHoles(want)) bad.push("holes");
      }
      const d = k % 3 ? B.rank(b, p)[0] : list[Math.floor(rand() * list.length)], got = B.drop(b, p, d.turn, d.col);
      cleared += got.lines.length;
      b = got.board;
    }
  }
  eq("the same as the plain way", bad.slice(0, 3), []);
  check("(and that was tried enough)", n > 10000 && cleared > 100, `${n}, ${cleared}`);
  eq("nowhere to drop on a full board", B.rank(new Array(ROWS * COLS).fill(0).map((_, i) => (i % COLS ? 1 : 0)), 2), []);
});

section("The best place", () => {
  const four = B.rank(board("#########.", "#########.", "#########.", "#########."), 1)[0];
  eq("an I down the well clears four", [four.turn, four.col, four.lines], [1, 9, 4]);
  eq("in words", B.describe(board("#########.", "#########.", "#########.", "#########."), four), "Clears four lines at once!");
  const o = B.rank(board("####..####"), 2)[0];
  eq("an O fills a gap of two", [o.col, o.lines], [4, 1]);
  eq("and a poor drop says so", B.describe(board("#........."), B.drops(B.masksOf(board("#.........")), 2).find((d) => d.col === 0)), "Leaves a hole. The pile gets 2 rows higher.");
});

section("A mess", () => {
  const rand = seeded(21), all = Array.from({ length: 200 }, () => B.mess(12, rand));
  check("twelve rows, none of them full, with holes", all.every((b) => { const m = B.masksOf(b); return B.height(m) === 12 && m.every((x) => x !== 1023) && B.holes(m) > 5; }));
  check("and every row has something in it", all.every((b) => B.masksOf(b).slice(8).every(Boolean)));
});

section("Lasting", () => {
  const rand = seeded(5);
  let b = B.empty(), queue = [...B.bag(rand), ...B.bag(rand)], lines = 0, n = 0, highest = 0;
  for (; n < 6000; n++) {
    if (queue.length < 3) queue.push(...B.bag(rand));
    const p = queue.shift(), top = B.rank(b, p, queue[0])[0];
    if (!top) break;
    const d = B.drop(b, p, top.turn, top.col);
    lines += d.lines.length;
    b = d.board;
    highest = Math.max(highest, B.height(B.masksOf(b)));
  }
  eq("6,000 pieces without losing", n, 6000);
  console.log(`  ${lines} lines, never higher than ${highest} rows`);
  const digs = [];
  for (let g = 0; g < 12; g++) {
    b = B.mess(12, rand);
    let k = 0;
    for (; k < 600 && B.holes(B.masksOf(b)); k++) {
      if (queue.length < 3) queue.push(...B.bag(rand));
      const p = queue.shift(), top = B.rank(b, p, queue[0])[0];
      if (!top) { k = 9999; break; }
      b = B.drop(b, p, top.turn, top.col).board;
    }
    digs.push(k);
  }
  check("and it digs itself out of a mess every time", digs.every((k) => k < 600), digs.join());
  console.log(`  ${digs.sort((a, c) => a - c)[6]} pieces to do it, usually`);
});

done();
