# Gearbot Gauntlet

A browser game, built as a learning exercise, about programming factory robots to race between checkpoints. It's written in plain HTML5 Canvas and JavaScript, with no framework and no build step.

## Running it

You need [Node.js](https://nodejs.org/) installed.

```powershell
node serve.js
```

Then open http://localhost:8080.

> **Why a server?** The game uses ES modules (`<script type="module">` and `import`). For security reasons, browsers won't load modules from a `file://` path, so double-clicking `index.html` won't work. `serve.js` is a ~50-line static file server with no dependencies.

## Project layout

| File | What it does |
|---|---|
| `index.html` | Page structure: the canvas plus the side panel |
| `css/style.css` | Styles |
| `js/main.js` | Entry point and round loop: deal → program → run → clean up → next round |
| `js/constants.js` | Directions, turning helpers, tile characters, card types |
| `js/levels.js` | Board layouts stored as **data** (strings plus a wall list) |
| `js/board.js` | `Board` class: what's on each square, and whether a wall blocks a move |
| `js/robot.js` | `Robot` class plus single-step movement, rotation and checkpoint rules |
| `js/deck.js` | Builds the 84-card deck, shuffles it, deals hands, reshuffles discards |
| `js/engine.js` | Runs everyone's program, register by register, as a **generator** |
| `js/ui.js` | The hand and register slots: clicking and keyboard shortcuts |
| `js/renderer.js` | All canvas drawing, plus smooth animation. It never changes game state |
| `serve.js` | Local dev server |

## How to play (so far)

Each round you're dealt 9 cards. Click cards (or press `1`–`9`) to fill your 5 registers in order. Click a register (or press Backspace) to take a card back. Then press **Run program** (or Enter) and watch your robot carry it out. Touch checkpoints 1, 2 and 3 in order to win.

### Ideas worth noticing

- **Directions are numbers 0–3.** Turning becomes arithmetic: `(dir + 1) % 4` turns right. The `DX`/`DY` arrays convert a direction into a step on the grid.
- **Walls sit on edges, not squares.** A move is blocked if there's a wall on *our* side of the edge or on the *neighbour's* side facing back (`Board.isBlocked`).
- **Movement goes one square at a time.** A "move 3" checks walls and pits after every step, so a robot stops at the first obstacle.
- **Rules and drawing are kept apart.** `robot.js` and `board.js` know nothing about the canvas, and `renderer.js` only reads state. That split matters later when the game resolves a whole program and animates it afterwards.
- **Levels are data.** To design a new board, edit the strings in `levels.js`: `.` is floor, `O` is a pit and `1`–`9` are checkpoints.
- **The engine is a generator (`function*`).** It works out the rules from top to bottom and `yield`s an event each time something visible happens. `main.js` loops over those events with `for...of`, pausing (`await sleep(...)`) after each one, so the rules never have to know about timing or animation.
- **Animation is "where it is" vs "where it's drawn".** The game moves a robot instantly. Each frame, the renderer slides the *drawn* position a fraction of the way towards the real one, which gives a smooth glide that slows as it arrives. Destroyed robots fade and shrink out.
- **Card data isn't copied onto every card.** Each card is just `{ id, type, priority }`. Its label, icon and movement come from `CARD_TYPES`, so changing a card type in one place changes every copy.

## Roadmap

1. ✅ Board renders and one robot is driven with the arrow keys (walls, pits, board edge, checkpoints)
2. ✅ Cards and deck: deal 9 cards, program 5 registers, run the program with animation
3. ⬜ Multiple robots: card priority, pushing, destruction
4. ⬜ Board elements: conveyor belts (normal and express), gears, lasers, damage
5. ⬜ Respawning, locked registers, lives, a win screen
6. ⬜ AI opponents, a game log, polish

## Try this yourself

- Add a fourth checkpoint to `levels.js`. The game counts checkpoints automatically.
- Change the `DELAYS` in `main.js` to speed up or slow down how programs play out, or add a "fast" checkbox.
- Make cards draggable into registers (look up the HTML `draggable` attribute and the `dragstart`/`drop` events).
- Add a new card type to `CARD_TYPES`, such as "Move 4". What else needs to change? (Hint: nothing!)
