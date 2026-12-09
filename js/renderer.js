import { TILE_SIZE, DX, DY } from "./constants.js";
import { traceBeam } from "./elements.js";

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
  belt: "#4b5b6e",
  beltArrow: "#8fb3d9",
  express: "#6e5f2c",
  expressArrow: "#f2d16b",
  gear: "#7c8696",
  laser: "#ff3b3b",
};

export class Renderer {
  constructor(canvas, board) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.board = board;
    // Size the canvas to fit the board exactly.
    canvas.width = board.width * TILE_SIZE;
    canvas.height = board.height * TILE_SIZE;

    // The game state says where a robot IS. For smooth animation we also
    // remember where each robot is DRAWN, and glide that towards the real
    // position a little every frame.
    this.views = new Map();

    // The robot whose card is currently being played (or null).
    this.activeRobot = null;

    // Laser beams to flash this frame (set by main.js during the laser phase).
    this.beams = [];

    // Seconds since the game started: drives the moving belts and gears.
    this.time = 0;

    // Where each wall laser would reach on an empty board. Drawn faintly
    // so players can see the danger zone.
    this.laserPaths = board.lasers.map((l) => ({
      laser: l,
      end: traceBeam(board, [], l.x, l.y, l.dir, true).end,
    }));
  }

  // Start drawing every frame, about 60 times a second.
  // getRobots is a function, so we always draw the current list of robots.
  start(getRobots) {
    let last = performance.now();
    const frame = (now) => {
      const dt = Math.min((now - last) / 1000, 0.1); // seconds since last frame
      last = now;
      this.draw(getRobots(), dt);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  draw(robots, dt) {
    const { ctx, canvas } = this;
    this.time += dt;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.drawTiles();
    this.drawLaserPaths();
    this.drawWalls();
    this.drawEmitters();
    for (const robot of robots) {
      const view = this.updateView(robot, dt);
      if (view.alpha < 0.01) continue;
      if (robot === this.activeRobot) this.drawHighlight(robot, view);
      this.drawRobot(robot, view);
    }
    this.drawBeams();
  }

  // --- Lasers ---

  // A faint dotted line showing where each wall laser fires.
  drawLaserPaths() {
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = "rgba(255, 59, 59, 0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    for (const { laser, end } of this.laserPaths) {
      ctx.beginPath();
      ctx.moveTo((laser.x + 0.5) * TILE_SIZE, (laser.y + 0.5) * TILE_SIZE);
      ctx.lineTo((end.x + 0.5 + DX[laser.dir] * 0.45) * TILE_SIZE,
                 (end.y + 0.5 + DY[laser.dir] * 0.45) * TILE_SIZE);
      ctx.stroke();
    }
    ctx.restore();
  }

  // The laser gun itself, bolted to the back edge of its square.
  drawEmitters() {
    const { ctx } = this;
    for (const { laser } of this.laserPaths) {
      ctx.save();
      ctx.translate((laser.x + 0.5) * TILE_SIZE, (laser.y + 0.5) * TILE_SIZE);
      ctx.rotate((laser.dir * Math.PI) / 2); // drawn as if firing north
      const back = TILE_SIZE / 2;
      ctx.fillStyle = "#2a2d33";
      ctx.fillRect(-10, back - 8, 20, 8);
      ctx.fillStyle = COLORS.laser;
      ctx.fillRect(-4, back - 14, 8, 8);
      ctx.restore();
    }
  }

  // Bright glowing beams, only while lasers are firing.
  drawBeams() {
    const { ctx } = this;
    for (const beam of this.beams) {
      ctx.save();
      ctx.strokeStyle = beam.color;
      ctx.shadowColor = beam.color;
      ctx.shadowBlur = 14;
      ctx.lineCap = "round";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(beam.x1 * TILE_SIZE, beam.y1 * TILE_SIZE);
      ctx.lineTo(beam.x2 * TILE_SIZE, beam.y2 * TILE_SIZE);
      ctx.stroke();
      // A white core makes it look hot.
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  // A glowing ring under the robot whose card is being played.
  drawHighlight(robot, view) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    ctx.save();
    ctx.globalAlpha = view.alpha;
    ctx.strokeStyle = robot.color;
    ctx.lineWidth = 3;
    ctx.shadowColor = robot.color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(view.x * TILE_SIZE + c, view.y * TILE_SIZE + c, c - 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Move the drawn position part of the way towards the real one.
  // Covering a fixed FRACTION of the remaining gap each frame gives a
  // movement that starts fast and slows as it arrives ("easing out").
  updateView(robot, dt) {
    const targetAngle = robot.dir * 90;
    let view = this.views.get(robot);
    if (!view) {
      view = { x: robot.x, y: robot.y, angle: targetAngle, alpha: 1 };
      this.views.set(robot, view);
    }

    // A robot that was destroyed and has been rebuilt: jump straight to the
    // new spot instead of sliding across the board, then fade back in.
    if (!robot.destroyed && view.alpha < 0.05) {
      view.x = robot.x;
      view.y = robot.y;
      view.angle = targetAngle;
    }

    const t = Math.min(1, dt * 12);
    view.x += (robot.x - view.x) * t;
    view.y += (robot.y - view.y) * t;

    // Turn the short way round: bring the difference into -180..180.
    const diff = ((targetAngle - view.angle) % 360 + 540) % 360 - 180;
    view.angle += diff * t;

    const targetAlpha = robot.destroyed ? 0 : 1;
    view.alpha += (targetAlpha - view.alpha) * Math.min(1, dt * 6);
    return view;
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

        const belt = board.beltAt(x, y);
        if (belt) this.drawBelt(px, py, belt);

        const gear = board.gearAt(x, y);
        if (gear) this.drawGear(px, py, gear);

        const cp = board.checkpointAt(x, y);
        if (cp) this.drawCheckpoint(px, py, cp);
      }
    }
  }

  // A conveyor: a strip with chevrons that slide along in its direction.
  drawBelt(px, py, belt) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    ctx.save();
    ctx.translate(px + c, py + c);
    ctx.rotate((belt.dir * Math.PI) / 2); // draw as if moving north

    ctx.fillStyle = belt.express ? COLORS.express : COLORS.belt;
    ctx.fillRect(-c + 2, -c + 1, TILE_SIZE - 4, TILE_SIZE - 2);

    // Only draw chevrons inside this square.
    ctx.beginPath();
    ctx.rect(-c + 2, -c + 1, TILE_SIZE - 4, TILE_SIZE - 2);
    ctx.clip();

    const spacing = belt.express ? 12 : 16;
    const speed = belt.express ? 30 : 15; // pixels per second
    const offset = (this.time * speed) % spacing;
    ctx.strokeStyle = belt.express ? COLORS.expressArrow : COLORS.beltArrow;
    ctx.lineWidth = 3;
    for (let y = -c - spacing; y < c + spacing; y += spacing) {
      const yy = y - offset;
      ctx.beginPath();
      ctx.moveTo(-10, yy + 6);
      ctx.lineTo(0, yy - 3);
      ctx.lineTo(10, yy + 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  // A gear: a toothed wheel that slowly turns, with an arrow showing which way.
  drawGear(px, py, direction) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    const spin = direction === "right" ? 1 : -1;
    ctx.save();
    ctx.translate(px + c, py + c);

    ctx.save();
    ctx.rotate(this.time * 0.8 * spin);
    ctx.fillStyle = COLORS.gear;
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-4, -c + 3, 8, 8);
    }
    ctx.beginPath();
    ctx.arc(0, 0, c - 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Curved arrow: red for clockwise (right), green for anticlockwise (left).
    const color = direction === "right" ? "#e05a4a" : "#4ac07a";
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3;
    const r = 9;
    const start = -Math.PI * 0.75;
    const end = Math.PI * 0.5;
    ctx.beginPath();
    if (spin === 1) ctx.arc(0, 0, r, start, end);
    else ctx.arc(0, 0, r, Math.PI - start, Math.PI - end, true);
    ctx.stroke();
    // Arrow head at the end of the arc, pointing along the curve.
    const a = spin === 1 ? end : Math.PI - end;
    const hx = Math.cos(a) * r;
    const hy = Math.sin(a) * r;
    const tx = -Math.sin(a) * spin; // tangent: the way the arc is travelling
    const ty = Math.cos(a) * spin;
    ctx.beginPath();
    ctx.moveTo(hx + tx * 5, hy + ty * 5);
    ctx.lineTo(hx - tx * 2 - ty * 5, hy - ty * 2 + tx * 5);
    ctx.lineTo(hx - tx * 2 + ty * 5, hy - ty * 2 - tx * 5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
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

  drawRobot(robot, view) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    const cx = view.x * TILE_SIZE + c;
    const cy = view.y * TILE_SIZE + c;

    ctx.save();
    // Move the origin to the robot's centre and rotate, so we can draw it
    // once "facing north" and the canvas turns it for us.
    ctx.translate(cx, cy);
    ctx.rotate((view.angle * Math.PI) / 180);
    // Fading and shrinking together looks like falling or breaking apart.
    ctx.globalAlpha = view.alpha;
    ctx.scale(view.alpha, view.alpha);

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
