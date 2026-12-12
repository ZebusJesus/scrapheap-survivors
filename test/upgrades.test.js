// New Junk Shop upgrades and the Scrap Armour change (issue #36).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Board } from "../js/board.js";
import { Robot } from "../js/robot.js";
import { Deck } from "../js/deck.js";
import { runRegister, endOfRound } from "../js/engine.js";
import { UPGRADES, rollOffers, buyUpgrade } from "../js/upgrades.js";
import { SHOP_OFFERS, MIRROR_BOUNCES, MAX_DAMAGE } from "../js/constants.js";

const N = 0, E = 1, S = 2, W = 3;
const open5 = [".....", ".....", ".....", ".....", "....1"];

function setup(robotSpots, map = open5) {
  const board = new Board({ name: "Test", starts: [], map });
  const robots = robotSpots.map((s, i) => new Robot({ name: `R${i}`, color: "", dir: N, ...s }));
  return { board, robots, deck: new Deck(), random: () => 0 };
}

// Play register `r` with nobody playing a card: only the junkyard (and lasers) act.
function play(game, r = 0) {
  for (const robot of game.robots) robot.registers = [null, null, null, null, null];
  const events = [];
  const engine = runRegister(game, r);
  for (let step = engine.next(); !step.done; step = engine.next()) events.push(step.value);
  return events;
}

function give(robot, id) {
  robot.power = 10;
  robot.offers = [id];
  assert.ok(buyUpgrade(robot, id));
}

test("every new upgrade is in the shop catalogue", () => {
  for (const id of ["prism", "mirror", "leafBlower", "battery", "ductTape", "antenna"]) {
    assert.ok(UPGRADES[id], id);
  }
  assert.equal(UPGRADES.ductTape.cost, 1);
});

test("a Hubcap Mirror bounces lasers back at the shooter, then cracks", () => {
  // R0 at the west faces east at R1, who faces north (shooting nobody).
  const game = setup([{ x: 0, y: 2, dir: E }, { x: 3, y: 2, dir: N }]);
  const [shooter, mirror] = game.robots;
  give(mirror, "mirror");
  assert.equal(mirror.mirrorBounces, MIRROR_BOUNCES);

  play(game);
  assert.equal(mirror.damage, 0);
  assert.equal(shooter.damage, 1);
  play(game, 1);
  assert.equal(mirror.damage, 0);
  assert.equal(shooter.damage, 2);
  assert.ok(!mirror.has("mirror"), "cracked after 2 bounces");
  play(game, 2);
  assert.equal(mirror.damage, 1, "third shot hurts");
});

test("a mirror bounces a Double Laser back at full strength", () => {
  const game = setup([{ x: 0, y: 2, dir: E }, { x: 3, y: 2, dir: N }]);
  const [shooter, mirror] = game.robots;
  shooter.upgrades.add("doubleLaser");
  give(mirror, "mirror");
  play(game);
  assert.equal(shooter.damage, 2);
});

test("a Prism bends the first laser each round 90° to the right", () => {
  // R0 at the west shoots east at R1. Bent right, the beam goes south and hits R2.
  const game = setup([{ x: 0, y: 1, dir: E }, { x: 3, y: 1, dir: N }, { x: 3, y: 4, dir: W }]);
  const [, prism, victim] = game.robots;
  prism.upgrades.add("prism");
  play(game);
  assert.equal(prism.damage, 0);
  assert.equal(victim.damage, 1);
  play(game, 1);
  assert.equal(prism.damage, 1, "only once a round");
  endOfRound(game);
  play(game, 0);
  assert.equal(prism.damage, 1, "ready again next round");
});

test("two prisms can't pass a beam round for ever", () => {
  const game = setup([{ x: 0, y: 0, dir: E }, { x: 2, y: 0, dir: N }, { x: 2, y: 2, dir: N }, { x: 0, y: 2, dir: N }]);
  for (const r of game.robots.slice(1)) r.upgrades.add("prism");
  assert.doesNotThrow(() => play(game));
});

test("a Leaf Blower blows the robot it hits one square away", () => {
  const game = setup([{ x: 0, y: 2, dir: E }, { x: 2, y: 2, dir: N }]);
  const [blower, target] = game.robots;
  blower.upgrades.add("leafBlower");
  play(game);
  assert.equal(target.damage, 1);
  assert.deepEqual([target.x, target.y], [3, 2]);
});

test("a Leaf Blower can blow a robot into sludge, but not one in Magnet Boots", () => {
  const map = [".....", ".....", "...O.", ".....", "....1"];
  const game = setup([{ x: 0, y: 2, dir: E }, { x: 2, y: 2, dir: N }], map);
  game.robots[0].upgrades.add("leafBlower");
  play(game);
  assert.equal(game.robots[1].destroyedBy, "pit");

  const game2 = setup([{ x: 0, y: 2, dir: E }, { x: 2, y: 2, dir: N }], map);
  game2.robots[0].upgrades.add("leafBlower");
  game2.robots[1].upgrades.add("magnets");
  play(game2);
  assert.deepEqual([game2.robots[1].x, game2.robots[1].y], [2, 2]);
});

test("Duct Tape holds a robot together once", () => {
  const game = setup([{ x: 0, y: 2, dir: E }, { x: 3, y: 2, dir: N }]);
  const target = game.robots[1];
  target.upgrades.add("ductTape");
  target.damage = MAX_DAMAGE - 1;
  play(game);
  assert.ok(!target.destroyed);
  assert.equal(target.damage, MAX_DAMAGE - 1);
  assert.ok(!target.has("ductTape"));
  play(game, 1);
  assert.ok(target.destroyed);
});

test("a Potato Battery gives 1 power every second round", () => {
  const game = setup([{ x: 2, y: 2 }]);
  const [robot] = game.robots;
  robot.upgrades.add("battery");
  endOfRound(game);
  assert.equal(robot.power, 0);
  endOfRound(game);
  assert.equal(robot.power, 1);
  endOfRound(game);
  endOfRound(game);
  assert.equal(robot.power, 2);
});

test("a Coat-Hanger Antenna adds a shop offer", () => {
  const robot = new Robot({ name: "R", color: "", x: 0, y: 0, dir: N });
  rollOffers(robot);
  assert.equal(robot.offers.length, SHOP_OFFERS);
  robot.upgrades.add("antenna");
  rollOffers(robot);
  assert.equal(robot.offers.length, SHOP_OFFERS + 1);
});

test("Scrap Armour blocks 1 damage once a round, not every register", () => {
  const game = setup([{ x: 0, y: 2, dir: E }, { x: 3, y: 2, dir: N }]);
  const target = game.robots[1];
  target.upgrades.add("armour");
  play(game, 0);
  assert.equal(target.damage, 0);
  play(game, 1);
  assert.equal(target.damage, 1);
  endOfRound(game);
  play(game, 0);
  assert.equal(target.damage, 1, "fresh block next round");
});

test("a Repair Kit only works once a robot is badly hurt (4+ damage)", () => {
  const game = setup([{ x: 2, y: 2 }]);
  const [robot] = game.robots;
  robot.upgrades.add("repairKit");
  robot.damage = 3;
  endOfRound(game);
  assert.equal(robot.damage, 3);
  robot.damage = 4;
  endOfRound(game);
  assert.equal(robot.damage, 3);
});
