/**
 * Ordem das rodadas sorteada pelo usuário (salva no navegador), para campeonatos de pontos corridos.
 * Só muda em qual rodada cada jogo acontece: os IDs dos jogos (e os placares já digitados) não mudam.
 */
import { generateLeagueFixtures, validRoundOrder } from '../engine/fixtures';
import type { CompetitionDef, LeaguePhaseDef } from '../engine/types';

/** Campeonatos com o botão de sortear a ordem das rodadas. */
export const ROUND_SHUFFLE_COMPS = new Set(['serie-a']);

/** compId → phaseId → ordem (roundOrder). */
export type RoundOrders = Record<string, Record<string, number[]>>;

const KEY = 'soccersim:v1:rounds';
export const ROUNDS_EVENT = 'soccersim:rounds';
let memory: RoundOrders | null = null;

export function loadRoundOrders(): RoundOrders {
  if (memory) return memory;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (raw && typeof raw === 'object') return raw as RoundOrders;
  } catch {
    // ignora dados corrompidos
  }
  return {};
}

/** Salva (ou apaga, com `null`) a ordem das rodadas de um campeonato. */
export function saveRoundOrders(compId: string, orders: Record<string, number[]> | null) {
  const all = { ...loadRoundOrders() };
  if (orders && Object.keys(orders).length) all[compId] = orders;
  else delete all[compId];
  memory = null;
  try {
    if (Object.keys(all).length) localStorage.setItem(KEY, JSON.stringify(all));
    else localStorage.removeItem(KEY);
  } catch {
    memory = all;
  }
  window.dispatchEvent(new CustomEvent(ROUNDS_EVENT));
}

/** Fases que podem ter a ordem sorteada: pontos corridos em grupo único com tabela todos contra todos. */
export const shufflablePhases = (def: CompetitionDef): LeaguePhaseDef[] =>
  def.phases.filter(
    (p): p is LeaguePhaseDef => p.kind === 'league' && p.groups.length === 1 && (p.fixtures ?? 'roundRobin') === 'roundRobin',
  );

const firstLegRounds = (p: LeaguePhaseDef) => {
  const n = p.groups[0].teams.length;
  return n % 2 === 0 ? n - 1 : n;
};

export function applyRoundOrders(def: CompetitionDef, orders: Record<string, number[]> | undefined): CompetitionDef {
  if (!orders) return def;
  let changed = false;
  const phases = def.phases.map((p) => {
    const order = orders[p.id];
    if (p.kind !== 'league' || !shufflablePhases({ ...def, phases: [p] }).length) return p;
    if (!validRoundOrder(order, firstLegRounds(p))) return p;
    changed = true;
    return { ...p, roundOrder: order };
  });
  return changed ? { ...def, phases } : def;
}

/** Maior sequência de jogos seguidos em casa ou fora de algum time, com uma dada ordem de rodadas. */
export function longestStreak(phase: LeaguePhaseDef, order?: number[]): number {
  const slots = generateLeagueFixtures({ ...phase, roundOrder: order });
  const byTeam = new Map<number, { round: number; home: boolean }[]>();
  for (const s of slots) {
    for (const [i, home] of [[s.home[1], true], [s.away[1], false]] as const) {
      if (!byTeam.has(i)) byTeam.set(i, []);
      byTeam.get(i)!.push({ round: s.round, home });
    }
  }
  let worst = 0;
  for (const games of byTeam.values()) {
    games.sort((a, b) => a.round - b.round);
    let run = 0;
    games.forEach((g, k) => {
      run = k > 0 && games[k - 1].home === g.home ? run + 1 : 1;
      worst = Math.max(worst, run);
    });
  }
  return worst;
}

/** Mando de cada time em cada rodada original do turno: homeAt[r][time] = joga em casa. */
function homeTable(phase: LeaguePhaseDef, n: number): boolean[][] {
  const table = Array.from({ length: n }, () => [] as boolean[]);
  for (const s of generateLeagueFixtures({ ...phase, legs: 1, roundOrder: undefined })) {
    table[s.round - 1][s.home[1]] = true;
    table[s.round - 1][s.away[1]] = false;
  }
  return table;
}

/** Penalidade das sequências com mais de 2 jogos seguidos em casa ou fora (turno + returno espelhado). */
function streakCost(homeAt: boolean[][], order: number[], legs: number): number {
  const n = order.length;
  const byPos: number[] = [];
  order.forEach((pos, r) => (byPos[pos] = r));
  const teams = homeAt[0].length;
  let cost = 0;
  for (let t = 0; t < teams; t++) {
    let prev: boolean | undefined;
    let run = 0;
    for (let k = 0; k < n * legs; k++) {
      const h = homeAt[byPos[k % n]][t];
      if (h === undefined) continue; // folga (número ímpar de times)
      const home = k < n ? h : !h;
      run = home === prev ? run + 1 : 1;
      prev = home;
      if (run > 2) cost += run - 2;
    }
  }
  return cost;
}

/**
 * Sorteia uma nova ordem para as rodadas do turno (o returno segue a mesma ordem, como no Brasileirão).
 * Depois do sorteio, troca rodadas de lugar enquanto isso diminuir as sequências de 3+ jogos seguidos em
 * casa ou fora — a ordem continua aleatória, mas a tabela fica equilibrada.
 */
export function shuffleRoundOrder(phase: LeaguePhaseDef, random: () => number = Math.random): number[] {
  const n = firstLegRounds(phase);
  const homeAt = homeTable(phase, n);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  let cost = streakCost(homeAt, order, phase.legs);
  for (let it = 0; it < 6000 && cost > 0; it++) {
    const a = Math.floor(random() * n);
    const b = Math.floor(random() * n);
    if (a === b) continue;
    [order[a], order[b]] = [order[b], order[a]];
    const next = streakCost(homeAt, order, phase.legs);
    if (next <= cost) cost = next;
    else [order[a], order[b]] = [order[b], order[a]];
  }
  return order;
}
