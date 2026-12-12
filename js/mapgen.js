// Builds a random junkyard.
//
// A level is just data (see levels.js), so a random level is just random
// data in the same shape. The generator works in layers:
//   1. parts, spread out across the yard
//   2. sludge pits, in little clusters
//   3. conveyor belt runs, some with a corner, some express
//   4. gears, charging pads, junk walls and lasers
//   5. repair stations
//   6. on Normal and Hard yards, the newer hazards: tesla coils, pushers,
//      acid, and on Hard also crushers, oil slicks, teleporters and an
//      extra laser
// Then it CHECKS the result: every robot must be able to drive to every part
// without hovering over sludge, and no part may be tucked into a corner (see
// partInCorner). If not, it throws the yard away and tries
// again. "Generate, then test" is much simpler than trying to make a
// generator that's never wrong.
//
// Everything comes from a seeded random generator, so the same seed number
// always builds the same yard. Tell a friend "seed 4321" and they get your map.

import { DX, DY } from "./constants.js";
import { MAP_SIZES, MAP_DIFFICULTIES } from "./levels.js";
import { Board } from "./board.js";
import { seededRandom } from "./random.js";
import { pickFairStarts, isFair } from "./fairness.js";

const SIDES = ["N", "E", "S", "W"];
const BELT_CHARS = { normal: "^>v<", express: "NESW" };

export function randomSeed() {
  return 1 + Math.floor(Math.random() * 99999);
}

// difficulty is the MAP difficulty (see MAP_DIFFICULTIES in levels.js).
export function generateLevel(sizeId, seed = randomSeed(), difficulty = "easy") {
  const size = MAP_SIZES[sizeId];
  const hazards = MAP_DIFFICULTIES[difficulty] ? difficulty : "easy";
  for (let attempt = 0; attempt < 200; attempt++) {
    const rand = seededRandom(seed * 1000 + attempt + 1);
    const level = buildYard(size, rand, hazards);
    // Move the four starting spots to where the race to part 1 is fair.
    level.starts = pickFairStarts(level) ?? level.starts;
    if (isPlayable(level) && isFair(level) && !partInCorner(level)) {
      return { ...level, id: "random", name: `Random junkyard #${seed}`, size: sizeId, seed, difficulty: hazards };
    }
  }
  throw new Error(`Couldn't build a playable ${sizeId} junkyard from seed ${seed}`);
}

function buildYard(size, rand, difficulty) {
  const { width: w, height: h } = size;
  const area = w * h;
  const grid = Array.from({ length: h }, () => new Array(w).fill("."));
  const int = (n) => Math.floor(rand() * n);
  const key = (x, y) => `${x},${y}`;

  // The bottom two rows stay clear so robots can get moving.
  const openRows = h - 2;
  const isFree = (x, y) => x >= 0 && y >= 0 && x < w && y < openRows && grid[y][x] === ".";
  const randomFree = () => {
    for (let i = 0; i < 200; i++) {
      const x = int(w);
      const y = int(openRows);
      if (isFree(x, y)) return { x, y };
    }
    return null;
  };

  // Four starting squares spread along the bottom row, facing north. (Once
  // the yard is built, generateLevel moves them to fair spots.)
  const starts = [0, 1, 2, 3].map((i) => ({ x: Math.round(((w - 1) * (i + 0.5)) / 4), y: h - 1, dir: 0 }));

  // 1. Parts. For each one, try a few spots and keep the one furthest from
  // the parts already placed, so you have to criss-cross the yard.
  // `noPits` keeps sludge from landing right next to a part.
  const parts = [];
  const noPits = new Set();
  for (let n = 1; n <= size.parts; n++) {
    let best = null;
    let bestScore = -1;
    for (let t = 0; t < 40; t++) {
      const c = randomFree();
      if (!c || c.y > h - 4) continue; // not right next to the start
      if ((c.x === 0 || c.x === w - 1) && (c.y === 0 || c.y === h - 1)) continue; // not in a corner of the yard
      if (n === 1 && c.y < h / 3) continue; // the first part is a warm-up
      const score = parts.length === 0 ? rand() : Math.min(...parts.map((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y)));
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (!best) return null;
    grid[best.y][best.x] = String(n);
    parts.push(best);
    for (let d = 0; d < 4; d++) noPits.add(key(best.x + DX[d], best.y + DY[d]));
  }

  // 2. Sludge pits, about 6% of the yard, some in pairs or threes.
  const pitTarget = Math.round(area * 0.06);
  let pits = 0;
  for (let t = 0; t < 500 && pits < pitTarget; t++) {
    let c = randomFree();
    let grow = 1 + int(3);
    while (c && grow-- > 0 && pits < pitTarget && isFree(c.x, c.y) && !noPits.has(key(c.x, c.y))) {
      grid[c.y][c.x] = "O";
      pits++;
      const d = int(4);
      c = { x: c.x + DX[d], y: c.y + DY[d] };
    }
  }

  // 3. Conveyor belts. Each run is 3-6 squares, sometimes with a corner.
  // A run must end on a safe square: never off the edge, never into sludge.
  const beltRuns = Math.round(area / 50);
  let runs = 0;
  for (let t = 0; t < 200 && runs < beltRuns; t++) {
    const start = randomFree();
    if (!start) break;
    const express = rand() < 0.35;
    const length = 3 + int(4);
    const turnAt = rand() < 0.5 ? 1 + int(length - 2) : -1;
    let dir = int(4);
    const turnTo = (dir + (rand() < 0.5 ? 1 : 3)) % 4;

    const cells = [];
    let { x, y } = start;
    for (let i = 0; i < length; i++) {
      if (i === turnAt) dir = turnTo;
      if (!isFree(x, y) || cells.some((c) => c.x === x && c.y === y)) break;
      cells.push({ x, y, dir });
      x += DX[dir];
      y += DY[dir];
    }
    if (cells.length < 3) continue;
    const last = cells[cells.length - 1];
    const ex = last.x + DX[last.dir];
    const ey = last.y + DY[last.dir];
    if (ex < 0 || ey < 0 || ex >= w || ey >= h || grid[ey][ex] === "O") continue;
    if (cells.some((c) => c.x === ex && c.y === ey)) continue;

    const chars = express ? BELT_CHARS.express : BELT_CHARS.normal;
    for (const c of cells) grid[c.y][c.x] = chars[c.dir];
    runs++;
  }

  // 4. Gears and charging pads on any free squares.
  for (let i = 0; i < Math.round(area / 45); i++) {
    const c = randomFree();
    if (c) grid[c.y][c.x] = rand() < 0.5 ? "L" : "R";
  }
  for (let i = 0; i < size.parts - 1; i++) {
    const c = randomFree();
    if (c) grid[c.y][c.x] = "P";
  }

  // 5. Junk walls: short straight piles, 1-3 squares long.
  // A wall never closes off two neighbouring sides of a part (see
  // partInCorner): robots would jam up in the corner.
  const walls = [];
  const wallSet = new Set();
  const closed = (x, y, d) => {
    const nx = x + DX[d];
    const ny = y + DY[d];
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) return true;
    return wallSet.has(`${x},${y},${d}`) || wallSet.has(`${nx},${ny},${(d + 2) % 4}`);
  };
  const corners = (x, y) => parts.some((p) => p.x === x && p.y === y) && [0, 1, 2, 3].some((d) => closed(x, y, d) && closed(x, y, (d + 1) % 4));
  for (let i = 0; i < Math.round(area / 14); i++) {
    const side = int(4);
    const length = 1 + int(3);
    let x = int(w);
    let y = int(openRows);
    // N/S walls run sideways (along x); E/W walls run up and down (along y).
    const step = side % 2 === 0 ? { x: 1, y: 0 } : { x: 0, y: 1 };
    for (let j = 0; j < length; j++, x += step.x, y += step.y) {
      const nx = x + DX[side];
      const ny = y + DY[side];
      if (x >= w || y >= openRows || nx < 0 || ny < 0 || nx >= w || ny >= h) break;
      const k = `${x},${y},${side}`;
      if (wallSet.has(k)) continue;
      wallSet.add(k);
      // Undo it if it boxes a part into a corner, on either side of the wall.
      if (corners(x, y) || corners(nx, ny)) {
        wallSet.delete(k);
        continue;
      }
      walls.push({ x, y, side: SIDES[side] });
    }
  }

  // 6. Lasers bolted to the edge of the yard, firing inwards.
  const lasers = [];
  for (let t = 0; t < 100 && lasers.length < Math.max(1, size.parts - 2); t++) {
    const fires = int(4); // the direction the beam travels
    let x;
    let y;
    if (fires === 0) continue; // a laser on the bottom row would fry the start
    if (fires === 1) { x = 0; y = int(openRows); }
    if (fires === 2) { x = int(w); y = 0; }
    if (fires === 3) { x = w - 1; y = int(openRows); }
    if (grid[y][x] !== "." || lasers.some((l) => l.x === x && l.y === y)) continue;
    lasers.push({ x, y, fires: SIDES[fires] });
  }

  // 7. Repair stations: 1 in a small yard, 2 in bigger ones, not right
  // next to a part or on a laser. (They come last so a seed still builds
  // the same junkyard it did before stations existed, plus the stations.)
  const stations = size.parts >= 4 ? 2 : 1;
  for (let i = 0, t = 0; i < stations && t < 100; t++) {
    const c = randomFree();
    if (!c) break;
    if (parts.some((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) <= 2)) continue;
    if (lasers.some((l) => l.x === c.x && l.y === c.y)) continue;
    grid[c.y][c.x] = "+";
    i++;
  }

  // 8. The newer hazards, on Normal and Hard yards only. (They come last,
  // so an Easy yard from a seed is the same as it always was.)
  const extra = difficulty === "easy" ? {} : addHazards({ size, rand, grid, isFree, randomFree, parts, lasers, difficulty, w, openRows });

  return { map: grid.map((row) => row.join("")), walls, lasers, starts, ...extra };
}

// How many of each newer hazard a random yard gets. `p` is the number of
// parts: 3 small, 4 medium, 5 large.
const HAZARD_COUNTS = {
  normal: (p) => ({ tesla: p - 2, pushers: p - 1, acid: p - 2, crushers: 0, oil: 0, teleporters: 0, lasers: 0 }),
  hard: (p) => ({ tesla: p - 1, pushers: p, acid: p - 1, crushers: p - 1, oil: p, teleporters: p >= 5 ? 2 : 1, lasers: 1 }),
};

function addHazards({ size, rand, grid, isFree, randomFree, parts, lasers, difficulty, w, openRows }) {
  const count = HAZARD_COUNTS[difficulty](size.parts);
  const int = (n) => Math.floor(rand() * n);
  const nearPart = (c, d) => parts.some((p) => Math.max(Math.abs(p.x - c.x), Math.abs(p.y - c.y)) <= d);
  const onLaser = (c) => lasers.some((l) => l.x === c.x && l.y === c.y);
  const registers = () => (rand() < 0.5 ? [1, 3, 5] : [2, 4]);
  const used = new Set(); // squares that already hold a pusher, crusher or pad
  const free = (c) => c && !used.has(`${c.x},${c.y}`) && !onLaser(c);

  // Tesla coils: never with a part inside their ring.
  for (let i = 0, t = 0; i < count.tesla && t < 100; t++) {
    const c = randomFree();
    if (!free(c) || nearPart(c, 1)) continue;
    grid[c.y][c.x] = "T";
    i++;
  }

  // Acid pools, sometimes two side by side.
  for (let i = 0, t = 0; i < count.acid && t < 100; t++) {
    const c = randomFree();
    if (!free(c)) continue;
    grid[c.y][c.x] = "A";
    const d = int(4);
    if (rand() < 0.5 && isFree(c.x + DX[d], c.y + DY[d])) grid[c.y + DY[d]][c.x + DX[d]] = "A";
    i++;
  }

  // Oil slicks, in little patches.
  for (let i = 0, t = 0; i < count.oil && t < 100; t++) {
    const c = randomFree();
    if (!free(c)) continue;
    grid[c.y][c.x] = "~";
    const d = int(4);
    if (rand() < 0.5 && isFree(c.x + DX[d], c.y + DY[d])) grid[c.y + DY[d]][c.x + DX[d]] = "~";
    i++;
  }

  // Pushers, on plain floor squares.
  const pushers = [];
  for (let t = 0; t < 100 && pushers.length < count.pushers; t++) {
    const c = randomFree();
    if (!free(c)) continue;
    used.add(`${c.x},${c.y}`);
    pushers.push({ x: c.x, y: c.y, side: SIDES[int(4)], on: registers() });
  }

  // Crushers.
  const crushers = [];
  for (let t = 0; t < 100 && crushers.length < count.crushers; t++) {
    const c = randomFree();
    if (!free(c)) continue;
    used.add(`${c.x},${c.y}`);
    crushers.push({ x: c.x, y: c.y, on: registers() });
  }

  // Teleporter pads, in pairs at least half the yard apart.
  const teleporters = [];
  for (let t = 0; t < 200 && teleporters.length < count.teleporters; t++) {
    const a = randomFree();
    const b = randomFree();
    if (!free(a) || !free(b)) continue;
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < w / 2) continue;
    used.add(`${a.x},${a.y}`);
    used.add(`${b.x},${b.y}`);
    teleporters.push({ x: a.x, y: a.y, to: { x: b.x, y: b.y } });
  }

  // Hard yards get an extra laser, on the left or right edge.
  for (let t = 0, added = 0; t < 100 && added < count.lasers; t++) {
    const fromLeft = rand() < 0.5;
    const x = fromLeft ? 0 : w - 1;
    const y = int(openRows);
    if (grid[y][x] !== "." || !free({ x, y })) continue;
    lasers.push({ x, y, fires: fromLeft ? "E" : "W" });
    added++;
  }

  return { pushers, crushers, teleporters };
}

// Can every robot drive from its start to every part, going round junk and
// sludge? A breadth-first search from each start answers that.
export function isPlayable(level) {
  if (!level) return false;
  const board = new Board(level);
  for (const start of level.starts) {
    const reached = new Set([`${start.x},${start.y}`]);
    const queue = [start];
    while (queue.length > 0) {
      const { x, y } = queue.shift();
      for (let dir = 0; dir < 4; dir++) {
        const nx = x + DX[dir];
        const ny = y + DY[dir];
        const k = `${nx},${ny}`;
        if (!board.isOnBoard(nx, ny) || reached.has(k)) continue;
        if (board.isBlocked(x, y, dir) || board.isPit(nx, ny)) continue;
        reached.add(k);
        queue.push({ x: nx, y: ny });
      }
    }
    for (let n = 1; n <= board.checkpointCount; n++) {
      const p = board.checkpoints[n];
      if (!p || !reached.has(`${p.x},${p.y}`)) return false;
    }
  }
  return true;
}

// Is any part tucked into a corner, with junk, a tesla coil or the edge of
// the yard on two sides next to each other? Robots jam up there: the one on
// the part can only be shoved out two ways, so everyone behind just keeps
// bumping into it. A part between two walls (a corridor) is fine, because
// robots can still be pushed straight through.
export function partInCorner(level) {
  const board = new Board(level);
  const closed = (x, y, d) => !board.isOnBoard(x + DX[d], y + DY[d]) || board.isBlocked(x, y, d);
  for (let n = 1; n <= board.checkpointCount; n++) {
    const p = board.checkpoints[n];
    if (!p) continue;
    if ([0, 1, 2, 3].some((d) => closed(p.x, p.y, d) && closed(p.x, p.y, (d + 1) % 4))) return n;
  }
  return 0;
}
