// Entry point: sets up the game and runs the round loop:
//   1. deal cards   2. everyone programs registers   3. run the programs
//   4. clean up (discard cards, rebuild destroyed robots)   5. next round

import { DIR_NAMES, HAND_SIZE, REGISTER_COUNT } from "./constants.js";
import { LEVELS } from "./levels.js";
import { Board } from "./board.js";
import { Robot } from "./robot.js";
import { Deck, cardInfo } from "./deck.js";
import { runProgram, rebuildRobots } from "./engine.js";
import { chooseRandomProgram } from "./ai.js";
import { Renderer } from "./renderer.js";
import { ProgramUI } from "./ui.js";

// How long to pause after each kind of engine event, in milliseconds.
const DELAYS = { register: 300, card: 220, step: 220, turn: 220, message: 120, win: 0 };

// The robots in this game. The first one is yours; the rest are bots.
const ROBOT_SETUP = [
  { name: "Sprocket", color: "#e8613c" },
  { name: "Bolt", color: "#3c8de8", bot: true },
  { name: "Ratchet", color: "#b55de0", bot: true },
  { name: "Widget", color: "#e0c341", bot: true },
];

const board = new Board(LEVELS[0]);
const robots = ROBOT_SETUP.map((setup, i) => {
  const robot = new Robot({ ...setup, ...board.starts[i] });
  robot.isBot = Boolean(setup.bot);
  return robot;
});
const player = robots[0];

const game = {
  board,
  robots,
  deck: new Deck(),
  round: 0,
  over: false,
};

const renderer = new Renderer(document.getElementById("board"), board);
const robotListEl = document.getElementById("robots");
const logEl = document.getElementById("log");

const ui = new ProgramUI({
  handEl: document.getElementById("hand"),
  registersEl: document.getElementById("registers"),
  runBtn: document.getElementById("run-btn"),
  clearBtn: document.getElementById("clear-btn"),
  onRun: runRound,
});

function log(message) {
  const li = document.createElement("li");
  li.textContent = message;
  logEl.prepend(li); // newest at the top
}

function updateStatus() {
  const total = board.checkpointCount;
  document.getElementById("round").textContent = game.round;
  robotListEl.replaceChildren(
    ...robots.map((robot) => {
      const li = document.createElement("li");
      const flag = robot.nextCheckpoint > total ? "🏁 finished" : `next flag ${robot.nextCheckpoint}/${total}`;
      const state = robot.destroyed ? "destroyed" : `(${robot.x}, ${robot.y}) ${DIR_NAMES[robot.dir]}`;
      li.innerHTML = `
        <span class="dot" style="background:${robot.color}"></span>
        <span class="name">${robot.name}${robot.isBot ? "" : " (you)"}</span>
        <span class="detail">${flag} · ${state}</span>
      `;
      return li;
    })
  );
}

// A Promise that resolves after `ms` milliseconds, so we can `await` a pause.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- Round flow ---------------------------------------------------------

function startRound() {
  game.round++;
  for (const robot of robots) {
    robot.hand = game.deck.draw(HAND_SIZE);
    robot.registers = new Array(REGISTER_COUNT).fill(null);
    if (robot.isBot) chooseRandomProgram(robot);
  }
  log(`Round ${game.round}: program your robot.`);
  ui.setRobot(player);
  ui.setEnabled(true);
  updateStatus();
}

async function runRound() {
  ui.setEnabled(false);

  // Step through the engine's events one at a time, pausing after each so
  // the renderer has time to animate the change.
  for (const event of runProgram(game)) {
    if (event.type === "register") {
      ui.highlight(event.register);
      log(`— Register ${event.register + 1} —`);
    }
    if (event.type === "card") {
      renderer.activeRobot = event.robot;
      log(`${event.robot.name} plays ${cardInfo(event.card).label} (${event.card.priority}).`);
    }
    if (event.type === "message") log(event.text);
    if (event.type === "win") {
      log(`🏁 ${event.robot.name} touched every checkpoint in ${game.round} rounds!`);
      game.over = true;
    }
    updateStatus();
    await sleep(DELAYS[event.type]);
  }

  renderer.activeRobot = null;
  ui.highlight(-1);
  endRound();
}

function endRound() {
  for (const robot of robots) {
    // Every card goes back to the deck's discard pile.
    game.deck.discard(robot.hand);
    robot.hand = [];
    robot.registers.fill(null);
  }
  if (!game.over) {
    for (const message of rebuildRobots(game)) log(message);
  }
  updateStatus();
  ui.render();
  if (!game.over) startRound();
}

// --- Go! -----------------------------------------------------------------

renderer.start(() => robots);
log(`Welcome to ${board.name}. Reach checkpoints 1, 2 and 3 in order before the bots do.`);
startRound();
