// Upgrades: bolt-on parts a robot can buy with power points.
//
// This file is just the CATALOGUE (names, costs, descriptions) plus the
// shop. The effects are written where the matching rule lives. Search the
// code for robot.has("armour") and so on to find each one:
//   armour, magnets      robot.js (damageRobot, moveOneSquare)
//   ram, hover           robot.js (moveOneSquare)
//   repairKit            engine.js (endOfRound)
//   doubleLaser, rearLaser, gyro, hover   elements.js
//   overclock            engine.js (runProgram)
//   memory               robot.js (handSize)
//
// `value` is how much a Hard bot wants each one (higher = buy sooner).

import { SHOP_OFFERS } from "./constants.js";
import { shuffle } from "./deck.js";

export const UPGRADES = {
  // Defence
  armour: {
    name: "Scrap Armour", kind: "Defence", cost: 4, icon: "🛡️", value: 8,
    text: "Ignore the first point of damage you take each register.",
  },
  magnets: {
    name: "Magnet Boots", kind: "Defence", cost: 3, icon: "🧲", value: 5,
    text: "Other robots can't push you.",
  },
  repairKit: {
    name: "Repair Kit", kind: "Defence", cost: 3, icon: "🔧", value: 7,
    text: "Repair 1 extra damage at the end of every round.",
  },
  // Weapons
  doubleLaser: {
    name: "Double Laser", kind: "Weapon", cost: 4, icon: "💥", value: 6,
    text: "Your laser deals 2 damage instead of 1.",
  },
  rearLaser: {
    name: "Rear Laser", kind: "Weapon", cost: 3, icon: "🔙", value: 4,
    text: "You also fire a laser backwards.",
  },
  ram: {
    name: "Ram Plate", kind: "Weapon", cost: 2, icon: "🐏", value: 3,
    text: "Robots you push take 1 damage.",
  },
  // Movement
  hover: {
    name: "Hover Jets", kind: "Movement", cost: 5, icon: "🚀", value: 9,
    text: "Float over sludge pits instead of falling in.",
  },
  gyro: {
    name: "Gyro Stabiliser", kind: "Movement", cost: 2, icon: "🧭", value: 4,
    text: "Gears and belt corners don't turn you.",
  },
  // Brains / cards
  memory: {
    name: "Extra Memory", kind: "Brains", cost: 4, icon: "💾", value: 8,
    text: "You're dealt 1 extra card every round.",
  },
  overclock: {
    name: "Overclock Chip", kind: "Brains", cost: 2, icon: "⏱️", value: 5,
    text: "+100 priority on every card, so you usually move first.",
  },
};

// Pick this round's offers for a robot: random upgrades it doesn't own yet.
export function rollOffers(robot) {
  const notOwned = Object.keys(UPGRADES).filter((id) => !robot.has(id));
  robot.offers = shuffle(notOwned).slice(0, SHOP_OFFERS);
}

export function canBuy(robot, id) {
  return robot.offers.includes(id) && !robot.has(id) && robot.power >= UPGRADES[id].cost;
}

// Spend power points on an upgrade. Returns true if it worked.
export function buyUpgrade(robot, id) {
  if (!canBuy(robot, id)) return false;
  robot.power -= UPGRADES[id].cost;
  robot.upgrades.add(id);
  robot.offers = robot.offers.filter((o) => o !== id);
  return true;
}
