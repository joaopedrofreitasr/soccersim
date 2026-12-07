import type { LeaguePhaseDef } from './types';

/** Uma partida "posicional" de uma fase de pontos corridos: aponta para vagas (grupo, índice). */
export interface FixtureSlot {
  id: string;
  round: number; // 1-based
  home: [number, number];
  away: [number, number];
}

/** Método do círculo: gera as rodadas de um turno para `n` participantes (índices 0..n-1). */
export function roundRobinPairs(n: number): [number, number][][] {
  const arr: (number | null)[] = Array.from({ length: n }, (_, i) => i);
  if (n % 2 === 1) arr.push(null);
  const m = arr.length;
  const rounds: [number, number][][] = [];
  for (let r = 0; r < m - 1; r++) {
    const pairs: [number, number][] = [];
    for (let i = 0; i < m / 2; i++) {
      const a = arr[i];
      const b = arr[m - 1 - i];
      if (a === null || b === null) continue;
      // alterna mando para equilibrar jogos em casa/fora
      const swap = r % 2 === 1;
      pairs.push(swap ? [b, a] : [a, b]);
    }
    rounds.push(pairs);
    // rotaciona mantendo o primeiro fixo
    const last = arr.pop()!;
    arr.splice(1, 0, last);
  }
  return rounds;
}

export function generateLeagueFixtures(def: LeaguePhaseDef): FixtureSlot[] {
  const firstLeg: [[number, number], [number, number]][][] = [];

  if ((def.fixtures ?? 'roundRobin') === 'roundRobin') {
    const perGroup = def.groups.map((g) => roundRobinPairs(g.teams.length));
    const nRounds = Math.max(...perGroup.map((r) => r.length));
    for (let r = 0; r < nRounds; r++) {
      const round: [[number, number], [number, number]][] = [];
      perGroup.forEach((rounds, g) => {
        for (const [h, a] of rounds[r] ?? []) round.push([[g, h], [g, a]]);
      });
      firstLeg.push(round);
    }
  } else {
    // Cada time enfrenta todos os times dos outros grupos uma vez.
    const groupRounds = roundRobinPairs(def.groups.length);
    for (const pairing of groupRounds) {
      const k = Math.max(...pairing.flatMap(([x, y]) => [def.groups[x].teams.length, def.groups[y].teams.length]));
      for (let s = 0; s < k; s++) {
        const round: [[number, number], [number, number]][] = [];
        for (const [gx, gy] of pairing) {
          const nx = def.groups[gx].teams.length;
          const ny = def.groups[gy].teams.length;
          for (let i = 0; i < nx; i++) {
            const j = (i + s) % k;
            if (j >= ny) continue;
            const homeIsX = (i + s) % 2 === 0;
            round.push(homeIsX ? [[gx, i], [gy, j]] : [[gy, j], [gx, i]]);
          }
        }
        firstLeg.push(round);
      }
    }
  }

  const all = def.legs === 2 ? [...firstLeg, ...firstLeg.map((r) => r.map(([h, a]) => [a, h] as typeof h[]))] : firstLeg;
  const out: FixtureSlot[] = [];
  all.forEach((round, r) => {
    round.forEach(([h, a], n) => {
      out.push({ id: `${def.id}-${r + 1}-${n + 1}`, round: r + 1, home: h as [number, number], away: a as [number, number] });
    });
  });
  return out;
}
