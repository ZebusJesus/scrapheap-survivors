// How computer-controlled robots (junkbots) choose programs and upgrades.
//
// A bot plans its program IN ITS HEAD, one register at a time:
//
//   1. For register 1 it tries every DIFFERENT kind of card in its hand
//      (two Move 1 cards do the same thing, so only one is tried). For each,
//      it copies the board's robots (robot.clone()) and runs that register
//      with the real game engine.
//   2. From each of those results it tries every kind of card left for
//      register 2, and so on to register 5. This is a TREE SEARCH: it looks
//      at every sensibly different program, not just a few random ones.
//   3. Each finished program is given a score (see scoreResult) and the bot
//      plays the best one. Easier bots are sloppier: they pick any program
//      that is "nearly" as good as the best, and care less about damage.
//
// The score asks "how many cards will I still need to finish?". That comes
// from a ROUTE MAP worked out once per board (see buildRouteMap): for every
// square AND every way the robot could be facing, how many cards does it take
// to reach the next part? It is built by trying every card from every square
// with the real engine, so it knows about walls, pits, conveyor belts and
// gears, and about needing to turn round before driving off.
//
// The other robots are treated as standing still while the bot thinks (it
// can't know what cards they'll play), but they can still be pushed and they
// still fire their lasers.

import {
  DX, DY, MAX_DAMAGE, LOCK_DAMAGE, REGISTER_COUNT, CARD_TYPES, STATION_REPAIR, SHUTDOWN_REPAIR,
} from "./constants.js";
import { runRegister } from "./engine.js";
import { Robot } from "./robot.js";
import { UPGRADES, buyUpgrade } from "./upgrades.js";

export const DIFFICULTIES = {
  easy: {
    label: "Easy",
    short: "Scatterbrained",
    description: "Bots know where they're going but often fumble their cards, and they don't mind getting hurt.",
    // slack: how far (in cards) from the best program a bot will settle for.
    // shutdownAt: how much damage before the bot shuts down to repair.
    slack: 2.5, carefulness: 0.3, aggression: 0, shopping: "rarely", scrapping: "never", shutdownAt: Infinity,
  },
  normal: {
    label: "Normal",
    short: "Careful",
    description: "Bots plan a good route to each part, make the odd slip, and avoid the worst dangers.",
    slack: 0.8, carefulness: 0.7, aggression: 0.2, shopping: "randomly", scrapping: "to survive", shutdownAt: LOCK_DAMAGE + 1,
  },
  hard: {
    label: "Hard",
    short: "Cunning",
    description: "Bots plan the best route they can, dodge lasers and pits, shove rivals and buy upgrades wisely.",
    slack: 0, carefulness: 1, aggression: 0.5, shopping: "wisely", scrapping: "wisely", shutdownAt: LOCK_DAMAGE,
  },
};

// Scores are in "hundredths of a card": 100 points = one card's worth of
// progress towards finishing.
const CARD = 100;

// --- Choosing a program --------------------------------------------------

// Copies of everyone else, standing still (the bot can't know their cards).
function stillOthers(robot, game) {
  return game.robots
    .filter((r) => r !== robot && !r.out)
    .map((r) => {
      const copy = r.clone();
      copy.registers = copy.registers.map(() => null);
      return copy;
    });
}

// Returns what the bot expects its chosen program to do: { collects }, true
// if it should pick up a part (or win) this round.
export function chooseProgram(robot, game, difficulty) {
  const settings = DIFFICULTIES[difficulty];
  const { board } = game;

  // The starting position: this robot plus copies of everyone else
  // standing still.
  const others = stillOthers(robot, game);
  const me = robot.clone();
  me.registers = [...robot.registers];

  const results = []; // { program, score }
  const start = { me, others, risk: 0 };

  // Depth-first search through the registers.
  const explore = (state, r, hand, program) => {
    if (r === REGISTER_COUNT || state.me.destroyed || state.won) {
      // Fill any registers we didn't get to (the robot was wrecked or won)
      // with leftover cards: they won't be played anyway.
      const filled = [...program];
      const spare = [...hand];
      for (let i = r; i < REGISTER_COUNT; i++) {
        if (filled[i] === null) filled[i] = spare.shift() ?? null;
      }
      const collects = state.won || state.me.nextCheckpoint > robot.nextCheckpoint;
      results.push({ program: filled, score: scoreResult(state, robot, game, settings), collects });
      return;
    }

    let choices;
    if (program[r] !== null) {
      choices = [{ card: program[r], rest: hand }]; // a locked register
    } else {
      // One card of each type: the highest priority one, so it moves first.
      const bestOfType = new Map();
      for (const card of hand) {
        const held = bestOfType.get(card.type);
        if (!held || card.priority > held.priority) bestOfType.set(card.type, card);
      }
      choices = [...bestOfType.values()].map((card) => ({ card, rest: hand.filter((c) => c !== card) }));
      if (choices.length === 0) choices = [{ card: null, rest: hand }]; // out of cards
    }

    for (const { card, rest } of choices) {
      const next = cloneState(state);
      next.me.registers = next.me.registers.map(() => null);
      next.me.registers[r] = card;
      next.won = playRegister(board, next, r);
      next.risk = state.risk + dangerNearby(board, next);
      const nextProgram = [...program];
      nextProgram[r] = card;
      explore(next, r + 1, rest, nextProgram);
    }
  };

  explore(start, 0, [...robot.hand], [...robot.registers]);
  if (results.length === 0) return { collects: false };

  // Pick the best program, or (for sloppier bots) any program close to it.
  const best = Math.max(...results.map((r) => r.score));
  const goodEnough = results.filter((r) => r.score >= best - settings.slack * CARD);
  const pick = goodEnough[Math.floor(Math.random() * goodEnough.length)];
  robot.registers = pick.program;
  return { collects: pick.collects };
}

// --- Shutting down to repair -------------------------------------------------
//
// Should this bot shut down for the round (play no cards, repair 2 damage)?
//   Easy bots never think of it.
//   Normal bots do once two registers are locked; Hard bots once one is.
// Either way, only if sitting still this round is safe (no belt carrying it
// into sludge, no laser undoing the repairs) and, for Hard bots, if their
// best program wouldn't grab a part this round anyway.
export function chooseShutdown(robot, game, difficulty) {
  const settings = DIFFICULTIES[difficulty];
  if (robot.damage < settings.shutdownAt) return false;

  // Imagine sitting the round out.
  const state = { me: robot.clone(), others: stillOthers(robot, game), risk: 0 };
  state.me.shutDown = true;
  state.me.registers = state.me.registers.map(() => null);
  for (let r = 0; r < REGISTER_COUNT; r++) playRegister(game.board, state, r);
  if (state.me.destroyed) return false;
  const after = Math.max(0, state.me.damage - SHUTDOWN_REPAIR - stationRepair(game.board, state.me));
  if (after >= robot.damage) return false; // it would get shot as much as it repairs

  if (difficulty === "hard") {
    const plan = robot.clone();
    plan.registers = [...robot.registers];
    if (chooseProgram(plan, game, difficulty).collects) return false;
  }
  return true;
}

// How much a repair station (or a part's square) will fix at the end of the
// round for a robot standing at its position.
function stationRepair(board, robot) {
  let fixed = 0;
  if (board.isRepairStation(robot.x, robot.y)) fixed += STATION_REPAIR;
  if (board.checkpointAt(robot.x, robot.y)) fixed += 1;
  return fixed;
}

function cloneState(state) {
  return { me: state.me.clone(), others: state.others.map((r) => r.clone()), won: state.won, risk: state.risk };
}

// Run register `r` for everyone in `state`. Returns true if `me` won.
function playRegister(board, state, r) {
  const sim = { board, robots: [state.me, ...state.others] };
  // The engine may ask "scrap an upgrade?": in its head the bot never answers,
  // so it imagines taking the damage.
  const engine = runRegister(sim, r);
  let step = engine.next();
  while (!step.done) step = engine.next();
  return step.value === true && state.me.nextCheckpoint > board.checkpointCount;
}

// The other robots WILL move, and might shove us. Standing right next to
// the edge or a pit with a rival close by is asking for trouble, so each
// register that ends like that counts as a little risk.
function dangerNearby(board, state) {
  const { me, others } = state;
  if (me.destroyed) return 0;
  const near = others.some((o) => !o.destroyed && Math.abs(o.x - me.x) + Math.abs(o.y - me.y) <= 3);
  if (!near) return 0;
  let risk = 0;
  for (let dir = 0; dir < 4; dir++) {
    if (board.isBlocked(me.x, me.y, dir)) continue;
    const nx = me.x + DX[dir];
    const ny = me.y + DY[dir];
    if (!board.isOnBoard(nx, ny) || (board.isPit(nx, ny) && !me.has("hover"))) risk += 0.6;
  }
  return risk;
}

// --- Scoring a result ---------------------------------------------------------
//
// Higher is better. Mostly: fewer cards still needed to finish the game.
function scoreResult(state, robot, game, settings) {
  const { board } = game;
  const { me } = state;
  if (state.won) return 1_000_000;

  let score = 0;
  if (me.destroyed) {
    // Rebuilt at the start (pit) or the last part, a life lighter.
    const point = me.respawnPoint;
    const where = { x: point.x, y: point.y, dir: point.dir };
    score -= cardsToFinish(board, me, where) * CARD;
    score -= (me.lives <= 1 ? 50 : 4) * CARD * settings.carefulness + 2 * CARD;
    score -= damageCost(2) * settings.carefulness;
  } else {
    score -= cardsToFinish(board, me, me) * CARD;
    // Ending on a repair station (or a part's square) fixes some damage.
    score -= damageCost(Math.max(0, me.damage - stationRepair(board, me))) * settings.carefulness;
  }
  score += (me.power - robot.power) * 0.15 * CARD;
  // Upgrades eaten by acid (scrapping to block a laser only happens for real,
  // never in a bot's head).
  for (const id of robot.upgrades) {
    if (!me.upgrades.has(id)) score -= UPGRADES[id].value * 0.25 * CARD * settings.carefulness;
  }
  score -= state.risk * CARD * settings.carefulness;

  // Aggression: knocking rivals about, wrecking them, and above all holding
  // back whoever is ahead.
  if (settings.aggression > 0) {
    for (const other of state.others) {
      const before = game.robots.find((r) => r === other.original);
      if (!before) continue;
      const leader = before.nextCheckpoint >= robot.nextCheckpoint ? 1.5 : 0.7;
      let hurt = (other.damage - before.damage) * 0.3 * CARD;
      if (other.destroyed) hurt += (other.destroyedBy === "pit" ? 6 : 3) * CARD;
      score += hurt * leader * settings.aggression;
    }
  }
  return score;
}

// How bad is having this much damage? Each point is one fewer card next
// round; from LOCK_DAMAGE on, registers lock too, which is much worse.
function damageCost(damage) {
  let cost = 0;
  for (let d = 1; d <= damage; d++) {
    cost += d < LOCK_DAMAGE ? 0.25 * CARD : d < MAX_DAMAGE - 1 ? 0.9 * CARD : 2 * CARD;
  }
  return cost;
}

// --- Route maps -------------------------------------------------------------
//
// cardsToFinish: about how many cards the robot needs to collect every part
// it still needs, starting from position `at` ({ x, y, dir }).
function cardsToFinish(board, robot, at) {
  const hover = robot.has("hover");
  const gyro = robot.has("gyro");
  const UNREACHABLE = 40;
  let total = Math.min(routeMap(board, robot.nextCheckpoint, hover, gyro)[stateIndex(board, at)], UNREACHABLE);
  for (let part = robot.nextCheckpoint; part < board.checkpointCount; part++) {
    total += Math.min(legCost(board, part, hover, gyro), UNREACHABLE);
  }
  return total;
}

// Each square has four "states", one per direction the robot can face.
function stateIndex(board, { x, y, dir }) {
  return (y * board.width + x) * 4 + dir;
}

// Cards needed from part `part` to part `part + 1`, from the best facing.
function legCost(board, part, hover, gyro) {
  const map = routeMap(board, part + 1, hover, gyro);
  const { x, y } = board.checkpoints[part];
  return Math.min(...[0, 1, 2, 3].map((dir) => map[stateIndex(board, { x, y, dir })]));
}

// Route maps are worked out once for each board/part/upgrades combination
// and remembered. A WeakMap lets the browser throw a board's maps away once
// nothing uses that board any more.
const routeCache = new WeakMap();

function routeMap(board, part, hover, gyro) {
  const key = `${part}:${hover}:${gyro}`;
  let cache = routeCache.get(board);
  if (!cache) routeCache.set(board, (cache = new Map()));
  if (!cache.has(key)) cache.set(key, buildRouteMap(board, part, hover, gyro));
  return cache.get(key);
}

// For every state, the fewest cards that get the robot onto `part` at the
// end of a register. Built in two steps:
//   1. MOVES: from every state, play every kind of card (alone on the board,
//      with the real engine) and note where the robot ends up. Moves that
//      wreck the robot are left out.
//   2. A BREADTH-FIRST SEARCH backwards from the part: states that reach it
//      in 1 card, then those that reach one of THOSE in 1 card, and so on.
function buildRouteMap(board, part, hover, gyro) {
  const count = board.width * board.height * 4;
  const cost = new Array(count).fill(Infinity);
  const target = board.checkpoints[part];
  if (!target) return cost;

  const cardsByType = Object.keys(CARD_TYPES).map((type) => ({ id: -1, type, priority: 0 }));
  const cameFrom = Array.from({ length: count }, () => []); // reverse moves
  const queue = [];
  const tester = new Robot({ name: "planner", color: "", x: 0, y: 0, dir: 0 });
  if (hover) tester.upgrades.add("hover");
  if (gyro) tester.upgrades.add("gyro");

  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      if ((board.isPit(x, y) && !hover) || board.isTesla(x, y)) continue;
      for (let dir = 0; dir < 4; dir++) {
        const from = stateIndex(board, { x, y, dir });
        for (const card of cardsByType) {
          const robot = tester.clone();
          Object.assign(robot, { x, y, dir, destroyed: false, nextCheckpoint: part, damage: 0 });
          robot.registers = [card, null, null, null, null];
          const engine = runRegister({ board, robots: [robot] }, 0);
          while (!engine.next().done) { /* thinking... */ }
          if (robot.destroyed) continue;
          if (robot.x === target.x && robot.y === target.y) {
            if (cost[from] === Infinity) {
              cost[from] = 1;
              queue.push(from);
            }
          } else {
            cameFrom[stateIndex(board, robot)].push(from);
          }
        }
      }
    }
  }

  // Search outwards from the part, cheapest first. Every card costs 1, and
  // ending a register on a hazard (acid, a tesla coil's ring, a crusher)
  // costs a little more, so routes steer round them when there's a way.
  // Costs are small whole numbers, so a list of "buckets", one per cost,
  // works as the priority queue.
  const buckets = [[], queue];
  for (let c = 1; c < buckets.length; c++) {
    for (const state of buckets[c] ?? []) {
      if (cost[state] !== c) continue; // already reached more cheaply
      const square = Math.floor(state / 4);
      const step = 1 + hazardCost(board, square % board.width, Math.floor(square / board.width), hover);
      for (const prev of cameFrom[state]) {
        const total = c + step;
        if (total < cost[prev]) {
          cost[prev] = total;
          (buckets[total] ??= []).push(prev);
        }
      }
    }
  }
  // Standing on the part already counts as nothing left to do.
  for (let dir = 0; dir < 4; dir++) cost[stateIndex(board, { ...target, dir })] = 0;
  return cost;
}

// Extra cards' worth of "cost" for ending a register on (x, y): hazards
// that hurt (or eat upgrades) there.
function hazardCost(board, x, y, hover) {
  let extra = 0;
  if (board.isAcid(x, y) && !hover) extra++;
  if (board.inTeslaRange(x, y)) extra++;
  if (board.crusherAt(x, y)) extra++;
  return extra;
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
