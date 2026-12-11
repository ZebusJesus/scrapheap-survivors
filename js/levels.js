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
// Starts: where the four robots appear. dir: 0=N 1=E 2=S 3=W

export const STORY =
  "Deep in the scrapheap, a few little robots are still ticking. Their " +
  "batteries are fading and their gears are grinding. To keep running, each " +
  "one needs a set of parts, and there's only one of each left that works. " +
  "The bigger the junkyard, the more parts you'll need. Scavenge them in " +
  "order before the other junkbots do, and try not to sink in the sludge.";

// How big each size of yard is, and how many parts you must collect there.
export const MAP_SIZES = {
  small: { label: "Small", width: 10, height: 10, parts: 3 },
  medium: { label: "Medium", width: 12, height: 12, parts: 4 },
  large: { label: "Large", width: 16, height: 16, parts: 5 },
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
  // --- Small ----------------------------------------------------------------
  {
    id: "rust-patch",
    name: "Rust Patch",
    size: "small",
    map: [
      "..........",
      ".3...O....",
      "....>>>v..",
      ".L.....v..",
      "...O...2.P",
      ".P...+....",
      "...1..O.R.",
      "..........",
      ".......O..",
      "..........",
    ],
    walls: [
      { x: 3, y: 6, side: "E" },
      { x: 3, y: 6, side: "N" },
      { x: 5, y: 4, side: "E" },
      { x: 5, y: 3, side: "E" },
      { x: 2, y: 1, side: "S" },
      { x: 1, y: 1, side: "S" },
    ],
    lasers: [
      { x: 9, y: 1, fires: "W" },
      { x: 0, y: 7, fires: "E" },
    ],
    starts: [
      { x: 1, y: 9, dir: 0 },
      { x: 3, y: 9, dir: 0 },
      { x: 6, y: 9, dir: 0 },
      { x: 8, y: 9, dir: 0 },
    ],
  },
  {
    id: "spin-cycle",
    name: "Spin Cycle",
    size: "small",
    map: [
      "....P.....",
      ".2......3.",
      "....O.....",
      "..EEEEES..",
      ".+N....S..",
      "..N.1..S..",
      "..NWWWWW..",
      ".O......O.",
      "...R..L...",
      "..........",
    ],
    walls: [
      { x: 4, y: 5, side: "E" },
      { x: 1, y: 1, side: "E" },
      { x: 8, y: 1, side: "W" },
      { x: 8, y: 1, side: "S" },
    ],
    lasers: [
      { x: 0, y: 2, fires: "E" },
      { x: 9, y: 7, fires: "W" },
    ],
    starts: [
      { x: 1, y: 9, dir: 0 },
      { x: 3, y: 9, dir: 0 },
      { x: 6, y: 9, dir: 0 },
      { x: 8, y: 9, dir: 0 },
    ],
  },

  // --- Medium ---------------------------------------------------------------
  {
    id: "the-scrapheap",
    name: "The Scrapheap",
    size: "medium",
    map: [
      "............",
      ".EEEEEEES.4.",
      "..O.....S.P.",
      "......1.S...",
      ".+..WWWWW...",
      "...O....O+..",
      "..L.......^.",
      ".P......2.^.",
      "...3.....R^.",
      ".....OOP..^.",
      ".>>>>>v...^.",
      "............",
    ],
    walls: [
      // Junk piled around the first part
      { x: 6, y: 3, side: "N" },
      { x: 7, y: 3, side: "W" },
      // An L-shaped heap in the middle
      { x: 4, y: 6, side: "E" },
      { x: 4, y: 7, side: "E" },
      { x: 5, y: 7, side: "S" },
      { x: 6, y: 7, side: "S" },
      // Junk guarding part 3
      { x: 3, y: 8, side: "E" },
      { x: 3, y: 8, side: "S" },
      // And the last part
      { x: 10, y: 1, side: "N" },
    ],
    lasers: [
      // Sweeps along row 7, right through part 2
      { x: 11, y: 7, fires: "W" },
      // Fires down column 5 until the junk under (5, 7)
      { x: 5, y: 0, fires: "S" },
    ],
    starts: [
      { x: 1, y: 11, dir: 0 },
      { x: 3, y: 11, dir: 0 },
      { x: 8, y: 11, dir: 0 },
      { x: 10, y: 11, dir: 0 },
    ],
  },
  {
    id: "crusher-lanes",
    name: "Crusher Lanes",
    size: "medium",
    map: [
      "............",
      ".4..S..^..3.",
      "....S..^....",
      ".O..v..N..O.",
      "..+.v..N....",
      "..P.v..N.P..",
      "....v..^.+..",
      ".2..v..^..1.",
      "....>>>^....",
      "..O......O..",
      "...L....R...",
      "............",
    ],
    walls: [
      // A junk wall between the two lanes
      { x: 5, y: 3, side: "E" },
      { x: 5, y: 4, side: "E" },
      { x: 5, y: 5, side: "E" },
      { x: 5, y: 6, side: "E" },
      { x: 10, y: 7, side: "N" },
      { x: 1, y: 7, side: "S" },
      { x: 1, y: 1, side: "E" },
    ],
    lasers: [
      { x: 11, y: 4, fires: "W" },
      { x: 0, y: 9, fires: "E" },
    ],
    starts: [
      { x: 1, y: 11, dir: 0 },
      { x: 3, y: 11, dir: 0 },
      { x: 8, y: 11, dir: 0 },
      { x: 10, y: 11, dir: 0 },
    ],
  },

  // --- Large ----------------------------------------------------------------
  {
    id: "great-heap",
    name: "The Great Heap",
    size: "large",
    map: [
      "................",
      ".5.....O.....P..",
      "..EEEEEEEES.....",
      "..N.......S.4...",
      "..N..L.3..S.....",
      "..N.......S..OO.",
      "..NWWWWWWWW.....",
      "....O.......+...",
      ".P.....R....L...",
      "..........2.....",
      "...v....O....P..",
      "...v.+..........",
      ".1.>>>>>>>v..O..",
      "..........v.....",
      "...O......v.....",
      "................",
    ],
    walls: [
      { x: 6, y: 7, side: "S" },
      { x: 12, y: 3, side: "S" },
      { x: 13, y: 3, side: "S" },
      { x: 12, y: 3, side: "W" },
      { x: 1, y: 12, side: "N" },
      { x: 5, y: 8, side: "E" },
      { x: 5, y: 9, side: "E" },
      { x: 5, y: 10, side: "E" },
      { x: 14, y: 12, side: "N" },
      { x: 1, y: 1, side: "S" },
      { x: 2, y: 1, side: "S" },
    ],
    lasers: [
      { x: 15, y: 9, fires: "W" },
      { x: 6, y: 0, fires: "S" },
      { x: 0, y: 4, fires: "E" },
    ],
    starts: [
      { x: 2, y: 15, dir: 0 },
      { x: 6, y: 15, dir: 0 },
      { x: 9, y: 15, dir: 0 },
      { x: 13, y: 15, dir: 0 },
    ],
  },
  {
    id: "sludge-marsh",
    name: "Sludge Marsh",
    size: "large",
    map: [
      "................",
      ".2..O.....O..4..",
      "....O..P..O.+...",
      ".OO.O.....O.OO..",
      "................",
      "..EEEEEEEEEEES..",
      "..N..........S..",
      "..N.O..5..O..S..",
      "..N..........S..",
      "..NWWWWWWWWWWW..",
      ".O....O....O....",
      "...1....P....3..",
      ".O..O.....O..O..",
      "..+...L..R......",
      "..O..........O..",
      "................",
    ],
    walls: [
      { x: 7, y: 7, side: "N" },
      { x: 7, y: 7, side: "W" },
      { x: 3, y: 11, side: "N" },
      { x: 13, y: 11, side: "N" },
      { x: 1, y: 1, side: "E" },
      { x: 13, y: 1, side: "W" },
      { x: 7, y: 2, side: "S" },
    ],
    lasers: [
      { x: 15, y: 7, fires: "W" },
      { x: 0, y: 11, fires: "E" },
      { x: 8, y: 0, fires: "S" },
    ],
    starts: [
      { x: 1, y: 15, dir: 0 },
      { x: 5, y: 15, dir: 0 },
      { x: 10, y: 15, dir: 0 },
      { x: 14, y: 15, dir: 0 },
    ],
  },
];
