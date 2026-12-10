# Scrapheap Survivors

*Little robots. One big junkyard. Scavenge to survive.*

Deep in the scrapheap, a few little robots are still ticking. Their batteries are fading and their gears are grinding. To keep running, each needs a set of parts, always ending with the **🧠 Brain Chip**. There's only one of each left that works, and the bigger the junkyard, the more parts you need. Program your junkbot, bolt on upgrades, and scavenge the parts in order before the other junkbots do.

A browser game built as a learning exercise. It's written in plain HTML5 Canvas and JavaScript, with no framework and no build step.

## Running it

You need [Node.js](https://nodejs.org/) installed.

```powershell
node serve.js
```

Then open http://localhost:8080.

> **Why a server?** The game uses ES modules (`<script type="module">` and `import`). For security reasons, browsers won't load modules from a `file://` path, so double-clicking `index.html` won't work. `serve.js` serves the files and also runs online games. It has no dependencies, not even a WebSocket library.

### Playing online

1. One person runs `node serve.js`. It prints the addresses to use, e.g. `on your network: http://192.168.1.20:8080`.
2. Everyone opens that address. Friends on the same Wi-Fi use the "network" address; on the computer running the server, `localhost` works too.
3. Pick **🌐 Online**, type a name, and **Create a game**. You get a 4-letter code.
4. Friends pick **Online**, type the code and **Join**. The creator picks the junkyard and bots, then presses **Start the game**. Bots take any empty seats (up to 4 robots).

Each round you have 2 minutes to program (a bot fills in for you if time runs out) and 20 seconds to decide whether to scrap an upgrade. If your connection drops or you refresh the page, a bot drives your robot until you're back, and the page rejoins automatically. Two tabs in one browser count as two players, which is handy for testing.

To play with friends over the internet, the server has to be somewhere they can reach, such as a hosting service that runs Node (Render, Fly.io, Railway…). It listens on the `PORT` environment variable.

## How to play

**Start screen.** First pick a junkyard. The board behind the start screen previews it.

| Size | Board | Parts to collect |
|---|---|---|
| Small | 10×10 | 🔋 Battery → ⚙️ Gearbox → 🧠 Brain Chip |
| Medium | 12×12 | 🔋 → ⚙️ → 📡 Antenna → 🧠 |
| Large | 16×16 | 🔋 → ⚙️ → 📡 → 💡 Light Bulb → 🧠 |

Each size has two premade yards, or pick **🎲 Random junkyard** and press **Reroll** until you like the look of one:

| Size | Premade yards |
|---|---|
| Small | Rust Patch, Spin Cycle |
| Medium | The Scrapheap, Crusher Lanes |
| Large | The Great Heap, Sludge Marsh (the hardest) |

Then pick how clever the other junkbots are:

| Difficulty | How the bots think |
|---|---|
| Easy | Know where they're going but often fumble their cards, and don't mind getting hurt. They rarely shop. |
| Normal | Plan a good route to each part, make the odd slip, and avoid the worst dangers. They buy a random upgrade they can afford. |
| Hard | Plan the best route they can, dodge lasers and pits, shove whoever is ahead, and buy upgrades wisely (even saving up). |

**Each round:**

1. Every robot earns **⚡1 power point**. Unspent points carry over.
2. The **Junk Shop** offers you 3 random upgrades you don't own yet. Buy any you can afford, any time before you press Run.
3. You're dealt 9 cards. Click cards (or press `1`–`9`) to fill your 5 registers in order. Click a register (or press Backspace) to take a card back.
4. Press **Run program** (or Enter).

In each register, every robot's card is revealed and the **highest priority goes first**. Driving into another robot **pushes** it (and anything behind it). Junk in the way stops the whole push, and pushed robots can be shoved into sludge pits or off the edge.

After all robots have played a register, the junkyard acts, in this order:

1. **Express belts** (gold) move robots 1 square.
2. **All belts** (grey and gold) move robots 1 square, so express belts move 2 per register. Belt corners turn robots too.
3. **Old gears** turn robots 90°: green arrow anticlockwise, red arrow clockwise.
4. **Lasers** fire. Busted security lasers (dotted red lines) and every robot's forward laser hit the first robot in their path.
5. **Charging pads** ⚡ give +1 power point to any robot standing on them.
6. **Parts** are picked up if they're the one you need next.

**Scrap an upgrade to block a laser.** When a laser hits you and you own any upgrades, the game pauses and asks: scrap one upgrade to block the whole hit, or take the damage. It tells you what the damage would do (fewer cards, a locked register, or falling apart). Bots can do it too: Easy bots never think of it, Normal bots only do it to avoid falling apart, and Hard bots also do it to stop a register locking.

**Damage.** Each point means one fewer card next round. From 5 damage your last registers **lock** and keep last round's card. At 10 damage you fall apart. Ending a round on a part's square repairs 1 damage.

**Lives and rebuilding.** Every robot has 3 lives. Sink into **sludge** and you're rebuilt **back at your starting square** (your parts are kept). Fall off the edge or fall apart, and you're rebuilt at the last part you collected.

**Winning.** Collect all three parts first, or be the last junkbot still ticking.

**Music and effects.** An original 80s-style chiptune, "Scrap Metal Shuffle", starts on your first click. Short synthesized effects mark cards, movement, board elements, damage, charging, parts, purchases, rebuilds, and wins. Use the 🔊 button (or press `M`) to mute sound and the slider to change the volume. Both are remembered next time. Reduced Motion disables shake and flashes and limits particles, and it follows the operating system preference unless changed in the header.

## Upgrades

Everything you've bought is listed under **Your upgrades** in the Junk Shop panel, with what it does.

| Upgrade | Kind | Cost | Effect |
|---|---|---|---|
| 🛡️ Scrap Armour | Defence | ⚡4 | Ignore the first point of damage each register |
| 🧲 Magnet Boots | Defence | ⚡3 | Other robots can't push you |
| 🔧 Repair Kit | Defence | ⚡3 | Repair 1 extra damage every round |
| 💥 Double Laser | Weapon | ⚡4 | Your laser deals 2 damage |
| 🔙 Rear Laser | Weapon | ⚡3 | You also fire backwards |
| 🐏 Ram Plate | Weapon | ⚡2 | Robots you push take 1 damage |
| 🚀 Hover Jets | Movement | ⚡5 | Float over sludge pits |
| 🧭 Gyro Stabiliser | Movement | ⚡2 | Gears and belt corners don't turn you |
| 💾 Extra Memory | Brains | ⚡4 | 1 extra card every round |
| ⏱️ Overclock Chip | Brains | ⚡2 | +100 priority on every card |

## Project layout

| File | What it does |
|---|---|
| `index.html` | Page structure: canvas, start/game-over screens, program area, shop, side panel |
| `css/style.css` | The rusty junkyard look |
| `js/main.js` | The page: start screen, lobby, and showing whatever the referee says happened |
| `js/host.js` | `GameHost`, the referee: the round loop (power → shop → deal → program → run → clean up), checking every player request |
| `js/local.js` | Solo games: runs a `GameHost` right in the browser |
| `js/online.js` | Online games: the WebSocket connection to the server, with reconnecting |
| `js/constants.js` | Directions, tiles, belts, damage and power rules, card types |
| `js/levels.js` | The premade junkyards, map sizes, story and part names, stored as **data** |
| `js/mapgen.js` | Builds random junkyards and checks they're playable |
| `js/random.js` | A seeded random number generator |
| `js/board.js` | `Board` class: what's on each square, and whether junk blocks a move |
| `js/robot.js` | `Robot` class plus movement, pushing, damage, upgrades checks, respawning |
| `js/deck.js` | Builds the 84-card deck, shuffles it, deals hands, reshuffles discards |
| `js/engine.js` | Runs everyone's program, register by register (`runRegister`), as a **generator** |
| `js/elements.js` | The junkyard after each register: belts, gears, lasers |
| `js/upgrades.js` | The upgrade catalogue and the shop (offers, buying) |
| `js/ai.js` | Bot brains: difficulty levels, planning programs, route maps, shopping |
| `scripts/bots.js` | `npm run bots`: bots play each other with no screen, to measure how well they do |
| `js/ui.js` | The hand and register slots: clicking and keyboard shortcuts |
| `js/shop-ui.js` | The Junk Shop panel |
| `js/music.js` | A tiny "sound chip" and sequencer that plays the music live with the Web Audio API |
| `js/song.js` | The soundtrack, written as data: chords, melody, drum patterns |
| `js/renderer.js` | All canvas drawing and animation. It never changes game state |
| `serve.js` | The server: serves the files and accepts WebSocket connections at `/ws` |
| `server/websocket.js` | A from-scratch WebSocket server: the handshake and reading/writing frames |
| `server/rooms.js` | Rooms, codes, the lobby, rejoining, and running a `GameHost` for each online game |

## Ideas worth noticing

- **Directions are numbers 0–3.** Turning becomes arithmetic: `(dir + 1) % 4` turns right. The `DX`/`DY` arrays convert a direction into a step on the grid.
- **Walls sit on edges, not squares.** A move is blocked if there's junk on *our* side of the edge or on the *neighbour's* side facing back (`Board.isBlocked`).
- **Rules and drawing are kept apart.** `robot.js`, `board.js`, `engine.js` and `elements.js` know nothing about the canvas, and `renderer.js` only reads state. That split is also what lets the bots run the real rules "in their head" (see below).
- **Levels are data.** To design a new yard, edit the strings in `levels.js`: `.` dirt, `O` sludge, `1`–`9` parts, `P` charging pad, `^ > v <` belts, `N E S W` express belts, `L R` gears. Lasers, junk walls, starts, parts and the story are separate lists.
- **The engine is a generator (`function*`).** It works out the rules from top to bottom and `yield`s an event each time something visible happens. `main.js` loops over those events, pausing after each one, so the rules never have to know about timing or animation. (`host.js` does the looping; `main.js` only animates.)
- **Random maps: generate, then test.** `mapgen.js` throws down parts, sludge, belts, gears, pads, junk and lasers at random, then runs a breadth-first search from every start. If any part can't be reached, it throws the yard away and tries again. That's far simpler than a generator that's never wrong. The same seed always builds the same yard, so "Random junkyard #4321" can be rebuilt exactly.
- **Parts are named by counting.** A level only has digits on its map. `Board` counts them and asks `partsFor(count)` for names, so a yard with 5 parts automatically gets five, ending with the Brain Chip.
- **Bots think by simulating.** `ai.js` copies the robots (`robot.clone()`) and runs the *same* engine on the copies, one register at a time (`runRegister`). For register 1 it tries each *different* kind of card in its hand, then from each result each kind left for register 2, and so on: a **tree search** over every sensibly different program. Because the rules and the drawing are separate, the engine runs instantly with no animation. A bot's whole round of thinking takes a few hundredths of a second.
- **Route maps: breadth-first search over squares *and* facings.** To score "how many cards do I still need?", `ai.js` plays every kind of card from every square, facing every way, with the real engine, so it knows about junk, sludge, belts and gears. Then it searches backwards from the part: squares one card away, then two, and so on. Facing matters: a robot pointing the wrong way needs a turn card first. Each map is worked out once per part and cached.
- **Measure, don't guess.** `npm run bots` plays bot-only games with no screen and no pauses, and prints wins, parts and wrecks per seat, e.g. `npm run bots -- 40 hard easy` or `npm run bots -- 20 normal --solo`. Run it before and after changing `ai.js`.
- **A generator can ask a question.** `yield` doesn't only send events out: `const answer = yield { type: "choose" }` pauses the engine until the caller runs `program.next(answer)`. That's how a laser hit asks "scrap an upgrade?" in `fireLasers`. `host.js` steps through the program with `next()` by hand (not `for...of`) so it can pass answers back, and `await`s the player's answer while the game waits. Bots imagining programs never pass an answer back, so in their heads they always take the damage.
- **Upgrades are flags, effects live with the rules.** Owning an upgrade just puts its id in `robot.upgrades` (a `Set`). Each rule checks for it where it matters, e.g. `robot.has("hover")` in `fallsIntoPit`. The catalogue in `upgrades.js` lists where each effect lives.
- **All damage goes through one function.** `damageRobot` in `robot.js` handles Scrap Armour and falling apart, whether the damage came from a laser or a Ram Plate. One place to change, one place to get right.
- **Seeded randomness for art.** The dirt specks and junk scraps use a *seeded* random generator, so they come out the same every frame instead of flickering. The static floor is painted once onto a hidden canvas and copied each frame (`drawImage`), which is much faster than redrawing it.
- **Belts are drawn from their neighbours.** A belt square only stores its direction. To draw joined-up belts, `Board.beltFeeds` looks at the four neighbours to see which belts point into it: one from behind means a straight piece, one from the side means a curved bend with a turn arrow (green turns you left, red turns you right, like the gears). The rule in `elements.js` agrees: a belt that carries you onto a belt pointing a different way turns you.
- **Pushing is a chain; belts move everyone at once.** Both work out the whole move first, then cancel anything blocked, and only then move anyone. "Check everything, then act" avoids half-finished moves.
- **The numbers line up.** You're dealt `9 − damage` cards and `damage − 4` registers lock, so from 5 damage your cards exactly fill the open registers. Both are *computed* from `damage`, never stored, so they can't get out of step.
- **The referee and the screen are separate.** `GameHost` (`host.js`) owns the real game. The page only ever *asks* ("here's my program", "buy Magnet Boots") and *shows* what the host says happened. Solo games run the host in your browser; online games run the very same host on the server. Because of this split, online multiplayer needed no changes to the rules at all.
- **Messages are plain JSON.** Everything between page and referee is an object like `{ type: "buy", upgrade: "hover" }`. Robots can't be sent as JSON, so events name robots by seat number instead. Even solo games turn each message into JSON text and back, so if solo works, the online messages work too.
- **Never trust the client.** Anyone can type into their browser's console, so the server checks everything: programs must use cards from *your* hand, purchases must be on offer and affordable, names are cleaned, huge messages are refused. Each player is only sent their own hand. Try `game.robots[game.you].power = 20` in the console: the shop lights up, but the referee says no.
- **A WebSocket is an upgraded HTTP request.** The browser asks for `/ws` with `Upgrade: websocket`; the server proves it understands by hashing the browser's key with a fixed string (SHA-1, then base64). After that, the connection carries small "frames" both ways. Frames from the browser are masked (XOR-ed with 4 random bytes), and `websocket.js` undoes that.
- **Rejoining with a token.** When you join a room the server gives you a secret random token, kept in `sessionStorage`. After a refresh or drop the page sends the room code and token, and the server hands your seat back. Meanwhile your robot isn't paused: a bot plays it.
- **The game you see is a copy.** `game` in `main.js` (also `window.game`) is the page's copy of what the referee has told it, updated in place so robots glide smoothly between positions.
- **Music without audio files.** `music.js` builds every sound from simple waves, like an 80s console: pulse waves (made with a `PeriodicWave` from their harmonics) for the tune, a triangle wave for the bass, and filtered white noise for the drums. Each note goes through a gain "envelope" so it fades in and out without clicking.
- **Look-ahead scheduling.** JavaScript timers are a bit late and wobbly, but the audio clock is exact. So a timer wakes up every 25 ms and books the next 0.15 seconds of notes at their exact audio-clock times. The timer can be late; the notes are always on the beat.
- **A song is data too.** `song.js` stores the melody as text like `"E5 - - . A5 - G5 -"` and only the chord *names* for each bar. The bass line, arpeggios and drums are generated from the chords, so changing `["Am", "F", "C", "G"]` re-harmonises the whole section.
- **`localStorage` remembers settings.** Your last difficulty is saved in the browser and selected next time.

## History

1. ✅ Board renders and one robot is driven with the arrow keys
2. ✅ Cards and deck: program 5 registers, animated execution
3. ✅ Multiple robots: priority, pushing, destruction
4. ✅ Board elements: conveyor belts, gears, lasers, damage
5. ✅ Locked registers, lives, game-over screens; sludge sends you back to the start
6. ✅ Scrapheap Survivors: junkyard theme, power points, charging pads, upgrades shop, bot difficulty levels
7. ✅ Small, medium and large junkyards: six premade maps plus a random map generator; more parts on bigger maps
8. ✅ Owned-upgrades list, scrapping an upgrade to block a hit, and a chiptune soundtrack
9. ✅ Online multiplayer: rooms with codes, a lobby, a referee on the server, timers and rejoining

## Try this yourself

- Invent a new upgrade, such as "Tow Hook" (pull a robot behind you) or "Shield Generator". Add it to `UPGRADES`, then check `robot.has("yourId")` wherever its effect belongs.
- Design your own junkyard: copy a level in `levels.js`, give it a new `id` and `name`, and it appears in the map list for its size.
- Add an "Extra large" size (20×20, 6 parts) to `MAP_SIZES`. What else needs to change? (Hint: very little.)
- Let players type in a seed number on the start screen, to share random yards with friends.
- Make the generator build belt *loops*, like the ring in Spin Cycle.
- Make Hard bots even smarter: in `scoreProgram`, give a bonus for ending next to an opponent they can laser.
- Change the `DELAYS` in `host.js`, or add a "fast" checkbox.
- Add chat to online games: a new `chat` message in `rooms.js` that gets sent to everyone in the room. (Remember: never trust the client! Limit its length.)
- Let the room creator change the time limits in the lobby (see `LIMITS` in `rooms.js`).
- Write your own section in `song.js` (a "C" section with new chords) and add it to `ORDER`. Or change `TEMPO` and hear the difference.
- Add sound effects: a "zap" when lasers fire or a "clunk" when a robot is pushed. Reuse `tone()` and `noiseHit()` in `music.js` and call them from `onEvent` in `main.js`.
- Make cards draggable into registers (the HTML `draggable` attribute and the `dragstart`/`drop` events).
- Keep a best score: save the fewest rounds you've won in with `localStorage`, and show it on the win screen.
