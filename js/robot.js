import {
  DX, DY, REGISTER_COUNT, HAND_SIZE, RESPAWN_DAMAGE, STARTING_LIVES, LOCK_DAMAGE,
  MAX_DAMAGE, turnLeft, turnRight, uTurn,
} from "./constants.js";

// A Robot stores its own state. Rules that involve the board
// (walls, pits) live in the functions below, which take the board as input.
export class Robot {
  constructor({ name, color, x, y, dir }) {
    this.name = name;
    this.color = color;
    this.x = x;
    this.y = y;
    this.dir = dir;

    // Where the robot started the game. Falling into a pit sends it back here.
    this.start = { x, y, dir };

    // Where the robot comes back to after being destroyed any other way.
    // This moves to each part (checkpoint) as the robot collects it.
    this.spawn = { x, y, dir };

    // How the robot was last destroyed: "pit", "edge" or "damage".
    this.destroyedBy = null;

    this.nextCheckpoint = 1;
    this.destroyed = false;
    this.damage = 0;
    this.lives = STARTING_LIVES;
    this.out = false; // true once all lives are used up

    // Power points, the upgrades bought with them, and this round's shop offers.
    this.power = 0;
    this.upgrades = new Set(); // upgrade ids, e.g. "armour"
    this.offers = [];
    this.armourUsed = false;   // Scrap Armour blocks 1 damage per round
    this.prismUsed = false;    // the Prism bends 1 laser per round
    this.mirrorBounces = 0;    // lasers the Hubcap Mirror can still bounce
    this.batteryCharge = 0;    // Potato Battery: rounds since its last ⚡

    // Shut down for this round: plays no cards and doesn't fire its laser,
    // but repairs damage at the end of the round (see endOfRound).
    this.shutDown = false;

    // Cards dealt this round, and the cards programmed into each register.
    this.hand = [];
    this.registers = new Array(REGISTER_COUNT).fill(null);
  }

  has(upgradeId) {
    return this.upgrades.has(upgradeId);
  }

  destroy(cause) {
    this.destroyed = true;
    this.destroyedBy = cause;
  }

  // Where this robot will be rebuilt: back at the very start after a pit,
  // otherwise at the last part it collected.
  get respawnPoint() {
    return this.destroyedBy === "pit" ? this.start : this.spawn;
  }

  respawn() {
    const point = this.respawnPoint;
    this.x = point.x;
    this.y = point.y;
    this.dir = point.dir;
    this.destroyed = false;
    this.destroyedBy = null;
    this.damage = RESPAWN_DAMAGE;
  }

  // Each point of damage means one fewer card dealt. Extra Memory adds one.
  get handSize() {
    const bonus = this.has("memory") ? 1 : 0;
    return Math.max(0, HAND_SIZE + bonus - this.damage);
  }

  // How many registers are locked, counting back from the last one.
  // A locked register keeps its card from last round and can't be changed.
  get lockedCount() {
    return Math.min(REGISTER_COUNT, Math.max(0, this.damage - LOCK_DAMAGE + 1));
  }

  isLocked(register) {
    return register >= REGISTER_COUNT - this.lockedCount;
  }

  // Shut down for this round instead of running a program. Locked
  // registers keep their cards for next round; the rest are emptied.
  shutDownForRound() {
    this.shutDown = true;
    this.registers = this.registers.map((card, i) => (this.isLocked(i) ? card : null));
  }

  get programIsFull() {
    return this.registers.every((card) => card !== null);
  }

  // A copy that can be changed without touching the original. The bots use
  // this to try out programs "in their head" before choosing one.
  clone() {
    const copy = Object.assign(Object.create(Robot.prototype), this);
    copy.start = { ...this.start };
    copy.spawn = { ...this.spawn };
    copy.upgrades = new Set(this.upgrades);
    copy.offers = [...this.offers];
    copy.hand = [...this.hand];
    copy.registers = [...this.registers];
    copy.original = this.original ?? this;
    return copy;
  }
}

// The robot standing on (x, y), or null. Destroyed robots aren't on the board.
export function robotAt(robots, x, y) {
  return robots.find((r) => !r.destroyed && r.x === x && r.y === y) ?? null;
}

// Does this robot fall in if it's on (x, y)? Not if it has Hover Jets.
export function fallsIntoPit(robot, board) {
  return board.isPit(robot.x, robot.y) && !robot.has("hover");
}

// Deal damage to a robot. Every source of damage (lasers, rams) goes through
// here, so Scrap Armour and destruction are handled in one place.
// Returns log messages.
export function damageRobot(robot, amount, source) {
  const messages = [];
  if (robot.has("armour") && !robot.armourUsed && amount > 0) {
    robot.armourUsed = true;
    amount--;
    messages.push(`${robot.name}'s Scrap Armour soaks up 1 damage.`);
  }
  if (amount <= 0) return messages;

  robot.damage += amount;
  messages.push(`${robot.name} takes ${amount} damage from ${source} (${robot.damage} total).`);
  // Duct Tape holds a robot together ONCE, then it's used up.
  if (robot.damage >= MAX_DAMAGE && robot.has("ductTape")) {
    robot.damage = MAX_DAMAGE - 1;
    robot.upgrades.delete("ductTape");
    messages.push(`${robot.name} is held together with 🩹 Duct Tape (${robot.damage} damage). The tape's used up.`);
  }
  if (robot.damage >= MAX_DAMAGE && !robot.destroyed) {
    robot.destroy("damage");
    messages.push(`${robot.name} falls apart into a heap of scrap!`);
  }
  return messages;
}

// Move `mover` ONE square in direction `dir`, pushing any robots in the way.
//
// Pushing works as a chain: if A moves into B, B is pushed; if B is pushed
// into C, C is pushed too, and so on. If there is a wall (or a robot with
// Magnet Boots) anywhere along the chain, NOBODY moves. Pushed robots can be
// shoved into pits or off the board.
//
// Returns { blocked, messages }. Check each robot's .destroyed afterwards.
export function moveOneSquare(mover, dir, board, robots, { ram = true } = {}) {
  // 1. Work out who is in the chain, and whether anything stops it.
  const chain = [mover];
  let x = mover.x;
  let y = mover.y;
  while (true) {
    if (board.isBlocked(x, y, dir)) {
      const message = chain.length === 1
        ? `${mover.name} bumps into a junk pile.`
        : `${mover.name} can't push ${names(chain.slice(1))}: there's junk in the way.`;
      return { blocked: true, messages: [message] };
    }
    x += DX[dir];
    y += DY[dir];
    const next = robotAt(robots, x, y);
    if (!next) break; // empty square: the chain ends here
    if (next.has("magnets")) {
      return { blocked: true, messages: [`${mover.name} can't budge ${next.name}: Magnet Boots!`] };
    }
    chain.push(next);
  }

  // 2. Everybody in the chain moves one square.
  const messages = [];
  if (chain.length > 1) messages.push(`${mover.name} pushes ${names(chain.slice(1))}.`);

  for (const robot of chain) {
    robot.x += DX[dir];
    robot.y += DY[dir];
    if (!board.isOnBoard(robot.x, robot.y)) {
      robot.destroy("edge");
      messages.push(`${robot.name} tumbles off the edge of the scrapheap!`);
    } else if (fallsIntoPit(robot, board)) {
      robot.destroy("pit");
      messages.push(`${robot.name} sinks into a sludge pit!`);
    }
  }

  // 3. Ram Plate: robots you shove take a knock.
  if (ram && mover.has("ram")) {
    for (const pushed of chain.slice(1)) {
      if (!pushed.destroyed) messages.push(...damageRobot(pushed, 1, `${mover.name}'s Ram Plate`));
    }
  }
  return { blocked: false, messages };
}

function names(robots) {
  return robots.map((r) => r.name).join(" and ");
}

// Bring a destroyed robot back at its respawn point (its start square after
// a pit, otherwise its last part). If another robot is standing
// there, use the nearest free, safe square instead.
// Searches outwards in growing "rings" of distance 1, 2, 3...
export function respawnRobot(robot, board, robots) {
  // Read this BEFORE calling robot.respawn(), which clears destroyedBy.
  const { x: sx, y: sy } = robot.respawnPoint;
  const isFree = (x, y) =>
    board.isOnBoard(x, y) && !board.isPit(x, y) && !board.isTesla(x, y) && !board.isAcid(x, y) &&
    !robotAt(robots, x, y);

  for (let dist = 0; dist < board.width + board.height; dist++) {
    for (let dy = -dist; dy <= dist; dy++) {
      for (let dx = -dist; dx <= dist; dx++) {
        if (Math.abs(dx) + Math.abs(dy) !== dist) continue; // only this ring
        if (isFree(sx + dx, sy + dy)) {
          robot.respawn();
          robot.x = sx + dx;
          robot.y = sy + dy;
          return;
        }
      }
    }
  }
}

export function rotateRobot(robot, how) {
  if (how === "left") robot.dir = turnLeft(robot.dir);
  else if (how === "right") robot.dir = turnRight(robot.dir);
  else if (how === "uturn") robot.dir = uTurn(robot.dir);
}

// If the robot is standing on the part it needs next, it picks it up.
// The robot's spawn point moves to that spot.
export function checkCheckpoint(robot, board) {
  const cp = board.checkpointAt(robot.x, robot.y);
  if (cp && cp === robot.nextCheckpoint) {
    robot.nextCheckpoint++;
    robot.spawn = { x: robot.x, y: robot.y, dir: robot.dir };
    return `${robot.name} grabs the ${board.partIcon(cp)} ${board.partName(cp)} (part ${cp} of ${board.checkpointCount})!`;
  }
  return null;
}
