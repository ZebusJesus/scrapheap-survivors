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

import { REGISTER_COUNT, POWER_PER_CHARGE, STATION_REPAIR, SHUTDOWN_REPAIR, REPAIR_KIT_FROM, uTurn } from "./constants.js";
import { cardInfo } from "./deck.js";
import { moveOneSquare, rotateRobot, checkCheckpoint, respawnRobot } from "./robot.js";
import { runBoardElements } from "./elements.js";

// Runs every register for every robot. Yields events like:
//   { type: "register", register }     a new register starts
//   { type: "card", robot, card }      a robot reveals its card
//   { type: "step" | "turn", robot }   a robot moved or turned
//   { type: "belts" | "gears" }        the junkyard moved robots
//   { type: "pushers", pushers }       pushers fired (for drawing)
//   { type: "crushers", crushers }     crushers slammed down (for drawing)
//   { type: "teleport", robot }        a robot was teleported
//   { type: "tesla", zaps }            tesla coils zapped robots (for drawing)
//   { type: "acid", robot }            acid ate an upgrade or hurt a robot
//   { type: "lasers", beams }          lasers fired (beams are for drawing)
//   { type: "choose", robot, damage }  a robot was shot: scrap an upgrade
//                                      instead? Answer with next(upgradeId)
//   { type: "message", text }          something to show in the log
//   { type: "charge", robot }          a robot charged up on a charging pad
//   { type: "win", robot }             someone collected the final part
export function* runProgram(game) {
  for (let r = 0; r < REGISTER_COUNT; r++) {
    const won = yield* runRegister(game, r);
    if (won) return;
  }
}

// Runs ONE register: cards, then the junkyard, then chargers and parts.
// Returns true if someone collected the final part (the game is over).
// The bots (ai.js) also call this directly, to try programs out one register
// at a time.
export function* runRegister(game, r) {
  const { board, robots } = game;
  yield { type: "register", register: r };

  // Remember where everyone started the register: teleporters only work for
  // robots that ARRIVE on a pad, so nobody bounces back and forth between
  // two pads. (Scrap Armour and the Prism get their fresh "block" once a
  // round, in endOfRound.)
  for (const robot of robots) {
    robot.registerStart = { x: robot.x, y: robot.y };
  }

  // Highest priority card goes first. A shut-down robot plays no cards,
  // not even ones stuck in locked registers.
  const order = robots
    .filter((robot) => !robot.destroyed && !robot.shutDown && robot.registers[r])
    .sort((a, b) => priorityOf(b, r) - priorityOf(a, r));

  for (const robot of order) {
    // A robot destroyed earlier in this register doesn't get to act.
    if (robot.destroyed) continue;
    const card = robot.registers[r];
    yield { type: "card", robot, card };
    yield* playCard(robot, board, robots, card);
  }

  // Then the junkyard acts: belts, pushers, gears, teleporters, crushers,
  // lasers, tesla coils and acid.
  yield* runBoardElements(game, r);

  // Finally, robots charge up and pick up parts.
  for (const robot of robots) {
    if (robot.destroyed) continue;
    if (board.isCharger(robot.x, robot.y)) {
      robot.power += POWER_PER_CHARGE;
      yield { type: "charge", robot };
      yield { type: "message", text: `${robot.name} charges up: +${POWER_PER_CHARGE} ⚡ (${robot.power} total).` };
    }
    const message = checkCheckpoint(robot, board);
    if (message) yield { type: "message", text: message };
    if (robot.nextCheckpoint > board.checkpointCount) {
      yield { type: "win", robot };
      return true;
    }
  }
  return false;
}

// A card's priority for this robot. An Overclock Chip adds 100.
export function priorityOf(robot, register) {
  return robot.registers[register].priority + (robot.has("overclock") ? 100 : 0);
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

  // Oil slick: a robot that drives onto one skids one more square the same
  // way (and keeps skidding if it lands on more oil). Hover Jets float over.
  for (let skids = 0; board.isOil(robot.x, robot.y) && !robot.has("hover") && skids < board.width + board.height; skids++) {
    yield { type: "message", text: `${robot.name} skids on an oil slick!` };
    const result = moveOneSquare(robot, dir, board, robots);
    for (const text of result.messages) yield { type: "message", text };
    if (result.blocked) return;
    yield { type: "step", robot };
    if (robot.destroyed) return;
  }
}

// Clean up at the end of a round. Returns log messages.
//   1. Repairs. A robot that shut down this round repairs 2 damage. Standing
//      on a repair station repairs 1, and so does standing on a part's
//      square. A Repair Kit repairs 1 more, wherever the robot is, but only
//      while the robot is badly hurt (REPAIR_KIT_FROM damage or more).
//   2. Destroyed robots lose a life, then are rebuilt (or are out of the game).
//   3. Cards go back to the deck, EXCEPT cards in locked registers, which
//      stay put for next round.
//   4. Once-a-round upgrades get ready again (Scrap Armour, the Prism), and
//      a Potato Battery gives ⚡1 every second round.
export function endOfRound(game) {
  const { board, robots, deck } = game;
  const messages = [];

  for (const robot of robots) {
    if (robot.destroyed) continue;
    if (robot.shutDown && robot.damage > 0) {
      const fixed = Math.min(SHUTDOWN_REPAIR, robot.damage);
      robot.damage -= fixed;
      messages.push(`${robot.name} reboots after its shutdown, repaired (−${fixed} damage).`);
    }
    if (robot.damage > 0 && board.isRepairStation(robot.x, robot.y)) {
      const fixed = Math.min(STATION_REPAIR, robot.damage);
      robot.damage -= fixed;
      messages.push(`${robot.name} gets fixed up at the repair station (−${fixed} damage).`);
    }
    if (robot.damage > 0 && board.checkpointAt(robot.x, robot.y)) {
      robot.damage--;
      messages.push(`${robot.name} patches itself up with scrap from the part pile (−1 damage).`);
    }
    if (robot.damage >= REPAIR_KIT_FROM && robot.has("repairKit")) {
      robot.damage--;
      messages.push(`${robot.name}'s Repair Kit fixes 1 damage.`);
    }
  }

  for (const robot of robots) {
    if (!robot.destroyed || robot.out) continue;
    robot.lives--;
    if (robot.lives <= 0) {
      robot.out = true;
      messages.push(`${robot.name} has no lives left and is out of the game!`);
    } else {
      const where = robot.destroyedBy === "pit" ? "back at the start" : "at its last part";
      respawnRobot(robot, board, robots);
      const lives = `${robot.lives} ${robot.lives === 1 ? "life" : "lives"} left`;
      messages.push(`${robot.name} is rebuilt ${where} with ${robot.damage} damage (${lives}).`);
    }
  }

  for (const robot of robots) {
    // Locks depend on damage AFTER repairs and rebuilding.
    const next = robot.registers.map((card, i) => (!robot.out && robot.isLocked(i) ? card : null));
    const kept = new Set(next.filter(Boolean));
    // A Set also removes duplicates: cards in registers are also in the hand.
    const used = new Set([...robot.hand, ...robot.registers.filter(Boolean)]);
    deck.discard([...used].filter((card) => !kept.has(card)));
    robot.hand = [];
    robot.registers = next;
    robot.shutDown = false; // a shutdown only lasts one round
  }

  for (const robot of robots) {
    robot.armourUsed = false;
    robot.prismUsed = false;
    if (robot.out || !robot.has("battery")) continue;
    robot.batteryCharge++;
    if (robot.batteryCharge >= 2) {
      robot.batteryCharge = 0;
      robot.power++;
      messages.push(`${robot.name}'s 🥔 Potato Battery gives +1 ⚡ (${robot.power} total).`);
    }
  }

  return messages;
}
