/** Повторим генератор: един и същ номер на варианта дава един и същ изпит. */
export interface Rng {
  next: () => number;
  /** Цяло число от min до max включително */
  int: (min: number, max: number) => number;
  chance: (p: number) => boolean;
  pick: <T>(items: readonly T[]) => T;
  shuffle: <T>(items: readonly T[]) => T[];
  /** n различни елемента */
  sample: <T>(items: readonly T[], n: number) => T[];
}

export function createRng(seed: number): Rng {
  let a = (Math.imul(seed, 2654435761) ^ 0x9e3779b9) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const shuffle = <T,>(items: readonly T[]): T[] => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = int(0, i);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return {
    next,
    int,
    chance: (p) => next() < p,
    pick: (items) => {
      if (items.length === 0) throw new Error('Празен списък за избор');
      return items[int(0, items.length - 1)];
    },
    shuffle,
    sample: (items, n) => {
      if (items.length < n) throw new Error(`Нужни са ${n} елемента, а има ${items.length}`);
      return shuffle(items).slice(0, n);
    },
  };
}

export const MAX_SEED = 999_999;
export const randomSeed = (): number => 1 + Math.floor(Math.random() * MAX_SEED);
