// The Junk Shop panel: this round's three offers, your power points, and the
// upgrades you already own. This file only shows things and reacts to
// clicks. Buying is a REQUEST to the game's referee (host.js), which checks
// it and sends back your new power and upgrades.

import { UPGRADES, canBuy } from "./upgrades.js";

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
    if (!this.enabled || !canBuy(this.robot, id)) return;
    this.onBuy(this.robot, id);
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

    // Every upgrade you own, with what it does, so you know your abilities.
    this.ownedEl.replaceChildren(
      ...[...robot.upgrades].map((id) => {
        const u = UPGRADES[id];
        const li = document.createElement("li");
        li.title = `${u.kind} upgrade`;
        li.innerHTML = `
          <span class="owned-icon">${u.icon}</span>
          <span><strong>${u.name}</strong><small>${u.text}</small></span>
        `;
        return li;
      })
    );
    if (robot.upgrades.size === 0) {
      this.ownedEl.innerHTML = `<li class="none">None yet. Buy them above. If you get shot, you can scrap one to block the damage.</li>`;
    }
  }

  makeOffer(id) {
    const u = UPGRADES[id];
    const el = document.createElement("div");
    el.className = "offer";
    el.title = `${u.kind} upgrade`;
    el.innerHTML = `
      <div class="offer-top">
        <span class="offer-icon">${u.icon}</span>
        <strong class="offer-name">${u.name}</strong>
      </div>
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
