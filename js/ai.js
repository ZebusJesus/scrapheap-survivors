// How computer-controlled robots choose their programs.
//
// For now a bot just fills its empty registers with random cards from its
// hand. Locked registers already hold a card, so they're left alone.
// Milestone 6 will make bots smarter.

import { shuffle } from "./deck.js";

export function chooseRandomProgram(robot) {
  const picks = shuffle([...robot.hand]); // copy first so the hand isn't reordered
  for (let i = 0; i < robot.registers.length; i++) {
    if (robot.registers[i] === null) robot.registers[i] = picks.pop() ?? null;
  }
}
