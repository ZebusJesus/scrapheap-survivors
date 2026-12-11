// New junkyard hazards (issue #28): pushers, acid, tesla coils, crushers,
// oil slicks and teleporters.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Board } from "../js/board.js";
import { Robot } from "../js/robot.js";
import { Deck } from "../js/deck.js";
import { runRegister, endOfRound } from "../js/engine.js";

const card = (type) => ({ id: 0, type, priority: 500 });

// Build a game on a little yard. `robots` are { x, y, dir } (default facing north).
function setup(level, robotSpots) {
  const board = new Board({ name: "Test", starts: [], ...level });
  const robots = robotSpots.map((s, i) => new Robot({ name: `R${i}`, color: "", dir: 0, ...s }));
  return { board, robots, deck: new Deck(), random: () => 0 };
}

// Play register `r` with the given cards (one per robot, null = no card).
function play(game, r, cards = []) {
  game.robots.forEach((robot, i) => {
    robot.registers = [null, null, null, null, null];
    robot.registers[r] = cards[i] ?? null;
  });
  const events = [];
  const engine = runRegister(game, r);
  for (let step = engine.next(); !step.done; step = engine.next()) events.push(step.value);
  return events;
}

const open5 = [".....", ".....", ".....", ".....", "....1"];

test("a pusher shoves a robot on its registers only", () => {
  const level = { map: open5, pushers: [{ x: 2, y: 2, side: "W", on: [2, 4] }] };
  const game = setup(level, [{ x: 2, y: 2 }]);
  const [robot] = game.robots;
  play(game, 0); // register 1: nothing
  assert.deepEqual([robot.x, robot.y], [2, 2]);
  play(game, 1); // register 2: pushed east
  assert.deepEqual([robot.x, robot.y], [3, 2]);
});

test("a pusher sits on a junk wall", () => {
  const board = new Board({ name: "T", starts: [], map: open5, pushers: [{ x: 2, y: 2, side: "W", on: [1] }] });
  assert.ok(board.isBlocked(2, 2, 3));
});

test("a pusher can shove a robot into a pit, and Magnet Boots resist it", () => {
  const map = [".....", ".....", "...O.", ".....", "....1"];
  const level = { map, pushers: [{ x: 2, y: 2, side: "W", on: [1] }] };
  const game = setup(level, [{ x: 2, y: 2 }]);
  play(game, 0);
  assert.equal(game.robots[0].destroyedBy, "pit");

  const game2 = setup(level, [{ x: 2, y: 2 }]);
  game2.robots[0].upgrades.add("magnets");
  play(game2, 0);
  assert.deepEqual([game2.robots[0].x, game2.robots[0].y], [2, 2]);
});

test("acid eats an upgrade first, then deals damage", () => {
  const map = [".....", "..A..", ".....", ".....", "....1"];
  const game = setup({ map }, [{ x: 2, y: 1 }]);
  const [robot] = game.robots;
  robot.upgrades.add("ram");
  play(game, 0);
  assert.equal(robot.upgrades.size, 0);
  assert.equal(robot.damage, 0);
  play(game, 1);
  assert.equal(robot.damage, 1);
});

test("Hover Jets float over acid", () => {
  const map = [".....", "..A..", ".....", ".....", "....1"];
  const game = setup({ map }, [{ x: 2, y: 1 }]);
  game.robots[0].upgrades.add("hover");
  play(game, 0);
  assert.ok(game.robots[0].has("hover"));
  assert.equal(game.robots[0].damage, 0);
});

test("a tesla coil zaps robots in the 8 squares around it, and blocks the way", () => {
  const map = [".....", ".....", "..T..", ".....", "....1"];
  const game = setup({ map }, [{ x: 1, y: 1 }, { x: 2, y: 3 }, { x: 0, y: 0 }]);
  play(game, 0);
  assert.deepEqual(game.robots.map((r) => r.damage), [1, 1, 0]);

  // R1 at (2, 3) facing north can't drive into the coil.
  play(game, 1, [null, card("move1")]);
  assert.deepEqual([game.robots[1].x, game.robots[1].y], [2, 3]);
});

test("a tesla coil stops laser beams", () => {
  const map = [".....", ".....", "..T..", ".....", "....1"];
  const level = { map, lasers: [{ x: 2, y: 4, fires: "N" }] };
  const game = setup(level, [{ x: 2, y: 0 }]);
  play(game, 0);
  assert.equal(game.robots[0].damage, 0);
});

test("a crusher deals 2 damage on its registers", () => {
  const level = { map: open5, crushers: [{ x: 1, y: 1, on: [3] }] };
  const game = setup(level, [{ x: 1, y: 1 }]);
  play(game, 0);
  assert.equal(game.robots[0].damage, 0);
  play(game, 2);
  assert.equal(game.robots[0].damage, 2);
});

test("an oil slick makes a robot skid one more square", () => {
  const map = [".....", ".....", ".....", "..~..", "....1"];
  const game = setup({ map }, [{ x: 2, y: 4 }]);
  play(game, 0, [card("move1")]);
  assert.deepEqual([game.robots[0].x, game.robots[0].y], [2, 2]);
});

test("oil slicks chain, and a skid can go over the edge", () => {
  const map = ["..~..", "..~..", ".....", ".....", "....1"];
  const game = setup({ map }, [{ x: 2, y: 2 }]);
  play(game, 0, [card("move1")]);
  assert.equal(game.robots[0].destroyedBy, "edge");
});

test("a teleporter sends a robot to its partner pad, both ways", () => {
  const level = { map: open5, teleporters: [{ x: 0, y: 0, to: { x: 4, y: 2 } }] };
  const game = setup(level, [{ x: 0, y: 1 }]);
  play(game, 0, [card("move1")]);
  assert.deepEqual([game.robots[0].x, game.robots[0].y], [4, 2]);
  assert.equal(game.robots[0].dir, 0);
  // Back again: drive off and on.
  game.robots[0].dir = 2;
  play(game, 1, [card("move1")]);
  game.robots[0].dir = 0;
  play(game, 2, [card("move1")]);
  assert.deepEqual([game.robots[0].x, game.robots[0].y], [0, 0]);
});

test("a robot that stays on a pad doesn't bounce back", () => {
  const level = { map: open5, teleporters: [{ x: 0, y: 0, to: { x: 4, y: 2 } }] };
  const game = setup(level, [{ x: 0, y: 1 }]);
  play(game, 0, [card("move1")]);
  play(game, 1, [card("right")]);
  assert.deepEqual([game.robots[0].x, game.robots[0].y], [4, 2]);
});

test("a teleporter fizzles if someone is standing on the other pad", () => {
  const level = { map: open5, teleporters: [{ x: 0, y: 0, to: { x: 4, y: 2 } }] };
  const game = setup(level, [{ x: 0, y: 1 }, { x: 4, y: 2 }]);
  const events = play(game, 0, [card("move1")]);
  assert.deepEqual([game.robots[0].x, game.robots[0].y], [0, 0]);
  assert.ok(events.some((e) => e.type === "message" && e.text.includes("fizzles")));
});

test("robots are never rebuilt on acid or a tesla coil", () => {
  const map = ["AT...", ".....", ".....", ".....", "....1"];
  const game = setup({ map }, [{ x: 0, y: 0 }]);
  const [robot] = game.robots;
  robot.spawn = { x: 0, y: 0, dir: 0 };
  robot.destroy("damage");
  endOfRound(game);
  assert.ok(!(robot.x === 0 && robot.y === 0));
  assert.ok(!(robot.x === 1 && robot.y === 0));
});
