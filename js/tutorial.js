// The tutorial: a short slideshow that explains the game, like slides in a
// presentation. It opens by itself the first time someone visits, and the
// "🎓 Tutorial" buttons open it again. Skip, Back and Next are on every
// slide; the arrow keys move between slides and Esc skips.
//
// Most slides show a tiny junkyard drawn by the game's own Renderer, with a
// robot acting out the rule on a loop. Each scene is plain data:
//   map / walls / lasers   a mini level, in the same format as levels.js
//   (and pushers, crushers, teleporters)
//   robots                 where each robot starts
//   frames                 what changes on each step of the loop
// The rest show the game's real cards, registers and shop upgrades.

import {
  MAX_DAMAGE, STARTING_LIVES, HAND_SIZE, LOCK_DAMAGE, REGISTER_COUNT,
  STATION_REPAIR, SHUTDOWN_REPAIR, POWER_PER_ROUND, POWER_PER_CHARGE, SHOP_OFFERS,
  TESLA_DAMAGE, CRUSHER_DAMAGE, ACID_DAMAGE,
} from "./constants.js";
import { MAP_SIZES } from "./levels.js";
import { Board } from "./board.js";
import { Robot } from "./robot.js";
import { Renderer } from "./renderer.js";
import { makeCard } from "./ui.js";
import { UPGRADES } from "./upgrades.js";
import { PROGRAM_SECONDS } from "./host.js";
import { DIFFICULTIES } from "./ai.js";

const SEEN_KEY = "tutorialSeen";
const STEP_SECONDS = 0.85; // how long each step of a scene's loop lasts

const ORANGE = "#e8613c";
const BLUE = "#4f9be0";
const PURPLE = "#a46ad8";
const YELLOW = "#d9c04a";

// Directions, as in constants.js.
const N = 0, E = 1, S = 2, W = 3;

const partCounts = Object.values(MAP_SIZES).map((s) => s.parts).join(", ");

// --- The slides -------------------------------------------------------------

const SLIDES = [
  {
    title: "Welcome to the scrapheap",
    text: `
      <p>You're a little junkbot, still ticking in a giant junkyard. Your battery is
      fading and your gears are grinding.</p>
      <p>To keep running you need a full set of spare parts, scattered around the
      yard. Three other junkbots need the same set, so it's a race to collect them
      all first.</p>
      <p class="tut-tip">This tutorial takes about two minutes. You can skip it at any
      time, and open it again from <strong>❓ How to play</strong>.</p>`,
    scene: {
      map: [
        "..>>v..",
        "1..Ov.2",
        "..L.v.P",
        ".+..3..",
      ],
      lasers: [{ x: 6, y: 3, fires: "W" }],
      walls: [{ x: 5, y: 3, side: "W" }],
      robots: [
        { color: ORANGE, x: 0, y: 3, dir: N },
        { color: BLUE, x: 6, y: 0, dir: W },
        { color: PURPLE, x: 1, y: 0, dir: E },
        { color: YELLOW, x: 5, y: 2, dir: S },
      ],
      frames: [
        [{}, {}, {}, {}],
        [{ y: 2 }, { x: 5 }, { x: 2 }, { dir: E }],
        [{ dir: E }, { dir: S }, { dir: S }, { dir: S }],
        [{ x: 1 }, { y: 1 }, { y: 1 }, { y: 3 }],
        [{}, {}, {}, {}],
      ],
    },
  },
  {
    title: "The goal: collect every part, in order",
    text: `
      <p>Parts sit on gold nuts with a number badge. Drive onto them <strong>in
      order</strong>: 🔋1, then ⚙️2, then 🧠3. Driving over a part out of order does
      nothing.</p>
      <p>Bigger junkyards need more parts (${partCounts} for small, medium and large).
      The <strong>Next part</strong> box above the board always shows which one you need.</p>
      <p>The first junkbot to collect every part wins.</p>`,
    scene: {
      map: [
        "......",
        ".1.2.3",
        "......",
      ],
      // Which part the robot needs next, on each step.
      target: [1, 2, 2, 3, 3, 0, 0, 0],
      robots: [{ color: ORANGE, x: 0, y: 1, dir: E }],
      frames: [
        [{}], [{ x: 1, collect: true }], [{ x: 2 }], [{ x: 3, collect: true }], [{ x: 4 }],
        [{ x: 5, collect: true }], [{}], [{}],
      ],
    },
  },
  {
    title: "Program your robot with cards",
    text: `
      <p>Each round you're dealt <strong>${HAND_SIZE} cards</strong>. Pick
      <strong>${REGISTER_COUNT}</strong> of them to fill your registers. That's
      your robot's program for the round.</p>
      <p>Click a card, or press its number key <kbd>1</kbd>–<kbd>9</kbd>. Click a
      placed card (or press <kbd>⌫</kbd>) to take it back. When all five are full,
      press <strong>Run program</strong> or <kbd>Enter</kbd>.</p>
      <p>Then every robot runs register 1, then register 2, and so on. Plan ahead:
      you can't change your mind once it's running!</p>`,
    picture: () => programPicture(),
  },
  {
    title: "Beat the sandglass",
    text: `
      <p>You have <strong>${PROGRAM_SECONDS} seconds</strong> to program each round,
      solo and online. The sandglass next to <strong>Program</strong> shows how long
      is left, and turns red when time is nearly up.</p>
      <p>If the sand runs out before you press Run, a bot fills your empty registers
      for you, and it might not do what you had in mind.</p>`,
    picture: () => sandglassPicture(),
  },
  {
    title: "Who moves first?",
    text: `
      <p>Every card has a <strong>priority number</strong> in its corner. In each
      register, the robot whose card has the higher number moves first.</p>
      <p>Robots can't share a square. Drive into another robot and you
      <strong>push it</strong> along in front of you, into whatever is waiting
      there.</p>`,
    picture: () => cardRow([{ type: "move2", priority: 680 }, { type: "left", priority: 150 }], ["Orange goes first", "Blue goes second"]),
    scene: {
      map: [
        "......",
        "......",
        "......",
      ],
      robots: [
        { color: ORANGE, x: 0, y: 1, dir: E },
        { color: BLUE, x: 2, y: 1, dir: N },
      ],
      frames: [
        [{}, {}], [{ x: 1 }, {}], [{ x: 2 }, { x: 3, push: true }], [{}, { dir: W }], [{}, {}],
      ],
    },
  },
  {
    title: "Conveyor belts",
    text: `
      <p>After every register, the junkyard moves. <strong>Grey belts</strong> carry
      a robot 1 square the way their arrows point. <strong>Gold express belts</strong>
      carry it 2.</p>
      <p>When a belt turns a corner, a robot riding it turns with it. Belts can help
      you cross the yard fast, or drop you somewhere nasty.</p>`,
    scene: {
      map: [
        ">>v...",
        "..EEE.",
        "......",
      ],
      robots: [{ color: ORANGE, x: 0, y: 0, dir: E }],
      frames: [
        [{}], [{ x: 1 }], [{ x: 2, dir: S }], [{ y: 1, dir: E }], [{ x: 4 }], [{ x: 5 }], [{}], [{}],
      ],
    },
  },
  {
    title: "Gears and lasers",
    text: `
      <p><strong>Gears</strong> turn a robot standing on them 90° every register:
      the arrow shows which way.</p>
      <p><strong>Lasers</strong> fire after the belts and gears. Wall lasers (with a
      faint dashed red line) and every robot (straight ahead) shoot until they hit a
      wall or a robot. Each hit is <strong>1 damage</strong>.</p>`,
    scene: {
      map: [
        ".L..R.",
        "......",
        "......",
      ],
      lasers: [{ x: 0, y: 2, fires: "E" }],
      robots: [
        { color: ORANGE, x: 1, y: 0, dir: N },
        { color: BLUE, x: 4, y: 0, dir: N },
        { color: PURPLE, x: 4, y: 2, dir: W },
      ],
      frames: [
        [{}, {}, {}],
        [{ dir: W }, { dir: E }, {}, { beam: [0.85, 2.5, 4.15, 2.5], hit: 2 }],
        [{ dir: S }, { dir: S }, {}],
        [{ dir: E }, { dir: W }, {}, { beam: [0.85, 2.5, 4.15, 2.5], hit: 2 }],
      ],
    },
  },
  {
    title: "Watch your step",
    text: `
      <p>Drive into a <strong>sludge pit</strong> and you sink, then get rebuilt
      <strong>back at your starting square</strong>. You keep the parts you have.</p>
      <p>Drive off the <strong>edge</strong>, or take <strong>${MAX_DAMAGE} damage</strong>,
      and you fall apart, then get rebuilt at the <strong>last part you
      collected</strong>.</p>
      <p>You have <strong>${STARTING_LIVES} lives</strong>. Lose them all and you're out.</p>`,
    scene: {
      map: [
        "...O..",
        "......",
        "...1..",
      ],
      parts: [{ name: "Battery", icon: "🔋" }],
      robots: [
        { color: ORANGE, x: 0, y: 0, dir: E },
        { color: BLUE, x: 3, y: 2, dir: E },
      ],
      frames: [
        [{}, {}], [{ x: 1 }, { x: 4 }], [{ x: 2 }, { x: 5 }],
        [{ x: 3, destroyed: true }, { x: 6, destroyed: true }],
        [{}, {}], [{}, {}],
      ],
    },
  },
  {
    title: "Pushers, crushers and tesla coils",
    text: `
      <p><strong>Pushers</strong> sit on junk walls and shove a robot one square on
      the registers shown on them (like "2 4"). Magnet Boots hold you still.</p>
      <p><strong>Crushers</strong> (yellow and black stripes) slam down on their
      registers for <strong>${CRUSHER_DAMAGE} damage</strong>.</p>
      <p><strong>Tesla coils</strong> can't be driven into. After every register they
      zap every robot in the glowing ring around them for <strong>${TESLA_DAMAGE} damage</strong>.</p>`,
    scene: {
      map: [
        ".......",
        "....T..",
        ".......",
      ],
      pushers: [{ x: 1, y: 0, side: "N", on: [2] }],
      crushers: [{ x: 5, y: 2, on: [3] }],
      robots: [
        { color: ORANGE, x: 0, y: 0, dir: E },
        { color: BLUE, x: 6, y: 2, dir: W },
      ],
      frames: [
        [{}, {}],
        [{ x: 1 }, { x: 5 }],
        [{ y: 1 }, {}, { fire: [{ x: 1, y: 0 }] }],
        [{ x: 2 }, {}, { slam: [{ x: 5, y: 2 }], hit: 1 }],
        [{ x: 3 }, {}, { zap: [{ from: { x: 4, y: 1 }, to: { x: 3, y: 1 } }], hit: 0 }],
        [{}, {}],
      ],
    },
  },
  {
    title: "Acid, oil and teleporters",
    text: `
      <p><strong>Acid</strong> eats one of your upgrades every register you end in it.
      No upgrades left? It burns you for ${ACID_DAMAGE} damage instead.</p>
      <p><strong>Oil slicks</strong> make you skid one more square the way you were
      driving.</p>
      <p><strong>Teleporter pads</strong> come in numbered pairs: drive onto one and you
      pop out of the other.</p>
      <p>🚀 Hover Jets float over acid and oil, as well as sludge.</p>`,
    scene: {
      map: [
        "..A....",
        ".......",
        ".~.....",
      ],
      teleporters: [{ x: 4, y: 0, to: { x: 6, y: 2 } }],
      robots: [
        { color: ORANGE, x: 0, y: 0, dir: E },
        { color: BLUE, x: 0, y: 2, dir: E },
      ],
      frames: [
        [{}, {}],
        [{ x: 1 }, { x: 1 }],
        [{ x: 2, acid: true }, { x: 2 }],
        [{ x: 3 }, {}],
        [{ x: 4 }, {}],
        [{ x: 6, y: 2, teleport: true }, {}],
        [{}, {}],
      ],
    },
  },
  {
    title: "Damage and locked registers",
    text: `
      <p>Each point of damage means <strong>one card fewer</strong> in your hand.</p>
      <p>From <strong>${LOCK_DAMAGE} damage</strong> your last registers
      <strong>lock 🔒</strong>: they keep last round's card and you can't change it.
      At ${LOCK_DAMAGE} damage register 5 locks, at ${LOCK_DAMAGE + 1} registers 4 and 5,
      and so on.</p>
      <p>Your damage, lives and parts are shown under <strong>Junkbots</strong>
      on the right.</p>`,
    picture: () => damagePicture(),
  },
  {
    title: "Get repaired",
    text: `
      <p>End a round on a <strong>repair station</strong> (the green cross) to repair
      ${STATION_REPAIR} damage.</p>
      <p>Badly hurt? Press <strong>💤 Shut down</strong> instead of running a program.
      You sit the round out (no cards, and your laser is off) and repair
      ${SHUTDOWN_REPAIR} damage at the end of it. Careful: belts, lasers and other
      robots can still get you while you snooze.</p>`,
    picture: () => buttonPicture("💤 Shut down"),
    scene: {
      map: [
        ".+....",
        "......",
      ],
      robots: [
        { color: ORANGE, x: 0, y: 0, dir: E },
        { color: BLUE, x: 4, y: 1, dir: W, shutDown: true },
      ],
      frames: [
        [{}, {}], [{ x: 1, repair: true }, {}], [{}, {}], [{}, {}],
      ],
    },
  },
  {
    title: "Power and the Junk Shop",
    text: `
      <p>You earn <strong>⚡${POWER_PER_ROUND}</strong> every round, plus
      <strong>⚡${POWER_PER_CHARGE}</strong> for every register you end on a
      <strong>charging pad</strong> (the glowing blue plate).</p>
      <p>Spend power in the <strong>Junk Shop</strong>, which offers ${SHOP_OFFERS}
      random upgrades each round. A few of them:</p>
      <ul class="tut-upgrades">${["armour", "hover", "doubleLaser", "repairKit"].map(upgradeItem).join("")}</ul>
      <p>When you're shot, you can <strong>scrap an upgrade</strong> to block the
      whole hit.</p>`,
    scene: {
      map: [
        ".P..P.",
      ],
      robots: [{ color: ORANGE, x: 0, y: 0, dir: E }],
      frames: [[{}], [{ x: 1, charge: true }], [{ x: 2 }], [{ x: 3 }], [{ x: 4, charge: true }], [{}]],
    },
  },
  {
    title: "Laser tricks",
    text: `
      <p>Some upgrades turn lasers aside, so they don't hurt you:</p>
      <ul class="tut-upgrades">${["mirror", "prism"].map(upgradeItem).join("")}</ul>
      <p>Other new junk: ${["leafBlower", "battery", "ductTape", "antenna"].map((id) => `${UPGRADES[id].icon} ${UPGRADES[id].name}`).join(", ")}.
      Open <strong>Your upgrades</strong> in the shop to read what yours do.</p>`,
    scene: {
      map: [
        "......",
        "......",
        "......",
      ],
      robots: [
        { color: ORANGE, x: 0, y: 0, dir: E },
        { color: BLUE, x: 4, y: 0, dir: W, upgrades: ["mirror"], mirrorBounces: 2 },
        { color: PURPLE, x: 5, y: 2, dir: W },
        { color: YELLOW, x: 2, y: 2, dir: N, upgrades: ["prism"] },
      ],
      frames: [
        [{}, {}, {}, {}],
        // The mirror bounces Orange's shot straight back at Orange.
        [{}, { mirrorBounces: 1 }, {}, {}, { beam: [0.85, 0.5, 4.5, 0.5] }, { beam: [4.5, 0.5, 0.5, 0.5], hit: 0 }],
        [{}, {}, {}, {}],
        // The prism bends Purple's shot 90° to the right (up the yard).
        [{}, {}, {}, { prismUsed: true }, { beam: [4.65, 2.5, 2.5, 2.5] }, { beam: [2.5, 2.5, 2.5, 0] }],
        [{}, {}, {}, {}],
      ],
    },
  },
  {
    title: "Solo or online",
    text: `
      <div class="tut-modes">
        <div>
          <h3>🤖 Solo</h3>
          <p>You against three junkbots. Pick how clever they are:</p>
          <ul>${Object.values(DIFFICULTIES).map((d) => `<li><strong>${d.label}</strong></li>`).join("")}</ul>
        </div>
        <div>
          <h3>🌐 Online</h3>
          <p>Pick <strong>Create a game</strong> and share the 4-letter code. Friends
          open this page, pick Online and <strong>join</strong> with the code.</p>
          <p>Bots fill any empty seats, and the game's creator picks the junkyard.</p>
        </div>
      </div>
      <p>Choose a junkyard size (small, medium or large), then pick a yard from
      the pictures. Each says how dangerous it is: Easy yards have none of the
      nastier hazards. Or pick a random one, and press <strong>Start scavenging</strong>.</p>`,
  },
  {
    title: "Ready to scavenge!",
    text: `
      <p>Quick reminders:</p>
      <ul class="tut-keys">
        <li><kbd>1</kbd>–<kbd>9</kbd> pick a card</li>
        <li><kbd>⌫</kbd> take the last card back</li>
        <li><kbd>Enter</kbd> run your program</li>
        <li><kbd>M</kbd> mute the music</li>
        <li><strong>📜 Log</strong> shows everything that happened</li>
        <li><strong>❓ How to play</strong> has the rules, and this tutorial</li>
      </ul>
      <p>Good luck, little junkbot.</p>`,
    last: true,
  },
];

// --- Pictures that aren't junkyards -----------------------------------------

function el(tag, className, html) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

// Real cards (from ui.js), switched off so they're just pictures.
function card(type, priority, key) {
  const c = makeCard({ type, priority }, key);
  c.disabled = true;
  c.tabIndex = -1;
  return c;
}

function registers(cards, lockedFrom = REGISTER_COUNT) {
  const ol = el("ol", "registers");
  cards.forEach((c, i) => {
    const locked = i >= lockedFrom;
    const slot = el("li", "slot" + (locked ? " locked" : ""));
    slot.append(el("span", "slot-number", `${i + 1}${locked ? " 🔒" : ""}`));
    if (c) slot.append(card(c.type, c.priority));
    ol.append(slot);
  });
  return ol;
}

function programPicture() {
  const wrap = el("div", "tut-program");
  const program = [
    { type: "move2", priority: 680 }, { type: "right", priority: 200 },
    { type: "move1", priority: 520 }, null, null,
  ];
  const hand = [
    { type: "move2", priority: 680 }, { type: "uturn", priority: 30 }, { type: "right", priority: 200 },
    { type: "back", priority: 440 }, { type: "move1", priority: 520 }, { type: "left", priority: 110 },
    { type: "move3", priority: 800 }, { type: "left", priority: 250 }, { type: "move1", priority: 560 },
  ];
  wrap.append(el("div", "tut-caption", "Registers"), registers(program));
  const handEl = el("div", "hand");
  hand.forEach((c, i) => {
    const node = card(c.type, c.priority, i + 1);
    if (program.some((p) => p && p.priority === c.priority)) node.classList.add("used");
    handEl.append(node);
  });
  wrap.append(el("div", "tut-caption", "Your hand"), handEl);
  return wrap;
}

function damagePicture() {
  const damage = LOCK_DAMAGE + 1;
  const wrap = el("div", "tut-program");
  const program = [
    { type: "move1", priority: 500 }, null, null,
    { type: "left", priority: 90 }, { type: "move2", priority: 700 },
  ];
  wrap.append(
    el("div", "tut-caption", `${damage} damage: ${HAND_SIZE - damage} cards, registers 4 and 5 locked`),
    registers(program, REGISTER_COUNT - (damage - LOCK_DAMAGE + 1)),
  );
  const handEl = el("div", "hand");
  [{ type: "move1", priority: 500 }, { type: "right", priority: 160 }, { type: "back", priority: 450 }]
    .forEach((c, i) => {
      const node = card(c.type, c.priority, i + 1);
      if (i === 0) node.classList.add("used");
      handEl.append(node);
    });
  wrap.append(handEl);
  return wrap;
}

function cardRow(cards, captions) {
  const row = el("div", "tut-card-row");
  cards.forEach((c, i) => {
    const col = el("div", "tut-card-col");
    col.append(card(c.type, c.priority), el("span", "tut-caption", captions[i]));
    row.append(col);
  });
  return row;
}

function buttonPicture(label) {
  const wrap = el("div", "tut-card-row");
  const button = el("button", "", label);
  button.type = "button";
  button.disabled = true;
  button.tabIndex = -1;
  button.classList.add("tut-fake-button");
  wrap.append(button);
  return wrap;
}

function upgradeItem(id) {
  const u = UPGRADES[id];
  return `<li><span class="tut-up-icon">${u.icon}</span><strong>${u.name}</strong>
    <span class="tut-up-cost">⚡${u.cost}</span><br><span class="tut-up-text">${u.text}</span></li>`;
}

// A sandglass that runs through a whole round, sped up.
function sandglassPicture() {
  const wrap = el("div", "tut-sandglass");
  wrap.innerHTML = `
    <svg viewBox="0 0 16 24" width="64" height="96" aria-hidden="true">
      <defs>
        <clipPath id="tut-bulb-top"><polygon points="2.5,3 13.5,3 8,12" /></clipPath>
        <clipPath id="tut-bulb-bottom"><polygon points="8,12 13.5,21 2.5,21" /></clipPath>
      </defs>
      <rect class="sand tut-sand-top" x="0" y="3" width="16" height="9" clip-path="url(#tut-bulb-top)" />
      <rect class="sand tut-sand-bottom" x="0" y="21" width="16" height="0" clip-path="url(#tut-bulb-bottom)" />
      <line class="sand-stream" x1="8" y1="12" x2="8" y2="21" />
      <path class="glass" d="M2.5 3 L13.5 3 L8 12 L13.5 21 L2.5 21 L8 12 Z" />
      <rect class="frame" x="1" y="1" width="14" height="2" rx="1" />
      <rect class="frame" x="1" y="21" width="14" height="2" rx="1" />
    </svg>
    <span class="sandglass-time"></span>`;
  wrap.classList.add("sandglass");
  const top = wrap.querySelector(".tut-sand-top");
  const bottom = wrap.querySelector(".tut-sand-bottom");
  const time = wrap.querySelector(".sandglass-time");
  // Called every frame while the slide shows: one round every 8 seconds.
  wrap.tick = (t) => {
    const left = PROGRAM_SECONDS * (1 - ((t / 8) % 1));
    const fraction = left / PROGRAM_SECONDS;
    top.setAttribute("y", String(12 - 9 * fraction));
    top.setAttribute("height", String(9 * fraction));
    bottom.setAttribute("y", String(21 - 9 * (1 - fraction)));
    bottom.setAttribute("height", String(9 * (1 - fraction)));
    time.textContent = `${Math.ceil(left)}s`;
    wrap.classList.toggle("hurry", left <= 10);
  };
  wrap.tick(0);
  return wrap;
}

// --- The slideshow ----------------------------------------------------------

export class Tutorial {
  // getReducedMotion: a function, so the slides follow the page's setting.
  constructor({ getReducedMotion = () => false } = {}) {
    this.getReducedMotion = getReducedMotion;
    this.index = 0;
    this.build();
  }

  static get seen() {
    try { return localStorage.getItem(SEEN_KEY) === "true"; } catch { return true; }
  }

  build() {
    this.root = el("div", "tutorial");
    this.root.hidden = true;
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-modal", "true");
    this.root.setAttribute("aria-labelledby", "tut-title");
    this.root.innerHTML = `
      <div class="tut-box">
        <div class="tut-top">
          <span class="tut-count"></span>
          <button type="button" class="tut-skip">Skip tutorial ✕</button>
        </div>
        <div class="tut-picture">
          <canvas class="tut-canvas" width="300" height="150"></canvas>
          <div class="tut-extra"></div>
        </div>
        <h2 id="tut-title"></h2>
        <div class="tut-text" aria-live="polite"></div>
        <div class="tut-nav">
          <button type="button" class="tut-back">← Back</button>
          <div class="tut-dots"></div>
          <button type="button" class="tut-next primary">Next →</button>
        </div>
      </div>`;
    document.body.append(this.root);

    const q = (s) => this.root.querySelector(s);
    this.countEl = q(".tut-count");
    this.canvas = q(".tut-canvas");
    this.extraEl = q(".tut-extra");
    this.titleEl = q("#tut-title");
    this.textEl = q(".tut-text");
    this.backBtn = q(".tut-back");
    this.nextBtn = q(".tut-next");
    this.dotsEl = q(".tut-dots");
    this.renderer = new Renderer(this.canvas);

    this.dots = SLIDES.map((slide, i) => {
      const dot = el("button", "tut-dot");
      dot.type = "button";
      dot.title = slide.title;
      dot.setAttribute("aria-label", `Slide ${i + 1}: ${slide.title}`);
      dot.addEventListener("click", () => this.show(i));
      this.dotsEl.append(dot);
      return dot;
    });

    q(".tut-skip").addEventListener("click", () => this.close());
    this.backBtn.addEventListener("click", () => this.show(this.index - 1));
    this.nextBtn.addEventListener("click", () => {
      if (this.index === SLIDES.length - 1) this.close();
      else this.show(this.index + 1);
    });
    // Click the dark background to skip.
    this.root.addEventListener("click", (e) => { if (e.target === this.root) this.close(); });

    // While the slides are up, they get every key, so a number key doesn't
    // also pick a card behind them. Capturing on window runs this first.
    window.addEventListener("keydown", (e) => {
      if (this.root.hidden) return;
      if (e.key === "ArrowRight") { e.preventDefault(); this.nextBtn.click(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); if (this.index > 0) this.show(this.index - 1); }
      else if (e.key === "Escape") { e.preventDefault(); this.close(); }
      else if (e.key === "Tab") this.trapFocus(e);
      // No other key reaches the game. Enter and Space still press the
      // focused button: that's the browser's default, which this doesn't stop.
      e.stopImmediatePropagation();
    }, true);
  }

  // Keep Tab inside the slides.
  trapFocus(e) {
    const focusable = [...this.root.querySelectorAll("button:not(:disabled)")];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  open(index = 0) {
    this.returnFocus = document.activeElement;
    this.root.hidden = false;
    this.show(index);
    this.nextBtn.focus();
    this.startLoop();
  }

  // Skipping and finishing both count as "seen": it won't open by itself again.
  close() {
    this.root.hidden = true;
    cancelAnimationFrame(this.frame);
    try { localStorage.setItem(SEEN_KEY, "true"); } catch { /* private mode */ }
    this.returnFocus?.focus?.();
  }

  show(index) {
    this.index = Math.max(0, Math.min(SLIDES.length - 1, index));
    const slide = SLIDES[this.index];
    this.countEl.textContent = `${this.index + 1} / ${SLIDES.length}`;
    this.titleEl.textContent = slide.title;
    this.textEl.innerHTML = slide.text;
    this.backBtn.disabled = this.index === 0;
    this.nextBtn.textContent = slide.last ? "Start playing ✓" : "Next →";
    this.dots.forEach((dot, i) => {
      dot.classList.toggle("active", i === this.index);
      dot.setAttribute("aria-current", i === this.index ? "step" : "false");
    });

    this.picture = slide.picture ? slide.picture() : null;
    this.extraEl.replaceChildren(...(this.picture ? [this.picture] : []));
    this.setScene(slide.scene);
    this.root.querySelector(".tut-picture").hidden = !slide.scene && !this.picture;
  }

  setScene(scene) {
    this.scene = scene;
    this.canvas.hidden = !scene;
    if (!scene) return;
    const { map, walls, lasers, parts, pushers, crushers, teleporters } = scene;
    const board = new Board({ name: "Tutorial", map, walls, lasers, parts, pushers, crushers, teleporters, starts: [] });
    this.robots = scene.robots.map((r) => {
      const robot = new Robot({ name: "", ...r });
      robot.shutDown = Boolean(r.shutDown);
      robot.upgrades = new Set(r.upgrades ?? []);
      return robot;
    });
    // Big enough to read, never wider than the box.
    this.canvas.style.width = `${Math.min(board.width * 64, 460)}px`;
    this.renderer.setBoard(board);
    this.renderer.setReducedMotion(this.getReducedMotion());
    this.step = -1;
    this.stepTime = 0;
    this.time = 0;
  }

  // Apply one step of the scene's loop to its robots.
  applyStep(step) {
    const { scene, robots, renderer } = this;
    const frame = scene.frames[step];
    renderer.beams = [];
    renderer.targetCheckpoint = scene.target?.[step] ?? null;
    // Back to the start: jump there, rather than sliding back across the yard.
    if (step === 0) {
      scene.robots.forEach((r, i) => Object.assign(robots[i], {
        x: r.x, y: r.y, dir: r.dir, destroyed: false, mirrorBounces: r.mirrorBounces ?? 0, prismUsed: false,
      }));
      renderer.views.clear();
    }
    frame.forEach((change, i) => {
      // Entries after the robots are the junkyard acting: a laser beam, a
      // pusher firing, a crusher slamming or a tesla zap, hitting robot `hit`.
      if (i >= robots.length) {
        if (change.beam) {
          const [x1, y1, x2, y2] = change.beam;
          renderer.beams.push({ x1, y1, x2, y2, color: "#ff3b3b" });
        }
        if (change.fire) renderer.firePushers(change.fire);
        if (change.slam) renderer.crushing.push(...change.slam.map((c) => ({ ...c, life: 0.4 })));
        if (change.zap) renderer.zap(change.zap);
        // Just a red ring, no screen flash: it repeats on a loop.
        if ("hit" in change) renderer.feedbackRobot(robots[change.hit], "damage", "#e04848");
        return;
      }
      const robot = robots[i];
      for (const key of ["x", "y", "dir", "destroyed", "mirrorBounces", "prismUsed"]) if (key in change) robot[key] = change[key];
      if (change.repair) renderer.repair(robot);
      if (change.charge) renderer.sparks(robot);
      if (change.collect) renderer.collect(robot);
      if (change.push) renderer.push(robot);
      if (change.acid) renderer.feedbackRobot(robot, "damage", "#6fd62a");
      if (change.teleport) renderer.teleport(robot);
      if (change.destroyed) renderer.burst(robot, "destroy");
    });
  }

  startLoop() {
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      this.time += dt;
      if (this.scene) {
        this.stepTime -= dt;
        if (this.stepTime <= 0) {
          this.step = (this.step + 1) % this.scene.frames.length;
          this.applyStep(this.step);
          this.stepTime = STEP_SECONDS;
        }
        this.renderer.draw(this.robots, dt);
      }
      this.picture?.tick?.(this.time);
      this.frame = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(this.frame);
    this.time = 0;
    this.frame = requestAnimationFrame(tick);
  }
}
