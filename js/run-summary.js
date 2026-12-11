export const PERSONAL_BESTS_KEY = "scrapheap-survivors.personal-bests.v1";

export function emptyPersonalBests() {
  return { version: 1, fewestRounds: null, mostParts: null };
}

export function readPersonalBests(storage) {
  try {
    const raw = storage?.getItem(PERSONAL_BESTS_KEY);
    if (!raw) return emptyPersonalBests();
    const saved = JSON.parse(raw);
    if (!saved || saved.version !== 1) return emptyPersonalBests();
    return {
      version: 1,
      fewestRounds: positiveOrNull(saved.fewestRounds),
      mostParts: positiveOrNull(saved.mostParts),
    };
  } catch {
    return emptyPersonalBests();
  }
}

export function writePersonalBests(storage, bests) {
  try {
    const clean = normalizePersonalBests(bests);
    storage?.setItem(PERSONAL_BESTS_KEY, JSON.stringify(clean));
    return clean;
  } catch {
    return normalizePersonalBests(bests);
  }
}

export function normalizePersonalBests(bests) {
  return {
    version: 1,
    fewestRounds: positiveOrNull(bests?.fewestRounds),
    mostParts: positiveOrNull(bests?.mostParts),
  };
}

export function recordPersonalBests(bests, summary, solo) {
  const next = normalizePersonalBests(bests);
  if (!solo) return next;

  if (Number.isInteger(summary?.partsCollected) && summary.partsCollected >= 0) {
    next.mostParts = next.mostParts === null
      ? summary.partsCollected
      : Math.max(next.mostParts, summary.partsCollected);
  }
  if (summary?.winnerOutcome === "win"
      && Number.isInteger(summary.rounds)
      && summary.rounds > 0) {
    next.fewestRounds = next.fewestRounds === null
      ? summary.rounds
      : Math.min(next.fewestRounds, summary.rounds);
  }
  return next;
}

export function createRunSummary() {
  return {
    rounds: 0,
    partsCollected: 0,
    damageTaken: 0,
    upgradesBought: 0,
    pushes: 0,
    livesUsed: 0,
    winnerOutcome: "pending",
  };
}

export function recordRunMessage(summary, text, ownName) {
  if (!text || !ownName) return summary;
  if (text.startsWith(`${ownName} grabs the `)) {
    summary.partsCollected++;
  }
  if (text.startsWith(`${ownName} takes `)) {
    const match = text.match(/^.+ takes (\d+) damage/);
    if (match) summary.damageTaken += Number(match[1]);
  }
  if (text.startsWith(`${ownName} pushes `)) {
    summary.pushes++;
  }
  return summary;
}

function positiveOrNull(value) {
  return Number.isInteger(value) && value >= 0 ? value : null;
}
