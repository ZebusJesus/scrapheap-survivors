import { DX, DY, TILE, BELTS } from "./constants.js";

const SIDE_TO_DIR = { N: 0, E: 1, S: 2, W: 3 };

// The Board knows what is on every square and where the walls are.
// It does NOT know about robots: that keeps it simple to test and reuse.
export class Board {
  constructor(level) {
    this.name = level.name;
    this.map = level.map;
    this.height = level.map.length;
    this.width = level.map[0].length;
    this.starts = level.starts;
    this.story = level.story ?? "";

    // The parts to scavenge, { name, icon }: part 1 is parts[0], and so on.
    this.parts = level.parts ?? [];

    // Where each part (checkpoint) is: checkpoints[1] = { x, y }.
    // Worked out once here so nothing has to search the map again.
    this.checkpoints = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const cp = this.checkpointAt(x, y);
        if (cp) this.checkpoints[cp] = { x, y };
      }
    }

    // Wall-mounted lasers: { x, y, dir } fires from square (x, y) in `dir`.
    this.lasers = (level.lasers ?? []).map((l) => ({ x: l.x, y: l.y, dir: SIDE_TO_DIR[l.fires] }));

    // Store walls in a Set of strings like "3,8,1" (x, y, direction).
    // A Set gives a fast yes/no answer to "is there a wall here?".
    this.walls = new Set();
    for (const w of level.walls) {
      this.walls.add(wallKey(w.x, w.y, SIDE_TO_DIR[w.side]));
    }
  }

  isOnBoard(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  tileAt(x, y) {
    if (!this.isOnBoard(x, y)) return null;
    return this.map[y][x];
  }

  isPit(x, y) {
    return this.tileAt(x, y) === TILE.PIT;
  }

  // The conveyor belt on this square: { dir, express }, or null.
  beltAt(x, y) {
    return BELTS[this.tileAt(x, y)] ?? null;
  }

  // "left", "right", or null if there's no gear here.
  gearAt(x, y) {
    const t = this.tileAt(x, y);
    if (t === TILE.GEAR_LEFT) return "left";
    if (t === TILE.GEAR_RIGHT) return "right";
    return null;
  }

  // Returns the checkpoint number on this square, or 0 if there is none.
  checkpointAt(x, y) {
    const t = this.tileAt(x, y);
    return t >= "1" && t <= "9" ? Number(t) : 0;
  }

  // How many parts (checkpoints) this board has.
  get checkpointCount() {
    return Math.max(0, this.checkpoints.length - 1); // index 0 is unused
  }

  partName(number) {
    return this.parts[number - 1]?.name ?? `part ${number}`;
  }

  partIcon(number) {
    return this.parts[number - 1]?.icon ?? "";
  }

  isCharger(x, y) {
    return this.tileAt(x, y) === TILE.CHARGER;
  }

  hasWall(x, y, dir) {
    return this.walls.has(wallKey(x, y, dir));
  }

  // Can a robot step from (x, y) one square in direction `dir`?
  // A wall blocks if it is on our side of the edge, OR on the
  // neighbouring square's side facing back at us.
  isBlocked(x, y, dir) {
    if (this.hasWall(x, y, dir)) return true;
    const nx = x + DX[dir];
    const ny = y + DY[dir];
    const opposite = (dir + 2) % 4;
    return this.hasWall(nx, ny, opposite);
  }
}

function wallKey(x, y, dir) {
  return `${x},${y},${dir}`;
}
