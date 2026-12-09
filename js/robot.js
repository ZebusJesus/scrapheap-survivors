import {
  DX, DY, REGISTER_COUNT, HAND_SIZE, RESPAWN_DAMAGE, STARTING_LIVES, LOCK_DAMAGE,
  turnLeft, turnRight, uTurn,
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
    // This moves to each checkpoint as the robot reaches it.
    this.spawn = { x, y, dir };

    // How the robot was last destroyed: "pit", "edge" or "laser".
    this.destroyedBy = null;

    this.nextCheckpoint = 1;
    this.destroyed = false;
    this.damage = 0;
    this.lives = STARTING_LIVES;
    this.out = false; // true once all lives are used up

    // Cards dealt this round, and the cards programmed into each register.
    this.hand = [];
    this.registers = new Array(REGISTER_COUNT).fill(null);
  }

  destroy(cause) {
    this.destroyed = true;
    this.destroyedBy = cause;
  }

  // Where this robot will be rebuilt: back at the very start after a pit,
  // otherwise at the last checkpoint it reached.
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

  // Each point of damage means one fewer card dealt.
  get handSize() {
    return Math.max(0, HAND_SIZE - this.damage);
  }

  // How many registers are locked, counting back from the last one.
  // A locked register keeps its card from last round and can't be changed.
  get lockedCount() {
    return Math.min(REGISTER_COUNT, Math.max(0, this.damage - LOCK_DAMAGE + 1));
  }

  isLocked(register) {
    return register >= REGISTER_COUNT - this.lockedCount;
  }

  get programIsFull() {
    return this.registers.every((card) => card !== null);
  }
}

// The robot standing on (x, y), or null. Destroyed robots aren't on the board.
export function robotAt(robots, x, y) {
  return robots.find((r) => !r.destroyed && r.x === x && r.y === y) ?? null;
}

// Move `mover` ONE square in direction `dir`, pushing any robots in the way.
//
// Pushing works as a chain: if A moves into B, B is pushed; if B is pushed
// into C, C is pushed too, and so on. If there is a wall anywhere along the
// chain, NOBODY moves. Pushed robots can be shoved into pits or off the board.
//
// Returns { blocked, messages }. Check each robot's .destroyed afterwards.
export function moveOneSquare(mover, dir, board, robots) {
  // 1. Work out who is in the chain, and whether a wall stops it.
  const chain = [mover];
  let x = mover.x;
  let y = mover.y;
  while (true) {
    if (board.isBlocked(x, y, dir)) {
      const message = chain.length === 1
        ? `${mover.name} bumps into a wall.`
        : `${mover.name} can't push ${names(chain.slice(1))}: there's a wall in the way.`;
      return { blocked: true, messages: [message] };
    }
    x += DX[dir];
    y += DY[dir];
    const next = robotAt(robots, x, y);
    if (!next) break; // empty square: the chain ends here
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
      messages.push(`${robot.name} goes off the edge of the board!`);
    } else if (board.isPit(robot.x, robot.y)) {
      robot.destroy("pit");
      messages.push(`${robot.name} falls into a pit!`);
    }
  }
  return { blocked: false, messages };
}

function names(robots) {
  return robots.map((r) => r.name).join(" and ");
}

// Bring a destroyed robot back at its respawn point (its start square after
// a pit, otherwise its last checkpoint). If another robot is standing
// there, use the nearest free, safe square instead.
// Searches outwards in growing "rings" of distance 1, 2, 3...
export function respawnRobot(robot, board, robots) {
  // Read this BEFORE calling robot.respawn(), which clears destroyedBy.
  const { x: sx, y: sy } = robot.respawnPoint;
  const isFree = (x, y) =>
    board.isOnBoard(x, y) && !board.isPit(x, y) && !robotAt(robots, x, y);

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

// If the robot is standing on the checkpoint it needs next, advance it.
// The robot's spawn point moves to the checkpoint it just reached.
export function checkCheckpoint(robot, board) {
  const cp = board.checkpointAt(robot.x, robot.y);
  if (cp && cp === robot.nextCheckpoint) {
    robot.nextCheckpoint++;
    robot.spawn = { x: robot.x, y: robot.y, dir: robot.dir };
    return `${robot.name} reaches checkpoint ${cp}!`;
  }
  return null;
}
