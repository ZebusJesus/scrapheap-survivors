// Entry point: sets up the game and runs the round loop:
//   1. deal cards   2. player programs registers   3. run the program
//   4. clean up (discard cards, rebuild destroyed robots)   5. next round

import { DIR_NAMES, HAND_SIZE, REGISTER_COUNT } from "./constants.js";
import { LEVELS } from "./levels.js";
import { Board } from "./board.js";
import { Robot } from "./robot.js";
import { Deck, cardInfo } from "./deck.js";
import { runProgram } from "./engine.js";
import { Renderer } from "./renderer.js";
import { ProgramUI } from "./ui.js";

// How long to pause after each kind of engine event, in milliseconds.
const DELAYS = { register: 250, card: 300, step: 280, turn: 280, message: 150, win: 0 };

const board = new Board(LEVELS[0]);
const player = new Robot({ name: "Sprocket", color: "#e8613c", ...board.starts[0] });

const game = {
  board,
  robots: [player],
  deck: new Deck(),
  round: 0,
  over: false,
};

const renderer = new Renderer(document.getElementById("board"), board);
const statusEl = document.getElementById("status");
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
  const done = player.nextCheckpoint > total;
  statusEl.innerHTML = `
    <dt>Round</dt><dd>${game.round}</dd>
    <dt>Position</dt><dd>(${player.x}, ${player.y})</dd>
    <dt>Facing</dt><dd>${DIR_NAMES[player.dir]}</dd>
    <dt>Next flag</dt><dd>${done ? "All done!" : `${player.nextCheckpoint} of ${total}`}</dd>
  `;
}

// A Promise that resolves after `ms` milliseconds, so we can `await` a pause.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- Round flow ---------------------------------------------------------

function startRound() {
  game.round++;
  for (const robot of game.robots) {
    robot.hand = game.deck.draw(HAND_SIZE);
    robot.registers = new Array(REGISTER_COUNT).fill(null);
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
    if (event.type === "register") ui.highlight(event.register);
    if (event.type === "card") {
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

  ui.highlight(-1);
  endRound();
}

function endRound() {
  for (const robot of game.robots) {
    // Every card goes back to the deck's discard pile.
    game.deck.discard(robot.hand);
    robot.hand = [];
    robot.registers.fill(null);

    if (robot.destroyed) {
      robot.respawn();
      log(`${robot.name} is rebuilt at its last checkpoint.`);
    }
  }
  updateStatus();
  ui.render();
  if (!game.over) startRound();
}

// --- Go! -----------------------------------------------------------------

renderer.start(() => game.robots);
log(`Welcome to ${board.name}. Reach checkpoints 1, 2 and 3 in order.`);
startRound();
