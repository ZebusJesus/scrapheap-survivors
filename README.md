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
| `js/main.js` | Entry point. Builds the game objects and wires up the keyboard |
| `js/constants.js` | Directions, turning helpers, tile characters, tile size |
| `js/levels.js` | Board layouts stored as **data** (strings plus a wall list) |
| `js/board.js` | `Board` class: what's on each square, and whether a wall blocks a move |
| `js/robot.js` | `Robot` class plus move, rotate and checkpoint rules |
| `js/renderer.js` | All canvas drawing. It never changes game state |
| `serve.js` | Local dev server |

### Ideas worth noticing

- **Directions are numbers 0–3.** Turning becomes arithmetic: `(dir + 1) % 4` turns right. The `DX`/`DY` arrays convert a direction into a step on the grid.
- **Walls sit on edges, not squares.** A move is blocked if there's a wall on *our* side of the edge or on the *neighbour's* side facing back (`Board.isBlocked`).
- **Movement goes one square at a time.** A "move 3" checks walls and pits after every step, so a robot stops at the first obstacle.
- **Rules and drawing are kept apart.** `robot.js` and `board.js` know nothing about the canvas, and `renderer.js` only reads state. That split matters later when the game resolves a whole program and animates it afterwards.
- **Levels are data.** To design a new board, edit the strings in `levels.js`: `.` is floor, `O` is a pit and `1`–`9` are checkpoints.

## Roadmap

1. ✅ Board renders and one robot is driven with the arrow keys (walls, pits, board edge, checkpoints)
2. ⬜ Cards and deck: deal 9 cards, program 5 registers, run the program with animation
3. ⬜ Multiple robots: card priority, pushing, destruction
4. ⬜ Board elements: conveyor belts (normal and express), gears, lasers, damage
5. ⬜ Respawning, locked registers, lives, a win screen
6. ⬜ AI opponents, a game log, polish

## Try this yourself

- Add a fourth checkpoint to `levels.js`. The game counts checkpoints automatically.
- Add a `U` key that does a U-turn (`rotateRobot(robot, "uturn")` already exists).
- Make a second level and add a key that switches between levels.
