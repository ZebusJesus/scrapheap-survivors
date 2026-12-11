// The page: everything you see and click. It does NOT run the game. The
// referee (GameHost in host.js) does that, either right here in the browser
// for a solo game, or on the server for an online one. This file:
//   - shows the start screen, the online lobby and the game
//   - sends your choices to the referee as messages
//   - draws and logs whatever the referee says happened
//
// Because both kinds of game use the same messages, all the code below works
// for solo and online alike. Only the "connection" differs:
//   startLocalGame() in local.js    (solo)
//   new OnlineConnection()          (online, online.js)

import { MAX_DAMAGE, LOCK_DAMAGE, REGISTER_COUNT, STARTING_LIVES } from "./constants.js";
import { LEVELS, MAP_SIZES, MAP_DIFFICULTIES } from "./levels.js";
import { randomSeed, generateLevel } from "./mapgen.js";
import { Board } from "./board.js";
import { Robot } from "./robot.js";
import { cardInfo } from "./deck.js";
import { DIFFICULTIES } from "./ai.js";
import { UPGRADES } from "./upgrades.js";
import { DELAYS, PROGRAM_SECONDS } from "./host.js";
import { startLocalGame } from "./local.js";
import { OnlineConnection, savedRoom, forgetRoom } from "./online.js";
import { Renderer } from "./renderer.js";
import { ProgramUI, feedbackKind } from "./ui.js";
import { ShopUI } from "./shop-ui.js";
import { ChipTune } from "./music.js";
import { Tutorial } from "./tutorial.js";
import {
  readPersonalBests,
  writePersonalBests,
  recordPersonalBests,
  createRunSummary,
  recordRunMessage,
} from "./run-summary.js";

const $ = (id) => document.getElementById(id);

const renderer = new Renderer($("board"));
const robotListEl = $("robots");
const logEl = $("log");
const logPop = $("log-pop");
const logDot = $("log-dot");
// Opening the log clears the "something new" dot.
logPop.addEventListener("toggle", () => { if (logPop.open) logDot.hidden = true; });
// The log and "How to play" open in the same spot, so only one at a time.
const headerPops = document.querySelectorAll("header details");
for (const pop of headerPops) {
  pop.addEventListener("toggle", () => {
    if (pop.open) for (const other of headerPops) if (other !== pop) other.open = false;
  });
}
const startScreenEl = $("start-screen");
const gameOverEl = $("game-over");

// Where our messages go: a solo game's host, or the server. null when idle.
let connection = null;
let mode = "solo"; // which start-screen tab: "solo" or "online"

// The game being shown, built from the referee's messages:
//   { board, robots, you, seats, round, online, over }
// You can look at it in the console (F12): type `game`. Changing it only
// changes what YOU see; the referee keeps the real game, so no cheating!
let game = null;
let runSummary = createRunSummary();
let personalBests = readPersonalBests(window.localStorage);

const me = () => game?.robots[game.you];

const ui = new ProgramUI({
  handEl: $("hand"),
  registersEl: $("registers"),
  runBtn: $("run-btn"),
  clearBtn: $("clear-btn"),
  shutdownBtn: $("shutdown-btn"),
  onRun: submitProgram,
  onShutdown: shutDown,
});

const shop = new ShopUI({
  offersEl: $("offers"),
  ownedEl: $("owned"),
  powerEl: $("power"),
  onBuy: (robot, id) => {
    connection?.send({ type: "buy", upgrade: id });
    runSummary.upgradesBought++;
    music.effect("purchase");
    renderer.purchase(robot);
    setHudStatus("Upgrade purchased", "purchase");
  },
});

// --- Music ---------------------------------------------------------------------
//
// The volume and mute setting are remembered in localStorage. Browsers don't
// let a page make sound until you've clicked or pressed a key, so the music
// starts on your first click or key press.

const music = new ChipTune();
window.music = music; // try music.step or music.setVolume(1) in the console
const muteBtn = $("mute-btn");
const volumeEl = $("volume");
const reducedMotionEl = $("reduced-motion");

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

const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const savedReducedMotion = localStorage.getItem("reducedMotion");
let reducedMotion = savedReducedMotion === null
  ? reducedMotionQuery.matches
  : savedReducedMotion === "true";
reducedMotionEl.checked = reducedMotion;
applyReducedMotion();
reducedMotionEl.addEventListener("change", () => {
  reducedMotion = reducedMotionEl.checked;
  localStorage.setItem("reducedMotion", String(reducedMotion));
  applyReducedMotion();
});
reducedMotionQuery.addEventListener?.("change", (event) => {
  if (localStorage.getItem("reducedMotion") !== null) return;
  reducedMotion = event.matches;
  reducedMotionEl.checked = reducedMotion;
  applyReducedMotion();
});

function applyReducedMotion() {
  document.body.dataset.reducedMotion = reducedMotion ? "true" : "false";
  renderer.setReducedMotion(reducedMotion);
}
window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type === "text") return; // typing a name
  if (e.key === "m" || e.key === "M") toggleMute();
});
// --- Tutorial -----------------------------------------------------------------
//
// Slides that explain the game. They open by themselves on the first visit,
// and these buttons open them again.

const tutorial = new Tutorial({ getReducedMotion: () => reducedMotion });
const openTutorial = () => {
  for (const pop of headerPops) pop.open = false;
  tutorial.open();
};
$("tutorial-btn").addEventListener("click", openTutorial);
$("start-tutorial-btn").addEventListener("click", openTutorial);
if (!Tutorial.seen) tutorial.open();

// Which events count as "the player touched the page" differs: on a Mac a
// mouse pointerdown is enough, but on an iPad a tap only counts on
// touchend/click. So listen to all of them, and keep listening until sound
// is really running (iOS can pause it again after you switch apps).
const AUDIO_UNLOCK_EVENTS = ["pointerdown", "pointerup", "touchend", "click", "keydown"];
function unlockAudio() {
  music.start();
  if (music.running) {
    for (const type of AUDIO_UNLOCK_EVENTS) window.removeEventListener(type, unlockAudio, true);
  }
}
function listenForAudioUnlock() {
  for (const type of AUDIO_UNLOCK_EVENTS) window.addEventListener(type, unlockAudio, true);
}
listenForAudioUnlock();
// Coming back to the tab: iOS may have paused sound, so wait for the next tap.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && music.ctx && !music.running) listenForAudioUnlock();
});

// --- Start screen: game settings ----------------------------------------------
//
// Pick a size, then a premade junkyard of that size or a random one. The
// board behind the start screen shows a preview of whatever you've picked.
// Online, only the game's creator can change these; everyone else sees them.

const sizeOptionsEl = $("size-options");
const mapSelectEl = $("map-select");
const rerollBtn = $("reroll-btn");
const mapInfoEl = $("map-info");
const settingsEl = $("game-settings");

let previewLevel;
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
  settingsChanged();
});

// Map difficulty: how dangerous the junkyard is. There's no separate
// button for it: picking a yard picks its difficulty, and there's a Random
// card for each difficulty.
let chosenMapDifficulty = localStorage.getItem("mapDifficulty") ?? "normal";
if (!MAP_DIFFICULTIES[chosenMapDifficulty]) chosenMapDifficulty = "normal";

const DIFFICULTY_ORDER = Object.keys(MAP_DIFFICULTIES); // easy, normal, hard
const randomValue = (difficulty) => `random-${difficulty}`;
const isRandom = (value) => value.startsWith("random-");

// The map list: every premade yard of the chosen size, easiest first, then a
// random yard for each difficulty.
function fillMapList(selected = localStorage.getItem("map")) {
  const premade = LEVELS
    .filter((l) => l.size === chosenSize)
    .sort((a, b) => DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty));
  const options = premade.map((l) => new Option(l.name, l.id));
  for (const d of DIFFICULTY_ORDER) options.push(new Option(`🎲 Random (${MAP_DIFFICULTIES[d].label})`, randomValue(d)));
  mapSelectEl.replaceChildren(...options);
  // Older saves said just "random": that means the random yard at the saved difficulty.
  if (selected === "random") selected = randomValue(chosenMapDifficulty);
  if (options.some((o) => o.value === selected)) mapSelectEl.value = selected;
  else mapSelectEl.value = premade.find((l) => l.difficulty === chosenMapDifficulty)?.id ?? options[0].value;
  chosenMapDifficulty = difficultyOf(mapSelectEl.value);
  fillGallery();
}

function difficultyOf(value) {
  return isRandom(value) ? value.slice("random-".length) : LEVELS.find((l) => l.id === value).difficulty;
}

// --- The yard gallery: a little picture of each yard to pick from ----------
//
// Each picture is drawn by the game's own Renderer onto a spare canvas, then
// kept as an image, so it's only drawn once per yard (and per random seed).

const galleryEl = $("yard-gallery");
const thumbCache = new Map(); // "id" or "random:size:difficulty:seed" -> image URL
let thumbRenderer = null;

function yardPicture(level) {
  const key = level.id === "random" ? `random:${level.size}:${level.difficulty}:${level.seed}` : level.id;
  if (!thumbCache.has(key)) {
    thumbRenderer ??= new Renderer(document.createElement("canvas"));
    const { canvas } = thumbRenderer;
    thumbRenderer.setReducedMotion(true);
    thumbRenderer.setBoard(new Board(level));
    thumbRenderer.draw([], 0);
    // Shrink it: a picture a few hundred pixels wide is plenty.
    const small = document.createElement("canvas");
    small.width = 220;
    small.height = Math.round((220 * canvas.height) / canvas.width);
    small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
    thumbCache.set(key, small.toDataURL());
  }
  return thumbCache.get(key);
}

// One card per option in the (hidden) map list. Picking a card picks that
// option, exactly as if the list had been used.
function fillGallery() {
  galleryEl.replaceChildren(
    ...[...mapSelectEl.options].map((option) => {
      const difficulty = difficultyOf(option.value);
      const level = isRandom(option.value)
        ? generateLevel(chosenSize, randomYardSeed, difficulty)
        : LEVELS.find((l) => l.id === option.value);
      const card = document.createElement("button");
      card.type = "button";
      card.className = "yard-card";
      card.dataset.map = option.value;
      card.setAttribute("role", "radio");
      card.setAttribute("aria-checked", String(option.value === mapSelectEl.value));
      const img = document.createElement("img");
      img.src = yardPicture(level);
      img.alt = "";
      card.title = MAP_DIFFICULTIES[difficulty].description;
      const badge = document.createElement("b");
      badge.className = `yard-badge ${difficulty}`;
      badge.textContent = MAP_DIFFICULTIES[difficulty].label;
      const name = document.createElement("span");
      name.textContent = isRandom(option.value) ? "🎲 Random" : option.textContent;
      card.append(img, badge, name);
      return card;
    })
  );
}

galleryEl.addEventListener("click", (e) => {
  const card = e.target.closest(".yard-card");
  if (!card || card.disabled || card.dataset.map === mapSelectEl.value) return;
  mapSelectEl.value = card.dataset.map;
  mapSelectEl.dispatchEvent(new Event("change"));
});

// Show which card is picked, without redrawing the pictures.
function markChosenYard() {
  for (const card of galleryEl.children) {
    card.setAttribute("aria-checked", String(card.dataset.map === mapSelectEl.value));
  }
}

// "Look at the whole yard": hide the start panel to show the full preview
// behind it. The Back button, a click or tap anywhere, or any key brings
// the panel back.
function stopPeeking() {
  if (!startScreenEl.classList.contains("peeking")) return;
  startScreenEl.classList.remove("peeking");
  window.removeEventListener("pointerdown", stopPeeking, true);
  window.removeEventListener("keydown", stopPeeking, true);
  $("peek-btn").focus();
}

$("peek-btn").addEventListener("click", (e) => {
  e.stopPropagation();
  startScreenEl.classList.add("peeking");
  $("peek-back").focus();
  // Listen from the next moment on, so the click that opened it doesn't count.
  setTimeout(() => {
    window.addEventListener("pointerdown", stopPeeking, true);
    window.addEventListener("keydown", stopPeeking, true);
  });
});
$("peek-back").addEventListener("click", stopPeeking);
startScreenEl.addEventListener("click", (e) => {
  if (e.target === startScreenEl) stopPeeking();
});

mapSelectEl.addEventListener("change", () => {
  localStorage.setItem("map", mapSelectEl.value);
  chosenMapDifficulty = difficultyOf(mapSelectEl.value);
  localStorage.setItem("mapDifficulty", chosenMapDifficulty);
  settingsChanged();
});

rerollBtn.addEventListener("click", () => {
  randomYardSeed = randomSeed();
  fillGallery();
  settingsChanged();
});

// One button per difficulty (radio buttons styled like the size buttons).
let savedDifficulty = localStorage.getItem("difficulty") ?? "normal";
if (!DIFFICULTIES[savedDifficulty]) savedDifficulty = "normal";
const difficultyOptionsEl = $("difficulty-options");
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
const chosenDifficulty = () => document.querySelector('input[name="difficulty"]:checked').value;
const showDifficultyInfo = () => { $("difficulty-info").textContent = DIFFICULTIES[chosenDifficulty()].description; };
difficultyOptionsEl.addEventListener("change", () => {
  localStorage.setItem("difficulty", chosenDifficulty());
  settingsChanged();
});

// Something on the settings panel changed: update the preview, and online,
// tell the server (it builds the level and tells everyone in the room).
function settingsChanged() {
  showDifficultyInfo();
  if (lobby?.isHost) {
    connection.send({ type: "settings", ...currentSettings() });
  } else if (!lobby) {
    showPreview(chosenLevel());
  }
}

function currentSettings() {
  const map = isRandom(mapSelectEl.value) ? "random" : mapSelectEl.value;
  return { size: chosenSize, mapDifficulty: chosenMapDifficulty, map, seed: randomYardSeed, difficulty: chosenDifficulty() };
}

function chosenLevel() {
  if (isRandom(mapSelectEl.value)) return generateLevel(chosenSize, randomYardSeed, chosenMapDifficulty);
  return LEVELS.find((l) => l.id === mapSelectEl.value);
}

function showPreview(level) {
  previewLevel = level;
  markChosenYard();
  const board = new Board(level);
  renderer.setBoard(board);
  rerollBtn.hidden = !isRandom(mapSelectEl.value);
  const danger = MAP_DIFFICULTIES[level.difficulty]?.label ?? "";
  mapInfoEl.textContent = `${board.name} (${danger}): collect ${board.parts.map((p) => p.icon).join(" → ")}`;
  $("story").textContent = board.story;
}

// Show the server's settings on the panel (for guests, and after a change).
function showSettings(settings, level) {
  chosenSize = settings.size;
  sizeOptionsEl.querySelector(`input[value="${settings.size}"]`).checked = true;
  chosenMapDifficulty = settings.mapDifficulty;
  randomYardSeed = settings.seed;
  fillMapList(settings.map === "random" ? randomValue(settings.mapDifficulty) : settings.map);
  difficultyOptionsEl.querySelector(`input[value="${settings.difficulty}"]`).checked = true;
  showDifficultyInfo();
  showPreview(level);
}

// --- Start screen: Solo and Online ------------------------------------------------

const nameEl = $("player-name");
nameEl.value = localStorage.getItem("playerName") ?? "";
nameEl.addEventListener("input", () => localStorage.setItem("playerName", nameEl.value.trim()));
const playerName = () => nameEl.value.trim() || "Sprocket";

// The online room we're in, from the server's latest "lobby" message.
let lobby = null;

$("tab-solo").addEventListener("click", () => showTab("solo"));
$("tab-online").addEventListener("click", () => showTab("online"));

function showTab(tab) {
  mode = tab;
  showStartScreen();
}

function showStartScreen() {
  const online = mode === "online";
  const bestEl = $("solo-bests");
  if (!online) {
    const parts = personalBests.mostParts === null ? "No parts record yet" : `Best: ${personalBests.mostParts} parts collected`;
    const rounds = personalBests.fewestRounds === null ? "No solo win yet" : `Fewest rounds in a win: ${personalBests.fewestRounds}`;
    bestEl.textContent = `${rounds} · ${parts}`;
    bestEl.hidden = false;
  } else {
    bestEl.hidden = true;
  }
  $("tab-solo").classList.toggle("active", !online);
  $("tab-online").classList.toggle("active", online);
  // While you're in a room, leave it first before switching to solo.
  $("tab-solo").disabled = Boolean(lobby);

  $("story").hidden = online;
  $("online-panel").hidden = !online;
  $("online-join").hidden = Boolean(lobby);
  $("online-lobby").hidden = !lobby;

  // Settings: solo always; online once you're in a room (only the creator
  // can change them).
  settingsEl.hidden = online && !lobby;
  settingsEl.disabled = online && lobby && !lobby.isHost;

  const startBtn = $("start-btn");
  startBtn.hidden = online && !lobby?.isHost;
  startBtn.textContent = online ? "Start the game" : "Start scavenging";

  if (online && lobby) showLobby();
  else if (!online) showPreview(chosenLevel());

  showDifficultyInfo();
  gameOverEl.hidden = true;
  startScreenEl.hidden = false;
  ui.setEnabled(false);
  shop.setEnabled(false);
  waitingFor = [];
  startCountdown(null);
}

$("start-btn").addEventListener("click", () => {
  if (mode === "online") {
    connection?.send({ type: "start" });
    return;
  }
  // Solo: the referee runs right here in the page.
  connection?.close();
  connection = startLocalGame({ level: chosenLevel(), difficulty: chosenDifficulty(), name: playerName() });
  connection.onMessage = handleMessage;
});

// --- Online: create, join, lobby -----------------------------------------------------

const onlineStatusEl = $("online-status");

function goOnline({ rejoin = false } = {}) {
  connection?.close();
  connection = new OnlineConnection({ rejoin });
  connection.onMessage = handleMessage;
  connection.onStatus = (status) => {
    if (status === "connecting") onlineStatusEl.textContent = "Connecting to the server…";
    if (status === "connected") onlineStatusEl.textContent = "";
    if (status === "reconnecting") {
      onlineStatusEl.textContent = "Lost the connection. Reconnecting…";
      if (game && !game.over) log("📡 Lost the connection to the server. Reconnecting…");
    }
  };
  return connection;
}

$("create-btn").addEventListener("click", () => {
  goOnline().send({ type: "create", name: playerName(), settings: currentSettings() });
});

function joinGame() {
  const code = $("join-code").value.trim().toUpperCase();
  if (code.length !== 4) {
    onlineStatusEl.textContent = "Type the 4-letter code your friend gave you.";
    return;
  }
  goOnline().send({ type: "join", code, name: playerName() });
}
$("join-btn").addEventListener("click", joinGame);
$("join-code").addEventListener("keydown", (e) => {
  if (e.key === "Enter") joinGame();
});

$("leave-btn").addEventListener("click", () => {
  connection?.send({ type: "leave" });
  leaveOnline();
});

function leaveOnline() {
  connection?.close();
  connection = null;
  lobby = null;
  forgetRoom();
  showStartScreen();
}

function showLobby() {
  $("room-code").textContent = lobby.code;
  $("lobby-players").replaceChildren(
    ...lobby.players.map((p, i) => {
      const li = document.createElement("li");
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background = p.color;
      const name = document.createElement("span");
      name.textContent = p.name + (i === lobby.you ? " (you)" : "");
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = i === 0 ? "creator" : p.connected ? "" : "reconnecting…";
      li.append(dot, name, tag);
      return li;
    })
  );
  const bots = 4 - lobby.players.length;
  onlineStatusEl.textContent = lobby.isHost
    ? `Pick the junkyard, then start when everyone's here.${bots ? ` ${bots} bot${bots === 1 ? "" : "s"} will join.` : ""}`
    : `Waiting for ${lobby.players[0].name} to start the game…`;
  showSettings(lobby.settings, lobby.level);
}

// --- Messages from the referee -----------------------------------------------------

function handleMessage(msg) {
  switch (msg.type) {
    case "lobby":
      lobby = msg;
      if (!msg.inGame && (!game || game.over)) {
        mode = "online";
        showStartScreen();
      }
      break;
    case "rejoin-failed":
      lobby = null;
      mode = "online";
      onlineStatusEl.textContent = "That game has finished.";
      showStartScreen();
      break;
    case "error":
      if (!startScreenEl.hidden) onlineStatusEl.textContent = msg.message;
      else log(`⚠ ${msg.message}`);
      if (!lobby && mode === "online" && startScreenEl.hidden === false) {
        connection?.close();
        connection = null;
      }
      break;
    case "start": onStart(msg); break;
    case "round": onRound(msg); break;
    case "waiting": onWaiting(msg); break;
    case "private": applyPrivate(msg.you); ui.render(); shop.render(); break;
    case "state": applyRobots(msg.robots); updateStatus(); break;
    case "log": log(msg.text); handleTextFeedback(msg.text); break;
    case "event": onEvent(msg); break;
    case "ask-scrap": onAskScrap(msg); break;
    case "game-over": onGameOver(msg); break;
  }
}

function onStart(msg) {
  const board = new Board(msg.level);
  renderer.setBoard(board);
  runSummary = createRunSummary();
  const robots = msg.seats.map((seat, i) => {
    const robot = new Robot({ name: seat.name, color: seat.color, ...(seat.start ?? board.starts[i]) });
    robot.isBot = !seat.human;
    robot.isYou = i === msg.you;
    return robot;
  });
  game = { board, robots, you: msg.you, seats: msg.seats, round: msg.round, online: Boolean(lobby), over: false };
  window.game = game;
  applyRobots(msg.robots);

  startScreenEl.hidden = true;
  gameOverEl.hidden = true;
  logEl.replaceChildren();
  const parts = board.parts.map((p) => `${p.icon} ${p.name}`).join(", then the ");
  const people = msg.seats.filter((s) => s.human).length;
  const who = people > 1 ? `${people} players and ${4 - people} ${DIFFICULTIES[msg.difficulty].label.toLowerCase()} bots` : `${DIFFICULTIES[msg.difficulty].label.toLowerCase()} junkbots`;
  const danger = MAP_DIFFICULTIES[msg.level.difficulty]?.label.toLowerCase();
  log(`${board.name}${danger ? ` (${danger} yard)` : ""}, ${who}. Grab the ${parts}!`);
  $("parts-rule").textContent = board.parts.map((p, i) => `${p.icon}${i + 1}`).join(", ");
  setHudStatus("Round ready");
  updateStatus();
}

let wasOut = false;

function onRound(msg) {
  game.round = msg.round;
  runSummary.rounds = msg.round;
  applyRobots(msg.robots);
  applyPrivate(msg.you);
  renderer.activeRobot = null;
  ui.highlight(-1);
  const robot = me();

  if (robot.out) {
    if (!wasOut) log("💀 You're out of lives. Watch how the others get on!");
    wasOut = true;
    ui.setEnabled(false);
    shop.setEnabled(false);
    setHudStatus("Out of the game");
  } else {
    wasOut = false;
    if (robot.lockedCount > 0 && !msg.submitted) {
      const first = REGISTER_COUNT - robot.lockedCount + 1;
      log(`⚠ ${robot.lockedCount === 1 ? `Register ${first} is` : `Registers ${first}–5 are`} locked by damage.`);
    }
    ui.setRobot(robot);
    ui.setEnabled(!msg.submitted);
    shop.setRobot(robot);
    shop.setEnabled(!msg.submitted);
    setHudStatus(msg.submitted ? "Program submitted · waiting" : "Programming · fill your registers");
  }
  startCountdown(msg.submitted ? null : msg.seconds);
  updateStatus();
}

function submitProgram() {
  const robot = me();
  connection.send({ type: "program", registers: robot.registers.map((card) => card?.id ?? null) });
  ui.setEnabled(false);
  shop.setEnabled(false);
  startCountdown(null);
}

// Shut down for this round instead of running a program.
function shutDown() {
  connection.send({ type: "shutdown" });
  ui.setEnabled(false);
  shop.setEnabled(false);
  startCountdown(null);
  setHudStatus("Shutting down · repairs at the end of the round", "repair");
}

// Online: who are we waiting for? (Solo, the bots are always ready.)
let waitingFor = [];
function onWaiting(msg) {
  waitingFor = msg.names.filter((n) => n !== me()?.name);
  showProgramStatus();
}

// The countdown for programming: every game has a time limit. It shows as
// a sandglass whose sand runs down, with the seconds left beside it.
let deadline = null;
let countdownTimer = null;
function startCountdown(seconds) {
  clearInterval(countdownTimer);
  deadline = seconds ? Date.now() + seconds * 1000 : null;
  if (deadline) countdownTimer = setInterval(showProgramStatus, 250);
  showProgramStatus();
}

function showProgramStatus() {
  const el = $("program-status");
  el.textContent = waitingFor.length > 0 && game?.online ? `Waiting for ${waitingFor.join(", ")}…` : "";
  showSandglass(deadline ? Math.max(0, deadline - Date.now()) / 1000 : null);
}

// secondsLeft: null hides the sandglass.
const SAND_HEIGHT = 9; // each bulb of the SVG is 9 units tall
function showSandglass(secondsLeft) {
  const box = $("sandglass");
  if (secondsLeft === null) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const full = Math.min(1, secondsLeft / PROGRAM_SECONDS); // 1 = all sand on top
  const top = SAND_HEIGHT * full;
  const bottom = SAND_HEIGHT * (1 - full);
  // The top pile sits on the neck and sinks; the bottom pile grows upwards.
  $("sand-top").setAttribute("y", 12 - top);
  $("sand-top").setAttribute("height", top);
  $("sand-bottom").setAttribute("y", 21 - bottom);
  $("sand-bottom").setAttribute("height", bottom);
  $("sand-stream").style.opacity = full > 0 ? 1 : 0;
  const left = Math.ceil(secondsLeft);
  $("sandglass-time").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  box.classList.toggle("hurry", left <= 10);
  box.title = `${left} seconds left to program. Then a bot programs your robot for you.`;
}

// Copy what the referee says about each robot onto our copies, which the
// renderer draws. (We keep the same Robot objects, so they glide smoothly.)
function applyRobots(states) {
  states.forEach((s, i) => {
    const robot = game.robots[i];
    if (i === game.you) {
      if (Number.isInteger(s.lives) && Number.isInteger(robot.lives)) {
        runSummary.livesUsed += Math.max(0, robot.lives - s.lives);
      }
    }
    Object.assign(robot, {
      x: s.x, y: s.y, dir: s.dir, damage: s.damage, lives: s.lives, out: s.out,
      destroyed: s.destroyed, power: s.power, nextCheckpoint: s.nextCheckpoint, armourUsed: s.armourUsed,
      shutDown: Boolean(s.shutDown),
      prismUsed: Boolean(s.prismUsed), mirrorBounces: s.mirrorBounces ?? 0, batteryCharge: s.batteryCharge ?? 0,
    });
    robot.upgrades = new Set(s.upgrades);
  });
}

// Your own cards and offers. Registers are matched up with the cards in
// your hand, so the program panel knows which hand cards are already used.
function applyPrivate(mine) {
  const robot = me();
  robot.hand = mine.hand;
  robot.registers = mine.registers.map((card) => card && (robot.hand.find((c) => c.id === card.id) ?? card));
  robot.offers = mine.offers;
}

let lastBeams = [];
let beamTimer = null;

function onEvent(msg) {
  hideScrapChoice(); // if we were still deciding, the referee has moved on
  applyRobots(msg.robots);
  const { event } = msg;
  const robot = event.robot !== undefined ? game.robots[event.robot] : null;

  if (event.type === "register") {
    if (event.register === 0) {
      ui.setEnabled(false);
      shop.setEnabled(false);
      startCountdown(null);
    }
    ui.highlight(event.register);
    log(`— Register ${event.register + 1} —`);
    setHudStatus(`Resolving register ${event.register + 1}`);
  }
  if (event.type === "card") {
    renderer.activeRobot = robot;
    music.effect("card");
    log(`${robot.name} plays ${cardInfo(event.card).label} (${event.card.priority}).`);
    setHudStatus(`${robot.name} is playing ${cardInfo(event.card).label}`);
  }
  if (event.type === "step") {
    music.effect("move");
  }
  if (event.type === "message") {
    log(event.text);
    recordRunMessage(runSummary, event.text, me()?.name);
    const kind = feedbackKind(event.text);
    if (kind === "part") setHudStatus(event.text, "part");
    else if (kind === "damage") setHudStatus(event.text, "damage");
    else if (kind === "charge") setHudStatus(event.text, "charge");
    else if (kind === "repair") setHudStatus(event.text, "repair");
    handleTextFeedback(event.text);
  }
  if (event.type === "belts") {
    music.effect("belt");
    log(event.express ? "Express belts clatter along." : "Conveyor belts creak along.");
    setHudStatus(event.express ? "Express belts moving" : "Belts moving", "belt");
  }
  if (event.type === "gears") {
    music.effect("gear");
    log("Old gears grind round.");
    setHudStatus("Gears turning", "gear");
  }
  if (event.type === "lasers") {
    music.effect("laser");
    renderer.beams = lastBeams = event.beams;
    clearTimeout(beamTimer);
    beamTimer = setTimeout(() => (renderer.beams = []), DELAYS.lasers); // beams only flash
    setHudStatus("Lasers firing", "damage");
  }
  if (event.type === "pushers") {
    music.effect("push");
    renderer.firePushers(event.pushers);
    setHudStatus("Pushers firing", "push");
  }
  if (event.type === "crushers") {
    music.effect("crush");
    renderer.slamCrushers(event.crushers);
    setHudStatus("Crushers slamming", "damage");
  }
  if (event.type === "teleport") {
    music.effect("teleport");
    renderer.teleport(robot);
  }
  if (event.type === "tesla") {
    music.effect("zap");
    renderer.zap(event.zaps);
    setHudStatus("Tesla coils zapping", "damage");
  }
  if (event.type === "acid") {
    music.effect("acid");
    setHudStatus(`${robot.name} is in the acid`, "damage");
  }
  if (event.type === "charge") {
    music.effect("charge");
    renderer.sparks(robot);
    setHudStatus(`${robot.name} charged · +1 ⚡`, "charge");
  }
  if (event.type === "win") {
    music.effect("win");
    log(`🏁 ${robot.name} has every part and is fully repaired!`);
    setHudStatus(`${robot.name} wins`, "win");
  }
  updateStatus();
}

// --- Scrap an upgrade, or take the damage? -----------------------------------

const scrapChoiceEl = $("scrap-choice");
let scrapTimer = null;

function onAskScrap({ damage, seconds }) {
  const robot = me();
  const soaked = robot.has("armour") && !robot.armourUsed ? 1 : 0;
  const after = robot.damage + damage - soaked;
  const lockedAfter = Math.max(0, Math.min(REGISTER_COUNT, after - LOCK_DAMAGE + 1));
  let outcome = `you'd be on ${after} damage`;
  if (after >= MAX_DAMAGE) outcome += " and fall apart!";
  else if (lockedAfter > robot.lockedCount) outcome += ` and ${lockedAfter} of your registers would lock.`;
  else outcome += `, so ${Math.max(0, robot.handSize - (after - robot.damage))} cards next round.`;
  const armour = soaked ? " (your Scrap Armour soaks 1)" : "";
  const hurry = seconds ? ` You have ${seconds} seconds to choose.` : "";
  $("scrap-text").textContent = `Lasers hit ${robot.name} for ${damage} damage${armour}. If you take it, ${outcome}${hurry}`;

  const answer = (upgrade) => {
    hideScrapChoice();
    connection?.send({ type: "scrap", upgrade });
  };
  $("scrap-options").replaceChildren(
    ...[...robot.upgrades].map((id) => {
      const u = UPGRADES[id];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.title = u.text;
      btn.textContent = `Scrap ${u.icon} ${u.name}`;
      btn.addEventListener("click", () => answer(id));
      return btn;
    })
  );
  const takeBtn = $("take-damage");
  takeBtn.onclick = () => answer(null);
  renderer.beams = lastBeams; // keep the beams showing while you decide
  clearTimeout(beamTimer);
  scrapChoiceEl.hidden = false;
  takeBtn.focus();
  if (seconds) scrapTimer = setTimeout(hideScrapChoice, seconds * 1000);
}

function hideScrapChoice() {
  if (scrapChoiceEl.hidden) return;
  clearTimeout(scrapTimer);
  scrapChoiceEl.hidden = true;
  renderer.beams = [];
}

// --- Game over -----------------------------------------------------------------

function onGameOver({ how, winner: winnerSeat, round }) {
  game.over = true;
  const robot = me();
  const winner = winnerSeat === null ? null : game.robots[winnerSeat];
  runSummary.rounds = round;
  runSummary.partsCollected = Math.max(0, Math.max(runSummary.partsCollected, robot.nextCheckpoint - 1));
  runSummary.winnerOutcome = winner === robot ? "win" : winner ? "loss" : "draw";
  if (winner) music.effect("win");
  const rounds = `${round} round${round === 1 ? "" : "s"}`;
  let title;
  let text;
  if (how === "parts" && winner === robot) {
    title = "You survived! 🏁";
    text = `${robot.name} scavenged every part and is good as new after ${rounds}.`;
  } else if (how === "parts") {
    title = `${winner.name} got there first`;
    text = `${winner.name} grabbed the last ${game.board.partName(game.board.checkpointCount)} after ${rounds}. ${robot.name} will have to keep rummaging. Better luck next time!`;
  } else if (how === "last" && winner === robot) {
    title = "Last bot ticking! 🏆";
    text = `Every other junkbot has rusted out. ${robot.name} survives after ${rounds}.`;
  } else if (how === "last" && winner) {
    title = `${winner.name} is the last bot ticking`;
    text = `Everyone else rusted out. ${winner.name} survives after ${rounds}.`;
  } else {
    title = "Rusted out";
    text = robot.out
      ? `${robot.name} was wrecked ${STARTING_LIVES} times and is now part of the scrapheap, after ${rounds}.`
      : `Nobody made it, after ${rounds}.`;
  }
  $("game-over-title").textContent = title;
  $("game-over-text").textContent = text;
  renderRunSummary(runSummary);
  if (!game.online) {
    const before = personalBests;
    personalBests = recordPersonalBests(personalBests, runSummary, true);
    if (JSON.stringify(before) !== JSON.stringify(personalBests)) {
      writePersonalBests(window.localStorage, personalBests);
    }
  }
  renderPersonalBests(runSummary);
  $("play-again").textContent = game.online ? "Rematch · Back to lobby" : "Rematch";
  gameOverEl.hidden = false;
  hideScrapChoice();
  ui.setEnabled(false);
  shop.setEnabled(false);
  startCountdown(null);
  setHudStatus(winner === robot ? "Victory · run complete" : "Game over", winner === robot ? "win" : "damage");
}

function renderRunSummary(summary) {
  const rows = [
    ["Rounds", summary.rounds],
    ["Parts collected", summary.partsCollected],
    ["Damage taken", summary.damageTaken],
    ["Upgrades bought", summary.upgradesBought],
    ["Pushes", summary.pushes],
    ["Lives used", summary.livesUsed],
    ["Outcome", summary.winnerOutcome === "win" ? "You won" : summary.winnerOutcome === "loss" ? "Opponent won" : "No winner"],
  ];
  $("run-summary").replaceChildren(...rows.map(([label, value]) => {
    const row = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = String(value);
    row.append(dt, dd);
    return row;
  }));
}

function renderPersonalBests() {
  const el = $("personal-bests");
  if (game?.online) {
    el.hidden = true;
    return;
  }
  const rounds = personalBests.fewestRounds === null
    ? "no solo win yet"
    : `fewest solo win: ${personalBests.fewestRounds} rounds`;
  const parts = personalBests.mostParts === null
    ? "no parts record yet"
    : `most parts: ${personalBests.mostParts}`;
  el.textContent = `Personal bests · ${rounds} · ${parts}`;
  el.hidden = false;
}

$("play-again").addEventListener("click", () => {
  if (game?.online && connection) {
    connection.send({ type: "lobby" }); // the server replies with the lobby
  } else {
    connection?.close();
    connection = null;
    showStartScreen();
  }
});

// --- The side panel ----------------------------------------------------------------

function log(message) {
  const li = document.createElement("li");
  li.textContent = message;
  const kind = feedbackKind(message);
  if (kind) li.dataset.feedback = kind;
  logEl.prepend(li); // newest at the top
  if (!logPop.open) logDot.hidden = false;
}

function robotNamedIn(text) {
  if (!game) return null;
  return game.robots.find((robot) => text.includes(robot.name)) ?? null;
}

function handleTextFeedback(text) {
  const kind = feedbackKind(text);
  const robot = robotNamedIn(text);
  if (kind === "part") {
    music.effect("collect");
    renderer.collect(robot);
  } else if (kind === "damage") {
    music.effect("damage");
    if (/falls apart|tumbles off|sinks into/.test(text.toLowerCase())) renderer.destroyRobot(robot);
    else renderer.damage(robot);
  } else if (kind === "push") {
    music.effect("push");
    renderer.push(robot);
  } else if (kind === "purchase") {
    music.effect("purchase");
    renderer.purchase(robot);
  } else if (kind === "repair" && robot && !/shuts down/.test(text)) {
    music.effect("repair");
    renderer.repair(robot);
  } else if (kind === "respawn") {
    music.effect("respawn");
    renderer.respawnRobot(robot);
  }
}

let hudFeedbackTimer = null;
function setHudStatus(text, feedback = "") {
  const hud = $("round-hud");
  $("hud-status").textContent = text;
  clearTimeout(hudFeedbackTimer);
  hud.classList.remove("feedback-part", "feedback-damage", "feedback-charge", "feedback-win", "feedback-belt", "feedback-gear", "feedback-push", "feedback-purchase", "feedback-respawn", "feedback-repair");
  if (feedback) {
    hud.classList.add(`feedback-${feedback}`);
    hudFeedbackTimer = setTimeout(() => hud.classList.remove(`feedback-${feedback}`), 900);
  }
}

// Names come from players, so they must never be treated as HTML.
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function updateStatus() {
  if (!game) return;
  const { board } = game;
  const total = board.checkpointCount;
  $("round").textContent = game.round;
  $("hud-round").textContent = game.round;
  const robot = me();
  if (!robot) return;
  const complete = robot.nextCheckpoint > total;
  $("hud-progress").textContent = `${Math.min(total, robot.nextCheckpoint - 1)} / ${total}`;
  if (complete) {
    $("hud-part").textContent = "All parts collected";
  } else {
    const partNumber = robot.nextCheckpoint;
    $("hud-part").textContent = `${board.partIcon(partNumber)} ${board.partName(partNumber)} · #${partNumber}`;
  }
  renderer.targetCheckpoint = complete ? null : robot.nextCheckpoint;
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
      if (robot.shutDown) state = " · 💤 shut down";
      if (robot.destroyed) state = " · wrecked";
      if (robot.out) state = " · out of the game";
      const hearts = "♥".repeat(robot.lives) + "♡".repeat(STARTING_LIVES - robot.lives);
      const icons = [...robot.upgrades].map((id) => UPGRADES[id].icon).join("");
      const tag = robot.isYou ? " (you)" : robot.isBot ? " 🤖" : "";
      li.innerHTML = `
        <span class="dot" style="background:${robot.color}"></span>
        <span class="name">${escapeHtml(robot.name)}${tag}</span>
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

// --- Go! -------------------------------------------------------------------------

// While the start screen is up, show the previewed junkyard with no robots.
renderer.start(() => (startScreenEl.hidden ? game?.robots ?? [] : []));
fillMapList();

// Refreshed the page in the middle of an online game? Get our seat back.
if (savedRoom()) {
  mode = "online";
  showStartScreen();
  goOnline({ rejoin: true });
} else {
  showStartScreen();
}
