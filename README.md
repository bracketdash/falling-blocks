# Falling Blocks

The falling blocks game with no clock, a hint for every piece, and a player that can keep going more or less forever.

1. Go here: https://bracketdash.github.io/falling-blocks/
2. Tap **Auto** to watch it play. The arrow at the top right makes it go faster.
3. Tap **Make a mess** to give it a pile full of holes, and watch it dig itself out. Turn on **Make another mess once it's tidy** to keep that going.
4. To play yourself, tap the board to move your piece there, or use the arrows. **Turn** turns it and **Drop** lets it go. Pieces wait until you're ready. With a keyboard, the arrow keys do it all: up turns the piece and down drops it. Undo takes back a drop.
5. The dashed outline is the best place for the piece, with a line that says what it does. The blue button drops it there. Turn off **Show hints** to play on your own.
6. Playing somewhere else? Tap **Edit** to copy in your board, your piece and the next one.

Your game is saved in your browser.

## How it works

For each piece it tries every turn in every column, then every way the next piece could follow, and picks the pair that leaves the best board. It judges a board by six things: how high the piece landed, how much it cleared, how ragged the rows and the columns are, holes, and how deep the gaps between columns are. The six come from Pierre Dellacherie's player from 2003, and how much each one counts was worked out by [Islam El-Ashi](https://imake.ninja/el-tetris-an-improvement-on-pierre-dellacheries-algorithm/).

Pieces come in bags of all seven in a random order, so none stays away for long. Played that way it never lost in 350,000 pieces, 280,000 of them starting from a mess. Digging out of the 12 rows this page makes takes it about 93 pieces.

It only drops pieces straight down: it won't slide or spin one in under an overhang at the last moment, and neither can you. It also plays to survive, not for points, so it takes lines as they come instead of saving up for four at once.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the Auto button, the help window and the light / dark / system switch. Its utils plugin saves the game and moves around the board with the arrow keys. Both load from jsDelivr, and the switch for how fast the pieces move comes from [Hatchlings](https://github.com/bracketdash/hatchlings). The rest of the folder is the page, `app.js` (the page's code), `blocks.js` (the rules and the judging) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/blocks.test.js` checks thousands of drops against a slow, plain copy of the rules, that it finds the obvious best places, that it lasts 6,000 pieces, and that it digs itself out of a dozen messes. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
