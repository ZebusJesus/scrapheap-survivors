// Watch the junkbots play each other, with no screen and no waiting, to see
// how well they do. Handy after changing js/ai.js.
//
//   npm run bots                        20 games, four Normal bots
//   npm run bots -- 50 hard easy        50 games, Hard v Easy v Hard v Easy
//   npm run bots -- 20 normal --solo    one Normal bot alone on the board
//
// Games rotate through every built-in junkyard plus random ones, and the
// seats swap start squares each game so nobody gets the best spot every time.

import { pathToFileURL } from "node:url";
import { Board } from "../js/board.js";
import { Robot } from "../js/robot.js";
import { Deck } from "../js/deck.js";
import { runProgram, endOfRound } from "../js/engine.js";
import { rollOffers } from "../js/upgrades.js";
import { POWER_PER_ROUND } from "../js/constants.js";
import { LEVELS } from "../js/levels.js";
import { generateLevel } from "../js/mapgen.js";
import { DIFFICULTIES, chooseProgram, chooseUpgrades, chooseScrap, chooseShutdown } from "../js/ai.js";

export const MAX_ROUNDS = 60;

// The level for game number `n`: the built-in yards first, then random ones.
export function levelFor(n) {
  const sizes = ["small", "medium", "large"];
  if (n % (LEVELS.length + sizes.length) < LEVELS.length) return LEVELS[n % (LEVELS.length + sizes.length)];
  const difficulties = ["easy", "normal", "hard"];
  return generateLevel(sizes[n % sizes.length], 1000 + n, difficulties[Math.floor(n / sizes.length) % difficulties.length]);
}

// Play one game between bots, following the same steps as GameHost (host.js)
// but without the pauses. `seats` is a list of difficulty names; `startShift`
// rotates who gets which start square. Returns what happened.
export function playGame(level, seats, startShift = 0) {
  const board = new Board(level);
  const robots = seats.map((difficulty, seat) => {
    const start = board.starts[(seat + startShift) % board.starts.length];
    const robot = new Robot({ name: `Seat ${seat + 1}`, color: "", ...start });
    robot.seat = seat;
    robot.difficulty = difficulty;
    robot.deaths = 0;
    return robot;
  });
  const game = { board, robots, deck: new Deck(), round: 0, winner: null };

  while (game.round < MAX_ROUNDS) {
    game.round++;
    for (const robot of robots) {
      if (robot.out) continue;
      robot.power += POWER_PER_ROUND;
      rollOffers(robot);
      chooseUpgrades(robot, robot.difficulty);
      robot.hand = game.deck.draw(robot.handSize);
    }
    for (const robot of robots) {
      if (robot.out) continue;
      if (chooseShutdown(robot, game, robot.difficulty)) {
        robot.shutDownForRound();
        robot.shutdowns = (robot.shutdowns ?? 0) + 1;
      } else {
        chooseProgram(robot, game, robot.difficulty);
      }
    }

    const program = runProgram(game);
    let answer;
    while (true) {
      const { value: event, done } = program.next(answer);
      answer = undefined;
      if (done) break;
      if (event.type === "choose") answer = chooseScrap(event.robot, event.damage, event.robot.difficulty);
      if (event.type === "win") game.winner = event.robot;
    }
    for (const robot of robots) if (robot.destroyed) robot.deaths++;
    if (game.winner) break;

    endOfRound(game);
    const stillIn = robots.filter((r) => !r.out);
    if (seats.length > 1 && stillIn.length <= 1) {
      game.winner = stillIn[0] ?? null;
      break;
    }
  }

  return {
    rounds: game.round,
    winner: game.winner ? game.winner.seat : null,
    seats: robots.map((r) => ({ parts: r.nextCheckpoint - 1, deaths: r.deaths, out: r.out, shutdowns: r.shutdowns ?? 0 })),
  };
}

function main(args) {
  const solo = args.includes("--solo");
  const rest = args.filter((a) => a !== "--solo");
  const games = Number(rest[0] ?? 20);
  const chosen = rest.slice(1);
  for (const d of chosen) {
    if (!DIFFICULTIES[d]) throw new Error(`Unknown difficulty "${d}". Try: ${Object.keys(DIFFICULTIES).join(", ")}`);
  }
  if (chosen.length === 0) chosen.push("normal");
  const seats = solo ? [chosen[0]] : Array.from({ length: 4 }, (_, i) => chosen[i % chosen.length]);

  const totals = seats.map(() => ({ wins: 0, parts: 0, deaths: 0, out: 0, shutdowns: 0 }));
  let rounds = 0;
  let unfinished = 0;
  const started = Date.now();
  for (let n = 0; n < games; n++) {
    const result = playGame(levelFor(n), seats, n);
    rounds += result.rounds;
    if (result.winner === null) unfinished++;
    else totals[result.winner].wins++;
    result.seats.forEach((s, i) => {
      totals[i].parts += s.parts;
      totals[i].deaths += s.deaths;
      totals[i].shutdowns += s.shutdowns;
      if (s.out) totals[i].out++;
    });
  }

  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`${games} games in ${seconds}s: ${(rounds / games).toFixed(1)} rounds on average, ${unfinished} with no winner after ${MAX_ROUNDS} rounds.`);
  seats.forEach((difficulty, i) => {
    const t = totals[i];
    console.log(
      `Seat ${i + 1} (${difficulty.padEnd(6)})  wins ${String(t.wins).padStart(3)}` +
      `   parts/game ${(t.parts / games).toFixed(2)}   wrecked/game ${(t.deaths / games).toFixed(2)}   out of lives ${t.out}   shutdowns/game ${(t.shutdowns / games).toFixed(2)}`,
    );
  });
}

// Only run when started from the command line, not when a test imports it.
if (import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
