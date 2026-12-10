// A solo game: the GameHost (the referee) runs right here in the browser,
// with you in seat 0 and bots in the other seats.
//
// It still talks to the rest of the page through MESSAGES, exactly as an
// online game talks through the server. Each message is turned into JSON
// text and back, as if it had crossed the internet. So if solo works, the
// online messages work too.

import { GameHost, BOT_NAMES, SEAT_COUNT, PROGRAM_SECONDS } from "./host.js";

// Returns a "connection": send(message) talks to the host, and the host's
// messages arrive at connection.onMessage(message).
export function startLocalGame({ level, difficulty, name }) {
  const connection = {
    onMessage: null,
    send(message) {
      const copy = JSON.parse(JSON.stringify(message));
      queueMicrotask(() => host.receive(0, copy));
    },
    close() {
      host.stop();
    },
  };

  const botNames = BOT_NAMES.filter((n) => n !== name);
  const seats = [{ name, human: true, send: deliver }];
  for (let i = 1; i < SEAT_COUNT; i++) seats.push({ name: botNames[i - 1], human: false });

  function deliver(message) {
    const copy = JSON.parse(JSON.stringify(message));
    queueMicrotask(() => connection.onMessage?.(copy));
  }

  // Solo has the same programming time limit as online games. (No limit on
  // the scrap question: there's nobody else to keep waiting.)
  const host = new GameHost({ level, difficulty, seats, limits: { programSeconds: PROGRAM_SECONDS } });
  // Start once the page has had a chance to set connection.onMessage.
  queueMicrotask(() => host.run());
  return connection;
}
