import { test } from "node:test";
import assert from "node:assert/strict";
import { LEVELS, MAP_SIZES } from "../js/levels.js";
import { generateLevel } from "../js/mapgen.js";
import { startFairness, MAX_START_SPREAD } from "../js/fairness.js";
import { GameHost, SEAT_COUNT, shuffle } from "../js/host.js";

function assertFair(level) {
  const { toPart1, spread, inDanger } = startFairness(level);
  assert.ok(spread <= MAX_START_SPREAD, `${level.name}: moves to part 1 from each start are ${toPart1.join("/")}`);
  assert.equal(inDanger, false, `${level.name}: a start is in danger (laser, tesla coil, acid, pusher...)`);
  for (const s of level.starts) assert.equal(s.y, level.map.length - 1, `${level.name}: starts are on the bottom row`);
}

test("every hand-made junkyard has fair starting spots", () => {
  for (const level of LEVELS) assertFair(level);
});

test("random junkyards have fair starting spots", () => {
  for (const size of Object.keys(MAP_SIZES)) {
    for (let seed = 1; seed <= 60; seed++) assertFair(generateLevel(size, seed));
  }
});

test("shuffle keeps every item and only changes the order", () => {
  const list = [1, 2, 3, 4];
  const mixed = shuffle(list);
  assert.deepEqual([...mixed].sort(), list);
  assert.deepEqual(list, [1, 2, 3, 4], "the original list is left alone");
});

function makeHost(random) {
  const seats = [{ name: "Bob", human: true, send() {} }];
  for (let i = 1; i < SEAT_COUNT; i++) seats.push({ name: `Bot${i}`, human: false });
  return new GameHost({ level: LEVELS[0], difficulty: "normal", seats, random });
}

test("each robot starts on a different starting spot", () => {
  const host = makeHost();
  const spots = host.robots.map((r) => `${r.x},${r.y}`);
  assert.equal(new Set(spots).size, SEAT_COUNT);
  for (const s of LEVELS[0].starts) assert.ok(spots.includes(`${s.x},${s.y}`));
});

test("where you start changes from game to game", () => {
  const seen = new Set();
  for (let game = 0; game < 200; game++) seen.add(makeHost().robots[0].x);
  assert.equal(seen.size, LEVELS[0].starts.length, "seat 1 has started on every spot");
});

test("the start message tells everyone where each robot started", () => {
  const host = makeHost(() => 0); // a fixed shuffle, so the order isn't the level's
  const message = host.startMessage(0);
  message.seats.forEach((seat, i) => {
    assert.deepEqual(seat.start, host.robots[i].start);
  });
  assert.notDeepEqual(message.seats.map((s) => s.start), LEVELS[0].starts);
});
