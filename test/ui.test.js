import { test } from "node:test";
import assert from "node:assert/strict";
import { cardExplanation } from "../js/ui.js";

test("card explanations describe movement and turns concisely", () => {
  assert.equal(cardExplanation({ type: "move2", priority: 680 }), "Move forward 2");
  assert.equal(cardExplanation({ type: "back", priority: 430 }), "Back up 1 square");
  assert.equal(cardExplanation({ type: "left", priority: 90 }), "Turn left 90°");
  assert.equal(cardExplanation({ type: "right", priority: 100 }), "Turn right 90°");
  assert.equal(cardExplanation({ type: "uturn", priority: 10 }), "Turn around");
});
