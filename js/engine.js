// The engine runs the robots' programs.
//
// It is written as a GENERATOR function (note the `function*`). A generator
// can pause itself with `yield` and carry on later from the same spot.
// Every time something visible happens (a step, a turn), the engine yields
// an event. The caller (main.js) then redraws, waits a moment for the
// animation, and asks the generator for the next event.
//
// This keeps the rules here easy to read, top to bottom, with no timers or
// animation code mixed in.

import { REGISTER_COUNT, uTurn } from "./constants.js";
import { cardInfo } from "./deck.js";
import { moveOneSquare, rotateRobot, checkCheckpoint, respawnRobot } from "./robot.js";
import { runBoardElements } from "./elements.js";

// Runs every register for every robot. Yields events like:
//   { type: "register", register }     a new register starts
//   { type: "card", robot, card }      a robot reveals its card
//   { type: "step" | "turn", robot }   a robot moved or turned
//   { type: "belts" | "gears" }        the factory floor moved robots
//   { type: "lasers", beams }          lasers fired (beams are for drawing)
//   { type: "message", text }          something to show in the log
//   { type: "win", robot }             someone touched the final checkpoint
export function* runProgram(game) {
  const { board, robots } = game;

  for (let r = 0; r < REGISTER_COUNT; r++) {
    yield { type: "register", register: r };

    // Highest priority card goes first.
    const order = robots
      .filter((robot) => !robot.destroyed && robot.registers[r])
      .sort((a, b) => b.registers[r].priority - a.registers[r].priority);

    for (const robot of order) {
      // A robot destroyed earlier in this register doesn't get to act.
      if (robot.destroyed) continue;
      const card = robot.registers[r];
      yield { type: "card", robot, card };
      yield* playCard(robot, board, robots, card);
    }

    // Then the factory floor acts: belts, gears, lasers.
    yield* runBoardElements(game);

    // Finally, robots touch checkpoints.
    for (const robot of robots) {
      if (robot.destroyed) continue;
      const message = checkCheckpoint(robot, board);
      if (message) yield { type: "message", text: message };
      if (robot.nextCheckpoint > board.checkpointCount) {
        yield { type: "win", robot };
        return;
      }
    }
  }
}

// Carry out one card. `yield*` hands each of this generator's events
// straight up to whoever is running runProgram.
function* playCard(robot, board, robots, card) {
  const info = cardInfo(card);

  if (info.turn) {
    rotateRobot(robot, info.turn);
    yield { type: "turn", robot };
    return;
  }

  // Moving: one square at a time so walls, pits and other robots are
  // handled partway through a Move 2 or Move 3.
  const dir = info.move > 0 ? robot.dir : uTurn(robot.dir);
  for (let i = 0; i < Math.abs(info.move); i++) {
    const result = moveOneSquare(robot, dir, board, robots);
    for (const text of result.messages) yield { type: "message", text };
    if (result.blocked) return;
    yield { type: "step", robot };
    if (robot.destroyed) return;
  }
}

// At the end of a round, rebuild every destroyed robot.
// Returns log messages.
export function rebuildRobots(game) {
  const messages = [];
  for (const robot of game.robots) {
    if (!robot.destroyed) continue;
    respawnRobot(robot, game.board, game.robots);
    messages.push(`${robot.name} is rebuilt at its last checkpoint with ${robot.damage} damage.`);
  }
  return messages;
}
