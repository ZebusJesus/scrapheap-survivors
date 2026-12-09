import { CARD_TYPES } from "./constants.js";

// A card is a small plain object: { id, type, priority }.
// Its label, icon and movement are looked up from CARD_TYPES by `type`,
// so each card doesn't need its own copy of that information.

export function cardInfo(card) {
  return CARD_TYPES[card.type];
}

// Build every card in the deck (84 with the default CARD_TYPES).
// Every card has a different priority, so there are never ties.
export function buildCards() {
  const cards = [];
  let id = 0;
  for (const [type, t] of Object.entries(CARD_TYPES)) {
    for (let i = 0; i < t.count; i++) {
      cards.push({ id: id++, type, priority: t.first + i * t.gap });
    }
  }
  return cards;
}

// Fisher-Yates shuffle: walk backwards through the array and swap each
// item with a random item at or before it. Every order is equally likely.
export function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

export class Deck {
  constructor() {
    this.drawPile = shuffle(buildCards());
    this.discardPile = [];
  }

  // Take `n` cards. If the draw pile runs out, shuffle the discards back in.
  draw(n) {
    const hand = [];
    for (let i = 0; i < n; i++) {
      if (this.drawPile.length === 0) {
        this.drawPile = shuffle(this.discardPile);
        this.discardPile = [];
      }
      if (this.drawPile.length === 0) break; // every card is in someone's hand
      hand.push(this.drawPile.pop());
    }
    return hand;
  }

  discard(cards) {
    this.discardPile.push(...cards);
  }
}
