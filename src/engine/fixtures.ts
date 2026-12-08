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
  } else if (def.fixtures === 'pots4') {
    // 16 times em 4 potes de 4 (índices 4p..4p+3). Cada time enfrenta 2 adversários de cada pote:
    // 6 rodadas entre potes diferentes (3 pareamentos de potes × 2) e 2 rodadas dentro do pote.
    const n = def.groups[0].teams.length;
    if (n !== 16) throw new Error(`pots4 exige 16 times (${def.id})`);
    const t = (pot: number, i: number): [number, number] => [0, pot * 4 + (((i % 4) + 4) % 4)];
    const potPairings = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]];
    potPairings.forEach((pairing, pi) => {
      for (const shift of [0, 1]) {
        const round: [[number, number], [number, number]][] = [];
        for (const [p, q] of pairing) {
          for (let i = 0; i < 4; i++) {
            // os jogos entre dois potes formam um ciclo p0-q1-p1-q2-…; orientá-lo em um sentido dá
            // exatamente 1 jogo em casa e 1 fora para cada time (o sentido alterna entre pareamentos)
            const pHome = (shift === 1) !== (pi % 2 === 1);
            round.push(pHome ? [t(p, i), t(q, i + shift)] : [t(q, i + shift), t(p, i)]);
          }
        }
        firstLeg.push(round);
      }
    });
    // dentro do pote: ciclo 0-1-2-3-0 dividido em duas rodadas
    for (const start of [0, 1]) {
      const round: [[number, number], [number, number]][] = [];
      for (let p = 0; p < 4; p++) {
        // ciclo orientado: cada time recebe um jogo e visita no outro
        for (const i of [start, start + 2]) round.push(p % 2 === 0 ? [t(p, i), t(p, i + 1)] : [t(p, i + 1), t(p, i)]);
      }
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
  const nFirst = firstLeg.length;
  const order = validRoundOrder(def.roundOrder, nFirst) ? def.roundOrder : undefined;
  // rodada em que a rodada original `r` é disputada (o returno segue a mesma ordem do turno)
  const playedAt = (r: number) => (order ? Math.floor(r / nFirst) * nFirst + order[r % nFirst] : r);
  const out: FixtureSlot[] = [];
  all.forEach((round, r) => {
    round.forEach(([h, a], n) => {
      out.push({ id: `${def.id}-${r + 1}-${n + 1}`, round: playedAt(r) + 1, home: h as [number, number], away: a as [number, number] });
    });
  });
  return out.sort((x, y) => x.round - y.round);
}

/** Uma permutação de 0..n-1. */
export function validRoundOrder(order: unknown, n: number): order is number[] {
  if (!Array.isArray(order) || order.length !== n) return false;
  const seen = new Set(order);
  return seen.size === n && order.every((x) => Number.isInteger(x) && x >= 0 && x < n);
}
