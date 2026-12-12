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
  GEAR_LEFT: "L",  // turns robots 90° anticlockwise
  GEAR_RIGHT: "R", // turns robots 90° clockwise
  CHARGER: "P",    // charging pad: +1 power point after each register you end on it
  REPAIR: "+",     // repair station: repairs damage if you end the round on it
  ACID: "A",       // acid pool: eats an upgrade (or deals 1 damage) each register you end in it
  OIL: "~",        // oil slick: drive onto it and you slide 1 more square
  TESLA: "T",      // tesla coil: solid; zaps every robot in the 8 squares around it
  // Parts to scavenge are the digits "1" to "9". See Board.checkpointAt().
};

// Conveyor belt characters, and the direction each one carries robots.
// Normal belts move 1 square per register; express belts move 2.
export const BELTS = {
  "^": { dir: NORTH, express: false },
  ">": { dir: EAST, express: false },
  "v": { dir: SOUTH, express: false },
  "<": { dir: WEST, express: false },
  "N": { dir: NORTH, express: true },
  "E": { dir: EAST, express: true },
  "S": { dir: SOUTH, express: true },
  "W": { dir: WEST, express: true },
};

// Damage rules.
export const MAX_DAMAGE = 10;     // this much damage destroys a robot
export const RESPAWN_DAMAGE = 2;  // rebuilt robots start with this much
export const STARTING_LIVES = 3;  // destroyed this many times = out of the game
export const STATION_REPAIR = 1;  // damage a repair station fixes at the end of a round
export const SHUTDOWN_REPAIR = 2; // damage fixed by shutting down for a round
export const TESLA_DAMAGE = 1;    // a tesla coil's zap
export const CRUSHER_DAMAGE = 2;  // being under a crusher when it slams down
export const ACID_DAMAGE = 1;     // acid with no upgrades left to eat

// Power points pay for upgrades. Every robot earns this many each round
// and keeps any it doesn't spend.
export const POWER_PER_ROUND = 1;
export const POWER_PER_CHARGE = 1; // extra, for ending a register on a charger
export const SHOP_OFFERS = 3;      // upgrades offered to each robot per round
export const REPAIR_KIT_FROM = 4;  // a Repair Kit only works once a robot has this much damage
export const MIRROR_BOUNCES = 2;   // lasers a Hubcap Mirror bounces back before it cracks

// Size of one board square, in canvas pixels.
export const TILE_SIZE = 50;

// How many registers (program slots) each robot has.
export const REGISTER_COUNT = 5;

// How many cards are dealt each round (before damage is counted).
export const HAND_SIZE = 9;

// Registers start locking once damage reaches this. At 5 damage register 5
// locks, at 6 registers 4-5 lock, ... at 9 all five are locked.
// (A `const` can only be used after the line that creates it, which is why
// this sits below HAND_SIZE and REGISTER_COUNT.)
export const LOCK_DAMAGE = HAND_SIZE - REGISTER_COUNT + 1;

// The kinds of program card. Each card in the deck has one of these types
// plus its own priority number.
//   move: squares to drive (negative = backwards)
//   turn: "left", "right" or "uturn"
//   count / priorities: how many are in the deck, and the priority of the
//   first one and the gap between each. Higher priority goes first.
export const CARD_TYPES = {
  uturn:  { label: "U-Turn",     icon: "⟲",   turn: "uturn",  count: 6,  first: 10,  gap: 10 },
  left:   { label: "Turn Left",  icon: "↶",   turn: "left",   count: 18, first: 70,  gap: 20 },
  right:  { label: "Turn Right", icon: "↷",   turn: "right",  count: 18, first: 80,  gap: 20 },
  back:   { label: "Back Up",    icon: "↓",   move: -1,       count: 6,  first: 430, gap: 10 },
  move1:  { label: "Move 1",     icon: "↑",   move: 1,        count: 18, first: 490, gap: 10 },
  move2:  { label: "Move 2",     icon: "↑↑",  move: 2,        count: 12, first: 670, gap: 10 },
  move3:  { label: "Move 3",     icon: "↑↑↑", move: 3,        count: 6,  first: 790, gap: 10 },
};
