import { test } from "node:test";
import assert from "node:assert/strict";
import { cardExplanation, feedbackKind } from "../js/ui.js";
import { SOUND_EFFECTS } from "../js/music.js";
import {
  PERSONAL_BESTS_KEY,
  readPersonalBests,
  recordPersonalBests,
  writePersonalBests,
  createRunSummary,
  recordRunMessage,
} from "../js/run-summary.js";

test("card explanations describe movement and turns concisely", () => {
  assert.equal(cardExplanation({ type: "move2", priority: 680 }), "Move forward 2");
  assert.equal(cardExplanation({ type: "back", priority: 430 }), "Back up 1 square");
  assert.equal(cardExplanation({ type: "left", priority: 90 }), "Turn left 90°");
  assert.equal(cardExplanation({ type: "right", priority: 100 }), "Turn right 90°");
  assert.equal(cardExplanation({ type: "uturn", priority: 10 }), "Turn around");
});

test("event feedback classification covers audiovisual milestones", () => {
  assert.equal(feedbackKind("Sprocket grabs the 🔋 Battery (part 1 of 4)!"), "part");
  assert.equal(feedbackKind("Sprocket charges up: +1 ⚡"), "charge");
  assert.equal(feedbackKind("Sprocket takes 2 damage"), "damage");
  assert.equal(feedbackKind("Sprocket pushes Wrench."), "push");
  assert.equal(feedbackKind("Sprocket bolts on ⚙️ Ram Plate."), "purchase");
  assert.equal(feedbackKind("Sprocket is rebuilt at its last part"), "respawn");
  assert.equal(feedbackKind("Sprocket wins"), "win");
});

test("sound effect vocabulary includes all moment-to-moment feedback", () => {
  for (const name of [
    "card", "move", "push", "belt", "gear", "laser", "damage",
    "charge", "collect", "purchase", "destroy", "respawn", "win",
  ]) {
    assert.ok(SOUND_EFFECTS.includes(name));
  }
});

test("run summary records only the relevant player events", () => {
  const summary = createRunSummary();
  recordRunMessage(summary, "Sprocket grabs the 🔋 Battery (part 1 of 4)!", "Sprocket");
  recordRunMessage(summary, "Sprocket takes 3 damage from a laser (3 total).", "Sprocket");
  recordRunMessage(summary, "Sprocket pushes Wrench.", "Sprocket");
  recordRunMessage(summary, "Wrench takes 2 damage from a ram.", "Sprocket");
  summary.rounds = 5;
  summary.upgradesBought = 2;
  summary.livesUsed = 1;
  assert.deepEqual(summary, {
    rounds: 5,
    partsCollected: 1,
    damageTaken: 3,
    upgradesBought: 2,
    pushes: 1,
    livesUsed: 1,
    winnerOutcome: "pending",
  });
});

test("personal best storage is versioned and tolerates malformed values", () => {
  const values = new Map([[PERSONAL_BESTS_KEY, "{not json"]]);
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  assert.deepEqual(readPersonalBests(storage), {
    version: 1,
    fewestRounds: null,
    mostParts: null,
  });

  writePersonalBests(storage, { fewestRounds: 4, mostParts: 3 });
  assert.deepEqual(readPersonalBests(storage), {
    version: 1,
    fewestRounds: 4,
    mostParts: 3,
  });
});

test("personal records improve for solo wins and completed runs", () => {
  let bests = { version: 1, fewestRounds: 8, mostParts: 2 };
  bests = recordPersonalBests(bests, {
    rounds: 6,
    partsCollected: 3,
    winnerOutcome: "win",
  }, true);
  assert.deepEqual(bests, { version: 1, fewestRounds: 6, mostParts: 3 });

  bests = recordPersonalBests(bests, {
    rounds: 12,
    partsCollected: 1,
    winnerOutcome: "loss",
  }, true);
  assert.deepEqual(bests, { version: 1, fewestRounds: 6, mostParts: 3 });
  assert.deepEqual(recordPersonalBests(bests, {
    rounds: 2,
    partsCollected: 4,
    winnerOutcome: "win",
  }, false), bests);
});
