import { test } from "node:test";
import assert from "node:assert/strict";
import { Board } from "../js/board.js";
import { Robot } from "../js/robot.js";
import { Deck } from "../js/deck.js";
import { LEVELS } from "../js/levels.js";
import { REGISTER_COUNT } from "../js/constants.js";
import { DIFFICULTIES, chooseProgram } from "../js/ai.js";
import { playGame } from "../scripts/bots.js";

const rustPatch = LEVELS.find((l) => l.id === "rust-patch");

test("a bot fills every register with a different card from its hand", () => {
  const board = new Board(rustPatch);
  const robots = board.starts.map((s, i) => new Robot({ name: `R${i}`, color: "", ...s }));
  const game = { board, robots, deck: new Deck() };
  for (const difficulty of Object.keys(DIFFICULTIES)) {
    const robot = robots[0];
    robot.registers = new Array(REGISTER_COUNT).fill(null);
    robot.hand = game.deck.draw(robot.handSize);
    chooseProgram(robot, game, difficulty);
    assert.equal(robot.registers.filter(Boolean).length, REGISTER_COUNT, difficulty);
    assert.equal(new Set(robot.registers).size, REGISTER_COUNT, difficulty);
    for (const card of robot.registers) assert.ok(robot.hand.includes(card), difficulty);
    game.deck.discard(robot.hand);
  }
});

test("a bot keeps the cards in locked registers", () => {
  const board = new Board(rustPatch);
  const robot = new Robot({ name: "R", color: "", ...board.starts[0] });
  const game = { board, robots: [robot], deck: new Deck() };
  robot.damage = 6; // registers 4 and 5 are locked
  const locked = game.deck.draw(2);
  robot.registers = [null, null, null, ...locked];
  robot.hand = game.deck.draw(robot.handSize);
  chooseProgram(robot, game, "hard");
  assert.deepEqual(robot.registers.slice(3), locked);
  assert.ok(robot.registers.slice(0, 3).every((card) => robot.hand.includes(card)));
});

test("a Hard bot alone collects every part on Rust Patch", () => {
  for (let i = 0; i < 3; i++) {
    const result = playGame(rustPatch, ["hard"], i);
    assert.equal(result.winner, 0, `game ${i} ran out of rounds`);
    assert.ok(result.rounds <= 30, `game ${i} took ${result.rounds} rounds`);
  }
});
