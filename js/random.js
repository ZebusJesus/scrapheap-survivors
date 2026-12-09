// A tiny "seeded" random number generator. Given the same seed it always
// gives the same numbers in the same order. That's useful twice over:
// - the renderer's dirt and junk look the same every frame (no flicker)
// - a random junkyard can be rebuilt exactly from its seed number
//
// It returns a function: call it to get the next number from 0 up to 1,
// just like Math.random().
export function seededRandom(seed) {
  let s = Math.floor(seed) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
