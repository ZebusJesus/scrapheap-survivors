// Entry point: sets up the game and runs the round loop:
//   1. deal cards   2. everyone programs registers   3. run the programs
//   4. end of round: repairs, rebuild destroyed robots, discard cards
//   5. game over? show the result. Otherwise, next round.

import { DIR_NAMES, MAX_DAMAGE, STARTING_LIVES } from "./constants.js";
import { LEVELS } from "./levels.js";
import { Board } from "./board.js";
import { Robot } from "./robot.js";
import { Deck, cardInfo } from "./deck.js";
import { runProgram, endOfRound } from "./engine.js";
import { chooseRandomProgram } from "./ai.js";
import { Renderer } from "./renderer.js";
import { ProgramUI } from "./ui.js";

// How long to pause after each kind of engine event, in milliseconds.
const DELAYS = {
  register: 300, card: 220, step: 220, turn: 220,
  belts: 300, gears: 300, lasers: 450,
  message: 120, win: 0,
};

// The robots in this game. The first one is yours; the rest are bots.
const ROBOT_SETUP = [
  { name: "Sprocket", color: "#e8613c" },
  { name: "Bolt", color: "#3c8de8", bot: true },
  { name: "Ratchet", color: "#b55de0", bot: true },
  { name: "Widget", color: "#e0c341", bot: true },
];

const board = new Board(LEVELS[0]);
const renderer = new Renderer(document.getElementById("board"), board);
const robotListEl = document.getElementById("robots");
const logEl = document.getElementById("log");
const gameOverEl = document.getElementById("game-over");

const ui = new ProgramUI({
  handEl: document.getElementById("hand"),
  registersEl: document.getElementById("registers"),
  runBtn: document.getElementById("run-btn"),
  clearBtn: document.getElementById("clear-btn"),
  onRun: runRound,
});

document.getElementById("play-again").addEventListener("click", newGame);

// Everything that changes during one game lives in this object, so starting
// a new game is just "make a fresh one".
let game;

function newGame() {
  const robots = ROBOT_SETUP.map((setup, i) => {
    const robot = new Robot({ ...setup, ...board.starts[i] });
    robot.isBot = Boolean(setup.bot);
    return robot;
  });
  game = {
    board,
    robots,
    player: robots[0],
    deck: new Deck(),
    round: 0,
    winner: null,
    over: false,
  };
  // Handy for learning and debugging: open the browser's DevTools console
  // (F12) and type `game` to look inside, e.g. game.player.damage = 6
  window.game = game;

  gameOverEl.hidden = true;
  logEl.replaceChildren();
  log(`Welcome to ${board.name}. Reach checkpoints 1, 2 and 3 in order before the bots do.`);
  startRound();
}

// --- Display -----------------------------------------------------------------

function log(message) {
  const li = document.createElement("li");
  li.textContent = message;
  logEl.prepend(li); // newest at the top
}

function updateStatus() {
  const total = board.checkpointCount;
  document.getElementById("round").textContent = game.round;
  robotListEl.replaceChildren(
    ...game.robots.map((robot) => {
      const li = document.createElement("li");
      if (robot.out) li.className = "out";
      const flag = robot.nextCheckpoint > total ? "🏁 finished" : `next flag ${robot.nextCheckpoint}/${total}`;
      let state = `(${robot.x}, ${robot.y}) ${DIR_NAMES[robot.dir]}`;
      if (robot.destroyed) state = "destroyed";
      if (robot.out) state = "out of the game";
      const hearts = "♥".repeat(robot.lives) + "♡".repeat(STARTING_LIVES - robot.lives);
      li.innerHTML = `
        <span class="dot" style="background:${robot.color}"></span>
        <span class="name">${robot.name}${robot.isBot ? "" : " (you)"}<span class="lives" title="${robot.lives} lives">${hearts}</span></span>
        <span class="detail">${flag} · ${state}</span>
        <span class="damage" title="${robot.damage} damage">${damagePips(robot.damage)}</span>
      `;
      return li;
    })
  );
}

// A row of 10 little boxes, filled in for each point of damage.
function damagePips(damage) {
  let html = "";
  for (let i = 0; i < MAX_DAMAGE; i++) {
    html += `<i class="${i < damage ? "hit" : ""}"></i>`;
  }
  return html;
}

function showGameOver(title, text) {
  document.getElementById("game-over-title").textContent = title;
  document.getElementById("game-over-text").textContent = text;
  gameOverEl.hidden = false;
}

// A Promise that resolves after `ms` milliseconds, so we can `await` a pause.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- Round flow ----------------------------------------------------------

function startRound() {
  game.round++;
  for (const robot of game.robots) {
    if (robot.out) continue;
    // Locked registers still hold last round's cards (see endOfRound).
    robot.hand = game.deck.draw(robot.handSize);
    if (robot.isBot) chooseRandomProgram(robot);
  }

  const { player } = game;
  log(`Round ${game.round}: program your robot.`);
  if (player.lockedCount > 0) {
    const first = player.registers.length - player.lockedCount + 1;
    const which = player.lockedCount === 1 ? `Register ${first} is` : `Registers ${first}–5 are`;
    log(`⚠ ${which} locked by damage.`);
  }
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
    if (event.type === "belts") log(event.express ? "Express belts move." : "Conveyor belts move.");
    if (event.type === "gears") log("Gears turn.");
    if (event.type === "lasers") renderer.beams = event.beams;
    if (event.type === "win") {
      log(`🏁 ${event.robot.name} touched every checkpoint!`);
      game.winner = event.robot;
    }
    updateStatus();
    await sleep(DELAYS[event.type]);
    renderer.beams = []; // beams only flash briefly
  }

  renderer.activeRobot = null;
  ui.highlight(-1);
  endRound();
}

function endRound() {
  if (!game.winner) {
    for (const message of endOfRound(game)) log(message);
  }
  updateStatus();
  ui.render();

  checkGameOver();
  if (!game.over) startRound();
}

// The game ends when someone reaches the last checkpoint, when you run out
// of lives, or when you're the last robot still in the game.
function checkGameOver() {
  const { player, winner, round } = game;
  const rounds = `${round} round${round === 1 ? "" : "s"}`;
  const stillIn = game.robots.filter((r) => !r.out);

  if (winner === player) {
    showGameOver("You win! 🏁", `${player.name} touched every checkpoint in ${rounds}.`);
  } else if (winner) {
    showGameOver(`${winner.name} wins`, `${winner.name} reached the last checkpoint first, after ${rounds}. Better luck next time!`);
  } else if (player.out) {
    showGameOver("Out of lives", `${player.name} was destroyed ${STARTING_LIVES} times and is out of the game after ${rounds}.`);
  } else if (stillIn.length === 1) {
    showGameOver("Last robot standing! 🏆", `Every bot ran out of lives. ${player.name} wins after ${rounds}.`);
  } else {
    return;
  }
  game.over = true;
  ui.setEnabled(false);
}

// --- Go! -----------------------------------------------------------------

renderer.start(() => game.robots);
newGame();
