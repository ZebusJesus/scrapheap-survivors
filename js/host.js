// The GameHost is the referee. It owns the real game (the deck, the robots,
// the rules) and runs the round loop:
//   1. everyone earns power, the shop rolls new offers, bots go shopping
//   2. deal cards; bots think up programs; people program theirs (and shop)
//   3. run the programs, pausing between events so they can be animated
//   4. end of round: repairs, rebuild wrecked robots, discard cards
//   5. game over? Otherwise, next round.
//
// The SAME code runs in two places:
//   - in your browser, for a solo game (see local.js)
//   - on the server, for an online game (see server/rooms.js)
// Either way, players only talk to it with MESSAGES (plain JSON objects):
// the host sends out what happened; players send back what they want to
// do ("here's my program", "buy Magnet Boots", "scrap my Ram Plate"). The
// host checks every request against the rules, so nobody can cheat by
// typing things into their browser's console.
//
// Messages the host sends (to one player or to everyone):
//   start      the game begins: the level, the seats, and which one is you
//   round      a new round: your hand, offers and everyone's robots. Program!
//   waiting    who is still programming
//   event      something happened (a robot moved, lasers fired...) + robots
//   ask-scrap  you were shot: scrap an upgrade?
//   private    your hand/registers/offers changed
//   state      everyone's robots changed (e.g. someone bought an upgrade)
//   log        a line for the log
//   game-over  who won, and how
//
// Messages players send:
//   program    { registers: [card id, ...] }
//   shutdown   skip this round's program and repair instead
//   buy        { upgrade }
//   scrap      { upgrade } or { upgrade: null } to take the damage

import { Board } from "./board.js";
import { Robot } from "./robot.js";
import { Deck } from "./deck.js";
import { runProgram, endOfRound } from "./engine.js";
import { chooseProgram, chooseUpgrades, chooseScrap, chooseShutdown } from "./ai.js";
import { UPGRADES, rollOffers, buyUpgrade } from "./upgrades.js";
import { POWER_PER_ROUND, REGISTER_COUNT } from "./constants.js";

// How long to pause after each kind of engine event, in milliseconds, so
// every player has time to watch it happen.
export const DELAYS = {
  register: 300, card: 220, step: 220, turn: 220,
  belts: 300, gears: 300, lasers: 450, charge: 250,
  pushers: 300, crushers: 350, teleport: 300, tesla: 400, acid: 250,
  message: 120, win: 0,
};

export const SEAT_COLORS = ["#e8613c", "#4f9be0", "#a46ad8", "#d9c04a"];
export const BOT_NAMES = ["Sprocket", "Rusty", "Clank", "Fizz", "Bolt", "Widget"];
export const SEAT_COUNT = 4;

// How long people get, in seconds. When time runs out a bot programs your
// robot, or you take the damage instead of scrapping an upgrade.
export const PROGRAM_SECONDS = 60; // solo and online
export const SCRAP_SECONDS = 20;   // online only

// A shuffled copy of a list: each order is equally likely (the
// Fisher-Yates shuffle).
export function shuffle(list, random = Math.random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class GameHost {
  // seats: [{ name, human, send(message) }] in seat order. Bots don't need
  // `send`. limits: { programSeconds, scrapSeconds } (default: no limit).
  // random: where the shuffle gets its numbers (tests pass their own).
  constructor({ level, difficulty, seats, limits = {}, random = Math.random }) {
    this.level = level;
    this.board = new Board(level);
    // Which starting spot each seat gets is shuffled every game, so where
    // you start along the bottom row is down to luck, not your seat. (The
    // spots themselves are equally fair: see fairness.js.)
    this.starts = shuffle(this.board.starts, random);
    this.difficulty = difficulty;
    this.seats = seats.map((seat, i) => ({
      name: seat.name,
      human: Boolean(seat.human),
      connected: Boolean(seat.human),
      send: seat.send ?? (() => {}),
      color: SEAT_COLORS[i],
    }));
    const robots = this.seats.map((seat, i) => {
      const robot = new Robot({ name: seat.name, color: seat.color, ...this.starts[i] });
      robot.isBot = !seat.human;
      return robot;
    });
    // Everything the rules need. engine.js and ai.js only look at
    // board, robots and deck.
    this.game = { board: this.board, robots, deck: new Deck(), difficulty, round: 0, winner: null, over: false, random };
    this.limits = {
      programSeconds: limits.programSeconds ?? Infinity,
      scrapSeconds: limits.scrapSeconds ?? Infinity,
    };
    this.phase = "starting"; // "programming", "running", "over"
    this.submitted = new Set(); // seats whose program is in
    this.stopped = false;
    this.pendingScrap = null; // { seat, resolve } while waiting for an answer
    this.onGameOver = null;
  }

  get robots() {
    return this.game.robots;
  }

  // Is this seat being played by a person right now? (A player who has lost
  // their connection is played by a bot until they come back.)
  isHuman(seat) {
    return this.seats[seat].human && this.seats[seat].connected;
  }

  // --- Sending ---------------------------------------------------------------

  send(seat, message) {
    if (this.isHuman(seat)) this.seats[seat].send(message);
  }

  broadcast(message) {
    this.seats.forEach((_, i) => this.send(i, message));
  }

  log(text) {
    this.broadcast({ type: "log", text });
  }

  // What everyone may see about every robot.
  publicState() {
    return this.robots.map((r) => ({
      x: r.x, y: r.y, dir: r.dir,
      damage: r.damage, lives: r.lives, out: r.out, destroyed: r.destroyed,
      power: r.power, nextCheckpoint: r.nextCheckpoint, armourUsed: r.armourUsed,
      shutDown: r.shutDown, upgrades: [...r.upgrades],
      prismUsed: r.prismUsed, mirrorBounces: r.mirrorBounces, batteryCharge: r.batteryCharge,
    }));
  }

  // What only this player may see: their cards and shop offers.
  privateState(seat) {
    const r = this.robots[seat];
    return { hand: r.hand, registers: r.registers, offers: r.offers };
  }

  startMessage(seat) {
    return {
      type: "start",
      level: this.level,
      difficulty: this.difficulty,
      you: seat,
      seats: this.seats.map((s, i) => ({ name: s.name, color: s.color, human: s.human, start: this.starts[i] })),
      round: this.game.round,
      robots: this.publicState(),
    };
  }

  roundMessage(seat) {
    return {
      type: "round",
      round: this.game.round,
      robots: this.publicState(),
      you: this.privateState(seat),
      submitted: this.submitted.has(seat),
      seconds: this.secondsLeft(),
    };
  }

  // How long people have left to program this round (null: no limit).
  // Someone who rejoins halfway through gets the time that's really left.
  secondsLeft() {
    if (this.limits.programSeconds === Infinity) return null;
    if (!this.programDeadline) return this.limits.programSeconds;
    return Math.max(0, Math.ceil((this.programDeadline - Date.now()) / 1000));
  }

  // --- The game loop -----------------------------------------------------------

  async run() {
    this.seats.forEach((_, i) => this.send(i, this.startMessage(i)));
    while (!this.game.over && !this.stopped) {
      this.startRound();
      await this.collectPrograms();
      if (this.stopped) return;
      await this.playRound();
      if (this.stopped) return;
      this.endRound();
    }
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.programTimer);
    this.programsDone?.();
    this.pendingScrap?.resolve(null);
  }

  startRound() {
    const { game } = this;
    game.round++;
    this.log(`Round ${game.round}: everyone earns ⚡${POWER_PER_ROUND}. Program your robot.`);

    this.robots.forEach((robot, i) => {
      if (robot.out) return;
      robot.power += POWER_PER_ROUND;
      rollOffers(robot);
      // Only real bots go shopping: a person who has lost their connection
      // keeps their power points for when they come back.
      if (!this.seats[i].human) {
        for (const name of chooseUpgrades(robot, this.difficulty)) this.log(`${robot.name} bolts on ${name}.`);
      }
      // Locked registers still hold last round's cards (see endOfRound).
      robot.hand = game.deck.draw(robot.handSize);
    });

    // Bots think AFTER everyone has their cards and upgrades.
    this.submitted = new Set();
    this.robots.forEach((robot, i) => {
      if (robot.out) this.submitted.add(i);
      else if (!this.isHuman(i)) this.programForThem(i);
    });

    this.phase = "programming";
    this.programDeadline = this.limits.programSeconds === Infinity ? null : Date.now() + this.limits.programSeconds * 1000;
    this.seats.forEach((_, i) => this.send(i, this.roundMessage(i)));
  }

  // A bot fills in the open registers (for bots, and for people who have
  // gone quiet or lost their connection).
  // A badly damaged bot may shut down for the round instead.
  programForThem(seat) {
    const robot = this.robots[seat];
    if (chooseShutdown(robot, this.game, this.difficulty)) return this.shutDown(seat);
    chooseProgram(robot, this.game, this.difficulty);
    this.submitted.add(seat);
  }

  // Shut a robot down for this round: it plays no cards (locked registers
  // keep theirs for next round) and repairs at the end of the round.
  shutDown(seat) {
    const robot = this.robots[seat];
    robot.shutDownForRound();
    this.submitted.add(seat);
    this.log(`💤 ${robot.name} shuts down for this round to make repairs.`);
    this.broadcast({ type: "state", robots: this.publicState() });
  }

  // Wait until every person has sent a program (or run out of time).
  collectPrograms() {
    return new Promise((resolve) => {
      this.programsDone = resolve;
      if (this.limits.programSeconds !== Infinity) {
        this.programTimer = setTimeout(() => {
          for (const seat of this.stillProgramming()) {
            this.programForThem(seat);
            this.log(`⏱ ${this.robots[seat].name} ran out of time, so a bot programmed it.`);
          }
          this.checkPrograms();
        }, this.limits.programSeconds * 1000);
      }
      this.checkPrograms();
    });
  }

  stillProgramming() {
    return this.robots.map((_, i) => i).filter((i) => !this.submitted.has(i));
  }

  checkPrograms() {
    if (this.phase !== "programming") return;
    const waiting = this.stillProgramming();
    if (waiting.length > 0) {
      this.broadcast({ type: "waiting", names: waiting.map((i) => this.robots[i].name) });
      return;
    }
    clearTimeout(this.programTimer);
    this.phase = "running";
    this.broadcast({ type: "waiting", names: [] });
    this.programsDone();
  }

  async playRound() {
    // Step through the engine's events one at a time, pausing after each so
    // everyone has time to watch. We call program.next() by hand because
    // sometimes the engine asks a question (a "choose" event) and the answer
    // has to go back in: program.next(answer).
    const program = runProgram(this.game);
    let answer;
    while (!this.stopped) {
      const { value: event, done } = program.next(answer);
      answer = undefined;
      if (done) break;

      if (event.type === "choose") {
        const seat = this.robots.indexOf(event.robot);
        answer = this.isHuman(seat)
          ? await this.askScrap(seat, event.damage)
          : chooseScrap(event.robot, event.damage, this.difficulty);
        continue;
      }
      if (event.type === "win") this.game.winner = event.robot;
      this.broadcast({ type: "event", event: this.describe(event), robots: this.publicState() });
      await sleep(DELAYS[event.type] ?? 0);
    }
  }

  // Engine events point at Robot objects, which can't be sent as JSON.
  // Swap each robot for its seat number.
  describe(event) {
    const out = { ...event };
    if (event.robot) out.robot = this.robots.indexOf(event.robot);
    return out;
  }

  askScrap(seat, damage) {
    return new Promise((resolve) => {
      let timer;
      const finish = (upgrade) => {
        clearTimeout(timer);
        this.pendingScrap = null;
        resolve(upgrade);
      };
      this.pendingScrap = { seat, resolve: finish };
      const seconds = this.limits.scrapSeconds;
      if (seconds !== Infinity) timer = setTimeout(() => finish(null), seconds * 1000);
      this.send(seat, { type: "ask-scrap", damage, seconds: seconds === Infinity ? null : seconds });
    });
  }

  endRound() {
    const { game } = this;
    if (!game.winner) {
      for (const message of endOfRound(game)) this.log(message);
    }
    this.seats.forEach((_, i) => this.send(i, { type: "private", you: this.privateState(i) }));
    this.broadcast({ type: "state", robots: this.publicState() });
    this.checkGameOver();
  }

  // The game ends when someone collects the last part, when only one robot
  // is still ticking, or when every person's robot is out.
  checkGameOver() {
    const { game } = this;
    const stillIn = this.robots.filter((r) => !r.out);
    const peopleIn = this.robots.filter((r, i) => this.seats[i].human && !r.out);
    let how = null;
    let winner = game.winner;
    if (winner) how = "parts";
    else if (stillIn.length <= 1) { how = "last"; winner = stillIn[0] ?? null; }
    else if (peopleIn.length === 0) how = "people-out";
    if (!how) return;

    game.over = true;
    this.phase = "over";
    this.broadcast({
      type: "game-over",
      how,
      winner: winner ? this.robots.indexOf(winner) : null,
      round: game.round,
    });
    this.onGameOver?.();
  }

  // --- Messages from players -------------------------------------------------

  receive(seat, message) {
    const robot = this.robots[seat];
    if (!robot || !message || typeof message !== "object") return;

    if (message.type === "program") this.receiveProgram(seat, message.registers);
    if (message.type === "shutdown") this.receiveShutdown(seat);
    if (message.type === "buy") this.receiveBuy(seat, message.upgrade);
    if (message.type === "scrap" && this.pendingScrap?.seat === seat) {
      const id = message.upgrade;
      this.pendingScrap.resolve(robot.upgrades.has(id) ? id : null);
    }
  }

  receiveProgram(seat, ids) {
    const robot = this.robots[seat];
    if (this.phase !== "programming" || this.submitted.has(seat) || robot.out) return;
    if (!Array.isArray(ids) || ids.length !== REGISTER_COUNT) return this.refuse(seat, "That program doesn't fit.");

    // Every open register must hold a different card from your hand.
    // Locked registers keep the card they already have.
    const registers = [];
    const used = new Set();
    for (let r = 0; r < REGISTER_COUNT; r++) {
      if (robot.isLocked(r)) {
        registers.push(robot.registers[r]);
        continue;
      }
      const card = robot.hand.find((c) => c.id === ids[r]);
      if (!card || used.has(card.id)) return this.refuse(seat, "You can only program cards from your hand, once each.");
      used.add(card.id);
      registers.push(card);
    }
    robot.registers = registers;
    this.submitted.add(seat);
    this.send(seat, { type: "private", you: this.privateState(seat) });
    this.checkPrograms();
  }

  receiveShutdown(seat) {
    if (this.phase !== "programming" || this.submitted.has(seat) || this.robots[seat].out) return;
    this.shutDown(seat);
    this.send(seat, { type: "private", you: this.privateState(seat) });
    this.checkPrograms();
  }

  receiveBuy(seat, id) {
    const robot = this.robots[seat];
    if (this.phase !== "programming" || this.submitted.has(seat)) return this.refuse(seat, "The shop is shut right now.");
    if (!buyUpgrade(robot, id)) return this.refuse(seat, "You can't buy that.");
    this.log(`${robot.name} bolts on ${UPGRADES[id].icon} ${UPGRADES[id].name}.`);
    this.send(seat, { type: "private", you: this.privateState(seat) });
    this.broadcast({ type: "state", robots: this.publicState() });
  }

  refuse(seat, message) {
    this.send(seat, { type: "error", message });
  }

  // --- Connections coming and going (online games) ---------------------------

  setConnected(seat, connected) {
    const s = this.seats[seat];
    if (!s.human || s.connected === connected) return;
    s.connected = connected;
    const robot = this.robots[seat];

    if (!connected) {
      this.log(`📡 ${robot.name} lost connection. A bot drives for them until they're back.`);
      if (this.phase === "programming" && !this.submitted.has(seat)) {
        this.programForThem(seat);
        this.checkPrograms();
      }
      if (this.pendingScrap?.seat === seat) this.pendingScrap.resolve(null);
      return;
    }

    this.log(`📡 ${robot.name} is back!`);
    // Bring them up to date: the whole game, then this round.
    this.send(seat, this.startMessage(seat));
    if (this.phase === "programming") this.send(seat, this.roundMessage(seat));
    else this.send(seat, { type: "private", you: this.privateState(seat) });
  }
}
