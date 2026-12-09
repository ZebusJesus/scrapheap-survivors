// Entry point: sets up the game and runs the round loop:
//   1. everyone earns power, the shop rolls new offers, bots go shopping
//   2. deal cards; bots think up their programs; you program yours (and shop)
//   3. run the programs
//   4. end of round: repairs, rebuild wrecked robots, discard cards
//   5. game over? show the result. Otherwise, next round.

import { MAX_DAMAGE, LOCK_DAMAGE, REGISTER_COUNT, STARTING_LIVES, POWER_PER_ROUND } from "./constants.js";
import { LEVELS, MAP_SIZES } from "./levels.js";
import { generateLevel, randomSeed } from "./mapgen.js";
import { Board } from "./board.js";
import { Robot } from "./robot.js";
import { Deck, cardInfo } from "./deck.js";
import { runProgram, endOfRound } from "./engine.js";
import { DIFFICULTIES, chooseProgram, chooseUpgrades, chooseScrap } from "./ai.js";
import { UPGRADES, rollOffers } from "./upgrades.js";
import { Renderer } from "./renderer.js";
import { ProgramUI } from "./ui.js";
import { ShopUI } from "./shop-ui.js";
import { ChipTune } from "./music.js";

// How long to pause after each kind of engine event, in milliseconds.
const DELAYS = {
  register: 300, card: 220, step: 220, turn: 220,
  belts: 300, gears: 300, lasers: 450, charge: 250,
  message: 120, win: 0,
};

// The junkbots in this game. The first one is yours; the rest are bots.
const ROBOT_SETUP = [
  { name: "Sprocket", color: "#e8613c" },
  { name: "Rusty", color: "#4f9be0", bot: true },
  { name: "Clank", color: "#a46ad8", bot: true },
  { name: "Fizz", color: "#d9c04a", bot: true },
];

const renderer = new Renderer(document.getElementById("board"));
const robotListEl = document.getElementById("robots");
const logEl = document.getElementById("log");
const startScreenEl = document.getElementById("start-screen");
const gameOverEl = document.getElementById("game-over");

const ui = new ProgramUI({
  handEl: document.getElementById("hand"),
  registersEl: document.getElementById("registers"),
  runBtn: document.getElementById("run-btn"),
  clearBtn: document.getElementById("clear-btn"),
  onRun: runRound,
});

const shop = new ShopUI({
  offersEl: document.getElementById("offers"),
  ownedEl: document.getElementById("owned"),
  powerEl: document.getElementById("power"),
  onBuy: (robot, id) => {
    log(`${robot.name} bolts on ${UPGRADES[id].icon} ${UPGRADES[id].name}.`);
    ui.render(); // Extra Memory etc. can change what the program panel shows
    updateStatus();
  },
});

// --- Music ---------------------------------------------------------------------
//
// The volume and mute setting are remembered in localStorage. Browsers don't
// let a page make sound until you've clicked or pressed a key, so the music
// starts on your first click or key press.

const music = new ChipTune();
window.music = music; // try music.step or music.setVolume(1) in the console
const muteBtn = document.getElementById("mute-btn");
const volumeEl = document.getElementById("volume");

music.setVolume(Number(localStorage.getItem("musicVolume") ?? 50) / 100);
music.setMuted(localStorage.getItem("musicMuted") === "true");
showMusicControls();

function showMusicControls() {
  const silent = music.muted || music.volume === 0;
  muteBtn.textContent = silent ? "🔇" : "🔊";
  muteBtn.title = music.muted ? "Unmute music (M)" : "Mute music (M)";
  muteBtn.setAttribute("aria-pressed", String(music.muted));
  volumeEl.value = Math.round(music.volume * 100);
}

function toggleMute() {
  music.setMuted(!music.muted);
  localStorage.setItem("musicMuted", music.muted);
  music.start();
  showMusicControls();
}

muteBtn.addEventListener("click", toggleMute);
volumeEl.addEventListener("input", () => {
  music.setVolume(volumeEl.value / 100);
  // Moving the slider means you want to hear it.
  if (music.muted && music.volume > 0) {
    music.setMuted(false);
    localStorage.setItem("musicMuted", "false");
  }
  localStorage.setItem("musicVolume", volumeEl.value);
  music.start();
  showMusicControls();
});
window.addEventListener("keydown", (e) => {
  if (e.key === "m" || e.key === "M") toggleMute();
});
window.addEventListener("pointerdown", () => music.start(), { once: true });
window.addEventListener("keydown", () => music.start(), { once: true });

// Everything that changes during one game lives in this object, so starting
// a new game is just "make a fresh one".
let game;

// --- Start screen ------------------------------------------------------------
//
// Pick a size, then a premade junkyard of that size or a random one. The
// board behind the start screen shows a preview of whatever you've picked.

const sizeOptionsEl = document.getElementById("size-options");
const mapSelectEl = document.getElementById("map-select");
const rerollBtn = document.getElementById("reroll-btn");
const mapInfoEl = document.getElementById("map-info");

// The board being previewed: the one you'll play on if you press Start.
let previewBoard;
// The current random yard's seed, so the preview and the game match.
let randomYardSeed = randomSeed();

let chosenSize = localStorage.getItem("mapSize") ?? "medium";
if (!MAP_SIZES[chosenSize]) chosenSize = "medium";

sizeOptionsEl.replaceChildren(
  ...Object.entries(MAP_SIZES).map(([id, size]) => {
    const label = document.createElement("label");
    label.className = "size-option";
    label.innerHTML = `
      <input type="radio" name="map-size" value="${id}" ${id === chosenSize ? "checked" : ""}>
      <span><strong>${size.label}</strong><small>${size.width}×${size.height} · ${size.parts} parts</small></span>
    `;
    return label;
  })
);

sizeOptionsEl.addEventListener("change", (e) => {
  chosenSize = e.target.value;
  localStorage.setItem("mapSize", chosenSize);
  fillMapList();
  updatePreview();
});

// The map list: the premade yards of the chosen size, then "random".
function fillMapList() {
  const saved = localStorage.getItem("map");
  const options = LEVELS.filter((l) => l.size === chosenSize).map((l) => new Option(l.name, l.id));
  options.push(new Option("🎲 Random junkyard", "random"));
  mapSelectEl.replaceChildren(...options);
  if (options.some((o) => o.value === saved)) mapSelectEl.value = saved;
}

mapSelectEl.addEventListener("change", () => {
  localStorage.setItem("map", mapSelectEl.value);
  updatePreview();
});

rerollBtn.addEventListener("click", () => {
  randomYardSeed = randomSeed();
  updatePreview();
});

function chosenLevel() {
  if (mapSelectEl.value === "random") return generateLevel(chosenSize, randomYardSeed);
  return LEVELS.find((l) => l.id === mapSelectEl.value);
}

function updatePreview() {
  previewBoard = new Board(chosenLevel());
  renderer.setBoard(previewBoard);
  rerollBtn.hidden = mapSelectEl.value !== "random";
  const parts = previewBoard.parts.map((p) => p.icon).join(" → ");
  mapInfoEl.textContent = `${previewBoard.name}: collect ${parts}`;
}

// One button per difficulty (radio buttons styled like the size buttons).
// The full description of the one picked shows underneath. The last choice
// is remembered in the browser's localStorage, so it's still picked next time.
let savedDifficulty = localStorage.getItem("difficulty") ?? "normal";
if (!DIFFICULTIES[savedDifficulty]) savedDifficulty = "normal";
const difficultyOptionsEl = document.getElementById("difficulty-options");
const difficultyInfoEl = document.getElementById("difficulty-info");
difficultyOptionsEl.replaceChildren(
  ...Object.entries(DIFFICULTIES).map(([id, d]) => {
    const label = document.createElement("label");
    label.className = "size-option";
    label.title = d.description;
    label.innerHTML = `
      <input type="radio" name="difficulty" value="${id}" ${id === savedDifficulty ? "checked" : ""}>
      <span><strong>${d.label}</strong><small>${d.short}</small></span>
    `;
    return label;
  })
);
const showDifficultyInfo = (id) => { difficultyInfoEl.textContent = DIFFICULTIES[id].description; };
showDifficultyInfo(savedDifficulty);
difficultyOptionsEl.addEventListener("change", (e) => showDifficultyInfo(e.target.value));

function showStartScreen() {
  updatePreview();
  gameOverEl.hidden = true;
  startScreenEl.hidden = false;
  ui.setEnabled(false);
  shop.setEnabled(false);
}

document.getElementById("start-btn").addEventListener("click", () => {
  const difficulty = document.querySelector('input[name="difficulty"]:checked').value;
  localStorage.setItem("difficulty", difficulty);
  startScreenEl.hidden = true;
  newGame(difficulty, previewBoard);
});

document.getElementById("play-again").addEventListener("click", showStartScreen);

function newGame(difficulty, board) {
  renderer.setBoard(board);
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
    difficulty,
    round: 0,
    winner: null,
    over: false,
  };
  // Handy for learning and debugging: open the browser's DevTools console
  // (F12) and type `game` to look inside, e.g. game.player.power = 20
  window.game = game;

  logEl.replaceChildren();
  const parts = board.parts.map((p) => `${p.icon} ${p.name}`).join(", then the ");
  log(`${board.name}, ${DIFFICULTIES[difficulty].label.toLowerCase()} junkbots. Grab the ${parts}!`);
  document.getElementById("parts-rule").textContent =
    board.parts.map((p, i) => `${p.icon}${i + 1}`).join(", ");
  startRound();
}

// --- Display -----------------------------------------------------------------

function log(message) {
  const li = document.createElement("li");
  li.textContent = message;
  logEl.prepend(li); // newest at the top
}

function updateStatus() {
  if (!game) return;
  const { board } = game;
  const total = board.checkpointCount;
  document.getElementById("round").textContent = game.round;
  robotListEl.replaceChildren(
    ...game.robots.map((robot) => {
      const li = document.createElement("li");
      if (robot.out) li.className = "out";
      const goal = robot.nextCheckpoint > total
        ? "🏁 fully repaired"
        : `needs ${board.partName(robot.nextCheckpoint)} (${robot.nextCheckpoint}/${total})`;
      // Where a robot is and which way it faces you can see on the board,
      // so only say so when it's NOT on the board.
      let state = "";
      if (robot.destroyed) state = " · wrecked";
      if (robot.out) state = " · out of the game";
      const hearts = "♥".repeat(robot.lives) + "♡".repeat(STARTING_LIVES - robot.lives);
      const icons = [...robot.upgrades].map((id) => UPGRADES[id].icon).join("");
      li.innerHTML = `
        <span class="dot" style="background:${robot.color}"></span>
        <span class="name">${robot.name}${robot.isBot ? "" : " (you)"}</span>
        <span class="stats">${icons ? `<span class="upgrades" title="${[...robot.upgrades].map((id) => UPGRADES[id].name).join(", ")}">${icons}</span>` : ""}<span class="lives" title="${robot.lives} lives">${hearts}</span><span class="bot-power" title="Power points">⚡${robot.power}</span></span>
        <span class="detail">${goal}${state}</span>
        <span class="damage" title="${robot.damage} damage">${damagePips(robot.damage)}</span>
      `;
      return li;
    })
  );
  shop.render();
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

// --- Scrap an upgrade, or take the damage? --------------------------------
//
// Shows the choice over the board and returns a Promise that resolves with
// the upgrade id the player picked, or null to take the damage. runRound
// awaits it, so the whole program pauses until you decide.
const scrapChoiceEl = document.getElementById("scrap-choice");

function askToScrap(robot, damage) {
  const soaked = robot.has("armour") && !robot.armourUsed ? 1 : 0;
  const after = robot.damage + damage - soaked;
  const lockedAfter = Math.max(0, Math.min(REGISTER_COUNT, after - LOCK_DAMAGE + 1));
  let outcome = `you'd be on ${after} damage`;
  if (after >= MAX_DAMAGE) outcome += " and fall apart!";
  else if (lockedAfter > robot.lockedCount) outcome += ` and ${lockedAfter} of your registers would lock.`;
  else outcome += `, so ${Math.max(0, robot.handSize - (after - robot.damage))} cards next round.`;
  const armour = soaked ? " (your Scrap Armour soaks 1)" : "";
  document.getElementById("scrap-text").textContent =
    `Lasers hit ${robot.name} for ${damage} damage${armour}. If you take it, ${outcome}`;

  return new Promise((resolve) => {
    const done = (answer) => {
      scrapChoiceEl.hidden = true;
      resolve(answer);
    };
    document.getElementById("scrap-options").replaceChildren(
      ...[...robot.upgrades].map((id) => {
        const u = UPGRADES[id];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.title = u.text;
        btn.textContent = `Scrap ${u.icon} ${u.name}`;
        btn.addEventListener("click", () => done(id));
        return btn;
      })
    );
    const takeBtn = document.getElementById("take-damage");
    takeBtn.onclick = () => done(null);
    scrapChoiceEl.hidden = false;
    takeBtn.focus();
  });
}

// A Promise that resolves after `ms` milliseconds, so we can `await` a pause.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- Round flow ----------------------------------------------------------

function startRound() {
  game.round++;
  log(`Round ${game.round}: everyone earns ⚡${POWER_PER_ROUND}. Program your robot.`);

  for (const robot of game.robots) {
    if (robot.out) continue;
    robot.power += POWER_PER_ROUND;
    rollOffers(robot);
    if (robot.isBot) {
      for (const name of chooseUpgrades(robot, game.difficulty)) log(`${robot.name} bolts on ${name}.`);
    }
    // Locked registers still hold last round's cards (see endOfRound).
    robot.hand = game.deck.draw(robot.handSize);
  }
  // Bots think AFTER everyone has their cards and upgrades.
  for (const robot of game.robots) {
    if (robot.isBot && !robot.out) chooseProgram(robot, game, game.difficulty);
  }

  const { player } = game;
  if (player.lockedCount > 0) {
    const first = player.registers.length - player.lockedCount + 1;
    const which = player.lockedCount === 1 ? `Register ${first} is` : `Registers ${first}–5 are`;
    log(`⚠ ${which} locked by damage.`);
  }
  ui.setRobot(player);
  ui.setEnabled(true);
  shop.setRobot(player);
  shop.setEnabled(true);
  updateStatus();
}

async function runRound() {
  ui.setEnabled(false);
  shop.setEnabled(false);
  // Remember which game this round belongs to. If a new game starts while
  // we're still animating, this old round must stop, not carry on in the
  // new game.
  const thisGame = game;

  // Step through the engine's events one at a time, pausing after each so
  // the renderer has time to animate the change.
  //
  // We call program.next() by hand (instead of for...of) because sometimes
  // the engine asks a question (a "choose" event), and the answer has to be
  // passed back in: program.next(answer).
  const program = runProgram(game);
  let answer;
  let lastBeams = [];
  while (true) {
    const { value: event, done } = program.next(answer);
    answer = undefined;
    if (done) break;
    if (game !== thisGame) return;
    if (event.type === "choose") {
      const { robot, damage } = event;
      if (robot.isBot) {
        answer = chooseScrap(robot, damage, game.difficulty);
      } else {
        renderer.beams = lastBeams; // keep the beams showing while you decide
        answer = await askToScrap(robot, damage);
        renderer.beams = [];
        if (game !== thisGame) return;
      }
      continue;
    }
    if (event.type === "register") {
      ui.highlight(event.register);
      log(`— Register ${event.register + 1} —`);
    }
    if (event.type === "card") {
      renderer.activeRobot = event.robot;
      log(`${event.robot.name} plays ${cardInfo(event.card).label} (${event.card.priority}).`);
    }
    if (event.type === "message") log(event.text);
    if (event.type === "belts") log(event.express ? "Express belts clatter along." : "Conveyor belts creak along.");
    if (event.type === "gears") log("Old gears grind round.");
    if (event.type === "lasers") renderer.beams = lastBeams = event.beams;
    if (event.type === "charge") renderer.sparks(event.robot);
    if (event.type === "win") {
      log(`🏁 ${event.robot.name} has every part and is fully repaired!`);
      game.winner = event.robot;
    }
    updateStatus();
    await sleep(DELAYS[event.type]);
    renderer.beams = []; // beams only flash briefly
  }
  if (game !== thisGame) return;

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

// The game ends when someone collects the last part, when you run out
// of lives, or when you're the last robot still ticking.
function checkGameOver() {
  const { player, winner, round, board } = game;
  const rounds = `${round} round${round === 1 ? "" : "s"}`;
  const stillIn = game.robots.filter((r) => !r.out);

  if (winner === player) {
    showGameOver("You survived! 🏁", `${player.name} scavenged every part and is good as new after ${rounds}.`);
  } else if (winner) {
    showGameOver(`${winner.name} got there first`, `${winner.name} grabbed the last ${board.partName(board.checkpointCount)} after ${rounds}. ${player.name} will have to keep rummaging. Better luck next time!`);
  } else if (player.out) {
    showGameOver("Rusted out", `${player.name} was wrecked ${STARTING_LIVES} times and is now part of the scrapheap, after ${rounds}.`);
  } else if (stillIn.length === 1) {
    showGameOver("Last bot ticking! 🏆", `Every other junkbot has rusted out. ${player.name} survives after ${rounds}.`);
  } else {
    return;
  }
  game.over = true;
  ui.setEnabled(false);
  shop.setEnabled(false);
}

// --- Go! -----------------------------------------------------------------

// While the start screen is up, show the previewed junkyard with no robots.
renderer.start(() => (startScreenEl.hidden ? game?.robots ?? [] : []));
fillMapList();
showStartScreen();
document.getElementById("story").textContent = previewBoard.story;
