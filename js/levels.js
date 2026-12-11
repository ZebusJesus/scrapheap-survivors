// Junkyard layouts, stored as plain data.
// Keeping levels as data (not code) means you can design new yards
// without touching any game logic.
//
// Map legend:
//   .        dirt floor
//   O        sludge pit (robot sinks and is sent back to its start)
//   1-9      parts to scavenge, in order (named automatically, see partsFor)
//   P        charging pad: +1 power point for each register you end on it
//   +        repair station: repairs 1 damage if you end the round on it
//   ^ > v <  conveyor belt, moving robots 1 square that way
//   N E S W  EXPRESS conveyor belt (north/east/south/west), moving 2 squares
//   L R      old gear wheel, turning robots left (anticlockwise) or right
//   A        acid pool: eats one of your upgrades each register you end in
//            it, or deals 1 damage if you have none
//   ~        oil slick: drive onto it and you skid 1 more square
//   T        tesla coil: nothing can drive into it, and after every register
//            it zaps every robot in the 8 squares around it for 1 damage
//
// When a belt carries a robot onto a belt pointing a different way
// (a corner), the robot turns with it.
//
// Walls (junk piles) sit on the EDGE of a square. { x, y, side } puts one on
// that side of square (x, y). side is "N", "E", "S" or "W".
//
// Lasers: { x, y, fires } is a busted security laser in square (x, y) that
// fires in direction `fires` until it hits junk or a robot.
//
// Pushers: { x, y, side, on } is a piston on the `side` edge of square
// (x, y) (it comes with a junk wall there). On the registers listed in `on`
// (1-5) it shoves a robot on that square one square away from the wall.
//
// Crushers: { x, y, on } slams down on square (x, y) on the registers in
// `on`, dealing 2 damage to a robot there.
//
// Teleporters: { x, y, to: { x, y } } is a pair of pads. A robot that ends a
// register on one pops out on the other.
//
// Starts: where the four robots appear. dir: 0=N 1=E 2=S 3=W
// They sit on the bottom row, each about the same number of moves from part 1
// (test/fairness.test.js checks this). Who gets which is shuffled each game.

export const STORY =
  "Deep in the scrapheap, a few little robots are still ticking. Their " +
  "batteries are fading and their gears are grinding. To keep running, each " +
  "one needs a full set of parts, scattered around the yard. The bigger the " +
  "junkyard, the more parts you'll need. Scavenge them all, in order, before " +
  "the other junkbots do, and try not to sink in the sludge.";

// How big each size of yard is, and how many parts you must collect there.
export const MAP_SIZES = {
  small: { label: "Small", width: 14, height: 14, parts: 3 },
  medium: { label: "Medium", width: 18, height: 18, parts: 4 },
  large: { label: "Large", width: 22, height: 22, parts: 5 },
};

// How dangerous a junkyard is. Every hand-made yard has one of these, and
// random yards are built to match. (Separate from how clever the bots are:
// see DIFFICULTIES in ai.js.)
export const MAP_DIFFICULTIES = {
  easy: {
    label: "Easy",
    short: "Classic",
    description: "Sludge pits, belts, gears and a few lasers. None of the nastier hazards.",
  },
  normal: {
    label: "Normal",
    short: "Hazardous",
    description: "Adds a few pushers, tesla coils and acid pools.",
  },
  hard: {
    label: "Hard",
    short: "Deadly",
    description: "Every hazard: pushers, crushers, tesla coils, acid, oil slicks, teleporters and more lasers.",
  },
};

// Every part a junkbot might need. The Brain Chip is always the last one:
// you need everything else working before you can switch your brain on.
const PART_CATALOGUE = [
  { name: "Battery", icon: "🔋" },
  { name: "Gearbox", icon: "⚙️" },
  { name: "Antenna", icon: "📡" },
  { name: "Light Bulb", icon: "💡" },
  { name: "Spring", icon: "🌀" },
  { name: "Motor", icon: "🔌" },
  { name: "Wheel", icon: "🛞" },
  { name: "Speaker", icon: "🔊" },
];
const FINAL_PART = { name: "Brain Chip", icon: "🧠" };

// The list of parts for a yard with `count` parts, e.g. 3 gives
// Battery, Gearbox, Brain Chip.
export function partsFor(count) {
  if (count <= 0) return [];
  return [...PART_CATALOGUE.slice(0, count - 1), FINAL_PART];
}

export const LEVELS = [
  // --- Small -------------------------------------------------------------------
  {
    id: "rust-patch",
    name: "Rust Patch",
    size: "small",
    difficulty: "easy",
    map: [
      "..............",
      ".3.....O......",
      "..............",
      "......>>>>vO..",
      ".L.....O..v...",
      "..............",
      "....O.....2..P",
      ".P.....+......",
      "..............",
      "....1....O..R.",
      ".....<<<<.....",
      "...........L..",
      "..O.......O...",
      "..............",
    ],
    walls: [
      { x: 4, y: 9, side: "E" },
      { x: 4, y: 9, side: "N" },
      { x: 7, y: 6, side: "E" },
      { x: 7, y: 4, side: "E" },
      { x: 3, y: 1, side: "S" },
      { x: 1, y: 1, side: "S" },
      { x: 8, y: 7, side: "E" },
      { x: 8, y: 8, side: "E" },
    ],
    lasers: [
      { x: 13, y: 1, fires: "W" },
      { x: 0, y: 10, fires: "E" },
    ],
    starts: [
      { x: 0, y: 13, dir: 0 },
      { x: 2, y: 13, dir: 0 },
      { x: 6, y: 13, dir: 0 },
      { x: 8, y: 13, dir: 0 },
    ],
  },
  {
    id: "spin-cycle",
    name: "Spin Cycle",
    size: "small",
    difficulty: "easy",
    map: [
      "......P.......",
      ".2..........3.",
      ".........O....",
      "......O.......",
      "...EEEEEEES...",
      "...N......S.R.",
      ".+.N......S...",
      "...N..1...S...",
      "...N......S.P.",
      "...NWWWWWWW...",
      ".O..........O.",
      "..>>>O........",
      "....R....L....",
      "..............",
    ],
    walls: [
      { x: 6, y: 7, side: "E" },
      { x: 1, y: 1, side: "E" },
      { x: 12, y: 1, side: "W" },
      { x: 12, y: 1, side: "S" },
      { x: 12, y: 1, side: "S" },
    ],
    lasers: [
      { x: 0, y: 3, fires: "E" },
      { x: 13, y: 10, fires: "W" },
    ],
    starts: [
      { x: 0, y: 13, dir: 0 },
      { x: 2, y: 13, dir: 0 },
      { x: 10, y: 13, dir: 0 },
      { x: 12, y: 13, dir: 0 },
    ],
  },
  {
    id: "tin-can-alley",
    name: "Tin Can Alley",
    size: "small",
    difficulty: "easy",
    map: [
      "..............",
      "..3.......O...",
      "......L.......",
      ".O..>>>>v...2.",
      "........v.....",
      "...+....v..O..",
      ".R......v.....",
      "....O...<<<<..",
      "..........P...",
      "......1.......",
      "..O........R..",
      "..............",
      "..............",
      "..............",
    ],
    walls: [
      { x: 5, y: 2, side: "S" },
      { x: 6, y: 2, side: "S" },
      { x: 11, y: 3, side: "E" },
    ],
    lasers: [
      { x: 13, y: 2, fires: "W" },
    ],
    starts: [
      { x: 0, y: 13, dir: 0 },
      { x: 2, y: 13, dir: 0 },
      { x: 10, y: 13, dir: 0 },
      { x: 12, y: 13, dir: 0 },
    ],
  },
  {
    id: "static-shack",
    name: "Static Shack",
    size: "small",
    difficulty: "normal",
    map: [
      "..............",
      ".3......O.....",
      "..........T...",
      "...S..........",
      "...S...AA...2.",
      ".O.S..........",
      "...v....R..O..",
      "...>>>>>......",
      "........+.....",
      "..T...........",
      "......1....P..",
      "...O..........",
      "..............",
      "..............",
    ],
    walls: [
      { x: 12, y: 4, side: "N" },
      { x: 6, y: 9, side: "E" },
    ],
    lasers: [
      { x: 13, y: 9, fires: "W" },
    ],
    pushers: [
      { x: 2, y: 5, side: "E", on: [2, 4] },
      { x: 11, y: 7, side: "S", on: [1, 3, 5] },
    ],
    starts: [
      { x: 0, y: 13, dir: 0 },
      { x: 2, y: 13, dir: 0 },
      { x: 10, y: 13, dir: 0 },
      { x: 12, y: 13, dir: 0 },
    ],
  },
  {
    id: "meltdown-corner",
    name: "Meltdown Corner",
    size: "small",
    difficulty: "hard",
    map: [
      "..............",
      ".2......~~..3.",
      "....T.........",
      "..........O...",
      ".O...AA....T..",
      "..............",
      "..EEEES.......",
      "......S...O...",
      "..+...S.......",
      "..........1...",
      ".~......O.....",
      "....R.........",
      "..............",
      "..............",
    ],
    walls: [
      { x: 12, y: 1, side: "W" },
    ],
    lasers: [
      { x: 13, y: 5, fires: "W" },
      { x: 0, y: 2, fires: "E" },
    ],
    pushers: [
      { x: 11, y: 7, side: "E", on: [1, 3, 5] },
      { x: 2, y: 4, side: "E", on: [2, 4] },
    ],
    crushers: [
      { x: 2, y: 1, on: [2, 4] },
      { x: 7, y: 9, on: [1, 3, 5] },
    ],
    teleporters: [
      { x: 0, y: 11, to: { x: 13, y: 3 } },
    ],
    starts: [
      { x: 7, y: 13, dir: 0 },
      { x: 9, y: 13, dir: 0 },
      { x: 11, y: 13, dir: 0 },
      { x: 13, y: 13, dir: 0 },
    ],
  },

  // --- Medium ------------------------------------------------------------------
  {
    id: "the-scrapheap",
    name: "The Scrapheap",
    size: "medium",
    difficulty: "easy",
    map: [
      "..................",
      "..................",
      "..EEEEEEEEEES..4..",
      "...O........S..P..",
      ".....O......S.....",
      ".........1..S.....",
      "..+...WWWWWWW.....",
      "..................",
      ".....O......O.+...",
      "...L.....L.....^O.",
      "...............^..",
      "..P.........2..^..",
      ".....3O.......R^..",
      "...............^..",
      "........OO.P...^..",
      "..>>>>>>>v.....^..",
      "..................",
      "..................",
    ],
    walls: [
      { x: 9, y: 5, side: "N" },
      { x: 11, y: 5, side: "W" },
      { x: 6, y: 9, side: "E" },
      { x: 6, y: 11, side: "E" },
      { x: 8, y: 11, side: "S" },
      { x: 9, y: 11, side: "S" },
      { x: 5, y: 12, side: "E" },
      { x: 5, y: 12, side: "S" },
      { x: 15, y: 2, side: "N" },
      { x: 12, y: 11, side: "N" },
    ],
    lasers: [
      { x: 17, y: 11, fires: "W" },
      { x: 8, y: 0, fires: "S" },
    ],
    starts: [
      { x: 1, y: 17, dir: 0 },
      { x: 3, y: 17, dir: 0 },
      { x: 15, y: 17, dir: 0 },
      { x: 17, y: 17, dir: 0 },
    ],
  },
  {
    id: "crusher-lanes",
    name: "Crusher Lanes",
    size: "medium",
    difficulty: "easy",
    map: [
      "..................",
      ".........O........",
      "..4...S....^...3..",
      "......S....^......",
      "......S....N......",
      "..O...v....N...O..",
      "...+..v....N......",
      "......v....N......",
      "...P..v....N..P...",
      "..O...v....^..+...",
      "......v....^......",
      "..2...v....^.1....",
      "......>>>>>^..O...",
      "..................",
      "...O....R.....O...",
      ".....L......R.....",
      "..................",
      "..................",
    ],
    walls: [
      { x: 8, y: 5, side: "E" },
      { x: 8, y: 6, side: "E" },
      { x: 8, y: 8, side: "E" },
      { x: 8, y: 9, side: "E" },
      { x: 13, y: 11, side: "N" },
      { x: 2, y: 11, side: "S" },
      { x: 2, y: 2, side: "E" },
      { x: 13, y: 11, side: "W" },
    ],
    lasers: [
      { x: 17, y: 6, fires: "W" },
      { x: 0, y: 14, fires: "E" },
    ],
    starts: [
      { x: 9, y: 17, dir: 0 },
      { x: 11, y: 17, dir: 0 },
      { x: 15, y: 17, dir: 0 },
      { x: 17, y: 17, dir: 0 },
    ],
  },
  {
    id: "bolt-bazaar",
    name: "Bolt Bazaar",
    size: "medium",
    difficulty: "easy",
    map: [
      "..................",
      ".4.......O....3...",
      "...........R......",
      "..S.........O.....",
      "..S...<<<<<<......",
      "..S..........P....",
      "..v....O..........",
      "..v.....L.....O...",
      "..>>>>v...........",
      ".O....v.....+.....",
      "......v...........",
      "...R..>>>>>>v.....",
      ".........2..v..O..",
      "............v.....",
      "....O....1.....+..",
      "...............L..",
      "..................",
      "..................",
    ],
    walls: [
      { x: 4, y: 1, side: "E" },
      { x: 13, y: 5, side: "S" },
      { x: 9, y: 12, side: "N" },
    ],
    lasers: [
      { x: 17, y: 9, fires: "W" },
      { x: 0, y: 2, fires: "E" },
    ],
    starts: [
      { x: 1, y: 17, dir: 0 },
      { x: 3, y: 17, dir: 0 },
      { x: 15, y: 17, dir: 0 },
      { x: 17, y: 17, dir: 0 },
    ],
  },
  {
    id: "spark-plug-pass",
    name: "Spark Plug Pass",
    size: "medium",
    difficulty: "normal",
    map: [
      "..................",
      "..3.........O.4...",
      "......T.......+...",
      ".O..........AA....",
      "....>>>>>>v.......",
      "..........v...T...",
      "..P.......v.......",
      "....O.....<<<<....",
      ".......R..........",
      "..2...........O...",
      ".....AA...........",
      "...........+......",
      "..L..T............",
      ".........1....R...",
      "....O.............",
      "..................",
      "..................",
      "..................",
    ],
    walls: [
      { x: 9, y: 13, side: "W" },
      { x: 2, y: 9, side: "N" },
    ],
    lasers: [
      { x: 17, y: 8, fires: "W" },
    ],
    pushers: [
      { x: 13, y: 9, side: "W", on: [2, 4] },
      { x: 5, y: 7, side: "E", on: [1, 3, 5] },
      { x: 3, y: 1, side: "E", on: [1, 3, 5] },
    ],
    starts: [
      { x: 1, y: 17, dir: 0 },
      { x: 3, y: 17, dir: 0 },
      { x: 15, y: 17, dir: 0 },
      { x: 17, y: 17, dir: 0 },
    ],
  },

  {
    id: "acid-works",
    name: "Acid Works",
    size: "medium",
    difficulty: "hard",
    map: [
      "..................",
      "..4...........~~..",
      "..............~3..",
      "....T.............",
      "..........AA......",
      ".O....S...AA..T...",
      "......S...........",
      "...+..S....P......",
      "......S.........O.",
      "..2...v...........",
      "......v.....AA....",
      "......>>>>>>v.....",
      "....O.......v..+..",
      "...~~...1...v.....",
      "............<<<...",
      ".....L......R.....",
      "..................",
      "..................",
    ],
    walls: [
      { x: 9, y: 4, side: "W" },
      { x: 9, y: 5, side: "W" },
      { x: 2, y: 9, side: "S" },
      { x: 12, y: 6, side: "W" },
    ],
    lasers: [
      { x: 17, y: 6, fires: "W" },
    ],
    pushers: [
      { x: 5, y: 12, side: "E", on: [2, 4] },
      { x: 15, y: 7, side: "E", on: [1, 3, 5] },
    ],
    crushers: [
      { x: 8, y: 7, on: [1, 3, 5] },
      { x: 2, y: 7, on: [2, 4] },
    ],
    teleporters: [
      { x: 0, y: 12, to: { x: 13, y: 2 } },
    ],
    starts: [
      { x: 0, y: 17, dir: 0 },
      { x: 2, y: 17, dir: 0 },
      { x: 14, y: 17, dir: 0 },
      { x: 16, y: 17, dir: 0 },
    ],
  },

  // --- Large -------------------------------------------------------------------
  {
    id: "great-heap",
    name: "The Great Heap",
    size: "large",
    difficulty: "easy",
    map: [
      "......................",
      ".5........O.......P...",
      "......................",
      "...EEEEEEEEEEES.......",
      "...N..........S..4.O..",
      "...N..........S.......",
      "...N...L..3...S.......",
      "...N..........S...O.O.",
      "...NWWWWWWWWWWW.......",
      "......................",
      "......O..........+....",
      ".P........R......L....",
      "....................^.",
      "............O.2.....^.",
      "....v......O......P.^.",
      "....v..+..............",
      "....v..............R..",
      "...1>>>>>>>>>>v...O...",
      "..............v.......",
      "........O.....v.......",
      "....O.........v.......",
      "......................",
    ],
    walls: [
      { x: 8, y: 10, side: "S" },
      { x: 17, y: 4, side: "S" },
      { x: 18, y: 4, side: "S" },
      { x: 17, y: 4, side: "W" },
      { x: 3, y: 17, side: "N" },
      { x: 7, y: 11, side: "E" },
      { x: 7, y: 13, side: "E" },
      { x: 7, y: 14, side: "E" },
      { x: 20, y: 17, side: "N" },
      { x: 1, y: 1, side: "S" },
      { x: 3, y: 1, side: "S" },
      { x: 14, y: 13, side: "E" },
    ],
    lasers: [
      { x: 21, y: 13, fires: "W" },
      { x: 8, y: 0, fires: "S" },
      { x: 0, y: 6, fires: "E" },
    ],
    starts: [
      { x: 0, y: 21, dir: 0 },
      { x: 2, y: 21, dir: 0 },
      { x: 4, y: 21, dir: 0 },
      { x: 6, y: 21, dir: 0 },
    ],
  },
  {
    id: "sludge-marsh",
    name: "Sludge Marsh",
    size: "large",
    difficulty: "easy",
    map: [
      "......................",
      ".2....O.......O...4...",
      "......................",
      "......O...P...O..+....",
      ".O.O..O.......O..OO...",
      "......................",
      "......................",
      "...EEEEEEEEEEEEEEES...",
      "...N..............S...",
      "...N..............S.O.",
      "...N..O...5...O...S...",
      "...N..............S...",
      "...N..............S...",
      "...NWWWWWWWWWWWWWWW...",
      ".O......O......O......",
      "....1......P......3...",
      "......................",
      ".O....O.......O...O...",
      "...+....L....R........",
      "..........O...........",
      "...O..............O...",
      "......................",
    ],
    walls: [
      { x: 10, y: 10, side: "N" },
      { x: 10, y: 10, side: "W" },
      { x: 4, y: 15, side: "N" },
      { x: 18, y: 15, side: "N" },
      { x: 1, y: 1, side: "E" },
      { x: 18, y: 1, side: "W" },
      { x: 10, y: 3, side: "S" },
    ],
    lasers: [
      { x: 21, y: 10, fires: "W" },
      { x: 0, y: 15, fires: "E" },
      { x: 11, y: 0, fires: "S" },
    ],
    starts: [
      { x: 0, y: 21, dir: 0 },
      { x: 2, y: 21, dir: 0 },
      { x: 6, y: 21, dir: 0 },
      { x: 8, y: 21, dir: 0 },
    ],
  },
  {
    id: "rustbucket-run",
    name: "Rustbucket Run",
    size: "large",
    difficulty: "easy",
    map: [
      "......................",
      "..5.........O.........",
      "......L.........4.....",
      "...O..................",
      "........>>>>>>>v......",
      "..+............v...O..",
      "...............v......",
      ".O....P........v......",
      "...........O...<<<<...",
      "..3...................",
      ".........R.........O..",
      "....S.................",
      "....S.......EEEES.....",
      "....S...O.......S.....",
      "....v.......2...S..P..",
      "....v...........S.....",
      ".O..............S.....",
      "..........1.......L...",
      "......+...............",
      "...R.........O........",
      "......................",
      "......................",
    ],
    walls: [
      { x: 2, y: 9, side: "E" },
      { x: 16, y: 2, side: "S" },
      { x: 10, y: 17, side: "N" },
    ],
    lasers: [
      { x: 21, y: 3, fires: "W" },
      { x: 0, y: 13, fires: "E" },
    ],
    starts: [
      { x: 0, y: 21, dir: 0 },
      { x: 2, y: 21, dir: 0 },
      { x: 18, y: 21, dir: 0 },
      { x: 20, y: 21, dir: 0 },
    ],
  },
  {
    id: "coil-canyon",
    name: "Coil Canyon",
    size: "large",
    difficulty: "normal",
    map: [
      "......................",
      "..4.................5..",
      "......................",
      "....O.....AA..........",
      "..........AA.....O....",
      ".......vWWWW..........",
      ".......v.....+...T....",
      "..3..............O....",
      "............R.........",
      ".O....T...............",
      "..............AA...2..",
      "......P...............",
      "...L......>>>>>v......",
      "...............v...O..",
      "..O............v......",
      "..........1....<<<<...",
      ".....+................",
      "......................",
      ".......O..............",
      "..R...................",
      "......................",
      "......................",
    ],
    walls: [
      { x: 2, y: 7, side: "N" },
      { x: 10, y: 15, side: "E" },
      { x: 15, y: 11, side: "W" },
    ],
    lasers: [
      { x: 21, y: 11, fires: "W" },
    ],
    pushers: [
      { x: 18, y: 10, side: "W", on: [1, 3, 5] },
      { x: 3, y: 14, side: "E", on: [2, 4] },
      { x: 17, y: 8, side: "S", on: [1, 3, 5] },
      { x: 5, y: 3, side: "E", on: [2, 4] },
    ],
    starts: [
      { x: 0, y: 21, dir: 0 },
      { x: 2, y: 21, dir: 0 },
      { x: 18, y: 21, dir: 0 },
      { x: 20, y: 21, dir: 0 },
    ],
  },
  {
    id: "the-furnace",
    name: "The Furnace",
    size: "large",
    difficulty: "hard",
    map: [
      "......................",
      ".5.......~~.......4...",
      "......T...............",
      "...O.........AA..O....",
      "..............A.......",
      ".....>>>>>v.......T...",
      "..........v...........",
      "..O.......v....~~.....",
      "....T.....<<<<....3...",
      "...................O..",
      ".AA.......O...........",
      "......R........+......",
      "..2.........NNNN......",
      "..........T...........",
      "....~~..........O.....",
      "..O............R......",
      "........1.............",
      "..............AA......",
      "...+..................",
      ".......O.....L........",
      "......................",
      "......................",
    ],
    walls: [
      { x: 1, y: 1, side: "E" },
      { x: 18, y: 8, side: "S" },
    ],
    lasers: [
      { x: 21, y: 7, fires: "W" },
      { x: 0, y: 5, fires: "E" },
      { x: 21, y: 14, fires: "W" },
    ],
    pushers: [
      { x: 3, y: 10, side: "E", on: [2, 4] },
      { x: 11, y: 10, side: "E", on: [1, 3, 5] },
      { x: 20, y: 9, side: "E", on: [2, 4] },
      { x: 8, y: 15, side: "S", on: [1, 3, 5] },
    ],
    crushers: [
      { x: 18, y: 2, on: [2, 4] },
      { x: 2, y: 11, on: [1, 3, 5] },
      { x: 8, y: 17, on: [2, 4] },
      { x: 13, y: 6, on: [1, 3, 5] },
    ],
    teleporters: [
      { x: 0, y: 13, to: { x: 20, y: 1 } },
      { x: 21, y: 16, to: { x: 1, y: 4 } },
    ],
    starts: [
      { x: 0, y: 21, dir: 0 },
      { x: 2, y: 21, dir: 0 },
      { x: 14, y: 21, dir: 0 },
      { x: 16, y: 21, dir: 0 },
    ],
  },
];
