// Board elements: the junkyard acting on robots after every register.
// Order:  express belts → all belts → gears → lasers  (then parts and
// chargers, which engine.js handles).
//
// Like engine.js these are generators: they yield events so main.js can
// animate each phase.

import { DX, DY, turnLeft, turnRight, uTurn } from "./constants.js";
import { robotAt, rotateRobot, fallsIntoPit, damageRobot } from "./robot.js";
import { UPGRADES } from "./upgrades.js";

export function* runBoardElements(game) {
  yield* runConveyors(game, true);  // express belts move first...
  yield* runConveyors(game, false); // ...then every belt (express ones again)
  yield* runGears(game);
  yield* fireLasers(game);
}

// --- Conveyor belts -------------------------------------------------------
//
// All robots on belts move AT THE SAME TIME. Belts don't push, so a move is
// cancelled if:
//   - a wall is in the way,
//   - the target square holds a robot that isn't moving,
//   - two robots would end up on the same square, or
//   - two robots would swap places head-on.
// Cancelling one move can block another (the robot stayed put), so we keep
// checking until nothing changes.
function* runConveyors(game, expressOnly) {
  const { board, robots } = game;

  // 1. Plan where every robot on a belt wants to go.
  const plans = new Map(); // robot -> { x, y, dir }
  for (const robot of robots) {
    if (robot.destroyed) continue;
    const belt = board.beltAt(robot.x, robot.y);
    if (!belt || (expressOnly && !belt.express)) continue;
    if (board.isBlocked(robot.x, robot.y, belt.dir)) continue;
    plans.set(robot, { x: robot.x + DX[belt.dir], y: robot.y + DY[belt.dir], dir: belt.dir });
  }
  if (plans.size === 0) return;

  // 2. Cancel conflicting moves until the plan is stable.
  let changed = true;
  while (changed) {
    changed = false;
    const cancel = [];
    for (const [robot, plan] of plans) {
      const stayingRobot = robotAt(robots, plan.x, plan.y);
      const blockedByStill = stayingRobot && stayingRobot !== robot && !plans.has(stayingRobot);
      let clash = false;
      for (const [other, otherPlan] of plans) {
        if (other === robot) continue;
        const sameTarget = otherPlan.x === plan.x && otherPlan.y === plan.y;
        const headOn = otherPlan.x === robot.x && otherPlan.y === robot.y &&
                       other.x === plan.x && other.y === plan.y;
        if (sameTarget || headOn) clash = true;
      }
      if (blockedByStill || clash) cancel.push(robot);
    }
    // Remove them all at once, AFTER checking, so both robots in a clash
    // are cancelled, not just the first one we looked at.
    for (const robot of cancel) plans.delete(robot);
    changed = cancel.length > 0;
  }
  if (plans.size === 0) return;

  // 3. Move everyone who is still allowed to.
  for (const [robot, plan] of plans) {
    robot.x = plan.x;
    robot.y = plan.y;
    if (!board.isOnBoard(robot.x, robot.y)) {
      robot.destroy("edge");
      yield { type: "message", text: `A conveyor carries ${robot.name} off the scrapheap!` };
      continue;
    }
    if (fallsIntoPit(robot, board)) {
      robot.destroy("pit");
      yield { type: "message", text: `A conveyor dumps ${robot.name} into a sludge pit!` };
      continue;
    }
    // Corner: the next belt points left or right of the one we came from.
    // (A Gyro Stabiliser keeps the robot facing the same way.)
    if (robot.has("gyro")) continue;
    const next = board.beltAt(robot.x, robot.y);
    if (next && next.dir === turnRight(plan.dir)) rotateRobot(robot, "right");
    if (next && next.dir === turnLeft(plan.dir)) rotateRobot(robot, "left");
  }
  yield { type: "belts", express: expressOnly };
}

// --- Gears ----------------------------------------------------------------
function* runGears(game) {
  const { board, robots } = game;
  let turned = false;
  for (const robot of robots) {
    if (robot.destroyed || robot.has("gyro")) continue;
    const gear = board.gearAt(robot.x, robot.y);
    if (gear) {
      rotateRobot(robot, gear);
      turned = true;
    }
  }
  if (turned) yield { type: "gears" };
}

// --- Lasers ---------------------------------------------------------------
//
// Follow a laser beam from square (x, y) in direction `dir`.
// It stops at the first robot it reaches, at a wall, or at the board edge.
// `includeStart` says whether a robot on the starting square is hit
// (yes for wall lasers, no for a robot's own laser).
// Returns { hit, end } where `end` is the last square the beam reached.
export function traceBeam(board, robots, x, y, dir, includeStart) {
  if (includeStart) {
    const robot = robotAt(robots, x, y);
    if (robot) return { hit: robot, end: { x, y } };
  }
  while (true) {
    if (board.isBlocked(x, y, dir)) return { hit: null, end: { x, y } };
    const nx = x + DX[dir];
    const ny = y + DY[dir];
    if (!board.isOnBoard(nx, ny)) return { hit: null, end: { x, y } };
    x = nx;
    y = ny;
    const robot = robotAt(robots, x, y);
    if (robot) return { hit: robot, end: { x, y } };
  }
}

// Board lasers fire, then every robot fires forwards (and backwards, with a
// Rear Laser). All beams are traced first and damage is added afterwards, so
// lasers fire simultaneously: a robot destroyed by a laser still gets to
// fire its own.
function* fireLasers(game) {
  const { board, robots } = game;
  const beams = [];
  const hits = new Map(); // robot -> damage taken

  const fire = (x, y, dir, includeStart, color, fromRobot, damage = 1) => {
    const { hit, end } = traceBeam(board, robots, x, y, dir, includeStart);
    // Beam positions are in squares (0.5 = middle of a square), drawn by
    // the renderer. Wall lasers start at the square's back edge; robot
    // lasers start at the robot's front.
    const startOffset = fromRobot ? 0.35 : -0.5;
    const endOffset = hit ? 0 : 0.5;
    beams.push({
      x1: x + 0.5 + DX[dir] * startOffset,
      y1: y + 0.5 + DY[dir] * startOffset,
      x2: end.x + 0.5 + DX[dir] * endOffset,
      y2: end.y + 0.5 + DY[dir] * endOffset,
      color,
      thick: damage > 1,
    });
    if (hit) hits.set(hit, (hits.get(hit) ?? 0) + damage);
  };

  for (const laser of board.lasers) {
    fire(laser.x, laser.y, laser.dir, true, "#ff3b3b", false);
  }
  for (const robot of robots) {
    if (robot.destroyed || robot.shutDown) continue; // shut down: laser's off too
    const power = robot.has("doubleLaser") ? 2 : 1;
    fire(robot.x, robot.y, robot.dir, false, robot.color, true, power);
    if (robot.has("rearLaser")) fire(robot.x, robot.y, uTurn(robot.dir), false, robot.color, true, power);
  }

  if (beams.length === 0) return;
  yield { type: "lasers", beams };

  for (const [robot, damage] of hits) {
    // A robot that's been shot may scrap one of its upgrades to block the
    // whole hit instead of taking the damage. The engine can't decide that,
    // so it ASKS: it yields a "choose" event and waits. Whoever is running
    // the generator sends the answer back with generator.next(answer), and
    // it comes out here as the value of the yield expression: an upgrade id,
    // or nothing to take the damage. (Bots "thinking" in ai.js never answer,
    // so in their imagination they always take the damage.)
    if (wouldHurt(robot, damage) && robot.upgrades.size > 0) {
      const scrap = yield { type: "choose", robot, damage };
      if (scrap && robot.upgrades.has(scrap)) {
        robot.upgrades.delete(scrap);
        const u = UPGRADES[scrap];
        yield { type: "message", text: `${robot.name} scraps its ${u.icon} ${u.name} to block the laser!` };
        continue;
      }
    }
    for (const text of damageRobot(robot, damage, "lasers")) yield { type: "message", text };
  }
}

// Would this much damage actually hurt, or would Scrap Armour soak it all?
// (No point offering to scrap an upgrade to block nothing.)
function wouldHurt(robot, damage) {
  const soaked = robot.has("armour") && !robot.armourUsed ? 1 : 0;
  return damage - soaked > 0;
}
