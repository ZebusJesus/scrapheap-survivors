// Map difficulty and the new hand-made yards (issue #30).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LEVELS, MAP_SIZES, MAP_DIFFICULTIES } from "../js/levels.js";
import { generateLevel, isPlayable, partInCorner } from "../js/mapgen.js";
import { startFairness, MAX_START_SPREAD } from "../js/fairness.js";
import { Board } from "../js/board.js";

// How many of the newer hazards a yard has.
function newHazards(level) {
  const board = new Board(level);
  let count = board.pushers.length + board.crushers.length + board.teleporters.length;
  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      if (board.isAcid(x, y) || board.isOil(x, y) || board.isTesla(x, y)) count++;
    }
  }
  return count;
}

test("every hand-made yard has a map difficulty", () => {
  for (const level of LEVELS) assert.ok(MAP_DIFFICULTIES[level.difficulty], level.name);
});

test("every size has a hand-made yard at every map difficulty", () => {
  for (const size of Object.keys(MAP_SIZES)) {
    for (const difficulty of Object.keys(MAP_DIFFICULTIES)) {
      assert.ok(LEVELS.some((l) => l.size === size && l.difficulty === difficulty), `${size} ${difficulty}`);
    }
  }
});

test("Easy yards have none of the newer hazards; Normal and Hard ones do", () => {
  for (const level of LEVELS) {
    if (level.difficulty === "easy") assert.equal(newHazards(level), 0, level.name);
    else assert.ok(newHazards(level) > 0, level.name);
  }
});

test("hand-made yard ids are all different, and every yard is playable", () => {
  assert.equal(new Set(LEVELS.map((l) => l.id)).size, LEVELS.length);
  for (const level of LEVELS) assert.ok(isPlayable(level), level.name);
});

test("no part sits inside a tesla coil's ring", () => {
  for (const level of LEVELS) {
    const board = new Board(level);
    for (let n = 1; n <= board.checkpointCount; n++) {
      const { x, y } = board.checkpoints[n];
      assert.ok(!board.inTeslaRange(x, y), `${level.name} part ${n}`);
    }
  }
});

test("random yards follow the map difficulty", () => {
  for (const size of Object.keys(MAP_SIZES)) {
    for (let seed = 1; seed <= 10; seed++) {
      const easy = generateLevel(size, seed, "easy");
      const normal = generateLevel(size, seed, "normal");
      const hard = generateLevel(size, seed, "hard");
      assert.equal(newHazards(easy), 0);
      assert.ok(newHazards(normal) > 0, `${size} #${seed} normal`);
      assert.ok(newHazards(hard) > newHazards(normal), `${size} #${seed} hard`);
      assert.equal(hard.difficulty, "hard");
    }
  }
});

test("Normal and Hard random yards have fair starting spots", () => {
  for (const size of Object.keys(MAP_SIZES)) {
    for (const difficulty of ["normal", "hard"]) {
      for (let seed = 1; seed <= 30; seed++) {
        const level = generateLevel(size, seed, difficulty);
        const { spread, inDanger } = startFairness(level);
        assert.ok(spread <= MAX_START_SPREAD && !inDanger, `${size} ${difficulty} #${seed}`);
      }
    }
  }
});

// Robots jam up on a part boxed into a corner: the one on it can only be
// shoved out two ways, so everyone else just keeps bumping into it.
test("no part sits in a corner of junk walls or the yard's edge", () => {
  for (const level of LEVELS) assert.equal(partInCorner(level), 0, `${level.name} part ${partInCorner(level)}`);
  for (const size of Object.keys(MAP_SIZES)) {
    for (const difficulty of Object.keys(MAP_DIFFICULTIES)) {
      for (let seed = 1; seed <= 50; seed++) {
        const level = generateLevel(size, seed, difficulty);
        assert.equal(partInCorner(level), 0, `${size} ${difficulty} #${seed}`);
      }
    }
  }
});

test("partInCorner spots a part with walls on two neighbouring sides", () => {
  const level = { map: ["...", ".1.", "..."], starts: [], walls: [{ x: 1, y: 1, side: "N" }, { x: 1, y: 1, side: "E" }] };
  assert.equal(partInCorner(level), 1);
  level.walls = [{ x: 1, y: 1, side: "N" }, { x: 1, y: 1, side: "S" }]; // a corridor is fine
  assert.equal(partInCorner(level), 0);
  assert.equal(partInCorner({ map: ["1..", "...", "..."], starts: [], walls: [] }), 1); // corner of the yard
});
