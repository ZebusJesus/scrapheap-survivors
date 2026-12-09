// Shared values used by every other file.

// Directions are numbers 0-3, going clockwise from north.
// Using numbers makes turning simple arithmetic:
//   turn right = (dir + 1) % 4
//   turn left  = (dir + 3) % 4      (same as -1, but never negative)
//   U-turn     = (dir + 2) % 4
export const NORTH = 0;
export const EAST = 1;
export const SOUTH = 2;
export const WEST = 3;

export const DIR_NAMES = ["North", "East", "South", "West"];

// How x and y change when you step one square in each direction.
// y grows DOWNWARDS on a canvas, so north is y - 1.
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];

export function turnRight(dir) { return (dir + 1) % 4; }
export function turnLeft(dir) { return (dir + 3) % 4; }
export function uTurn(dir) { return (dir + 2) % 4; }

// Tile types. A level map is written as strings of these characters.
export const TILE = {
  FLOOR: ".",
  PIT: "O",
  // Checkpoints are the digits "1" to "9". See Board.checkpointAt().
};

// Size of one board square, in canvas pixels.
export const TILE_SIZE = 50;
