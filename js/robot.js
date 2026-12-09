import { DX, DY, turnLeft, turnRight, uTurn } from "./constants.js";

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
  }

  respawn() {
    this.x = this.spawn.x;
    this.y = this.spawn.y;
    this.dir = this.spawn.dir;
    this.destroyed = false;
  }
}

// Move a robot `steps` squares. Positive = forwards, negative = backwards.
// Moves one square at a time so a wall or pit halfway along stops it.
// Returns a list of human-readable events for the log.
export function moveRobot(robot, board, steps) {
  const events = [];
  const moveDir = steps >= 0 ? robot.dir : uTurn(robot.dir);
  const count = Math.abs(steps);

  for (let i = 0; i < count; i++) {
    if (board.isBlocked(robot.x, robot.y, moveDir)) {
      events.push(`${robot.name} bumps into a wall.`);
      break;
    }

    robot.x += DX[moveDir];
    robot.y += DY[moveDir];

    if (!board.isOnBoard(robot.x, robot.y)) {
      robot.destroyed = true;
      events.push(`${robot.name} drives off the edge of the board!`);
      break;
    }
    if (board.isPit(robot.x, robot.y)) {
      robot.destroyed = true;
      events.push(`${robot.name} falls into a pit!`);
      break;
    }
  }
  return events;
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
