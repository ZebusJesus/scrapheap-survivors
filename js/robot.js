import { DX, DY, REGISTER_COUNT, turnLeft, turnRight, uTurn } from "./constants.js";

// A Robot stores its own state. Rules that involve the board
// (walls, pits) live in the functions below, which take the board as input.
export class Robot {
  constructor({ name, color, x, y, dir }) {
    this.name = name;
    this.color = color;
    this.x = x;
    this.y = y;
    this.dir = dir;

    // Where the robot comes back to after being destroyed.
    this.spawn = { x, y, dir };

    this.nextCheckpoint = 1;
    this.destroyed = false;

    // Cards dealt this round, and the cards programmed into each register.
    this.hand = [];
    this.registers = new Array(REGISTER_COUNT).fill(null);
  }

  respawn() {
    this.x = this.spawn.x;
    this.y = this.spawn.y;
    this.dir = this.spawn.dir;
    this.destroyed = false;
  }

  get programIsFull() {
    return this.registers.every((card) => card !== null);
  }
}

// Move a robot ONE square in direction `dir`.
// Returns a message for the log, or null if nothing worth logging happened.
// Check robot.destroyed afterwards to see whether it survived.
// It also returns whether the robot was blocked, so callers can stop early.
export function stepRobot(robot, board, dir) {
  if (board.isBlocked(robot.x, robot.y, dir)) {
    return { blocked: true, message: `${robot.name} bumps into a wall.` };
  }

  robot.x += DX[dir];
  robot.y += DY[dir];

  if (!board.isOnBoard(robot.x, robot.y)) {
    robot.destroyed = true;
    return { blocked: false, message: `${robot.name} drives off the edge of the board!` };
  }
  if (board.isPit(robot.x, robot.y)) {
    robot.destroyed = true;
    return { blocked: false, message: `${robot.name} falls into a pit!` };
  }
  return { blocked: false, message: null };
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
