// Fair starting spots.
//
// Every robot starts on the bottom row of the yard (the "start zone"). For
// the race to be fair, each starting spot should be about the same number of
// moves from part 1, and none should sit in danger: in a laser beam, next to
// a tesla coil, or on acid, oil, a pusher, a crusher or a teleporter. This file measures
// that, and picks fair spots for random junkyards.
//
// Which player gets which spot is shuffled each game in host.js.

import { Board } from "./board.js";
import { DX, DY } from "./constants.js";

// How many more moves the worst spot may need to reach part 1 than the best.
export const MAX_START_SPREAD = 2;

// Fewest steps from (from.x, from.y) to every square a robot can drive to,
// going round junk and sludge. Returns a Map of "x,y" -> steps. (Belts and
// gears are ignored: they help or hinder everyone about the same.)
export function stepsFrom(board, from) {
  const steps = new Map([[`${from.x},${from.y}`, 0]]);
  const queue = [from];
  while (queue.length > 0) {
    const { x, y } = queue.shift();
    const d = steps.get(`${x},${y}`);
    for (let dir = 0; dir < 4; dir++) {
      const nx = x + DX[dir];
      const ny = y + DY[dir];
      const k = `${nx},${ny}`;
      if (!board.isOnBoard(nx, ny) || steps.has(k)) continue;
      if (board.isBlocked(x, y, dir) || board.isPit(nx, ny)) continue;
      steps.set(k, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return steps;
}

// Every square a laser beam crosses (ignoring robots), as "x,y" strings.
export function laserSquares(board) {
  const hit = new Set();
  for (const laser of board.lasers) {
    let x = laser.x;
    let y = laser.y;
    hit.add(`${x},${y}`);
    while (!board.isBlocked(x, y, laser.dir)) {
      x += DX[laser.dir];
      y += DY[laser.dir];
      if (!board.isOnBoard(x, y)) break;
      hit.add(`${x},${y}`);
    }
  }
  return hit;
}

// Every square where a robot standing still could get hurt or moved:
// laser beams, tesla coil rings, pushers, crushers, teleporters, acid and
// oil. A starting spot must not be any of these.
export function dangerSquares(board) {
  const danger = laserSquares(board);
  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      if (board.inTeslaRange(x, y) || board.isAcid(x, y) || board.isOil(x, y)) danger.add(`${x},${y}`);
    }
  }
  for (const p of [...board.pushers, ...board.crushers]) danger.add(`${p.x},${p.y}`);
  for (const t of board.teleporters) {
    danger.add(`${t.x},${t.y}`);
    danger.add(`${t.to.x},${t.to.y}`);
  }
  return danger;
}

// How fair are a yard's starting spots? Returns the steps from each spot to
// part 1, the spread (worst minus best) and whether any spot is in danger.
export function startFairness(level) {
  const board = new Board(level);
  const steps = stepsFrom(board, board.checkpoints[1]);
  const danger = dangerSquares(board);
  const toPart1 = level.starts.map((s) => steps.get(`${s.x},${s.y}`) ?? Infinity);
  return {
    toPart1,
    spread: Math.max(...toPart1) - Math.min(...toPart1),
    inDanger: level.starts.some((s) => danger.has(`${s.x},${s.y}`)),
  };
}

export function isFair(level) {
  const { spread, inDanger } = startFairness(level);
  return spread <= MAX_START_SPREAD && !inDanger;
}

// Compares two score lists, first number first: is a better (smaller)?
const isLess = (a, b) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
};

// Pick four spots on the bottom row that are as fair as possible: about the
// same number of steps from part 1, out of danger, on plain floor, and
// at least two squares apart so nobody is boxed in. Among sets that are fair
// enough, the most spread out wins. Returns null if there aren't four usable spots.
export function pickFairStarts(level) {
  const board = new Board(level);
  const y = board.height - 1;
  const steps = stepsFrom(board, board.checkpoints[1]);
  const danger = dangerSquares(board);
  const spots = [];
  for (let x = 0; x < board.width; x++) {
    const k = `${x},${y}`;
    if (board.tileAt(x, y) !== "." || danger.has(k) || !steps.has(k)) continue;
    spots.push({ x, steps: steps.get(k) });
  }

  let best = null;
  let bestScore = null;
  const n = spots.length;
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      for (let c = b + 1; c < n; c++) {
        for (let d = c + 1; d < n; d++) {
          const set = [spots[a], spots[b], spots[c], spots[d]];
          const gaps = [set[1].x - set[0].x, set[2].x - set[1].x, set[3].x - set[2].x];
          if (Math.min(...gaps) < 2) continue;
          const s = set.map((p) => p.steps);
          // Fair enough first, then the widest smallest gap, then the
          // fairest, then the widest span.
          const spread = Math.max(...s) - Math.min(...s);
          const score = [Math.max(0, spread - MAX_START_SPREAD), -Math.min(...gaps), spread, -(set[3].x - set[0].x)];
          if (!bestScore || isLess(score, bestScore)) {
            best = set;
            bestScore = score;
          }
        }
      }
    }
  }
  return best && best.map((p) => ({ x: p.x, y, dir: 0 }));
}
