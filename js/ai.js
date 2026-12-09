// How computer-controlled robots (junkbots) choose programs and upgrades.
//
// The trick: a bot tries out programs IN ITS HEAD. It copies itself
// (robot.clone()), runs the real game engine on the copy, and looks at where
// the copy ended up. It does this many times with different random programs
// and keeps the one that scored best. Harder bots try more programs and care
// more about damage.
//
// The other robots are treated as standing still during the bot's "thinking"
// (it can't know what cards they'll play), but they can still be pushed and
// they still fire their lasers.

import { DX, DY, MAX_DAMAGE, LOCK_DAMAGE } from "./constants.js";
import { shuffle } from "./deck.js";
import { runProgram } from "./engine.js";
import { UPGRADES, buyUpgrade } from "./upgrades.js";

export const DIFFICULTIES = {
  easy: {
    label: "Easy",
    short: "Scatterbrained",
    description: "Bots barely think: they try 8 random programs and don't mind getting hurt.",
    tries: 8, carefulness: 0, shopping: "rarely", scrapping: "never",
  },
  normal: {
    label: "Normal",
    short: "Careful",
    description: "Bots try 40 programs and avoid the worst dangers.",
    tries: 40, carefulness: 1, shopping: "randomly", scrapping: "to survive",
  },
  hard: {
    label: "Hard",
    short: "Cunning",
    description: "Bots try 300 programs, dodge lasers and pits, and buy upgrades wisely.",
    tries: 300, carefulness: 3, shopping: "wisely", scrapping: "wisely",
  },
};

// --- Choosing a program --------------------------------------------------

export function chooseProgram(robot, game, difficulty) {
  const { tries, carefulness } = DIFFICULTIES[difficulty];
  // Only empty registers can be filled (locked ones already hold a card).
  const open = [];
  robot.registers.forEach((card, i) => { if (card === null) open.push(i); });

  let best = null;
  let bestScore = -Infinity;
  for (let t = 0; t < tries; t++) {
    const picks = shuffle([...robot.hand]);
    const program = [...robot.registers];
    open.forEach((slot, i) => { program[slot] = picks[i] ?? null; });

    const score = scoreProgram(robot, program, game, carefulness);
    if (score > bestScore) {
      bestScore = score;
      best = program;
    }
  }
  robot.registers = best ?? robot.registers;
}

// Run `program` on a copy of the robot and score the result. Higher is better.
function scoreProgram(robot, program, game, carefulness) {
  const me = robot.clone();
  me.registers = program;
  const others = game.robots
    .filter((r) => r !== robot && !r.out)
    .map((r) => {
      const copy = r.clone();
      copy.registers = copy.registers.map(() => null); // they stand still
      return copy;
    });

  // Run the real engine to the end. We don't need the events, only the
  // final state, so we just loop through them and do nothing.
  const sim = { board: game.board, robots: [me, ...others] };
  for (const _event of runProgram(sim)) { /* thinking... */ }

  const { board } = game;
  if (me.nextCheckpoint > board.checkpointCount) return 1_000_000; // a win!

  let score = (me.nextCheckpoint - robot.nextCheckpoint) * 1000;
  if (me.destroyed) {
    // Sinking in a pit (back to the start) is the worst thing that can happen.
    score -= me.destroyedBy === "pit" ? 2500 : 1500;
  } else {
    const dist = distanceToPart(board, me.x, me.y, me.nextCheckpoint, me.has("hover"));
    score -= Math.min(dist, 200) * 10;
  }
  score -= (me.damage - robot.damage) * 5 * carefulness;
  score += (me.power - robot.power) * 4 * carefulness;
  return score;
}

// --- Path distances --------------------------------------------------------
//
// How many squares does a robot need to drive to reach a part, going round
// junk piles and (unless it can hover) sludge pits? Worked out with a
// BREADTH-FIRST SEARCH: start at the part, visit every square 1 step away,
// then every square 2 steps away, and so on. Each board/part combination is
// worked out once and remembered ("cached"). A WeakMap lets the browser throw
// away a board's distances once nothing uses that board any more.

const distanceCache = new WeakMap();

function distanceToPart(board, x, y, part, canHover) {
  const key = `${part}:${canHover}`;
  let cache = distanceCache.get(board);
  if (!cache) distanceCache.set(board, (cache = new Map()));
  if (!cache.has(key)) cache.set(key, buildDistanceMap(board, part, canHover));
  return cache.get(key)[y]?.[x] ?? Infinity;
}

function buildDistanceMap(board, part, canHover) {
  const dist = Array.from({ length: board.height }, () => new Array(board.width).fill(Infinity));
  const target = board.checkpoints[part];
  if (!target) return dist;

  dist[target.y][target.x] = 0;
  const queue = [target];
  while (queue.length > 0) {
    const { x, y } = queue.shift();
    for (let dir = 0; dir < 4; dir++) {
      const nx = x + DX[dir];
      const ny = y + DY[dir];
      if (!board.isOnBoard(nx, ny) || dist[ny][nx] !== Infinity) continue;
      if (board.isBlocked(x, y, dir)) continue;
      if (board.isPit(nx, ny) && !canHover) continue;
      dist[ny][nx] = dist[y][x] + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// --- Shopping ---------------------------------------------------------------
//
// Returns the names of anything bought, for the log.
export function chooseUpgrades(robot, difficulty) {
  const { shopping } = DIFFICULTIES[difficulty];
  const bought = [];
  const affordable = () => robot.offers.filter((id) => UPGRADES[id].cost <= robot.power);

  if (shopping === "rarely") {
    // Easy bots only sometimes bother, and grab whatever.
    const options = affordable();
    if (options.length > 0 && Math.random() < 0.25) {
      const id = options[Math.floor(Math.random() * options.length)];
      if (buyUpgrade(robot, id)) bought.push(UPGRADES[id].name);
    }
  } else if (shopping === "randomly") {
    // Normal bots buy one random thing they can afford.
    const options = affordable();
    if (options.length > 0) {
      const id = options[Math.floor(Math.random() * options.length)];
      if (buyUpgrade(robot, id)) bought.push(UPGRADES[id].name);
    }
  } else {
    // Hard bots rank the offers. If the best one is worth saving up for,
    // they wait for it instead of wasting points on something worse.
    const ranked = [...robot.offers].sort((a, b) => UPGRADES[b].value - UPGRADES[a].value);
    for (const id of ranked) {
      if (UPGRADES[id].cost <= robot.power) {
        if (buyUpgrade(robot, id)) bought.push(UPGRADES[id].name);
      } else if (UPGRADES[id].value >= 7) {
        break; // save up for this one
      }
    }
  }
  return bought;
}

// --- Scrapping an upgrade to block a laser -----------------------------------
//
// A bot has been shot. Returns the id of the upgrade to scrap (its least
// valuable one), or null to take the damage.
//   Easy bots never think of it.
//   Normal bots only do it to avoid falling apart.
//   Hard bots also do it to stop a register locking, if the upgrade is cheap.
export function chooseScrap(robot, damage, difficulty) {
  const { scrapping } = DIFFICULTIES[difficulty];
  if (scrapping === "never" || robot.upgrades.size === 0) return null;

  const soaked = robot.has("armour") && !robot.armourUsed ? 1 : 0;
  const damageAfter = robot.damage + damage - soaked;
  const cheapest = [...robot.upgrades].sort((a, b) => UPGRADES[a].value - UPGRADES[b].value)[0];

  if (damageAfter >= MAX_DAMAGE) return cheapest;
  if (scrapping === "wisely" && damageAfter >= LOCK_DAMAGE && UPGRADES[cheapest].value <= 6) return cheapest;
  return null;
}
