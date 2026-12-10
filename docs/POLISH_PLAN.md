# Game Polish Plan

## Goal

Make **Scrapheap Survivors** feel more clearly like a focused board game: players should always understand what to do, receive immediate feedback for important events, and feel a satisfying sense of progress across both individual rounds and repeated play.

## Existing strengths

- The rules and presentation are already separated: the referee/engine produces events while the renderer and UI animate them.
- The core loop is complete: setup, power and shop, programming, register resolution, damage, rebuilding, and victory.
- The junkyard theme is consistent, with readable map, robot, upgrade, and card data.
- Random and premade levels, bot difficulty, online rejoining, and a live chiptune provide useful foundations for polish.
- Local state and a seeded random generator already support persistent preferences and repeatable choices.
- Event-based animation makes feedback possible without changing the game rules.

## Evaluation

The game has strong board-game mechanics, but the board can currently ask players to infer too much. The biggest presentation risks are unclear part objectives, weak round-to-round state changes, and important events competing with a busy canvas. Polish should improve comprehension and consequence while preserving the rules-first architecture, deterministic event handling, and plain-JavaScript constraints.

## Priority sequence

### 1. Objective and round feedback

- Add a persistent objective display: next required part, collected parts, and remaining objective.
- Make part and position status clearer in the HUD: player position, lives, damage, power, and the next rebuild point.
- Add a concise round banner or status strip for phase changes and round results.
- Summarize register outcomes, damage, repairs, scrap choices, and rebuilds in a readable event log.
- Visually emphasize the active robot and active register during resolution.
- Make the next required part identifiable on the board and in the HUD.

### 2. Audiovisual and visual event feedback

- Add short, distinct sound effects for part pickup, damage, pushing, belts, gears, charging, rebuilding, upgrade purchase, and victory.
- Add restrained screen or UI pulses for the same events instead of making effects cover the board.
- Improve robot and tile highlight states for movement, damage, scrap decisions, and victory.
- Add register resolution markers that explain priority, card use, and blocking.
- Keep existing music as an optional layer and preserve the audio mute and volume controls.

### 3. First-run tutorial and start/end states

- Add a short, skippable first-run tutorial for the objective, power/shop, cards/registers, and round resolution.
- Clarify the start screen with an objective sentence, recommended setup, and less technical labels.
- Improve the lobby state so players understand ready, waiting, and bot-filled positions.
- Upgrade the game-over screen with the winner, victory reason, round count, and clear replay/return actions.
- Preserve local state for tutorial completion and existing settings.

### 4. Run summaries and personal bests

- Add an end-of-run summary with rounds played, parts collected, damage taken, upgrades used, and winner.
- Track a small set of personal bests in `localStorage`, such as fewest rounds, fewest wrecks, and fastest win.
- Show solo bests on the start and result screens without penalizing online or bot-assisted play.
- Keep stored data versioned and tolerant of missing or malformed values.

### 5. Later campaign or story prototype

- Prototype a small progression after the core HUD and feedback are stable.
- Use existing levels and yards as chapters, with a simple chain of objectives and one unlocked modifier or upgrade at a time.
- Keep campaign content data-driven, separate from core rules, and optional rather than replacing standard play.
- Do not alter the referee protocol or engine behavior just to support progression.

## Implementation sequence

1. Establish a compact player HUD and objective model from existing game state; no rules changes.
2. Add round and register status text, then reinforce it with board highlights and event-log entries.
3. Introduce a small sound-effect vocabulary through the existing Web Audio and event handling patterns.
4. Build the skippable first-run tutorial and improve the lobby, start, and game-over states.
5. Add run summaries and versioned `localStorage` personal bests.
6. Prototype one short, data-driven campaign path only after core feedback work is measured and stable.

## Risks and safeguards

- **Clutter:** Keep feedback in one HUD/status area and reserve board effects for the affected robot or tile.
- **Obscuring rules:** Never replace precise damage, priority, or upgrade details with decorative copy; expose the current facts.
- **Multiplayer spoilers:** Continue sending only permitted state to each player and keep private hands or choices on the referee.
- **Audio disruption:** Effects must respect mute and volume settings and use short envelopes to avoid clipping or clicks.
- **Accessibility:** Use text, icon, and color together; do not rely on red/green or sound alone.
- **Timing instability:** Reuse event/yield boundaries and existing animation scheduling; do not add timing-sensitive state changes to the rules engine.
- **Persistent-state failures:** Wrap `localStorage` reads/writes defensively and provide safe defaults.
- **Scope creep:** Make each polish item independently testable and avoid modifying rule behavior unless a separate, explicit rules change is approved.
- **Architecture drift:** Keep rule state in `host.js`/the engine, UI state in the browser, and canvas drawing in `renderer.js`.
