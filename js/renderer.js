import { TILE_SIZE, DX, DY } from "./constants.js";
import { traceBeam } from "./elements.js";
import { seededRandom } from "./random.js";

// Everything to do with drawing lives here. Game rules never draw, and
// drawing code never changes game state. Keeping them apart makes both
// easier to understand and change.

const COLORS = {
  dirt: "#5b4d3c",
  dirtEdge: "#45392c",
  junk: "#8a4f24",
  junkDark: "#4a2a12",
  sludge: "#1d2a1c",
  sludgeShine: "#4b6b3a",
  part: "#e8b23a",
  belt: "#4b4f55",
  beltArrow: "#9aa3ad",
  express: "#6b5426",
  expressArrow: "#f2c14e",
  gear: "#7d7468",
  charger: "#1f6f78",
  chargerGlow: "#5ff2ff",
  repair: "#2d5a34",
  repairGlow: "#7ee08a",
  laser: "#ff3b3b",
  acid: "#6fd62a",
  acidDark: "#2f5a12",
  oil: "#121216",
  tesla: "#8fd8ff",
  pad: "#b06cff",
  hazard: "#f2c14e",
};

// Teleporter pairs get a colour each, so you can tell which pad goes where.
const PAD_COLORS = ["#b06cff", "#3fd0c9", "#ff7ac0", "#f0a33a"];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");

    // The game state says where a robot IS. For smooth animation we also
    // remember where each robot is DRAWN, and glide that towards the real
    // position a little every frame.
    this.views = new Map();

    // The robot whose card is currently being played (or null).
    this.activeRobot = null;

    // The player's next required checkpoint, used only for visual emphasis.
    this.targetCheckpoint = null;

    // Laser beams to flash this frame (set by main.js during the laser phase).
    this.beams = [];

    // Little sparks that fly off robots charging up.
    this.particles = [];

    // Hazards that are acting right now (set by main.js), each with how many
    // seconds it has left to show: pushers out, crushers down, tesla zaps.
    this.pushing = [];   // { x, y, life }
    this.crushing = [];  // { x, y, life }
    this.zaps = [];      // { from, to, life }

    this.reducedMotion = false;
    this.robotFeedback = new Map();
    this.shakeLife = 0;
    this.flash = null;

    // Seconds since the game started: drives moving belts, gears and sludge.
    this.time = 0;

    // Everything is drawn in "board units" (TILE_SIZE per square), then
    // scaled up or down so one canvas pixel matches one screen pixel. That
    // keeps the board sharp however big CSS stretches it.
    this.scale = 1;
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(() => this.fitToScreen()).observe(canvas);
    }
  }

  // Switch to drawing a different junkyard (a new game, or a preview on the
  // start screen). Anything worked out from the old board is rebuilt.
  setBoard(board) {
    const { canvas } = this;
    this.board = board;
    // The board's size in board units. CSS decides how big it shows on
    // screen, and fitToScreen() matches the canvas's pixels to that.
    this.boardWidth = board.width * TILE_SIZE;
    this.boardHeight = board.height * TILE_SIZE;
    canvas.style.aspectRatio = `${board.width} / ${board.height}`;
    this.views.clear();
    this.particles = [];
    this.beams = [];
    this.pushing = [];
    this.crushing = [];
    this.zaps = [];
    this.robotFeedback.clear();
    this.shakeLife = 0;
    this.flash = null;

    // Where each wall laser would reach on an empty board. Drawn faintly
    // so players can see the danger zone.
    this.laserPaths = board.lasers.map((l) => ({
      laser: l,
      end: traceBeam(board, [], l.x, l.y, l.dir, true).end,
    }));

    // The dirt floor never changes, so draw it ONCE onto a hidden canvas and
    // copy that onto the screen each frame. Much faster than redrawing
    // hundreds of specks 60 times a second.
    this.fitToScreen(true);
  }

  // Give the canvas one pixel for every screen pixel it covers, and repaint
  // the floor at that size. Called for a new board and whenever the canvas
  // changes size (the window was resized, or zoomed).
  fitToScreen(force = false) {
    const { canvas, board } = this;
    if (!board) return;
    const shown = canvas.getBoundingClientRect().width;
    const ratio = window.devicePixelRatio || 1;
    let scale = shown > 0 ? (shown * ratio) / this.boardWidth : 1;
    // Round to a quarter, so small wobbles in size don't repaint the floor.
    scale = Math.min(4, Math.max(0.5, Math.ceil(scale * 4) / 4));
    if (!force && scale === this.scale) return;
    this.scale = scale;
    canvas.width = Math.round(this.boardWidth * scale);
    canvas.height = Math.round(this.boardHeight * scale);
    this.floor = this.paintFloor();
  }

  setReducedMotion(reduced) {
    this.reducedMotion = Boolean(reduced);
    if (this.reducedMotion) {
      this.particles = this.particles.slice(-6);
      this.shakeLife = 0;
      this.flash = null;
    }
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
    const { ctx, boardWidth, boardHeight } = this;
    this.time += dt;
    // From here on, draw in board units: the scale turns them into pixels.
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.clearRect(0, 0, boardWidth, boardHeight);
    ctx.drawImage(this.floor, 0, 0, boardWidth, boardHeight);
    ctx.save();
    if (this.shakeLife > 0) {
      this.shakeLife -= dt;
      if (!this.reducedMotion) {
        const strength = 5 * Math.min(1, this.shakeLife * 8);
        ctx.translate((Math.random() * 2 - 1) * strength, (Math.random() * 2 - 1) * strength);
      }
    }
    this.drawTiles();
    this.drawTeslaRings();
    this.drawLaserPaths();
    this.drawWalls();
    this.drawPushers(dt);
    this.drawEmitters();
    for (const robot of robots) {
      const view = this.updateView(robot, dt);
      if (view.alpha < 0.01) continue;
      if (robot === this.activeRobot) this.drawHighlight(robot, view);
      this.drawRobot(robot, view);
      if (robot.shutDown) this.drawShutDown(robot, view);
      this.drawRobotFeedback(robot, view, dt);
    }
    this.drawCrusherSlams(dt);
    this.drawBeams();
    this.drawZaps(dt);
    this.drawParticles(dt);
    // Last, so walls, lasers and robots never hide the order players need.
    this.drawPartNumbers();
    ctx.restore();
    if (this.flash) {
      this.flash.life -= dt;
      if (!this.reducedMotion) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, this.flash.life * 2.5);
        ctx.fillStyle = this.flash.color;
        ctx.fillRect(0, 0, boardWidth, boardHeight);
        ctx.restore();
      }
      if (this.flash.life <= 0) this.flash = null;
    }
  }

  // --- The floor (painted once) ---

  paintFloor() {
    const { board } = this;
    const floor = document.createElement("canvas");
    floor.width = this.canvas.width;
    floor.height = this.canvas.height;
    const ctx = floor.getContext("2d");
    ctx.scale(this.scale, this.scale);
    const rand = seededRandom(1234);

    for (let y = 0; y < board.height; y++) {
      for (let x = 0; x < board.width; x++) {
        const px = x * TILE_SIZE;
        const py = y * TILE_SIZE;
        ctx.fillStyle = COLORS.dirtEdge;
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        // Each square a slightly different shade of dirt.
        const shade = Math.floor(rand() * 14) - 7;
        ctx.fillStyle = shiftColor(COLORS.dirt, shade);
        ctx.fillRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);

        // Specks of grit.
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = rand() < 0.5 ? "rgba(0,0,0,0.18)" : "rgba(255,230,190,0.08)";
          ctx.fillRect(px + 2 + rand() * (TILE_SIZE - 6), py + 2 + rand() * (TILE_SIZE - 6), 2, 2);
        }
        // Now and then an oil stain...
        if (rand() < 0.12) {
          ctx.fillStyle = "rgba(10, 10, 14, 0.25)";
          ctx.beginPath();
          ctx.ellipse(px + 10 + rand() * 30, py + 10 + rand() * 30, 6 + rand() * 8, 4 + rand() * 5, rand() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
        // ...or a stray bolt.
        if (rand() < 0.1) {
          const bx = px + 8 + rand() * 34;
          const by = py + 8 + rand() * 34;
          ctx.fillStyle = "#8d8f91";
          ctx.beginPath();
          ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#5e6062";
          ctx.fillRect(bx - 0.5, by - 2, 1, 4);
        }
      }
    }
    return floor;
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

  // A busted security laser, bolted to the back edge of its square.
  drawEmitters() {
    const { ctx } = this;
    for (const { laser } of this.laserPaths) {
      ctx.save();
      ctx.translate((laser.x + 0.5) * TILE_SIZE, (laser.y + 0.5) * TILE_SIZE);
      ctx.rotate((laser.dir * Math.PI) / 2); // drawn as if firing north
      const back = TILE_SIZE / 2;
      ctx.fillStyle = "#3a3330";
      ctx.fillRect(-11, back - 9, 22, 9);
      ctx.fillStyle = COLORS.laser;
      ctx.fillRect(-4, back - 15, 8, 8);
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
      ctx.lineWidth = beam.thick ? 7 : 4; // Double Laser beams are fatter
      ctx.beginPath();
      ctx.moveTo(beam.x1 * TILE_SIZE, beam.y1 * TILE_SIZE);
      ctx.lineTo(beam.x2 * TILE_SIZE, beam.y2 * TILE_SIZE);
      ctx.stroke();
      // A white core makes it look hot.
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = beam.thick ? 2.5 : 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  // --- Sparks ---

  // Throw a burst of sparks out of a robot (called when it charges up).
  sparks(robot) {
    const cx = (robot.x + 0.5) * TILE_SIZE;
    const cy = (robot.y + 0.5) * TILE_SIZE;
    for (let i = 0; i < (this.reducedMotion ? 6 : 18); i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 80;
      this.particles.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.5 + Math.random() * 0.4,
        color: COLORS.chargerGlow,
        size: 3,
      });
    }
    this.feedbackRobot(robot, "charge", "#5ff2ff");
  }

  burst(robot, kind = "collect") {
    if (!robot) return;
    const cx = (robot.x + 0.5) * TILE_SIZE;
    const cy = (robot.y + 0.5) * TILE_SIZE;
    const palette = {
      collect: ["#e8b23a", "#fff4c7"],
      push: ["#b8aa98", "#ece3d6"],
      destroy: ["#e04848", "#ff9a55"],
      respawn: ["#5ff2ff", "#ffffff"],
      purchase: ["#f0a23a", "#fff4c7"],
      repair: ["#7ee08a", "#ffffff"],
      teleport: ["#b06cff", "#ffffff"],
    };
    const colors = palette[kind] ?? palette.collect;
    const count = this.reducedMotion ? 5 : (kind === "destroy" ? 22 : 14);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 35 + Math.random() * (kind === "destroy" ? 110 : 75);
      this.particles.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.45,
        color: colors[i % colors.length],
        size: kind === "destroy" ? 4 : 3,
      });
    }
  }

  collect(robot) {
    this.burst(robot, "collect");
    this.feedbackRobot(robot, "collect", "#e8b23a");
  }

  push(robot) {
    this.burst(robot, "push");
    this.feedbackRobot(robot, "push", "#ece3d6");
  }

  damage(robot) {
    if (robot) this.feedbackRobot(robot, "damage", "#e04848");
    if (!this.reducedMotion) this.flash = { color: "rgba(224,72,72,0.42)", life: 0.18 };
    this.shakeLife = this.reducedMotion ? 0 : 0.16;
  }

  destroyRobot(robot) {
    this.burst(robot, "destroy");
    this.feedbackRobot(robot, "destroy", "#e04848");
    if (!this.reducedMotion) this.flash = { color: "rgba(224,72,72,0.50)", life: 0.22 };
    this.shakeLife = this.reducedMotion ? 0 : 0.24;
  }

  // Jump straight to the new pad instead of sliding across the yard.
  teleport(robot) {
    const view = this.views.get(robot);
    if (view) {
      view.x = robot.x;
      view.y = robot.y;
    }
    this.burst(robot, "teleport");
  }

  respawnRobot(robot) {
    this.burst(robot, "respawn");
    this.feedbackRobot(robot, "respawn", "#5ff2ff");
  }

  repair(robot) {
    this.burst(robot, "repair");
    this.feedbackRobot(robot, "repair", COLORS.repairGlow);
  }

  purchase(robot) {
    this.burst(robot, "purchase");
    this.feedbackRobot(robot, "purchase", "#f0a23a");
  }

  feedbackRobot(robot, kind, color) {
    if (!robot) return;
    this.robotFeedback.set(robot, { kind, color, life: kind === "collect" ? 0.8 : 0.5 });
  }

  drawRobotFeedback(robot, view, dt) {
    const feedback = this.robotFeedback.get(robot);
    if (!feedback) return;
    feedback.life -= dt;
    if (feedback.life <= 0) {
      this.robotFeedback.delete(robot);
      return;
    }

    const { ctx } = this;
    const c = TILE_SIZE / 2;
    const cx = view.x * TILE_SIZE + c;
    const cy = view.y * TILE_SIZE + c;
    ctx.save();
    ctx.strokeStyle = feedback.color;
    ctx.lineWidth = feedback.kind === "damage" ? 5 : 3;
    ctx.globalAlpha = Math.min(1, feedback.life * 3);
    ctx.shadowColor = feedback.color;
    ctx.shadowBlur = this.reducedMotion ? 4 : 12;
    ctx.beginPath();
    ctx.arc(cx, cy, c - 4 + (0.5 - feedback.life) * 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawParticles(dt) {
    const { ctx } = this;
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt; // a little gravity
      p.life -= dt;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      ctx.fillStyle = p.color ?? COLORS.chargerGlow;
      const size = p.size ?? 3;
      ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // --- Robots ---

  // A shut-down robot snoozes: little Zs drift up from it.
  drawShutDown(robot, view) {
    const { ctx } = this;
    const cx = (view.x + 0.5) * TILE_SIZE;
    const cy = (view.y + 0.5) * TILE_SIZE;
    ctx.save();
    ctx.fillStyle = "#cfe8ff";
    ctx.strokeStyle = "rgba(0, 0, 0, 0.6)";
    ctx.lineWidth = 3;
    ctx.textAlign = "center";
    for (let i = 0; i < 3; i++) {
      // Each Z rises and fades, one after another (still, with reduced motion).
      const t = this.reducedMotion ? i / 3 : (this.time * 0.6 + i / 3) % 1;
      ctx.globalAlpha = view.alpha * (1 - t);
      ctx.font = `bold ${12 + i * 4}px sans-serif`;
      const x = cx + 8 + t * 10;
      const y = cy - 10 - t * 18;
      ctx.strokeText("z", x, y);
      ctx.fillText("z", x, y);
    }
    ctx.restore();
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

  // A scruffy little junkbot: boxy body with a rust patch, treads, one big
  // eye, and an antenna with a blinking light.
  drawRobot(robot, view) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    const cx = view.x * TILE_SIZE + c;
    const cy = view.y * TILE_SIZE + c;

    ctx.save();
    ctx.translate(cx, cy);

    // Hover Jets: a blue glow underneath (drawn before rotating).
    if (robot.has?.("hover")) {
      ctx.globalAlpha = 0.5 * view.alpha;
      ctx.fillStyle = "#58b8ff";
      ctx.beginPath();
      ctx.ellipse(0, 4, 18, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rotate so we can draw it once "facing north" and the canvas turns it.
    ctx.rotate((view.angle * Math.PI) / 180);
    // Fading and shrinking together looks like sinking or falling apart.
    ctx.globalAlpha = view.alpha;
    ctx.scale(view.alpha, view.alpha);

    // Treads
    ctx.fillStyle = "#2a2522";
    ctx.fillRect(-19, -12, 6, 27);
    ctx.fillRect(13, -12, 6, 27);
    ctx.fillStyle = "#4a433d";
    for (let i = -10; i < 14; i += 5) {
      ctx.fillRect(-19, i, 6, 2);
      ctx.fillRect(13, i, 6, 2);
    }

    // Body
    ctx.fillStyle = robot.color;
    ctx.strokeStyle = "#1a1410";
    ctx.lineWidth = 2;
    roundRect(ctx, -14, -12, 28, 27, 4);
    ctx.fill();
    ctx.stroke();

    // Rust patch and rivets
    ctx.fillStyle = "rgba(120, 60, 20, 0.55)";
    ctx.beginPath();
    ctx.ellipse(-6, 9, 6, 4, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a1410";
    for (const [rx, ry] of [[-11, -9], [11, -9], [-11, 12], [11, 12]]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Big eye, looking forwards
    ctx.fillStyle = "#f4f1e8";
    ctx.beginPath();
    ctx.arc(0, -3, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#1a1410";
    ctx.beginPath();
    ctx.arc(0, -5.5, 3, 0, Math.PI * 2);
    ctx.fill();

    // Antenna with a blinking light, sticking out the front
    ctx.strokeStyle = "#1a1410";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, -12);
    ctx.lineTo(9, -21);
    ctx.stroke();
    const blink = Math.sin(this.time * 4 + robot.color.length) > 0;
    ctx.fillStyle = blink ? "#ff5544" : "#7a2a22";
    ctx.beginPath();
    ctx.arc(9, -21, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    this.drawLaserGuards(robot, cx, cy, view.alpha);
  }

  // Hubcap Mirror: a silver ring with its bounces left in a little badge.
  // Prism: a yellow crystal by the robot's shoulder, faded once it's been
  // used this round.
  drawLaserGuards(robot, cx, cy, alpha) {
    const { ctx } = this;
    const mirror = robot.has?.("mirror") && robot.mirrorBounces > 0;
    const prism = robot.has?.("prism");
    if (!mirror && !prism) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = alpha;
    if (mirror) {
      ctx.strokeStyle = "rgba(220, 235, 245, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 1, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#dfe9f0";
      ctx.strokeStyle = "#1a1410";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(16, 16, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#1a1410";
      ctx.font = "bold 10px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(robot.mirrorBounces), 16, 16.5);
    }
    if (prism) {
      ctx.globalAlpha = alpha * (robot.prismUsed ? 0.3 : 1);
      // A little triangle of glass with a rainbow stripe through it.
      ctx.fillStyle = "#c9f6ff";
      ctx.strokeStyle = "#1a1410";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-17, -24);
      ctx.lineTo(-9, -11);
      ctx.lineTo(-25, -11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ["#ff5a5a", "#ffd23f", "#4fd16a", "#4f9be0"].forEach((color, i) => {
        ctx.fillStyle = color;
        ctx.fillRect(-21 + i * 2, -15, 2, 3);
      });
    }
    ctx.restore();
  }

  // --- Squares ---

  drawTiles() {
    const { board } = this;
    for (let y = 0; y < board.height; y++) {
      for (let x = 0; x < board.width; x++) {
        const px = x * TILE_SIZE;
        const py = y * TILE_SIZE;

        if (board.isPit(x, y)) this.drawSludge(px, py, x, y);

        const belt = board.beltAt(x, y);
        if (belt) this.drawBelt(px, py, belt, board.beltFeeds(x, y));

        const gear = board.gearAt(x, y);
        if (gear) this.drawGear(px, py, gear);

        if (board.isCharger(x, y)) this.drawCharger(px, py);

        if (board.isRepairStation(x, y)) this.drawRepairStation(px, py);

        if (board.isAcid(x, y)) this.drawAcid(px, py, x, y);

        if (board.isOil(x, y)) this.drawOil(px, py, x, y);

        if (board.isTesla(x, y)) this.drawTesla(px, py);

        const cp = board.checkpointAt(x, y);
        if (cp) this.drawPart(px, py, cp);
      }
    }
    for (const crusher of board.crushers) this.drawCrusher(crusher);
    board.teleporters.forEach((t, i) => {
      const color = PAD_COLORS[i % PAD_COLORS.length];
      this.drawPad(t.x, t.y, color, i + 1);
      this.drawPad(t.to.x, t.to.y, color, i + 1);
    });
  }

  // --- New hazards (issue #28) ---

  // Show a pusher firing (pushers), a crusher slamming (crushers) or tesla
  // zaps (zaps). main.js calls these when the engine says so.
  firePushers(list) {
    for (const p of list) this.pushing.push({ x: p.x, y: p.y, life: 0.35 });
  }

  slamCrushers(list) {
    for (const c of list) this.crushing.push({ x: c.x, y: c.y, life: 0.4 });
    if (!this.reducedMotion) this.shakeLife = Math.max(this.shakeLife, 0.15);
  }

  zap(list) {
    for (const z of list) this.zaps.push({ ...z, life: 0.4 });
  }

  // Small numbers showing which registers a pusher or crusher acts on.
  drawRegisterNumbers(on, x, y) {
    const { ctx } = this;
    const text = on.join(" ");
    ctx.save();
    ctx.font = "bold 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const w = ctx.measureText(text).width + 6;
    ctx.fillStyle = "rgba(20, 16, 12, 0.85)";
    roundRect(ctx, x - w / 2, y - 6, w, 12, 4);
    ctx.fill();
    ctx.fillStyle = COLORS.hazard;
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  // An acid pool: bright green, with bubbles that rise and pop.
  drawAcid(px, py, x, y) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    ctx.save();
    const g = ctx.createRadialGradient(px + c, py + c, 4, px + c, py + c, c);
    g.addColorStop(0, COLORS.acid);
    g.addColorStop(1, COLORS.acidDark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px + c, py + c, c - 3, c - 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.clip();
    for (let i = 0; i < 3; i++) {
      const phase = (this.time * 0.8 + i / 3 + x * 0.29 + y * 0.41) % 1;
      const bx = px + 12 + ((x * 11 + y * 7 + i * 13) % 26);
      const by = py + 36 - phase * 22;
      ctx.fillStyle = `rgba(210, 255, 150, ${0.75 * (1 - phase)})`;
      ctx.beginPath();
      ctx.arc(bx, by, 1.5 + phase * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // A little skull-ish warning drop.
    ctx.save();
    ctx.font = "13px 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.globalAlpha = 0.85;
    ctx.fillText("🧪", px + c, py + c);
    ctx.restore();
  }

  // An oil slick: a black puddle with a rainbow sheen.
  drawOil(px, py, x, y) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    ctx.save();
    ctx.fillStyle = COLORS.oil;
    ctx.beginPath();
    ctx.ellipse(px + c - 3, py + c + 2, c - 6, c - 10, 0.3, 0, Math.PI * 2);
    ctx.ellipse(px + c + 6, py + c - 4, c - 12, c - 13, -0.4, 0, Math.PI * 2);
    ctx.fill();
    const t = this.time * 0.4 + x + y * 1.3;
    const g = ctx.createLinearGradient(px + 8, py + 8 + Math.sin(t) * 6, px + TILE_SIZE - 8, py + TILE_SIZE - 8);
    g.addColorStop(0, "rgba(255, 80, 200, 0.28)");
    g.addColorStop(0.35, "rgba(80, 200, 255, 0.28)");
    g.addColorStop(0.7, "rgba(255, 230, 90, 0.22)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fill();
    // Skid marks, so it reads as slippery.
    ctx.strokeStyle = "rgba(220, 220, 230, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px + 14, py + 30);
    ctx.quadraticCurveTo(px + 24, py + 22, px + 36, py + 26);
    ctx.stroke();
    ctx.restore();
  }

  // A tesla coil: a metal base, a copper coil and a crackling ball on top.
  drawTesla(px, py) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 7);
    ctx.save();
    ctx.fillStyle = "#3b3f46";
    roundRect(ctx, px + 8, py + 34, TILE_SIZE - 16, 10, 3);
    ctx.fill();
    ctx.strokeStyle = "#c27a3a";
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(px + c, py + 31 - i * 5, 8 - i, 2.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.shadowColor = COLORS.tesla;
    ctx.shadowBlur = 8 + pulse * 10;
    ctx.fillStyle = "#d9f3ff";
    ctx.beginPath();
    ctx.arc(px + c, py + 12, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // The faint glowing ring of squares round each tesla coil: the danger zone.
  drawTeslaRings() {
    const { ctx, board } = this;
    if (board.teslaCoils.length === 0) return;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.5);
    ctx.save();
    ctx.strokeStyle = COLORS.tesla;
    ctx.fillStyle = "rgba(143, 216, 255, 0.07)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.globalAlpha = 0.35 + pulse * 0.25;
    for (const coil of board.teslaCoils) {
      const x = (coil.x - 1) * TILE_SIZE + 3;
      const y = (coil.y - 1) * TILE_SIZE + 3;
      roundRect(ctx, x, y, TILE_SIZE * 3 - 6, TILE_SIZE * 3 - 6, 10);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Jagged lightning from a coil to each robot it zaps.
  drawZaps(dt) {
    const { ctx } = this;
    for (const z of this.zaps) {
      z.life -= dt;
      const x1 = (z.from.x + 0.5) * TILE_SIZE;
      const y1 = z.from.y * TILE_SIZE + 12;
      const x2 = (z.to.x + 0.5) * TILE_SIZE;
      const y2 = (z.to.y + 0.5) * TILE_SIZE;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, z.life * 4));
      ctx.strokeStyle = COLORS.tesla;
      ctx.shadowColor = COLORS.tesla;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      for (let i = 1; i < 6; i++) {
        const t = i / 6;
        ctx.lineTo(x1 + (x2 - x1) * t + (Math.random() * 2 - 1) * 7, y1 + (y2 - y1) * t + (Math.random() * 2 - 1) * 7);
      }
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
    this.zaps = this.zaps.filter((z) => z.life > 0);
  }

  // A pusher: a piston on its junk wall, with the registers it fires on.
  // While firing, the piston head shoots out across the square.
  drawPushers(dt) {
    const { ctx, board } = this;
    for (const f of this.pushing) f.life -= dt;
    this.pushing = this.pushing.filter((f) => f.life > 0);
    for (const p of board.pushers) {
      const firing = this.pushing.find((f) => f.x === p.x && f.y === p.y);
      const reach = firing ? 22 * Math.min(1, firing.life * 6) : 0;
      ctx.save();
      ctx.translate((p.x + 0.5) * TILE_SIZE, (p.y + 0.5) * TILE_SIZE);
      ctx.rotate((p.side * Math.PI) / 2); // drawn as if bolted to the north wall
      const wall = -TILE_SIZE / 2;
      ctx.fillStyle = "#3d4249";
      roundRect(ctx, -18, wall + 4, 36, 10, 3);       // housing on the wall
      ctx.fill();
      ctx.fillStyle = "#b9c2cc";
      ctx.fillRect(-3, wall + 13, 6, 3 + reach);      // rod
      ctx.fillStyle = COLORS.hazard;
      ctx.fillRect(-16, wall + 15 + reach, 32, 9);    // striped head
      ctx.fillStyle = "#1a1410";
      for (let i = -14; i < 16; i += 7) ctx.fillRect(i, wall + 15 + reach, 3.5, 9);
      ctx.restore();
      // Which registers it fires on, in the middle of the square.
      this.drawRegisterNumbers(p.on, (p.x + 0.5) * TILE_SIZE + DX[p.dir] * 14, (p.y + 0.5) * TILE_SIZE + DY[p.dir] * 14);
    }
  }

  // A crusher: hazard stripes round the square and the registers it slams on.
  drawCrusher(crusher) {
    const { ctx } = this;
    const px = crusher.x * TILE_SIZE;
    const py = crusher.y * TILE_SIZE;
    ctx.save();
    ctx.lineWidth = 5;
    ctx.strokeStyle = COLORS.hazard;
    ctx.strokeRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 8);
    ctx.strokeStyle = "#1a1410";
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 8);
    ctx.setLineDash([]);
    ctx.font = "16px 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.globalAlpha = 0.8;
    ctx.fillText("🔨", px + TILE_SIZE / 2, py + TILE_SIZE / 2 - 4);
    ctx.restore();
    this.drawRegisterNumbers(crusher.on, px + TILE_SIZE / 2, py + TILE_SIZE - 12);
  }

  // A crusher slamming down: a heavy plate over the square (and the robot).
  drawCrusherSlams(dt) {
    const { ctx } = this;
    for (const s of this.crushing) {
      s.life -= dt;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, s.life * 5));
      ctx.fillStyle = "#5c6168";
      ctx.fillRect(s.x * TILE_SIZE + 3, s.y * TILE_SIZE + 3, TILE_SIZE - 6, TILE_SIZE - 6);
      ctx.strokeStyle = COLORS.hazard;
      ctx.lineWidth = 3;
      ctx.strokeRect(s.x * TILE_SIZE + 5, s.y * TILE_SIZE + 5, TILE_SIZE - 10, TILE_SIZE - 10);
      ctx.restore();
    }
    this.crushing = this.crushing.filter((s) => s.life > 0);
  }

  // A teleporter pad: a swirling ring in its pair's colour, with its number.
  drawPad(x, y, color, number) {
    const { ctx } = this;
    const cx = (x + 0.5) * TILE_SIZE;
    const cy = (y + 0.5) * TILE_SIZE;
    ctx.save();
    ctx.fillStyle = "rgba(20, 12, 30, 0.75)";
    ctx.beginPath();
    ctx.arc(cx, cy, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const a = this.time * 2 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 15 - i * 4, a, a + Math.PI * 1.2);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.font = "bold 10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(number), cx, cy + 0.5);
    ctx.restore();
  }

  // A pool of oily sludge, with a slowly drifting shine and the odd bubble.
  drawSludge(px, py, x, y) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    ctx.save();
    ctx.fillStyle = COLORS.sludge;
    ctx.beginPath();
    ctx.ellipse(px + c, py + c, c - 3, c - 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.clip();

    // Rainbow-ish oil sheen that drifts around.
    const t = this.time * 0.6 + x * 1.7 + y * 2.3;
    const sx = px + c + Math.cos(t) * 8;
    const sy = py + c + Math.sin(t * 1.3) * 6;
    const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, 16);
    g.addColorStop(0, "rgba(140, 200, 120, 0.45)");
    g.addColorStop(0.5, "rgba(120, 90, 200, 0.18)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

    // A bubble that grows and pops every couple of seconds.
    const phase = (this.time * 0.5 + x * 0.37 + y * 0.53) % 1;
    ctx.strokeStyle = `rgba(160, 200, 140, ${0.6 * (1 - phase)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px + 15 + (x * 7) % 20, py + 18 + (y * 5) % 16, 1 + phase * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // A part to scavenge: its icon on a glowing scrap plate, with its number.
  drawPart(px, py, number) {
    const { ctx, board } = this;
    const c = TILE_SIZE / 2;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 3 + number);
    const target = number === this.targetCheckpoint;

    ctx.save();
    if (target) {
      ctx.strokeStyle = "#fff4c7";
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(px + c, py + c, c - 2 + pulse * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.shadowColor = COLORS.part;
    ctx.shadowBlur = 6 + pulse * 8;
    ctx.fillStyle = "#3a2f22";
    ctx.strokeStyle = COLORS.part;
    ctx.lineWidth = 2;
    ctx.beginPath();
    // A hexagon, like a big nut.
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i + Math.PI / 6;
      const hx = px + c + Math.cos(a) * (c - 5);
      const hy = py + c + Math.sin(a) * (c - 5);
      if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.font = "20px 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(board.partIcon(number) || "?", px + c, py + c + 1);
    // The number badge is drawn later, on top of everything: see drawPartNumbers.
  }

  // A numbered badge in the corner of every part, showing the order to
  // collect them in. Drawn after everything else on the board, so a wall,
  // laser or robot can never cover it.
  drawPartNumbers() {
    const { ctx, board } = this;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#1a1410";
    for (let number = 1; number < board.checkpoints.length; number++) {
      const { x, y } = board.checkpoints[number];
      const bx = x * TILE_SIZE + TILE_SIZE - 10;
      const by = y * TILE_SIZE + 10;
      const target = number === this.targetCheckpoint;
      ctx.fillStyle = target ? "#fff4c7" : COLORS.part;
      ctx.beginPath();
      ctx.arc(bx, by, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke(); // dark rim so it stands out against rusty walls
      ctx.fillStyle = "#1a1410";
      ctx.fillText(String(number), bx, by + 0.5);
    }
    ctx.restore();
  }

  // A repair station: a green plate with a glowing cross, and a spanner
  // laid across it.
  drawRepairStation(px, py) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 3);
    ctx.save();
    ctx.fillStyle = COLORS.repair;
    roundRect(ctx, px + 5, py + 5, TILE_SIZE - 10, TILE_SIZE - 10, 6);
    ctx.fill();
    ctx.strokeStyle = COLORS.repairGlow;
    ctx.globalAlpha = 0.4 + pulse * 0.6;
    ctx.lineWidth = 2;
    ctx.stroke();

    // The cross.
    ctx.globalAlpha = 1;
    ctx.shadowColor = COLORS.repairGlow;
    ctx.shadowBlur = 6 + pulse * 8;
    ctx.fillStyle = COLORS.repairGlow;
    ctx.fillRect(px + c - 4, py + 12, 8, TILE_SIZE - 24);
    ctx.fillRect(px + 12, py + c - 4, TILE_SIZE - 24, 8);

    // A little spanner in the corner, so it reads as "repairs".
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#d9dde2";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(px + TILE_SIZE - 19, py + TILE_SIZE - 19);
    ctx.lineTo(px + TILE_SIZE - 11, py + TILE_SIZE - 11);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px + TILE_SIZE - 21, py + TILE_SIZE - 21, 3.5, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();
    ctx.restore();
  }

  // A charging pad: a teal plate with a pulsing lightning bolt.
  drawCharger(px, py) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
    ctx.save();
    ctx.fillStyle = COLORS.charger;
    roundRect(ctx, px + 5, py + 5, TILE_SIZE - 10, TILE_SIZE - 10, 6);
    ctx.fill();
    ctx.strokeStyle = COLORS.chargerGlow;
    ctx.globalAlpha = 0.4 + pulse * 0.6;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.shadowColor = COLORS.chargerGlow;
    ctx.shadowBlur = 8 + pulse * 10;
    ctx.fillStyle = COLORS.chargerGlow;
    ctx.beginPath();
    ctx.moveTo(px + c + 3, py + 10);
    ctx.lineTo(px + c - 7, py + c + 2);
    ctx.lineTo(px + c - 1, py + c + 2);
    ctx.lineTo(px + c - 4, py + TILE_SIZE - 10);
    ctx.lineTo(px + c + 7, py + c - 3);
    ctx.lineTo(px + c + 1, py + c - 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // A conveyor belt. Belts that feed into each other are drawn as one
  // continuous belt: straight pieces join end to end, and where a belt joins
  // from the side the belt curves round the corner. Every corner also gets a
  // little turn arrow (green = turns you left, red = turns you right, the
  // same colours as the gears).
  //
  // Each piece of belt is described as a PATH: a shape to fill, plus a
  // function at(u) giving the point and heading a fraction u (0 to 1) of the
  // way along it. The moving chevrons are then drawn the same way on straight
  // and curved pieces.
  drawBelt(px, py, belt, feeds) {
    const { ctx } = this;
    const c = TILE_SIZE / 2;
    ctx.save();
    ctx.translate(px + c, py + c);
    // Turn the canvas so this belt always "points up": we only have to work
    // out how to draw a north-pointing belt. Left is then -x, right is +x.
    ctx.rotate((belt.dir * Math.PI) / 2);

    const curves = [];
    if (feeds.left) curves.push(-1);
    if (feeds.right) curves.push(1);
    // Draw a straight piece if a belt feeds in from behind, or if nothing
    // feeds in at all (the start of a run). Side joins get curves.
    if (feeds.behind || curves.length === 0) this.drawBeltPiece(straightBeltPath(), belt);
    for (const side of curves) this.drawBeltPiece(curvedBeltPath(side), belt);
    // A turn arrow in the empty corner on the outside of each bend.
    for (const side of curves) this.drawTurnBadge(-side * (c - 11), c - 11, side);
    ctx.restore();
  }

  drawBeltPiece(path, belt) {
    const { ctx } = this;
    ctx.save();
    // The belt surface.
    path.outline(ctx);
    ctx.fillStyle = belt.express ? COLORS.express : COLORS.belt;
    ctx.fill();
    ctx.clip(); // chevrons stay on the belt

    // Moving chevrons. All belt pieces of one kind share the same "phase",
    // so a chevron leaving one square arrives in the next at just the right
    // moment, and the belt looks like one continuous strip.
    const count = belt.express ? 4 : 3; // chevrons per square
    const rate = belt.express ? 2.4 : 0.9;
    const phase = (this.time * rate) % 1;
    ctx.strokeStyle = belt.express ? COLORS.expressArrow : COLORS.beltArrow;
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    for (let k = -1; k <= count; k++) {
      const rawU = (k + phase) / count;
      const u = Math.min(Math.max(rawU, 0), 1);
      const { x, y, heading } = path.at(u, rawU);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(heading + Math.PI / 2); // chevrons are drawn pointing up
      ctx.beginPath();
      ctx.moveTo(-9, 5);
      ctx.lineTo(0, -4);
      ctx.lineTo(9, 5);
      ctx.stroke();
      ctx.restore();
    }

    // Dark rails along both edges.
    ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
    ctx.lineWidth = 3;
    path.rails(ctx);
    ctx.restore();
  }

  // A small dark disc with a curved arrow showing which way a corner turns
  // you. spin -1 = left (anticlockwise), 1 = right (clockwise).
  drawTurnBadge(x, y, spin) {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = "rgba(20, 16, 12, 0.8)";
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    this.drawCurvedArrow(x, y, 6, spin, 2.5);
  }

  // A curved arrow round (x, y): spin 1 is clockwise (red, turn right),
  // spin -1 anticlockwise (green, turn left).
  drawCurvedArrow(x, y, r, spin, lineWidth) {
    const { ctx } = this;
    const color = spin === 1 ? "#e05a4a" : "#4ac07a";
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lineWidth;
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
    const size = r * 0.6;
    ctx.beginPath();
    ctx.moveTo(hx + tx * size, hy + ty * size);
    ctx.lineTo(hx - tx * size * 0.4 - ty * size, hy - ty * size * 0.4 + tx * size);
    ctx.lineTo(hx - tx * size * 0.4 + ty * size, hy - ty * size * 0.4 - tx * size);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // A rusty gear wheel that slowly turns, with an arrow showing which way.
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
    ctx.fillStyle = "rgba(120, 60, 20, 0.5)"; // rust
    ctx.beginPath();
    ctx.arc(5, 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Curved arrow: red for clockwise (right), green for anticlockwise (left).
    this.drawCurvedArrow(0, 0, 9, spin, 3);

    ctx.restore();
  }

  // Junk piles along square edges: a rusty bar with bits of scrap stuck on.
  drawWalls() {
    const { ctx, board } = this;
    for (const key of board.walls) {
      const [x, y, dir] = key.split(",").map(Number);
      const left = x * TILE_SIZE;
      const top = y * TILE_SIZE;
      const right = left + TILE_SIZE;
      const bottom = top + TILE_SIZE;
      const i = 4; // inset, so the pile sits just inside its own square
      let x1, y1, x2, y2;
      if (dir === 0) [x1, y1, x2, y2] = [left + i, top + i, right - i, top + i];
      if (dir === 1) [x1, y1, x2, y2] = [right - i, top + i, right - i, bottom - i];
      if (dir === 2) [x1, y1, x2, y2] = [left + i, bottom - i, right - i, bottom - i];
      if (dir === 3) [x1, y1, x2, y2] = [left + i, top + i, left + i, bottom - i];

      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = COLORS.junkDark;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = COLORS.junk;
      ctx.lineWidth = 6;
      ctx.stroke();

      // Bits of scrap: the same "random" bits every frame, thanks to the seed.
      const rand = seededRandom(x * 97 + y * 31 + dir * 7 + 1);
      const scrapColors = ["#9a9a92", "#6e6a62", "#b8692e", "#4f5a63"];
      for (let k = 0; k < 5; k++) {
        const t = rand();
        const sx = x1 + (x2 - x1) * t;
        const sy = y1 + (y2 - y1) * t;
        ctx.fillStyle = scrapColors[Math.floor(rand() * scrapColors.length)];
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(rand() * Math.PI);
        ctx.fillRect(-3, -2.5, 4 + rand() * 4, 3 + rand() * 3);
        ctx.restore();
      }
      ctx.restore();
    }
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

// Make a "#rrggbb" colour a little lighter (amount > 0) or darker (< 0).
function shiftColor(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amount);
  const g = clamp(((n >> 8) & 255) + amount);
  const b = clamp((n & 255) + amount);
  return `rgb(${r}, ${g}, ${b})`;
}

// --- Belt shapes ---------------------------------------------------------------
//
// Both are drawn for a belt pointing north, centred on (0, 0), as the canvas
// is already rotated. Robots travel from u = 0 (where they come in) to
// u = 1 (the top edge).

const BELT_WIDTH = 34;

function straightBeltPath() {
  const c = TILE_SIZE / 2;
  const hw = BELT_WIDTH / 2;
  return {
    outline(ctx) {
      ctx.beginPath();
      ctx.rect(-hw, -c, BELT_WIDTH, TILE_SIZE);
    },
    rails(ctx) {
      ctx.beginPath();
      ctx.moveTo(-hw, -c); ctx.lineTo(-hw, c);
      ctx.moveTo(hw, -c); ctx.lineTo(hw, c);
      ctx.stroke();
    },
    // rawU can go a little past 0 or 1, so chevrons slide in and out
    // across the square's edge instead of popping into view.
    at(_u, rawU) {
      return { x: 0, y: c - rawU * TILE_SIZE, heading: -Math.PI / 2 };
    },
  };
}

// A quarter-circle bend. side -1: the belt comes in from the left (west)
// edge, so the bend is centred on the top-left corner. side 1: from the right.
function curvedBeltPath(side) {
  const c = TILE_SIZE / 2;
  const hw = BELT_WIDTH / 2;
  const cx = side * c;
  const cy = -c;
  const inner = c - hw;
  const outer = c + hw;
  const a0 = Math.PI / 2; // angle from the bend's centre to where robots come in
  const a1 = Math.PI / 2 + (side * Math.PI) / 2; // ...and to where they leave
  const anticlockwise = side === -1;
  return {
    outline(ctx) {
      ctx.beginPath();
      ctx.arc(cx, cy, outer, a0, a1, anticlockwise);
      ctx.arc(cx, cy, inner, a1, a0, !anticlockwise);
      ctx.closePath();
    },
    rails(ctx) {
      ctx.beginPath();
      ctx.arc(cx, cy, outer, a0, a1, anticlockwise);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, inner, a0, a1, anticlockwise);
      ctx.stroke();
    },
    at(u, rawU) {
      const a = a0 + (a1 - a0) * u;
      // The heading is the tangent to the circle, in the direction of travel.
      const heading = Math.atan2(Math.cos(a) * side, -Math.sin(a) * side);
      // Past either end of the bend, carry straight on.
      const extra = (rawU - u) * TILE_SIZE;
      return {
        x: cx + Math.cos(a) * c + Math.cos(heading) * extra,
        y: cy + Math.sin(a) * c + Math.sin(heading) * extra,
        heading,
      };
    },
  };
}
