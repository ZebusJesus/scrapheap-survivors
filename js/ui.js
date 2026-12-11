// The programming screen: the player's hand of cards and the five registers.
// It reads and changes robot.hand / robot.registers, and tells main.js
// (through onChange) whenever the program changes.

import { cardInfo } from "./deck.js";
import { SHUTDOWN_REPAIR } from "./constants.js";

export function feedbackKind(message) {
  const text = String(message).toLowerCase();
  if (/grabs the|collected|part \d/.test(text)) return "part";
  if (/charges? up|charging/.test(text)) return "charge";
  if (/repair station|repair kit|reboots|shuts down|patches itself up/.test(text)) return "repair";
  if (/falls apart|wrecked|damage|destroyed|out of lives|acid eats/.test(text)) return "damage";
  if (/lasers? firing|laser|shot/.test(text)) return "damage";
  if (/wins|every part|last bot ticking/.test(text)) return "win";
  if (/belt/.test(text)) return "belt";
  if (/gear/.test(text)) return "gear";
  if (/push/.test(text)) return "push";
  if (/bolts on|bought|purchase/.test(text)) return "purchase";
  if (/rebuilt|back at the start|at its last part/.test(text)) return "respawn";
  return "";
}

export class ProgramUI {
  constructor({ handEl, registersEl, runBtn, clearBtn, shutdownBtn, onRun, onShutdown }) {
    this.handEl = handEl;
    this.registersEl = registersEl;
    this.runBtn = runBtn;
    this.clearBtn = clearBtn;
    this.shutdownBtn = shutdownBtn;
    this.robot = null;
    this.enabled = false;
    this.activeRegister = -1;

    runBtn.addEventListener("click", () => {
      if (this.canRun) onRun();
    });
    clearBtn.addEventListener("click", () => this.clear());
    // Shut down instead of running a program: skip this round, repair damage.
    shutdownBtn.addEventListener("click", () => {
      if (this.enabled && this.robot) onShutdown();
    });

    // Keyboard shortcuts.
    window.addEventListener("keydown", (event) => {
      if (!this.enabled) return;
      if (event.key >= "1" && event.key <= "9") {
        const card = this.robot.hand[Number(event.key) - 1];
        if (card) this.pick(card);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        this.undo();
      } else if (event.key === "Enter" && this.canRun) {
        event.preventDefault();
        onRun();
      }
    });
  }

  get canRun() {
    return this.enabled && this.robot && this.robot.programIsFull;
  }

  // Show a robot's hand and let the player program it.
  setRobot(robot) {
    this.robot = robot;
    this.render();
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.render();
  }

  // Light up the register that is running (-1 for none).
  highlight(register) {
    this.activeRegister = register;
    this.render();
  }

  setPhaseStatus(text) {
    const el = document.querySelector("#program-status");
    if (el) el.textContent = text;
  }

  isPlaced(card) {
    return this.robot.registers.includes(card);
  }

  // Put a hand card into the first empty register.
  pick(card) {
    if (!this.enabled || this.isPlaced(card)) return;
    const slot = this.robot.registers.indexOf(null);
    if (slot === -1) return; // all registers full
    this.robot.registers[slot] = card;
    this.render();
  }

  // Give a register's card back to the hand. Locked registers can't change.
  unplace(slot) {
    if (!this.enabled || this.robot.isLocked(slot)) return;
    this.robot.registers[slot] = null;
    this.render();
  }

  // Remove the card from the last filled, unlocked register.
  undo() {
    const regs = this.robot.registers;
    for (let i = regs.length - 1; i >= 0; i--) {
      if (regs[i] && !this.robot.isLocked(i)) {
        this.unplace(i);
        return;
      }
    }
  }

  clear() {
    if (!this.enabled) return;
    this.robot.registers.forEach((_, i) => {
      if (!this.robot.isLocked(i)) this.robot.registers[i] = null;
    });
    this.render();
  }

  render() {
    if (!this.robot) return;
    const { robot } = this;

    // Registers
    this.registersEl.replaceChildren(
      ...robot.registers.map((card, i) => {
        const locked = robot.isLocked(i);
        const next = i === this.nextOpenRegister();
        const slot = document.createElement("li");
        slot.className = "slot" +
          (i === this.activeRegister ? " active" : "") +
          (next ? " next" : "") +
          (locked ? " locked" : "");
        slot.innerHTML = `<span class="slot-number">${i + 1}${locked ? " 🔒" : i === this.activeRegister ? " · ACTIVE" : next ? " · NEXT" : ""}</span>`;
        if (card) {
          const el = makeCard(card);
          el.disabled = !this.enabled || locked;
          el.title = locked
            ? "Locked by damage: this card stays until you repair"
            : "Click to return this card to your hand";
          el.addEventListener("click", () => this.unplace(i));
          slot.append(el);
        }
        return slot;
      })
    );

    // Hand. Placed cards stay in place but are hidden, so the number keys
    // keep pointing at the same cards.
    this.handEl.replaceChildren(
      ...robot.hand.map((card, i) => {
        const el = makeCard(card, i + 1);
        if (this.isPlaced(card)) el.classList.add("used");
        el.disabled = !this.enabled;
        el.addEventListener("click", () => this.pick(card));
        return el;
      })
    );

    this.runBtn.disabled = !this.canRun;
    this.clearBtn.disabled = !this.enabled;
    this.shutdownBtn.disabled = !this.enabled;
    this.shutdownBtn.title = this.shutdownTitle();
  }

  shutdownTitle() {
    const damage = this.robot?.damage ?? 0;
    const fixes = Math.min(SHUTDOWN_REPAIR, damage);
    const repair = fixes > 0 ? `repair ${fixes} damage` : "repair nothing (you have no damage)";
    return `Shut down for this round instead of running a program. Your robot plays no cards and doesn't fire its laser, ` +
      `but belts, gears, lasers and other robots can still move or hit it. At the end of the round you ${repair}.`;
  }

  nextOpenRegister() {
    if (!this.robot || this.activeRegister >= 0) return -1;
    return this.robot.registers.findIndex((card, i) => !card && !this.robot.isLocked(i));
  }
}

// Build the HTML for one card. `key` is the keyboard shortcut to show, if any.
export function makeCard(card, key) {
  const info = cardInfo(card);
  const description = cardExplanation(card);
  const el = document.createElement("button");
  el.type = "button";
  el.className = "card";
  el.title = `${description} · Priority ${card.priority}`;
  el.setAttribute("aria-label", `${info.label}. ${description}. Priority ${card.priority}`);
  el.dataset.description = description;
  el.innerHTML = `
    <span class="top">
      <span class="key">${key ?? ""}</span>
      <span class="priority">${card.priority}</span>
    </span>
    <span class="icon">${info.icon}</span>
    <span class="label">${info.label}</span>
  `;
  return el;
}

export function cardExplanation(card) {
  const info = cardInfo(card);
  if (info.move) return info.move > 0 ? `Move forward ${info.move}` : "Back up 1 square";
  if (info.turn === "left") return "Turn left 90°";
  if (info.turn === "right") return "Turn right 90°";
  if (info.turn === "uturn") return "Turn around";
  return info.label;
}
