// Rooms: how players find each other online.
//
// One player CREATES a room and gets a 4-letter code (like "RUST"). Friends
// JOIN with the code. While they wait in the LOBBY, the room's host (the
// player who created it) picks the junkyard and how clever the bots are,
// then presses Start. Bots fill any empty seats, and a GameHost (js/host.js)
// referees the game on the server.
//
// Each player gets a secret TOKEN when they enter a room. If the page is
// refreshed or the connection drops, the browser sends the code and token
// back ("rejoin") and gets its seat back. Meanwhile a bot drives for them.
//
// Messages a browser can send before joining:
//   create  { name, settings }      make a room (you're its host)
//   join    { code, name }          join a room in its lobby
//   rejoin  { code, token }         get your seat back after a disconnect
// In the lobby:
//   settings { size, mapDifficulty, map, seed, difficulty }   (room host only)
//   start                                      (room host only)
//   leave
// In a game: anything else goes to the GameHost (program, buy, scrap).
// After a game: lobby  (show me the lobby again)

import crypto from "node:crypto";
import { LEVELS, MAP_SIZES, MAP_DIFFICULTIES } from "../js/levels.js";
import { generateLevel, randomSeed } from "../js/mapgen.js";
import { DIFFICULTIES } from "../js/ai.js";
import { GameHost, BOT_NAMES, SEAT_COLORS, SEAT_COUNT, PROGRAM_SECONDS, SCRAP_SECONDS } from "../js/host.js";

const rooms = new Map(); // code -> room
const MAX_ROOMS = 200;
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O: too like 1 and 0
const LIMITS = { programSeconds: PROGRAM_SECONDS, scrapSeconds: SCRAP_SECONDS };
const LOBBY_GRACE_MS = 30_000;       // keep a lobby seat this long after a drop
const EMPTY_ROOM_MS = 5 * 60_000;    // close a room nobody is connected to

function send(ws, message) {
  ws.send(JSON.stringify(message));
}

// Called by serve.js for every new WebSocket connection.
export function handleConnection(ws) {
  let player = null; // set once this connection is in a room

  ws.on("message", (text) => {
    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      return; // not JSON: ignore it
    }
    if (!msg || typeof msg.type !== "string") return;

    if (!player) {
      if (msg.type === "create") player = createRoom(ws, msg);
      if (msg.type === "join") player = joinRoom(ws, msg);
      if (msg.type === "rejoin") player = rejoinRoom(ws, msg);
      return;
    }

    const { room } = player;
    if (msg.type === "leave") {
      leaveRoom(player);
      player = null;
    } else if (room.host) {
      room.host.receive(player.seat, msg); // a game is on: it's for the referee
    } else if (msg.type === "settings" && isRoomHost(player)) {
      applySettings(room, msg);
      sendLobby(room);
    } else if (msg.type === "start" && isRoomHost(player)) {
      startGame(room);
    } else if (msg.type === "lobby") {
      sendLobby(room);
    }
  });

  ws.on("close", () => {
    // Only if this is still the player's current connection (they may
    // already have rejoined on a new one).
    if (player && player.ws === ws) lostConnection(player);
  });
}

// --- Entering and leaving -------------------------------------------------------

function createRoom(ws, msg) {
  if (rooms.size >= MAX_ROOMS) {
    send(ws, { type: "error", message: "The server is full. Try again later." });
    return null;
  }
  let code;
  do {
    code = Array.from({ length: 4 }, () => CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)]).join("");
  } while (rooms.has(code));

  const room = { code, players: [], host: null, settings: null, level: null, emptyTimer: null };
  applySettings(room, msg.settings ?? {});
  rooms.set(code, room);
  return addPlayer(room, ws, msg.name);
}

function joinRoom(ws, msg) {
  const code = String(msg.code ?? "").trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) return refuse(ws, `There's no game with the code ${code || "(blank)"}.`);
  if (room.host) return refuse(ws, "That game has already started.");
  if (room.players.length >= SEAT_COUNT) return refuse(ws, "That game is full.");
  return addPlayer(room, ws, msg.name);
}

function rejoinRoom(ws, msg) {
  const room = rooms.get(String(msg.code ?? "").toUpperCase());
  const player = room?.players.find((p) => p.token === msg.token);
  if (!player) {
    send(ws, { type: "rejoin-failed" });
    return null;
  }
  player.ws = ws;
  player.connected = true;
  clearTimeout(player.dropTimer);
  clearTimeout(room.emptyTimer);
  if (room.host) {
    sendLobby(room, player); // so the page knows its room code and token
    room.host.setConnected(player.seat, true);
  } else {
    sendLobby(room);
  }
  return player;
}

function refuse(ws, message) {
  send(ws, { type: "error", message });
  return null;
}

function addPlayer(room, ws, rawName) {
  let name = cleanName(rawName);
  // No two players with the same name.
  const taken = new Set(room.players.map((p) => p.name));
  for (let n = 2; taken.has(name); n++) name = `${cleanName(rawName).slice(0, 12)} ${n}`;

  const player = { name, ws, room, token: crypto.randomUUID(), connected: true, seat: -1, dropTimer: null };
  room.players.push(player);
  clearTimeout(room.emptyTimer);
  sendLobby(room);
  return player;
}

// Letters, digits, spaces and a little punctuation; at most 14 characters.
function cleanName(raw) {
  const name = String(raw ?? "").replace(/[^\p{L}\p{N} _'-]/gu, "").trim().slice(0, 14);
  return name || "Junkbot";
}

function isRoomHost(player) {
  return player.room.players[0] === player;
}

function leaveRoom(player) {
  const { room } = player;
  if (room.host) {
    // Mid-game, your robot stays in and a bot drives it.
    player.connected = false;
    room.host.setConnected(player.seat, false);
    checkEmpty(room);
  } else {
    removePlayer(player);
  }
}

function lostConnection(player) {
  const { room } = player;
  player.connected = false;
  if (room.host) {
    room.host.setConnected(player.seat, false);
  } else {
    // In the lobby, give them a moment to come back (a page refresh).
    player.dropTimer = setTimeout(() => {
      if (!player.connected) removePlayer(player);
    }, LOBBY_GRACE_MS);
  }
  checkEmpty(room);
}

function removePlayer(player) {
  const { room } = player;
  room.players = room.players.filter((p) => p !== player);
  if (room.players.length === 0) closeRoom(room);
  else sendLobby(room); // if the room's host left, the next player is host now
}

function checkEmpty(room) {
  if (room.players.some((p) => p.connected)) return;
  clearTimeout(room.emptyTimer);
  room.emptyTimer = setTimeout(() => {
    if (!room.players.some((p) => p.connected)) closeRoom(room);
  }, EMPTY_ROOM_MS);
}

function closeRoom(room) {
  room.host?.stop();
  clearTimeout(room.emptyTimer);
  rooms.delete(room.code);
}

// --- The lobby ----------------------------------------------------------------------

// Only accept settings that make sense. The server builds the level itself.
function applySettings(room, s) {
  const size = MAP_SIZES[s.size] ? s.size : "medium";
  const mapDifficulty = MAP_DIFFICULTIES[s.mapDifficulty] ? s.mapDifficulty : "normal";
  const premade = LEVELS.find((l) => l.id === s.map && l.size === size && l.difficulty === mapDifficulty);
  const map = premade ? premade.id : "random";
  const seed = Number.isInteger(s.seed) && s.seed > 0 && s.seed < 100000 ? s.seed : randomSeed();
  const difficulty = DIFFICULTIES[s.difficulty] ? s.difficulty : "normal";
  room.settings = { size, mapDifficulty, map, seed, difficulty };
  room.level = premade ?? generateLevel(size, seed, mapDifficulty);
}

function sendLobby(room, only = null) {
  room.players.forEach((p, i) => {
    if (!p.connected || (only && p !== only)) return;
    send(p.ws, {
      type: "lobby",
      code: room.code,
      token: p.token,
      you: i,
      isHost: i === 0,
      inGame: Boolean(room.host),
      players: room.players.map((q, j) => ({ name: q.name, color: SEAT_COLORS[j], connected: q.connected })),
      settings: room.settings,
      level: room.level,
    });
  });
}

// --- Playing --------------------------------------------------------------------

function startGame(room) {
  // Players who dropped out of the lobby don't get a seat.
  room.players = room.players.filter((p) => p.connected);
  const names = new Set(room.players.map((p) => p.name));
  const botNames = BOT_NAMES.filter((n) => !names.has(n));

  const seats = room.players.map((player, i) => {
    player.seat = i;
    return { name: player.name, human: true, send: (message) => player.connected && send(player.ws, message) };
  });
  while (seats.length < SEAT_COUNT) seats.push({ name: botNames.shift(), human: false });

  const host = new GameHost({ level: room.level, difficulty: room.settings.difficulty, seats, limits: LIMITS });
  room.host = host;
  host.onGameOver = () => {
    // Back to the lobby (players see the result first, then press a button).
    room.host = null;
    room.players = room.players.filter((p) => p.connected);
    if (room.players.length === 0) closeRoom(room);
  };
  host.run().catch((err) => console.error("Game crashed:", err));
}

// For the console log and tests.
export function roomCount() {
  return rooms.size;
}
