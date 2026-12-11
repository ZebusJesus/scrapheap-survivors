// Board elements: the junkyard acting on robots after every register.
// Order:  express belts → all belts → pushers → gears → teleporters →
//         crushers → lasers → tesla coils → acid
// (then parts and chargers, which engine.js handles). Things that MOVE
// robots go first, so the hazards that HURT them hit where they end up.
//
// Like engine.js these are generators: they yield events so main.js can
// animate each phase.

import { DX, DY, turnLeft, turnRight, uTurn, TESLA_DAMAGE, CRUSHER_DAMAGE, ACID_DAMAGE } from "./constants.js";
import { robotAt, rotateRobot, fallsIntoPit, damageRobot, moveOneSquare } from "./robot.js";
import { UPGRADES } from "./upgrades.js";

// `register` is 0-4; pushers and crushers only act on some registers.
export function* runBoardElements(game, register = 0) {
  yield* runConveyors(game, true);  // express belts move first...
  yield* runConveyors(game, false); // ...then every belt (express ones again)
  yield* runPushers(game, register);
  yield* runGears(game);
  yield* runTeleporters(game);
  yield* runCrushers(game, register);
  yield* fireLasers(game);
  yield* zapTeslaCoils(game);
  yield* runAcid(game);
}

// Does a pusher or crusher act on this register? Levels number registers
// 1-5, like the cards on screen; the engine counts 0-4.
export function actsOn(hazard, register) {
  return hazard.on.includes(register + 1);
}

// --- Pushers --------------------------------------------------------------
//
// A pusher that fires shoves the robot in front of it one square, just like
// being pushed by another robot: it can shove a whole line of robots, into a
// pit or off the edge. Magnet Boots hold a robot in place.
function* runPushers(game, register) {
  const { board, robots } = game;
  const fired = board.pushers.filter((p) => actsOn(p, register));
  const targets = fired
    .map((p) => ({ pusher: p, robot: robotAt(robots, p.x, p.y) }))
    .filter((t) => t.robot);
  if (targets.length === 0) return;
  yield { type: "pushers", pushers: fired.map(({ x, y, side }) => ({ x, y, side })) };
  for (const { pusher, robot } of targets) {
    if (robot.destroyed || robot.x !== pusher.x || robot.y !== pusher.y) continue;
    if (robot.has("magnets")) {
      yield { type: "message", text: `A pusher strains against ${robot.name}'s Magnet Boots.` };
      continue;
    }
    yield { type: "message", text: `A pusher shoves ${robot.name}!` };
    const result = moveOneSquare(robot, pusher.dir, board, robots, { ram: false });
    for (const text of result.messages) yield { type: "message", text };
    if (!result.blocked) yield { type: "step", robot };
  }
}

// --- Teleporters ----------------------------------------------------------
//
// A robot that ARRIVES on a pad during a register pops out on its partner
// pad, still facing the same way. (One that just stays on a pad doesn't, or
// it would bounce back and forth.) If someone is standing on the partner
// pad, the teleporter fizzles, unless they're teleporting too: then the two
// swap places.
function* runTeleporters(game) {
  const { board, robots } = game;
  const plans = new Map(); // robot -> where it's going
  for (const robot of robots) {
    if (robot.destroyed) continue;
    const stayed = robot.registerStart && robot.registerStart.x === robot.x && robot.registerStart.y === robot.y;
    const to = board.teleportFrom(robot.x, robot.y);
    if (to && !stayed) plans.set(robot, to);
  }
  const going = [];
  for (const [robot, to] of plans) {
    const blocker = robotAt(robots, to.x, to.y);
    if (blocker && !plans.has(blocker)) {
      yield { type: "message", text: `${robot.name}'s teleporter fizzles: ${blocker.name} is on the other pad.` };
    } else {
      going.push([robot, to]);
    }
  }
  for (const [robot, to] of going) {
    robot.x = to.x;
    robot.y = to.y;
    yield { type: "teleport", robot };
    yield { type: "message", text: `${robot.name} teleports across the yard!` };
  }
}

// --- Crushers -------------------------------------------------------------
function* runCrushers(game, register) {
  const { board, robots } = game;
  const fired = board.crushers.filter((c) => actsOn(c, register));
  const hit = fired.map((c) => robotAt(robots, c.x, c.y)).filter(Boolean);
  if (hit.length === 0) return;
  yield { type: "crushers", crushers: fired.map(({ x, y }) => ({ x, y })) };
  for (const robot of hit) {
    yield { type: "message", text: `A crusher slams down on ${robot.name}!` };
    for (const text of damageRobot(robot, CRUSHER_DAMAGE, "a crusher")) yield { type: "message", text };
  }
}

// --- Tesla coils ----------------------------------------------------------
//
// Every robot in the 8 squares around a coil gets zapped, even through junk
// piles. Next to two coils? Zapped twice.
function* zapTeslaCoils(game) {
  const { board, robots } = game;
  if (board.teslaCoils.length === 0) return;
  const zaps = [];
  const hits = new Map(); // robot -> damage
  for (const coil of board.teslaCoils) {
    for (const robot of robots) {
      if (robot.destroyed) continue;
      if (Math.max(Math.abs(coil.x - robot.x), Math.abs(coil.y - robot.y)) !== 1) continue;
      zaps.push({ from: { x: coil.x, y: coil.y }, to: { x: robot.x, y: robot.y } });
      hits.set(robot, (hits.get(robot) ?? 0) + TESLA_DAMAGE);
    }
  }
  if (zaps.length === 0) return;
  yield { type: "tesla", zaps };
  for (const [robot, damage] of hits) {
    yield { type: "message", text: `A tesla coil zaps ${robot.name}!` };
    for (const text of damageRobot(robot, damage, "a tesla coil")) yield { type: "message", text };
  }
}

// --- Acid pools -----------------------------------------------------------
//
// Acid eats one of the robot's upgrades (a random one). A robot with no
// upgrades left takes damage instead. Hover Jets float over it.
function* runAcid(game) {
  const { board, robots } = game;
  const random = game.random ?? Math.random;
  for (const robot of robots) {
    if (robot.destroyed || !board.isAcid(robot.x, robot.y) || robot.has("hover")) continue;
    yield { type: "acid", robot };
    if (robot.upgrades.size > 0) {
      const owned = [...robot.upgrades];
      const eaten = owned[Math.floor(random() * owned.length)];
      robot.upgrades.delete(eaten);
      const u = UPGRADES[eaten];
      yield { type: "message", text: `Acid eats ${robot.name}'s ${u.icon} ${u.name}!` };
    } else {
      yield { type: "message", text: `Acid burns ${robot.name}!` };
      for (const text of damageRobot(robot, ACID_DAMAGE, "acid")) yield { type: "message", text };
    }
  }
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
//
// Two upgrades change where a beam goes when it hits:
//   Hubcap Mirror  the beam bounces straight back and hits whoever fired it
//                  (a wall laser's bounce just goes back into the wall).
//                  Each bounce uses up one of the mirror's bounces.
//   Prism          the first beam each round turns 90° to the right and
//                  carries on from the robot, so it can hit someone else.
// Either way the robot that was hit takes no damage. A beam can only be
// turned aside a few times, so two prisms can't pass it round for ever.
const MAX_BOUNCES = 3;

function* fireLasers(game) {
  const { board, robots } = game;
  const beams = [];
  const hits = new Map(); // robot -> damage taken
  const blown = [];       // Leaf Blower: { robot, dir } to blow away afterwards

  // `shooter` is the robot that fired (null for a wall laser).
  const fire = (x, y, dir, includeStart, color, fromRobot, damage = 1, shooter = null, bounces = 0) => {
    const { hit, end } = traceBeam(board, robots, x, y, dir, includeStart);
    // Beam positions are in squares (0.5 = middle of a square), drawn by
    // the renderer. Wall lasers start at the square's back edge; robot
    // lasers start at the robot's front (or middle, for a bent beam).
    const startOffset = bounces > 0 ? 0 : fromRobot ? 0.35 : -0.5;
    const endOffset = hit ? 0 : 0.5;
    beams.push({
      x1: x + 0.5 + DX[dir] * startOffset,
      y1: y + 0.5 + DY[dir] * startOffset,
      x2: end.x + 0.5 + DX[dir] * endOffset,
      y2: end.y + 0.5 + DY[dir] * endOffset,
      color,
      thick: damage > 1,
    });
    if (!hit) return;

    if (bounces < MAX_BOUNCES && hit.has("mirror") && hit.mirrorBounces > 0) {
      hit.mirrorBounces--;
      notes.push(`${hit.name}'s 🪞 Hubcap Mirror bounces the laser back${shooter ? ` at ${shooter.name}` : ""}!`);
      if (hit.mirrorBounces === 0) {
        hit.upgrades.delete("mirror");
        notes.push(`${hit.name}'s Hubcap Mirror cracks and falls off.`);
      }
      if (shooter) {
        beams.push({
          x1: hit.x + 0.5, y1: hit.y + 0.5, x2: shooter.x + 0.5, y2: shooter.y + 0.5, color, thick: damage > 1,
        });
        hits.set(shooter, (hits.get(shooter) ?? 0) + damage);
      }
      return;
    }
    if (bounces < MAX_BOUNCES && hit.has("prism") && !hit.prismUsed) {
      hit.prismUsed = true;
      notes.push(`${hit.name}'s 🔆 Prism bends the laser sideways!`);
      fire(hit.x, hit.y, turnRight(dir), false, color, true, damage, shooter, bounces + 1);
      return;
    }

    hits.set(hit, (hits.get(hit) ?? 0) + damage);
    if (shooter && shooter !== hit && shooter.has("leafBlower")) blown.push({ robot: hit, dir });
  };
  const notes = [];

  for (const laser of board.lasers) {
    fire(laser.x, laser.y, laser.dir, true, "#ff3b3b", false);
  }
  for (const robot of robots) {
    if (robot.destroyed || robot.shutDown) continue; // shut down: laser's off too
    const power = robot.has("doubleLaser") ? 2 : 1;
    fire(robot.x, robot.y, robot.dir, false, robot.color, true, power, robot);
    if (robot.has("rearLaser")) fire(robot.x, robot.y, uTurn(robot.dir), false, robot.color, true, power, robot);
  }

  if (beams.length === 0) return;
  yield { type: "lasers", beams };
  for (const text of notes) yield { type: "message", text };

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

  // Leaf Blower: robots that were hit get blown one square along the beam,
  // like a pusher (so they can shove others, or go into a pit or off the
  // edge). Magnet Boots hold them still.
  for (const { robot, dir } of blown) {
    if (robot.destroyed) continue;
    if (robot.has("magnets")) {
      yield { type: "message", text: `A Leaf Blower can't shift ${robot.name}'s Magnet Boots.` };
      continue;
    }
    const result = moveOneSquare(robot, dir, board, robots, { ram: false });
    if (result.blocked) continue;
    yield { type: "message", text: `🍃 ${robot.name} is blown backwards!` };
    for (const text of result.messages) yield { type: "message", text };
    yield { type: "step", robot };
  }
}

// Would this much damage actually hurt, or would Scrap Armour soak it all?
// (No point offering to scrap an upgrade to block nothing.)
function wouldHurt(robot, damage) {
  const soaked = robot.has("armour") && !robot.armourUsed ? 1 : 0;
  return damage - soaked > 0;
}
