// The Junk Shop panel: this round's three offers, your power points, and the
// upgrades you already own. Buying happens through buyUpgrade() in
// upgrades.js. This file only shows things and reacts to clicks.

import { UPGRADES, buyUpgrade, canBuy } from "./upgrades.js";

export class ShopUI {
  constructor({ offersEl, ownedEl, powerEl, onBuy }) {
    this.offersEl = offersEl;
    this.ownedEl = ownedEl;
    this.powerEl = powerEl;
    this.onBuy = onBuy; // called with (robot, upgradeId) after a purchase
    this.robot = null;
    this.enabled = false;
  }

  setRobot(robot) {
    this.robot = robot;
    this.render();
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.render();
  }

  buy(id) {
    if (!this.enabled) return;
    if (buyUpgrade(this.robot, id)) {
      this.onBuy(this.robot, id);
      this.render();
    }
  }

  render() {
    const { robot } = this;
    if (!robot) return;
    this.powerEl.textContent = `⚡ ${robot.power}`;

    if (robot.offers.length === 0) {
      const p = document.createElement("p");
      p.className = "shop-empty";
      p.textContent = robot.upgrades.size === Object.keys(UPGRADES).length
        ? "You've bought everything in the junkyard!"
        : "Nothing left on offer this round.";
      this.offersEl.replaceChildren(p);
    } else {
      this.offersEl.replaceChildren(...robot.offers.map((id) => this.makeOffer(id)));
    }

    // Upgrades you own, as little badges. Hover one to read what it does.
    this.ownedEl.replaceChildren(
      ...[...robot.upgrades].map((id) => {
        const u = UPGRADES[id];
        const chip = document.createElement("span");
        chip.className = "chip";
        chip.title = u.text;
        chip.textContent = `${u.icon} ${u.name}`;
        return chip;
      })
    );
    if (robot.upgrades.size === 0) {
      this.ownedEl.innerHTML = `<span class="none">No upgrades yet.</span>`;
    }
  }

  makeOffer(id) {
    const u = UPGRADES[id];
    const el = document.createElement("div");
    el.className = "offer";
    el.innerHTML = `
      <div class="offer-top">
        <span class="offer-icon">${u.icon}</span>
        <span class="offer-kind">${u.kind}</span>
      </div>
      <strong class="offer-name">${u.name}</strong>
      <p class="offer-text">${u.text}</p>
    `;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = `Buy ⚡${u.cost}`;
    btn.disabled = !this.enabled || !canBuy(this.robot, id);
    if (this.robot.power < u.cost) btn.title = `You need ${u.cost - this.robot.power} more power`;
    btn.addEventListener("click", () => this.buy(id));
    el.append(btn);
    return el;
  }
}
