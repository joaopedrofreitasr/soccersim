/** Gerador pseudoaleatório com semente (mulberry32). */
export type Rng = () => number;

export function createRng(seed: number = Date.now()): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Amostra de uma distribuição de Poisson (algoritmo de Knuth; ok para lambdas pequenos). */
export function poisson(lambda: number, rng: Rng): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng();
  } while (p > L && k < 15);
  return k - 1;
}

/**
 * Modelo de placar: gols de cada lado ~ Poisson, com média dependente da diferença
 * de força entre os times e de uma pequena vantagem de mando.
 */
export function expectedGoals(homeStrength: number, awayStrength: number, neutral = false): [number, number] {
  const diff = (homeStrength - awayStrength) / 100;
  const home = neutral ? 0 : 0.17;
  const lh = 1.22 * Math.exp(2.4 * diff + home);
  const la = 1.22 * Math.exp(-2.4 * diff - (neutral ? 0 : 0.05));
  return [lh, la];
}

export function simulateScore(hs: number, as: number, rng: Rng, neutral = false): [number, number] {
  const [lh, la] = expectedGoals(hs, as, neutral);
  return [poisson(lh, rng), poisson(la, rng)];
}

/** Pênaltis: praticamente 50/50, com leve vantagem para o time mais forte. */
export function simulatePenalties(hs: number, as: number, rng: Rng): 'home' | 'away' {
  const p = 0.5 + Math.max(-0.1, Math.min(0.1, (hs - as) / 200));
  return rng() < p ? 'home' : 'away';
}
