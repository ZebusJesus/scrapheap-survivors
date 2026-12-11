import { DX, DY, TILE, BELTS } from "./constants.js";
import { STORY, partsFor } from "./levels.js";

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
    this.story = level.story ?? STORY;
    this.size = level.size;

    // Where each part (checkpoint) is: checkpoints[1] = { x, y }.
    // Worked out once here so nothing has to search the map again.
    this.checkpoints = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const cp = this.checkpointAt(x, y);
        if (cp) this.checkpoints[cp] = { x, y };
      }
    }

    // The parts to scavenge, { name, icon }: part 1 is parts[0], and so on.
    // Named automatically from how many there are on the map.
    this.parts = level.parts ?? partsFor(this.checkpointCount);

    // Wall-mounted lasers: { x, y, dir } fires from square (x, y) in `dir`.
    this.lasers = (level.lasers ?? []).map((l) => ({ x: l.x, y: l.y, dir: SIDE_TO_DIR[l.fires] }));

    // Store walls in a Set of strings like "3,8,1" (x, y, direction).
    // A Set gives a fast yes/no answer to "is there a wall here?".
    this.walls = new Set();
    for (const w of level.walls ?? []) {
      this.walls.add(wallKey(w.x, w.y, SIDE_TO_DIR[w.side]));
    }

    // Pushers: { x, y, side, on } is a piston bolted to the `side` edge of
    // square (x, y). On the registers listed in `on` (1-5) it shoves a robot
    // on that square one square away from the wall. It sits on a junk wall,
    // so it adds one there too.
    //   dir: the way it pushes (away from the wall it's bolted to).
    this.pushers = (level.pushers ?? []).map((p) => {
      const side = SIDE_TO_DIR[p.side];
      this.walls.add(wallKey(p.x, p.y, side));
      return { x: p.x, y: p.y, side, dir: (side + 2) % 4, on: [...p.on] };
    });

    // Crushers: { x, y, on } slams down on square (x, y) on the registers
    // listed in `on` (1-5).
    this.crushers = (level.crushers ?? []).map((c) => ({ x: c.x, y: c.y, on: [...c.on] }));

    // Teleporter pads, in pairs: { x, y, to: { x, y } }. Ending a register on
    // either pad sends a robot to the other one.
    this.teleporters = (level.teleporters ?? []).map((t) => ({ x: t.x, y: t.y, to: { x: t.to.x, y: t.to.y } }));

    // Every tesla coil's square, so zapping doesn't search the map.
    this.teslaCoils = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.isTesla(x, y)) this.teslaCoils.push({ x, y });
      }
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

  // Which neighbouring belts carry robots ONTO the belt at (x, y)?
  //   behind: a belt behind it, pointing the same way (a straight run)
  //   left / right: a belt joining from the side. A robot carried in from
  //   the left side turns left as it lands; from the right, it turns right.
  // The renderer uses this to draw corners; the turning itself happens in
  // elements.js, which comes to the same answer by comparing directions.
  beltFeeds(x, y) {
    const belt = this.beltAt(x, y);
    if (!belt) return null;
    const feedsFrom = (side) => {
      const n = this.beltAt(x + DX[side], y + DY[side]);
      return Boolean(n) && n.dir === (side + 2) % 4 && !this.isBlocked(x, y, side);
    };
    return {
      behind: feedsFrom((belt.dir + 2) % 4),
      left: feedsFrom((belt.dir + 3) % 4),
      right: feedsFrom((belt.dir + 1) % 4),
    };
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

  isRepairStation(x, y) {
    return this.tileAt(x, y) === TILE.REPAIR;
  }

  isAcid(x, y) {
    return this.tileAt(x, y) === TILE.ACID;
  }

  isOil(x, y) {
    return this.tileAt(x, y) === TILE.OIL;
  }

  // A tesla coil fills its whole square: nothing can drive into it, and it
  // stops laser beams like a junk pile.
  isTesla(x, y) {
    return this.tileAt(x, y) === TILE.TESLA;
  }

  // Is (x, y) one of the 8 squares around a tesla coil?
  inTeslaRange(x, y) {
    return this.teslaCoils.some((c) => Math.max(Math.abs(c.x - x), Math.abs(c.y - y)) === 1);
  }

  // The pusher on square (x, y), or null.
  pusherAt(x, y) {
    return this.pushers.find((p) => p.x === x && p.y === y) ?? null;
  }

  // The crusher on square (x, y), or null.
  crusherAt(x, y) {
    return this.crushers.find((c) => c.x === x && c.y === y) ?? null;
  }

  // Where the teleporter pad on (x, y) sends you, or null if there's no pad.
  teleportFrom(x, y) {
    for (const t of this.teleporters) {
      if (t.x === x && t.y === y) return t.to;
      if (t.to.x === x && t.to.y === y) return { x: t.x, y: t.y };
    }
    return null;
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
    return this.hasWall(nx, ny, opposite) || this.isTesla(nx, ny);
  }
}

function wallKey(x, y, dir) {
  return `${x},${y},${dir}`;
}
