import { computeCompetition, type CCompetition, type ComputeOptions } from './compute';
import { createRng, type Rng } from './random';
import type { CompetitionDef, ResultsMap } from './types';

export interface Probabilities {
  runs: number;
  /** Contagem de títulos por time. */
  champion: Record<string, number>;
  /** phaseId → teamId → contagem por posição final dentro do grupo (índice 0 = 1º). */
  positions: Record<string, Record<string, number[]>>;
  /** roundId → teamId → quantas vezes o time chegou a esta rodada do mata-mata. */
  reached: Record<string, Record<string, number>>;
}

export function emptyProbabilities(): Probabilities {
  return { runs: 0, champion: {}, positions: {}, reached: {} };
}

export function accumulate(acc: Probabilities, c: CCompetition) {
  acc.runs++;
  if (c.championId) acc.champion[c.championId] = (acc.champion[c.championId] ?? 0) + 1;
  for (const p of c.phases) {
    if (p.kind === 'league') {
      const byTeam = (acc.positions[p.def.id] ??= {});
      for (const g of p.groups) {
        g.rows.forEach((r, i) => {
          if (r.id.startsWith('?')) return;
          const arr = (byTeam[r.id] ??= new Array(g.rows.length).fill(0));
          arr[i]++;
        });
      }
    } else {
      for (const r of p.rounds) {
        const byTeam = (acc.reached[r.def.id] ??= {});
        for (const t of r.ties) {
          for (const id of [t.homeId, t.awayId]) if (id) byTeam[id] = (byTeam[id] ?? 0) + 1;
        }
      }
    }
  }
}

/**
 * Executa `runs` simulações completas do campeonato a partir dos resultados já preenchidos.
 * `makeExternal` cria, para cada execução, o acesso a campeonatos dependentes (com a mesma RNG).
 */
export function runMonteCarlo(
  def: CompetitionDef,
  results: ResultsMap,
  opts: Omit<ComputeOptions, 'rng' | 'external'> & {
    runs: number;
    seed?: number;
    makeExternal?: (rng: Rng) => ComputeOptions['external'];
    acc?: Probabilities;
  },
): Probabilities {
  const acc = opts.acc ?? emptyProbabilities();
  const rng = createRng(opts.seed ?? (Math.random() * 2 ** 32) >>> 0);
  for (let i = 0; i < opts.runs; i++) {
    const c = computeCompetition(def, results, { teams: opts.teams, rng, external: opts.makeExternal?.(rng) });
    accumulate(acc, c);
  }
  return acc;
}
