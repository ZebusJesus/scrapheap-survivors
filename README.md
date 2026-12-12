# Scrapheap Survivors

*Little robots. One big junkyard. Scavenge to survive.*

Deep in the scrapheap, a few little robots are still ticking. Their batteries are fading and their gears are grinding. To keep running, each needs a set of parts, always ending with the **🧠 Brain Chip**. The parts are scattered around the yard, and the bigger the junkyard, the more parts you need. Program your junkbot, bolt on upgrades, and scavenge them all, in order, before the other junkbots do.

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

Each round you have 60 seconds to program (a bot fills in for you if time runs out) and 20 seconds to decide whether to scrap an upgrade. If your connection drops or you refresh the page, a bot drives your robot until you're back, and the page rejoins automatically. Two tabs in one browser count as two players, which is handy for testing.

To play with friends over the internet, the server has to be somewhere they can reach, such as a hosting service that runs Node (Render, Fly.io, Railway…). It listens on the `PORT` environment variable.

## How to play

**New here?** A short slide tutorial opens on your first visit. Skip it any time, and watch it again from **❓ How to play** or the start screen.

**Start screen.** First pick a junkyard. The board behind the start screen previews it.

| Size | Board | Parts to collect |
|---|---|---|
| Small | 14×14 | 🔋 Battery → ⚙️ Gearbox → 🧠 Brain Chip |
| Medium | 18×18 | 🔋 → ⚙️ → 📡 Antenna → 🧠 |
| Large | 22×22 | 🔋 → ⚙️ → 📡 → 💡 Light Bulb → 🧠 |

Then pick a yard from the pictures. Every yard of that size is shown, each with a badge saying how dangerous it is:

| Map difficulty | What's in the yard |
|---|---|
| Easy (Classic) | Sludge pits, belts, gears and a few lasers |
| Normal (Hazardous) | Adds a few pushers, tesla coils and acid pools |
| Hard (Deadly) | Every hazard: pushers, crushers, tesla coils, acid, oil slicks, teleporters and more lasers |

There's also a **🎲 Random** yard for each difficulty: press **Reroll** until you like the look of one. **👁 Look at the whole yard** hides the menu so you can see the full board (press **Back to the menu**, or click anywhere, to return).

| Size | Easy | Normal | Hard |
|---|---|---|---|
| Small | Rust Patch, Spin Cycle, Tin Can Alley | Static Shack | Meltdown Corner |
| Medium | The Scrapheap, Crusher Lanes, Bolt Bazaar | Spark Plug Pass | Acid Works |
| Large | The Great Heap, Sludge Marsh, Rustbucket Run | Coil Canyon | The Furnace |

Then pick how clever the other junkbots are:

| Difficulty | How the bots think |
|---|---|
| Easy | Know where they're going but often fumble their cards, and don't mind getting hurt. They rarely shop. |
| Normal | Plan a good route to each part, make the odd slip, and avoid the worst dangers. They buy a random upgrade they can afford. |
| Hard | Plan the best route they can, dodge lasers and pits, shove whoever is ahead, and buy upgrades wisely (even saving up). |

### Terrain and hazards

| Terrain or hazard | Appearance | Gameplay effect |
|---|---|---|
| Dirt / floor | Brown, gritty squares with the odd bolt or oil stain | Open ground with no special effect |
| Sludge pit | Dark oily pool with drifting sheen and bubbles | A robot without **Hover Jets** that enters or is carried into a pit is destroyed and rebuilt at its starting square; parts already collected stay |
| Normal conveyor belt | Grey belt with moving grey chevrons | Moves a robot 1 square in the belt's arrow direction after the register phase |
| Express conveyor belt | Gold belt with moving gold chevrons | Moves a robot 2 squares over the same register: once as an express belt, then again with the normal belts |
| Belt corner | Curved belt with a green or red turn badge | A robot carried onto a belt that turns left or right rotates with the corner; **Gyro Stabiliser** prevents the turn |
| Gear | Rusty rotating gear with a green or red curved arrow | Turns a robot 90°: green/left is anticlockwise and red/right is clockwise; **Gyro Stabiliser** prevents the turn |
| Charging pad | Teal glowing plate with a lightning bolt | Gives a robot standing on it +1 ⚡ after the register that ends on the pad |
| Repair station | Green glowing plate with a cross and spanner | Repairs 1 damage at the end of the round when the robot is still there |
| Junk wall | Rusty bars and scrap pieces along a square edge | Blocks movement and robot pushing; a laser beam also stops at the wall |
| Part / checkpoint | Glowing gold hexagonal plate with a part icon and numbered badge | A robot picks it up only when it matches the next part in order; that square also repairs 1 damage at round end and becomes the rebuild point for damage or edge destruction |
| Laser | Dotted red warning path from a small red emitter; bright red beam when firing | Wall lasers and robot lasers stop at the first robot or wall and deal 1 damage; **Double Laser** gives your own laser 2 damage, while **Rear Laser** adds a backward shot |
| Pusher | A striped piston on a junk wall, with small register numbers | On the registers shown (for example "2 4") it shoves a robot on its square one square away from the wall, just like a robot push: into pits or off the edge too. **Magnet Boots** hold you still |
| Crusher | Yellow-and-black striped square with a hammer and register numbers | On the registers shown it slams down for 2 damage on a robot there |
| Tesla coil | Copper coil with a glowing ball, inside a faint dashed blue ring | Fills its square, so robots can't drive in and lasers stop at it. After every register it zaps every robot in the 8 squares around it for 1 damage (2 coils, 2 damage) |
| Acid pool | Bright green bubbling pool | Each register you end in it, it eats one of your upgrades at random; with no upgrades it deals 1 damage instead. **Hover Jets** float over it |
| Oil slick | Black puddle with a rainbow sheen | Drive onto it with a move card and you skid 1 more square the same way (more oil, more skidding). **Hover Jets** float over it |
| Teleporter pads | Swirling numbered rings in pairs of matching colours | Arrive on one during a register and you pop out of its partner, facing the same way. If someone is standing on the partner, it fizzles |
| Damage | Shown in the robot status panel | Each damage point means 1 fewer card; at 5–9 damage registers lock, and 10 damage destroys the robot |
| Pit / board edge | Sludge pit or the outside of the board | Falling off the edge or reaching 10 damage rebuilds at the last collected part; sinking in sludge rebuilds at the starting square |

**Each round:**

1. Every robot earns **⚡1 power point**. Unspent points carry over.
2. The **Junk Shop** offers you 3 random upgrades you don't own yet (4 with a Coat-Hanger Antenna). Buy any you can afford, any time before you press Run.
3. You're dealt 9 cards. Click cards (or press `1`–`9`) to fill your 5 registers in order. Click a register (or press Backspace) to take a card back.
4. Press **Run program** (or Enter).

In each register, every robot's card is revealed and the **highest priority goes first**. Driving into another robot **pushes** it (and anything behind it). Junk in the way stops the whole push, and pushed robots can be shoved into sludge pits or off the edge.

After all robots have played a register, the junkyard acts, in this order:

1. **Express belts** (gold) move robots 1 square.
2. **All belts** (grey and gold) move robots 1 square, so express belts move 2 per register. Belt corners turn robots too.
3. **Pushers** fire, if it's one of their registers.
4. **Old gears** turn robots 90°: green arrow anticlockwise, red arrow clockwise.
5. **Teleporter pads** send robots that arrived on them to the partner pad.
6. **Crushers** slam down, if it's one of their registers.
7. **Lasers** fire. Busted security lasers (dotted red lines) and every robot's forward laser hit the first robot in their path. A Hubcap Mirror bounces a laser back, and a Prism bends it sideways.
8. **Tesla coils** zap every robot next to them.
9. **Acid** eats an upgrade (or burns) any robot standing in it.
10. **Charging pads** ⚡ give +1 power point to any robot standing on them.
11. **Parts** are picked up if they're the one you need next.

(Oil slicks act straight away, while a robot is driving.)

**Scrap an upgrade to block a laser.** When a laser hits you and you own any upgrades, the game pauses and asks: scrap one upgrade to block the whole hit, or take the damage. It tells you what the damage would do (fewer cards, a locked register, or falling apart). Bots can do it too: Easy bots never think of it, Normal bots only do it to avoid falling apart, and Hard bots also do it to stop a register locking.

**Damage.** Each point means one fewer card next round. From 5 damage your last registers **lock** and keep last round's card. At 10 damage you fall apart. Ending a round on a **repair station** 🔧 (green cross) or on a part's square repairs 1 damage.

**Shutting down.** Badly hurt? Instead of programming, press **💤 Shut down**. Your robot plays no cards that round and doesn't fire its laser, but belts, gears, lasers and other robots can still move or hit it. At the end of the round it repairs 2 damage (or 1, if that's all it had). Normal bots shut down once two registers are locked, Hard bots once one is; Easy bots never think of it.

**Lives and rebuilding.** Every robot has 3 lives. Sink into **sludge** and you're rebuilt **back at your starting square** (your parts are kept). Fall off the edge or fall apart, and you're rebuilt at the last part you collected.

**Winning.** Collect every part first, or be the last junkbot still ticking.

**Music and effects.** An original 80s-style chiptune, "Scrap Metal Shuffle", starts on your first click. Short synthesized effects mark cards, movement, board elements, damage, charging, parts, purchases, rebuilds, and wins. Use the 🔊 button (or press `M`) to mute sound and the slider to change the volume. Both are remembered next time. Reduced Motion disables shake and flashes and limits particles, and it follows the operating system preference unless changed in the header.

## Upgrades

Everything you've bought is listed under **Your upgrades** in the Junk Shop panel, with what it does.

| Upgrade | Kind | Cost | Effect |
|---|---|---|---|
| 🛡️ Scrap Armour | Defence | ⚡4 | Ignore the first point of damage each round |
| 🧲 Magnet Boots | Defence | ⚡3 | Other robots can't push you |
| 🔧 Repair Kit | Defence | ⚡3 | When you have 4 or more damage, repair 1 extra at the end of the round |
| 🔆 Busted Headlight Prism | Defence | ⚡3 | The first laser that hits you each round bends 90° to the right and carries on (it can hit someone else). It doesn't hurt you |
| 🪞 Hubcap Mirror | Defence | ⚡3 | The next 2 lasers that hit you bounce straight back at whoever fired them, then it cracks and falls off (a wall laser's bounce is wasted). The number on your robot shows bounces left |
| 🩹 Duct Tape | Defence | ⚡1 | The first time you'd fall apart from damage, you hold together on 9 instead. Then it's used up. Doesn't help with sludge or the edge |
| 💥 Double Laser | Weapon | ⚡4 | Your laser deals 2 damage |
| 🔙 Rear Laser | Weapon | ⚡3 | You also fire backwards |
| 🐏 Ram Plate | Weapon | ⚡2 | Robots you push take 1 damage |
| 🍃 Leaf Blower | Weapon | ⚡4 | Robots your laser hits get blown 1 square away from you (Magnet Boots stop it) |
| 🚀 Hover Jets | Movement | ⚡5 | Float over sludge pits, acid and oil slicks |
| 🧭 Gyro Stabiliser | Movement | ⚡2 | Gears and belt corners don't turn you |
| 💾 Extra Memory | Brains | ⚡4 | 1 extra card every round |
| ⏱️ Overclock Chip | Brains | ⚡2 | +100 priority on every card |
| 🥔 Potato Battery | Brains | ⚡3 | +1 extra power every second round |
| 📡 Coat-Hanger Antenna | Brains | ⚡2 | The Junk Shop shows you 4 offers instead of 3 |

A Prism or Mirror steps in before you're asked about scrapping, so a laser they stop never hurts you.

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
| `js/tutorial.js` | The slide tutorial: shown on the first visit, reopened from How to play |
| `js/music.js` | A tiny "sound chip" and sequencer that plays the music live with the Web Audio API |
| `js/song.js` | The soundtrack, written as data: chords, melody, drum patterns |
| `js/renderer.js` | All canvas drawing and animation. It never changes game state |
| `serve.js` | The server: serves the files and accepts WebSocket connections at `/ws` |
| `server/websocket.js` | A from-scratch WebSocket server: the handshake and reading/writing frames |
| `server/rooms.js` | Rooms, codes, the lobby, rejoining, and running a `GameHost` for each online game |
