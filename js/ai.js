// How computer-controlled robots choose their programs.
//
// For now a bot just picks 5 random cards from its hand. Milestone 6 will
// make it smarter (e.g. try out programs and pick the one that ends closest
// to its next checkpoint).

import { shuffle } from "./deck.js";

export function chooseRandomProgram(robot) {
  const picks = shuffle([...robot.hand]); // copy first so the hand isn't reordered
  for (let i = 0; i < robot.registers.length; i++) {
    robot.registers[i] = picks[i] ?? null;
  }
}
