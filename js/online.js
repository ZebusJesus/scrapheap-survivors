// The connection to the game server for online games, using a WebSocket:
// a connection that stays open so messages can go both ways at any time.
//
// It has the same shape as a solo game's connection (see local.js):
//   connection.send(message)        to the server
//   connection.onMessage(message)   from the server
// so main.js doesn't care which kind of game it's showing.
//
// If the connection drops (Wi-Fi hiccup, page refresh, server restart) it
// keeps trying to reconnect, and uses the room code + secret token the
// server gave us to get our seat back. They're kept in sessionStorage,
// which belongs to this browser tab only. (Handy for testing: two tabs can
// be two different players.)

const ROOM_KEY = "onlineRoom";

export function savedRoom() {
  try {
    return JSON.parse(sessionStorage.getItem(ROOM_KEY));
  } catch {
    return null;
  }
}

export function forgetRoom() {
  sessionStorage.removeItem(ROOM_KEY);
}

export class OnlineConnection {
  // rejoin: true to ask for our old seat back as soon as we connect.
  constructor({ rejoin = false } = {}) {
    this.onMessage = null;
    this.onStatus = null; // "connecting", "connected", "reconnecting"
    this.queue = [];      // messages sent before the connection was open
    this.closedByUs = false;
    this.rejoin = rejoin;
    this.connect();
  }

  connect() {
    const protocol = location.protocol === "https:" ? "wss" : "ws";
    const ws = (this.ws = new WebSocket(`${protocol}://${location.host}/ws`));
    this.onStatus?.("connecting");

    ws.addEventListener("open", () => {
      this.onStatus?.("connected");
      const room = savedRoom();
      if (this.rejoin && room) ws.send(JSON.stringify({ type: "rejoin", code: room.code, token: room.token }));
      for (const message of this.queue) ws.send(JSON.stringify(message));
      this.queue = [];
    });

    ws.addEventListener("message", (e) => {
      let message;
      try {
        message = JSON.parse(e.data);
      } catch {
        return;
      }
      // Remember our seat, so we can get it back after a disconnect.
      if (message.type === "lobby") {
        sessionStorage.setItem(ROOM_KEY, JSON.stringify({ code: message.code, token: message.token }));
      }
      if (message.type === "rejoin-failed") forgetRoom();
      this.onMessage?.(message);
    });

    ws.addEventListener("close", () => {
      if (this.closedByUs) return;
      // Try again in 2 seconds, and ask for our seat back.
      this.rejoin = Boolean(savedRoom());
      this.onStatus?.("reconnecting");
      this.retryTimer = setTimeout(() => this.connect(), 2000);
    });
  }

  send(message) {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
    else this.queue.push(message);
  }

  close() {
    this.closedByUs = true;
    clearTimeout(this.retryTimer);
    this.ws.close();
  }
}
