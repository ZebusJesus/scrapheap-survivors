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
//   prism, mirror, leafBlower   elements.js (fireLasers)
//   ductTape             robot.js (damageRobot)
//   battery              engine.js (endOfRound)
//   antenna              upgrades.js (rollOffers, below)
//
// `value` is how much a Hard bot wants each one (higher = buy sooner).

import { SHOP_OFFERS, MIRROR_BOUNCES, REPAIR_KIT_FROM } from "./constants.js";
import { shuffle } from "./deck.js";

export const UPGRADES = {
  // Defence
  armour: {
    name: "Scrap Armour", kind: "Defence", cost: 4, icon: "🛡️", value: 8,
    text: "Ignore the first point of damage you take each round.",
  },
  magnets: {
    name: "Magnet Boots", kind: "Defence", cost: 3, icon: "🧲", value: 5,
    text: "Other robots can't push you.",
  },
  repairKit: {
    name: "Repair Kit", kind: "Defence", cost: 3, icon: "🔧", value: 7,
    text: `When you have ${REPAIR_KIT_FROM}+ damage, repair 1 extra at the end of the round.`,
  },
  prism: {
    name: "Busted Headlight Prism", kind: "Defence", cost: 3, icon: "🔆", value: 7,
    text: "The first laser that hits you each round bends 90° to the right and carries on. It doesn't hurt you.",
  },
  mirror: {
    name: "Hubcap Mirror", kind: "Defence", cost: 3, icon: "🪞", value: 6,
    text: `The next ${MIRROR_BOUNCES} lasers that hit you bounce back at whoever fired them. Then it cracks and falls off.`,
  },
  ductTape: {
    name: "Duct Tape", kind: "Defence", cost: 1, icon: "🩹", value: 4,
    text: "The first time you'd fall apart from damage, hold together on 9 instead. Then it's used up.",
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
  leafBlower: {
    name: "Leaf Blower", kind: "Weapon", cost: 4, icon: "🍃", value: 6,
    text: "Robots your laser hits get blown 1 square away from you.",
  },
  // Movement
  hover: {
    name: "Hover Jets", kind: "Movement", cost: 5, icon: "🚀", value: 9,
    text: "Float over sludge pits, acid and oil slicks.",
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
  battery: {
    name: "Potato Battery", kind: "Brains", cost: 3, icon: "🥔", value: 6,
    text: "+1 extra ⚡ every second round.",
  },
  antenna: {
    name: "Coat-Hanger Antenna", kind: "Brains", cost: 2, icon: "📡", value: 3,
    text: "The Junk Shop shows you 1 extra offer.",
  },
};

// Pick this round's offers for a robot: random upgrades it doesn't own yet.
// A Coat-Hanger Antenna picks up one more.
export function rollOffers(robot) {
  const notOwned = Object.keys(UPGRADES).filter((id) => !robot.has(id));
  const count = SHOP_OFFERS + (robot.has("antenna") ? 1 : 0);
  robot.offers = shuffle(notOwned).slice(0, count);
}

export function canBuy(robot, id) {
  return robot.offers.includes(id) && !robot.has(id) && robot.power >= UPGRADES[id].cost;
}

// Spend power points on an upgrade. Returns true if it worked.
export function buyUpgrade(robot, id) {
  if (!canBuy(robot, id)) return false;
  robot.power -= UPGRADES[id].cost;
  robot.upgrades.add(id);
  if (id === "mirror") robot.mirrorBounces = MIRROR_BOUNCES; // a fresh, uncracked hubcap
  robot.offers = robot.offers.filter((o) => o !== id);
  return true;
}
