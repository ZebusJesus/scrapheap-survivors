// Board layouts, stored as plain data.
// Keeping levels as data (not code) means you can design new boards
// without touching any game logic.
//
// Map legend:
//   .        floor
//   O        pit (robot falls in and is destroyed)
//   1-9      checkpoints, to be touched in order
//   ^ > v <  conveyor belt, moving robots 1 square that way
//   N E S W  EXPRESS conveyor belt (north/east/south/west), moving 2 squares
//   L R      gear, turning robots left (anticlockwise) or right (clockwise)
//
// When a belt carries a robot onto a belt pointing a different way
// (a corner), the robot turns with it.
//
// Walls sit on the EDGE of a square. { x, y, side } puts a wall on that side
// of square (x, y). side is "N", "E", "S" or "W".
//
// Lasers: { x, y, fires } is a laser mounted in square (x, y) that fires in
// direction `fires` until it hits a wall or a robot.

export const LEVELS = [
  {
    name: "Assembly Yard",
    map: [
      "............",
      ".EEEEEEES...",
      "..O.....S...",
      "......1.S...",
      "....WWWWW...",
      "...O....O...",
      "..L.......^.",
      "........2.^.",
      "...3.....R^.",
      ".....OO...^.",
      ".>>>>>v...^.",
      "............",
    ],
    walls: [
      // A short wall segment around checkpoint 1
      { x: 6, y: 3, side: "N" },
      { x: 7, y: 3, side: "W" },
      // An L-shaped barrier in the middle
      { x: 4, y: 6, side: "E" },
      { x: 4, y: 7, side: "E" },
      { x: 5, y: 7, side: "S" },
      { x: 6, y: 7, side: "S" },
      // Walls guarding checkpoint 3
      { x: 3, y: 8, side: "E" },
      { x: 3, y: 8, side: "S" },
    ],
    lasers: [
      // Sweeps along row 7, right through checkpoint 2
      { x: 11, y: 7, fires: "W" },
      // Fires down column 5 until the wall under (5, 7)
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
