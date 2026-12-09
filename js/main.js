// Entry point: creates the board and robot, and connects the keyboard to them.

import { DIR_NAMES } from "./constants.js";
import { LEVELS } from "./levels.js";
import { Board } from "./board.js";
import { Robot, moveRobot, rotateRobot, checkCheckpoint } from "./robot.js";
import { Renderer } from "./renderer.js";

const board = new Board(LEVELS[0]);
const start = board.starts[0];
const robot = new Robot({ name: "Sprocket", color: "#e8613c", ...start });

const renderer = new Renderer(document.getElementById("board"), board);
const statusEl = document.getElementById("status");
const logEl = document.getElementById("log");

function log(message) {
  const li = document.createElement("li");
  li.textContent = message;
  logEl.prepend(li); // newest at the top
}

function updateStatus() {
  const total = board.checkpointCount;
  const done = robot.nextCheckpoint > total;
  statusEl.innerHTML = `
    <dt>Name</dt><dd>${robot.name}</dd>
    <dt>Position</dt><dd>(${robot.x}, ${robot.y})</dd>
    <dt>Facing</dt><dd>${DIR_NAMES[robot.dir]}</dd>
    <dt>Next flag</dt><dd>${done ? "All done!" : `${robot.nextCheckpoint} of ${total}`}</dd>
  `;
}

function render() {
  renderer.draw([robot]);
  updateStatus();
}

// Run one action, then handle what happens afterwards.
function act(action) {
  if (robot.destroyed) return;

  const events = action();
  for (const e of events) log(e);

  if (robot.destroyed) {
    render(); // draw the empty square for a moment
    setTimeout(() => {
      robot.respawn();
      log(`${robot.name} is rebuilt at its last checkpoint.`);
      render();
    }, 600);
    return;
  }

  const cpMessage = checkCheckpoint(robot, board);
  if (cpMessage) {
    log(cpMessage);
    if (robot.nextCheckpoint > board.checkpointCount) {
      log(`🏁 ${robot.name} has touched every checkpoint!`);
    }
  }
  render();
}

// Map keys to actions. Each action returns a list of log messages.
const KEY_ACTIONS = {
  ArrowUp: () => moveRobot(robot, board, 1),
  ArrowDown: () => moveRobot(robot, board, -1),
  ArrowLeft: () => { rotateRobot(robot, "left"); return []; },
  ArrowRight: () => { rotateRobot(robot, "right"); return []; },
};

window.addEventListener("keydown", (event) => {
  if (KEY_ACTIONS[event.key]) {
    event.preventDefault(); // stop the arrow keys scrolling the page
    act(KEY_ACTIONS[event.key]);
  } else if (event.key === "r" || event.key === "R") {
    Object.assign(robot, { ...start, nextCheckpoint: 1, destroyed: false });
    robot.spawn = { ...start };
    log("Robot reset to the start.");
    render();
  }
});

log(`Welcome to ${board.name}. Reach checkpoints 1, 2 and 3 in order.`);
render();
