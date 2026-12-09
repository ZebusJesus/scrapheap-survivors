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
| `js/robot.js` | `Robot` class plus movement with pushing, rotation, checkpoints and respawning |
| `js/ai.js` | How bots choose their programs (random for now) |
| `js/deck.js` | Builds the 84-card deck, shuffles it, deals hands, reshuffles discards |
| `js/engine.js` | Runs everyone's program, register by register, as a **generator** |
| `js/elements.js` | The factory floor after each register: belts, gears, lasers |
| `js/ui.js` | The hand and register slots: clicking and keyboard shortcuts |
| `js/renderer.js` | All canvas drawing, plus smooth animation. It never changes game state |
| `serve.js` | Local dev server |

## How to play (so far)

Each round you're dealt 9 cards. Click cards (or press `1`–`9`) to fill your 5 registers in order. Click a register (or press Backspace) to take a card back. Then press **Run program** (or Enter) and watch your robot carry it out. Touch checkpoints 1, 2 and 3 in order, before the three bots do, to win.

In each register, every robot's card is revealed and the **highest priority goes first**. Driving into another robot **pushes** it (and anything behind it). A wall anywhere along the line stops the whole push, and pushed robots can be shoved into pits or off the board.

After all robots have played a register, the factory floor acts, in this order:

1. **Express belts** (gold) move robots 1 square.
2. **All belts** (blue and gold) move robots 1 square. Express belts therefore move 2 per register. A belt that carries a robot round a corner turns it too.
3. **Gears** turn robots 90°: green arrow anticlockwise, red arrow clockwise.
4. **Lasers** fire. Wall lasers (dotted red lines) and every robot's forward laser hit the first robot in their path for 1 damage.
5. **Checkpoints** count.

Each point of damage means one fewer card next round, and 10 damage destroys the robot. Rebuilt robots start with 2 damage.

**Locked registers.** From 5 damage your last registers lock: at 5 damage register 5 locks, at 6 damage registers 4–5, and so on up to 9 damage, when all five are locked. A locked register keeps last round's card and you can't change it, so a bad card can haunt you. Ending a round on any checkpoint repairs 1 damage.

**Lives.** Every robot has 3 lives. Each time it's destroyed (10 damage, a pit or the board edge) it loses one, and with none left it's out of the game.

**Where you're rebuilt.** Fall into a **pit** and you go all the way **back to your starting square**. Your checkpoint progress is kept, but you have to drive back. Any other destruction (the board edge, 10 damage) rebuilds you at the last checkpoint you reached. If that square is taken, you're placed on the nearest free square.

**Winning.** Touch the last checkpoint first, or be the last robot still in the game. Run out of lives, or let a bot finish first, and you lose.

### Ideas worth noticing

- **Directions are numbers 0–3.** Turning becomes arithmetic: `(dir + 1) % 4` turns right. The `DX`/`DY` arrays convert a direction into a step on the grid.
- **Walls sit on edges, not squares.** A move is blocked if there's a wall on *our* side of the edge or on the *neighbour's* side facing back (`Board.isBlocked`).
- **Movement goes one square at a time.** A "move 3" checks walls and pits after every step, so a robot stops at the first obstacle.
- **Rules and drawing are kept apart.** `robot.js` and `board.js` know nothing about the canvas, and `renderer.js` only reads state. That split matters later when the game resolves a whole program and animates it afterwards.
- **Levels are data.** To design a new board, edit the strings in `levels.js`: `.` is floor, `O` is a pit, `1`–`9` are checkpoints, `^ > v <` are belts, `N E S W` are express belts and `L R` are gears. Lasers are a separate list.
- **The engine is a generator (`function*`).** It works out the rules from top to bottom and `yield`s an event each time something visible happens. `main.js` loops over those events with `for...of`, pausing (`await sleep(...)`) after each one, so the rules never have to know about timing or animation.
- **Animation is "where it is" vs "where it's drawn".** The game moves a robot instantly. Each frame, the renderer slides the *drawn* position a fraction of the way towards the real one, which gives a smooth glide that slows as it arrives. Destroyed robots fade and shrink out.
- **Pushing is a chain.** `moveOneSquare` first walks forward to collect every robot in the line and checks each edge for walls. Only if the whole chain can move does everyone move. "Check everything, then act" avoids half-finished moves.
- **Respawning searches in rings.** If your spawn square is taken, `respawnRobot` tries every square 1 step away, then 2, and so on (Manhattan distance), and picks the first free, safe one.
- **Belts move everyone at once.** `runConveyors` first *plans* every robot's move, then cancels the ones that clash (two robots aiming at one square, a head-on swap, or a robot in the way that isn't moving), and repeats until nothing changes. Only then does anyone move. Cancelled moves are collected and removed together, so both robots in a clash are stopped, not just the first one checked.
- **Lasers are traced, then applied.** Every beam is followed square by square (`traceBeam`) before any damage is dealt, so all lasers fire "at the same time". The beam data goes to the renderer, which flashes it briefly.
- **The numbers line up.** You're dealt `9 − damage` cards and `damage − 4` registers are locked, so from 5 damage the cards you're dealt always exactly fill the unlocked registers. Both are computed from `damage` (`handSize`, `lockedCount` in `robot.js`) rather than stored, so they can never get out of step.
- **One object holds a whole game.** Everything that changes during play lives in the `game` object in `main.js`. "Play again" just builds a new one. It's also exposed as `window.game`: press F12, open the Console, and try `game.player.damage = 6` to experiment.
- **`const` order matters.** `LOCK_DAMAGE` in `constants.js` is calculated from `HAND_SIZE`, so it must come *after* it in the file. Using a `const` before its line throws `Cannot access ... before initialization`.
- **Card data isn't copied onto every card.** Each card is just `{ id, type, priority }`. Its label, icon and movement come from `CARD_TYPES`, so changing a card type in one place changes every copy.

## Roadmap

1. ✅ Board renders and one robot is driven with the arrow keys (walls, pits, board edge, checkpoints)
2. ✅ Cards and deck: deal 9 cards, program 5 registers, run the program with animation
3. ✅ Multiple robots: card priority, pushing, destruction
4. ✅ Board elements: conveyor belts (normal and express), gears, lasers, damage
5. ✅ Respawning, locked registers, lives, a win screen
6. ⬜ AI opponents, a game log, polish

## Try this yourself

- Add a fourth checkpoint to `levels.js`. The game counts checkpoints automatically.
- Change the `DELAYS` in `main.js` to speed up or slow down how programs play out, or add a "fast" checkbox.
- Make cards draggable into registers (look up the HTML `draggable` attribute and the `dragstart`/`drop` events).
- Add a new card type to `CARD_TYPES`, such as "Move 4". What else needs to change? (Hint: nothing!)
- Make the bots a little less reckless: in `ai.js`, avoid choosing "Back Up" as the first card when the robot is on the bottom row.
- Change `ROBOT_SETUP` in `main.js` to play against 1 or 2 bots instead of 3.
- Design your own belt loop in `levels.js`: a ring of belts that carries robots round and round.
- Add a "double laser" that deals 2 damage. (Hint: give lasers in `levels.js` a `damage` value and use it in `fireLasers`.)
- Add a repair-station tile (say `+`) that repairs 2 damage instead of 1. Look at the repair step in `endOfRound`.
- Keep a best score: save the fewest rounds you've won in with `localStorage`, and show it on the win screen.
