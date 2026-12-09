// Board layouts, stored as plain data.
// (Starting positions for 4 robots are already here, ready for milestone 3.)
// Keeping levels as data (not code) means you can design new boards
// without touching any game logic.
//
// Map legend:
//   .   floor
//   O   pit (robot falls in and is destroyed)
//   1-9 checkpoints, to be touched in order
//
// Walls sit on the EDGE of a square. { x, y, side } puts a wall on that side
// of square (x, y). side is "N", "E", "S" or "W".

export const LEVELS = [
  {
    name: "Assembly Yard",
    map: [
      "............",
      "............",
      "..O.........",
      "......1.....",
      "............",
      "...O....O...",
      "............",
      "........2...",
      "...3........",
      ".....OO.....",
      "............",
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
    // Where robots appear at the start. dir: 0=N 1=E 2=S 3=W
    starts: [
      { x: 1, y: 11, dir: 0 },
      { x: 3, y: 11, dir: 0 },
      { x: 8, y: 11, dir: 0 },
      { x: 10, y: 11, dir: 0 },
    ],
  },
];
