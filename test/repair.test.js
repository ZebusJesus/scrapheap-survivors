// Repair stations and shutting down (issue #15).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Board } from "../js/board.js";
import { Robot } from "../js/robot.js";
import { Deck } from "../js/deck.js";
import { LEVELS } from "../js/levels.js";
import { generateLevel } from "../js/mapgen.js";
import { runProgram, endOfRound } from "../js/engine.js";
import { chooseShutdown } from "../js/ai.js";
import { GameHost, SEAT_COUNT } from "../js/host.js";

// A tiny empty yard: one part, one repair station at (1, 1).
const yard = {
  name: "Test yard",
  map: [
    "....",
    ".+..",
    "....",
    "...1",
  ],
  starts: [{ x: 0, y: 3, dir: 0 }, { x: 0, y: 0, dir: 2 }],
};

function setup(level = yard) {
  const board = new Board(level);
  const robots = level.starts.map((s, i) => new Robot({ name: `R${i}`, color: "", ...s }));
  return { board, robots, deck: new Deck() };
}

function run(game) {
  const program = runProgram(game);
  while (!program.next().done) { /* run every register */ }
}

test("ending the round on a repair station repairs 1 damage", () => {
  const game = setup();
  const [robot] = game.robots;
  Object.assign(robot, { x: 1, y: 1, damage: 3 });
  const messages = endOfRound(game);
  assert.equal(robot.damage, 2);
  assert.ok(messages.some((m) => m.includes("repair station")));
});

test("a repair station does nothing for an undamaged robot", () => {
  const game = setup();
  const [robot] = game.robots;
  Object.assign(robot, { x: 1, y: 1, damage: 0 });
  assert.deepEqual(endOfRound(game), []);
  assert.equal(robot.damage, 0);
});

test("shutting down repairs 2 damage, or 1 if that's all there is", () => {
  const game = setup();
  const [a, b] = game.robots;
  a.damage = 4;
  b.damage = 1;
  a.shutDownForRound();
  b.shutDownForRound();
  endOfRound(game);
  assert.equal(a.damage, 2);
  assert.equal(b.damage, 0);
  assert.equal(a.shutDown, false, "a shutdown only lasts one round");
});

test("a shut-down robot plays no cards and doesn't fire its laser", () => {
  const game = setup();
  const [robot, target] = game.robots;
  // R1 sits at (0, 0) facing south, straight at R0 below it.
  target.registers = game.deck.draw(5);
  target.shutDownForRound();
  robot.registers = [null, null, null, null, null]; // R0 just sits there
  run(game);
  assert.deepEqual({ x: target.x, y: target.y }, { x: 0, y: 0 }, "R1 didn't move");
  assert.equal(robot.damage, 0, "R1's laser was off");
  assert.equal(target.damage, 5, "R0's laser still hit R1 every register");
});

test("a shut-down robot keeps the cards in its locked registers", () => {
  const game = setup();
  const [robot] = game.robots;
  robot.damage = 6; // registers 4 and 5 are locked
  robot.registers = game.deck.draw(5);
  const locked = robot.registers.slice(3);
  robot.shutDownForRound();
  assert.deepEqual(robot.registers, [null, null, null, ...locked]);
  endOfRound(game); // 6 - 2 = 4 damage: nothing is locked any more
  assert.deepEqual(robot.registers, [null, null, null, null, null]);
});

test("every built-in junkyard has repair stations", () => {
  for (const level of LEVELS) {
    const board = new Board(level);
    let stations = 0;
    for (let y = 0; y < board.height; y++) {
      for (let x = 0; x < board.width; x++) if (board.isRepairStation(x, y)) stations++;
    }
    assert.equal(stations, level.size === "small" ? 1 : 2, level.name);
  }
});

test("random junkyards get repair stations too", () => {
  for (const [size, count] of [["small", 1], ["medium", 2], ["large", 2]]) {
    for (let seed = 1; seed <= 20; seed++) {
      const level = generateLevel(size, seed);
      assert.equal(level.map.join("").split("+").length - 1, count, `${size} #${seed}`);
    }
  }
});

test("bots shut down when badly damaged, if it's safe", () => {
  const game = setup();
  const [robot, shooter] = game.robots;
  game.robots = [robot];
  robot.hand = game.deck.draw(robot.handSize);
  robot.damage = 4;
  assert.equal(chooseShutdown(robot, game, "hard"), false, "4 damage isn't bad enough");
  robot.damage = 6;
  assert.equal(chooseShutdown(robot, game, "easy"), false, "Easy bots never shut down");
  assert.equal(chooseShutdown(robot, game, "normal"), true);
  // With a rival's laser pointed at it all round, sitting still won't help.
  game.robots = [robot, shooter];
  assert.equal(chooseShutdown(robot, game, "normal"), false);
});

test("a person can shut down instead of sending a program", async () => {
  const level = LEVELS.find((l) => l.id === "rust-patch");
  const messages = [];
  const seats = [{ name: "Bob", human: true, send: (m) => messages.push(m) }];
  for (let i = 1; i < SEAT_COUNT; i++) seats.push({ name: `Bot${i}`, human: false });
  const host = new GameHost({ level, difficulty: "easy", seats });
  host.startRound();
  const collected = host.collectPrograms();
  host.receive(0, { type: "shutdown" });
  await collected;
  assert.equal(host.robots[0].shutDown, true);
  assert.ok(host.submitted.has(0));
  assert.equal(host.phase, "running", "everyone is in, so the round runs");
  assert.equal(host.publicState()[0].shutDown, true);
});
