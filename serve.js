// The game server. It does two jobs:
//   1. serves the game's files (HTML, CSS, JS) to browsers
//   2. runs online games: browsers connect to /ws with a WebSocket, and
//      server/rooms.js puts them into rooms and referees their games
//
// Run it with:   node serve.js
// Then open:     http://localhost:8080
// Friends on the same Wi-Fi can open the "network" address it prints.

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { acceptWebSocket } from "./server/websocket.js";
import { handleConnection } from "./server/rooms.js";

const PORT = Number(process.env.PORT) || 8080;
const ROOT = path.dirname(fileURLToPath(import.meta.url));

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

const server = http.createServer((req, res) => {
  // decodeURIComponent throws on bad percent-encoding (e.g. "/%E0%A4%A").
  // Answer 400 instead of letting the error crash the whole server.
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
  } catch {
    res.writeHead(400).end("Bad request");
    return;
  }
  const filePath = path.join(ROOT, urlPath === "/" ? "index.html" : urlPath);

  // Don't let a request escape the project folder (e.g. "/../secret"), and
  // don't serve hidden files and folders like .git.
  const relative = path.relative(ROOT, filePath);
  if (relative.startsWith("..") || relative.split(path.sep).some((part) => part.startsWith("."))) {
    res.writeHead(404).end("Not found");
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404).end("Not found");
      return;
    }
    const type = TYPES[path.extname(filePath)] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
    res.end(data);
  });
});

// WebSocket connections arrive as an HTTP "upgrade" request.
server.on("upgrade", (req, socket) => {
  if (new URL(req.url, "http://x").pathname !== "/ws") {
    socket.destroy();
    return;
  }
  const ws = acceptWebSocket(req, socket);
  if (ws) handleConnection(ws);
});

server.listen(PORT, () => {
  console.log(`Scrapheap Survivors running at http://localhost:${PORT}`);
  // Addresses other computers on the same network can use.
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === "IPv4" && !net.internal) console.log(`  on your network: http://${net.address}:${PORT}`);
    }
  }
});
