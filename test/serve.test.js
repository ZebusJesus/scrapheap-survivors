// Starts the real server and checks it survives bad requests.
// Run with:   npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const PORT = 8123;
const BASE = `http://localhost:${PORT}`;
let server;

before(async () => {
  const serveJs = fileURLToPath(new URL("../serve.js", import.meta.url));
  server = spawn(process.execPath, [serveJs], { env: { ...process.env, PORT: String(PORT) } });
  // Wait until the server says it is listening.
  await new Promise((resolve, reject) => {
    server.stdout.on("data", (chunk) => {
      if (chunk.toString().includes("running at")) resolve();
    });
    server.on("exit", (code) => reject(new Error(`server exited early with code ${code}`)));
  });
});

after(() => server.kill());

test("a malformed URL gets 400 and the server keeps running (issue #2)", async () => {
  const bad = await fetch(`${BASE}/%E0%A4%A`);
  assert.equal(bad.status, 400);

  const home = await fetch(`${BASE}/`);
  assert.equal(home.status, 200);
});
