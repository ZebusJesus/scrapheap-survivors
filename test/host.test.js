import { test } from "node:test";
import assert from "node:assert/strict";
import { LEVELS } from "../js/levels.js";
import { GameHost, SEAT_COUNT, PROGRAM_SECONDS } from "../js/host.js";

const rustPatch = LEVELS.find((l) => l.id === "rust-patch");

function makeHost(limits) {
  const messages = [];
  const seats = [{ name: "Bob", human: true, send: (m) => messages.push(m) }];
  for (let i = 1; i < SEAT_COUNT; i++) seats.push({ name: `Bot${i}`, human: false });
  const host = new GameHost({ level: rustPatch, difficulty: "normal", seats, limits });
  return { host, messages };
}

test("the programming time limit is 60 seconds", () => {
  assert.equal(PROGRAM_SECONDS, 60);
});

test("a new round tells people how long they have to program", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const { host, messages } = makeHost({ programSeconds: PROGRAM_SECONDS });
  host.startRound();
  assert.equal(messages.at(-1).type, "round");
  assert.equal(messages.at(-1).seconds, 60);
});

test("someone who rejoins mid-round gets only the time that's left", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const { host } = makeHost({ programSeconds: PROGRAM_SECONDS });
  host.startRound();
  t.mock.timers.tick(45_500);
  assert.equal(host.roundMessage(0).seconds, 15);
  t.mock.timers.tick(30_000);
  assert.equal(host.roundMessage(0).seconds, 0);
});

test("with no limit, the round says so", () => {
  const { host, messages } = makeHost({});
  host.startRound();
  assert.equal(messages.at(-1).seconds, null);
});
