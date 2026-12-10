import { test } from "node:test";
import assert from "node:assert/strict";
import { cardExplanation, feedbackKind } from "../js/ui.js";
import { SOUND_EFFECTS } from "../js/music.js";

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
