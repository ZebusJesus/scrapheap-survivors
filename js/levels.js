// Junkyard layouts, stored as plain data.
// Keeping levels as data (not code) means you can design new yards
// without touching any game logic.
//
// Map legend:
//   .        dirt floor
//   O        sludge pit (robot sinks and is sent back to its start)
//   1-9      parts to scavenge, in order (named in `parts`)
//   P        charging pad: +1 power point for each register you end on it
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

export const LEVELS = [
  {
    name: "The Scrapheap",
    story:
      "Deep in the scrapheap, a few little robots are still ticking. " +
      "Their batteries are fading and their gears are grinding. To keep " +
      "running, each needs three parts: a Battery, a Gearbox and a Brain " +
      "Chip. There's only one of each left that works. Scavenge them in " +
      "order before the other junkbots do, and try not to sink in the sludge.",
    parts: [
      { name: "Battery", icon: "🔋" },
      { name: "Gearbox", icon: "⚙️" },
      { name: "Brain Chip", icon: "🧠" },
    ],
    map: [
      "............",
      ".EEEEEEES...",
      "..O.....S.P.",
      "......1.S...",
      "....WWWWW...",
      "...O....O...",
      "..L.......^.",
      ".P......2.^.",
      "...3.....R^.",
      ".....OOP..^.",
      ".>>>>>v...^.",
      "............",
    ],
    walls: [
      // Junk piled around the Battery
      { x: 6, y: 3, side: "N" },
      { x: 7, y: 3, side: "W" },
      // An L-shaped heap in the middle
      { x: 4, y: 6, side: "E" },
      { x: 4, y: 7, side: "E" },
      { x: 5, y: 7, side: "S" },
      { x: 6, y: 7, side: "S" },
      // Junk guarding the Brain Chip
      { x: 3, y: 8, side: "E" },
      { x: 3, y: 8, side: "S" },
    ],
    lasers: [
      // Sweeps along row 7, right through the Gearbox
      { x: 11, y: 7, fires: "W" },
      // Fires down column 5 until the junk under (5, 7)
      { x: 5, y: 0, fires: "S" },
    ],
    // Where robots appear at the start. dir: 0=N 1=E 2=S 3=W
    starts: [
      { x: 1, y: 11, dir: 0 },
      { x: 3, y: 11, dir: 0 },
      { x: 8, y: 11, dir: 0 },
      { x: 10, y: 11, dir: 0 },
    ],
  },
];
