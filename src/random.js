// Seeded PRNG (mulberry32): the same seed always produces the same ledger.

export function createRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** Integer in [min, max], both inclusive. */
    int: (min, max) => (max <= min ? min : min + Math.floor(next() * (max - min + 1))),
    pick: (list) => list[Math.floor(next() * list.length)],
  };
}

export const MAX_SEED = 99999;
export const randomSeed = () => 1 + Math.floor(Math.random() * MAX_SEED);
