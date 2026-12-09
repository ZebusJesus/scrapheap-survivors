import { TILE_SIZE } from "./constants.js";

// Everything to do with drawing lives here. Game rules never draw, and
// drawing code never changes game state. Keeping them apart makes both
// easier to understand and change.

const COLORS = {
  floor: "#3b4049",
  floorEdge: "#2c3037",
  pit: "#0b0c0e",
  wall: "#f2c230",
  checkpoint: "#2f9e6f",
  checkpointText: "#ffffff",
};

export class Renderer {
  constructor(canvas, board) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.board = board;
    // Size the canvas to fit the board exactly.
    canvas.width = board.width * TILE_SIZE;
    canvas.height = board.height * TILE_SIZE;
  }

  draw(robots) {
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.drawTiles();
    this.drawWalls();
    for (const robot of robots) {
      if (!robot.destroyed) this.drawRobot(robot);
    }
  }

  drawTiles() {
    const { ctx, board } = this;
    for (let y = 0; y < board.height; y++) {
      for (let x = 0; x < board.width; x++) {
        const px = x * TILE_SIZE;
        const py = y * TILE_SIZE;

        // Floor plate with a darker border, so the grid is visible.
        ctx.fillStyle = COLORS.floorEdge;
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = COLORS.floor;
        ctx.fillRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);

        if (board.isPit(x, y)) this.drawPit(px, py);

        const cp = board.checkpointAt(x, y);
        if (cp) this.drawCheckpoint(px, py, cp);
      }
    }
  }

  drawPit(px, py) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    // A radial gradient makes the pit look like it goes down.
    const g = ctx.createRadialGradient(px + c, py + c, 2, px + c, py + c, c);
    g.addColorStop(0, COLORS.pit);
    g.addColorStop(1, "#22252b");
    ctx.fillStyle = g;
    ctx.fillRect(px + 3, py + 3, TILE_SIZE - 6, TILE_SIZE - 6);
  }

  drawCheckpoint(px, py, number) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    ctx.fillStyle = COLORS.checkpoint;
    ctx.beginPath();
    ctx.arc(px + c, py + c, c - 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.checkpointText;
    ctx.font = "bold 20px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(number), px + c, py + c + 1);
  }

  drawWalls() {
    const { ctx, board } = this;
    ctx.strokeStyle = COLORS.wall;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    for (const key of board.walls) {
      const [x, y, dir] = key.split(",").map(Number);
      const left = x * TILE_SIZE;
      const top = y * TILE_SIZE;
      const right = left + TILE_SIZE;
      const bottom = top + TILE_SIZE;
      const i = 3; // inset, so the wall sits just inside its own square
      ctx.beginPath();
      if (dir === 0) { ctx.moveTo(left + i, top + i); ctx.lineTo(right - i, top + i); }
      if (dir === 1) { ctx.moveTo(right - i, top + i); ctx.lineTo(right - i, bottom - i); }
      if (dir === 2) { ctx.moveTo(left + i, bottom - i); ctx.lineTo(right - i, bottom - i); }
      if (dir === 3) { ctx.moveTo(left + i, top + i); ctx.lineTo(left + i, bottom - i); }
      ctx.stroke();
    }
  }

  drawRobot(robot) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    const cx = robot.x * TILE_SIZE + c;
    const cy = robot.y * TILE_SIZE + c;

    ctx.save();
    // Move the origin to the robot's centre and rotate, so we can draw it
    // once "facing north" and the canvas turns it for us.
    ctx.translate(cx, cy);
    ctx.rotate((robot.dir * Math.PI) / 2);

    // Body
    ctx.fillStyle = robot.color;
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 2;
    roundRect(ctx, -15, -13, 30, 28, 6);
    ctx.fill();
    ctx.stroke();

    // Treads
    ctx.fillStyle = "#222";
    ctx.fillRect(-19, -12, 4, 26);
    ctx.fillRect(15, -12, 4, 26);

    // Facing arrow (points "up" = forwards)
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(7, -9);
    ctx.lineTo(-7, -9);
    ctx.closePath();
    ctx.fill();

    // Eye
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
