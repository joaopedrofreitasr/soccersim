/**
 * Construtores de formatos comuns, para deixar as definições dos campeonatos curtas.
 */
import type {
  CompetitionDef, GroupDef, KnockoutPhaseDef, KnockoutRoundDef, LeaguePhaseDef, TeamRef, Zone,
} from './types';

export const T = (id: string): TeamRef => ({ team: id });
export const teams = (ids: string[]): TeamRef[] => ids.map(T);
export const pos = (phase: string, p: number, group = 0): TeamRef => ({ phase, group, pos: p });
export const overall = (phase: string, n: number): TeamRef => ({ phase, overall: n });
export const best = (phase: string, bestOf: number, rank: number): TeamRef => ({ phase, bestOf, rank });
export const winner = (tie: string): TeamRef => ({ tie });
export const loser = (tie: string): TeamRef => ({ tie, loser: true });

export const GROUP_NAMES = 'ABCDEFGHIJKLMNOP'.split('').map((l) => `Grupo ${l}`);

/** Ordem de chaveamento padrão (1×N, ...) para N potência de 2: [1,8,4,5,2,7,3,6] para N=8. */
export function bracketOrder(n: number): number[] {
  let seeds = [1];
  while (seeds.length < n) {
    const m = seeds.length * 2;
    seeds = seeds.flatMap((s) => [s, m + 1 - s]);
  }
  return seeds;
}

/**
 * Confrontos da primeira rodada de um mata-mata a partir de cabeças de chave.
 * Retorna pares [pior campanha, melhor campanha]: o melhor decide em casa / tem vantagem.
 */
export function seededPairs(n: number, seed: (s: number) => TeamRef): [TeamRef, TeamRef][] {
  const order = bracketOrder(n);
  const pairs: [TeamRef, TeamRef][] = [];
  for (let i = 0; i < order.length; i += 2) pairs.push([seed(order[i + 1]), seed(order[i])]);
  return pairs;
}

export interface RoundSpec {
  name: string;
  /** Prefixo dos IDs dos confrontos (ex.: "qf"). */
  key: string;
  legs: 1 | 2;
  drawWinner?: 'home' | 'away';
  neutral?: boolean;
}

/**
 * Monta um mata-mata: a primeira rodada usa `entrants` (pares [mandante/ida, visitante/volta]);
 * as rodadas seguintes cruzam os vencedores de confrontos consecutivos.
 */
export function bracket(id: string, name: string, entrants: [TeamRef, TeamRef][], specs: RoundSpec[]): KnockoutPhaseDef {
  const rounds: KnockoutRoundDef[] = [];
  let prev: string[] = [];
  specs.forEach((spec, ri) => {
    const pairs: [TeamRef, TeamRef][] =
      ri === 0
        ? entrants
        : // O vencedor do confronto "de cima" (melhor semeado) decide em casa / joga a volta em casa.
          Array.from({ length: prev.length / 2 }, (_, i) => [{ tie: prev[2 * i + 1] }, { tie: prev[2 * i] }]);
    const ties = pairs.map(([home, away], i) => ({
      id: pairs.length === 1 ? spec.key : `${spec.key}-${i + 1}`,
      home,
      away,
      legs: spec.legs,
      drawWinner: spec.drawWinner,
      neutral: spec.neutral,
    }));
    rounds.push({ id: `${id}-${spec.key}`, name: spec.name, ties });
    prev = ties.map((t) => t.id);
  });
  return { kind: 'knockout', id, name, rounds };
}

/** Último confronto de um mata-mata (normalmente a final). */
export function finalTie(ko: KnockoutPhaseDef): TeamRef {
  const last = ko.rounds[ko.rounds.length - 1];
  return { tie: last.ties[0].id };
}

export function leaguePhase(
  id: string, name: string, teamRefs: TeamRef[], legs: 1 | 2, zones: Zone[] = [],
): LeaguePhaseDef {
  return { kind: 'league', id, name, groups: [{ name: 'Classificação', teams: teamRefs }], legs, zones };
}

export function groupPhase(
  id: string, name: string, groups: TeamRef[][], legs: 1 | 2, zones: Zone[] = [],
  extra: Partial<LeaguePhaseDef> = {},
): LeaguePhaseDef {
  const gs: GroupDef[] = groups.map((t, i) => ({ name: GROUP_NAMES[i], teams: t }));
  return { kind: 'league', id, name, groups: gs, legs, zones, ...extra };
}

/** Divide uma lista em `n` grupos sequenciais ("potes" simplificados). */
export function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Distribui em serpentina (1º no A, 2º no B, ..., depois volta) para grupos equilibrados. */
export function snakeGroups<T>(list: T[], nGroups: number): T[][] {
  const out: T[][] = Array.from({ length: nGroups }, () => []);
  list.forEach((x, i) => {
    const row = Math.floor(i / nGroups);
    const col = i % nGroups;
    out[row % 2 === 0 ? col : nGroups - 1 - col].push(x);
  });
  return out;
}

// ---------------------------------------------------------------------------
// Modelos de campeonatos completos
// ---------------------------------------------------------------------------

type Base = Pick<CompetitionDef, 'id' | 'name' | 'shortName' | 'category' | 'season' | 'uf' | 'description' | 'notes'>;

/** Pontos corridos puro (campeão = 1º colocado). */
export function pointsLeague(base: Base, teamIds: string[], legs: 1 | 2, zones: Zone[]): CompetitionDef {
  const ph = leaguePhase('liga', 'Pontos corridos', teams(teamIds), legs, zones);
  return { ...base, phases: [ph], champion: pos('liga', 1) };
}

export interface PlayoffOpts {
  /** Quantos se classificam ao mata-mata (2, 4, 8 ou 16). */
  qualify: 2 | 4 | 8 | 16;
  /** Número de jogos de cada rodada do mata-mata, da primeira até a final. */
  legs: (1 | 2)[];
  /** Melhor campanha avança com empate (sem pênaltis) nas fases antes da final. */
  drawAdvantage?: boolean;
  /** Vantagem do empate também na final. */
  drawAdvantageFinal?: boolean;
}

const ROUND_NAMES: Record<number, [string, string]> = {
  32: ['16-avos de final', 'r32'],
  16: ['Oitavas de final', 'of'],
  8: ['Quartas de final', 'qf'],
  4: ['Semifinal', 'sf'],
  2: ['Final', 'final'],
};

export function playoffSpecs(qualify: number, opts: PlayoffOpts): RoundSpec[] {
  const specs: RoundSpec[] = [];
  let n = qualify;
  let i = 0;
  while (n >= 2) {
    const [name, key] = ROUND_NAMES[n];
    const isFinal = n === 2;
    specs.push({
      name,
      key,
      legs: opts.legs[i] ?? 2,
      // a vantagem do empate só é garantida na 1ª rodada, quando a melhor campanha é conhecida
      drawWinner: (isFinal ? opts.drawAdvantageFinal : opts.drawAdvantage && i === 0) ? 'away' : undefined,
    });
    n /= 2;
    i++;
  }
  return specs;
}

/**
 * Fase de liga (um grupo) + mata-mata entre os primeiros, cruzando 1º×último classificado etc.
 * Com `drawAdvantage`, a melhor campanha avança com empate na 1ª rodada do mata-mata.
 */
export function leagueThenPlayoffs(
  base: Base, teamIds: string[], legs: 1 | 2, zones: Zone[], opts: PlayoffOpts,
): CompetitionDef {
  const lg = leaguePhase('liga', '1ª fase', teams(teamIds), legs, zones);
  const ko = bracket('mm', 'Mata-mata', seededPairs(opts.qualify, (s) => pos('liga', s)), playoffSpecs(opts.qualify, opts));
  return { ...base, phases: [lg, ko], champion: finalTie(ko) };
}

/** Grupos + mata-mata com cruzamento entre grupos (1º A × 2º B ...). */
export function groupsThenPlayoffs(
  base: Base,
  groups: string[][],
  legs: 1 | 2,
  zones: Zone[],
  opts: PlayoffOpts & { perGroup: number; fixtures?: 'roundRobin' | 'crossGroups'; overallZones?: Zone[] },
): CompetitionDef {
  const gp = groupPhase('grupos', '1ª fase', groups.map(teams), legs, zones, {
    fixtures: opts.fixtures,
    overallZones: opts.overallZones,
    showOverall: !!opts.overallZones,
  });
  const nG = groups.length;
  // Semeia: todos os 1ºs (por campanha), depois todos os 2ºs etc.
  const seed = (s: number): TeamRef => {
    const place = Math.ceil(s / nG);
    const rank = s - (place - 1) * nG;
    return best('grupos', place, rank);
  };
  const qualify = (nG * opts.perGroup) as PlayoffOpts['qualify'];
  const ko = bracket('mm', 'Mata-mata', seededPairs(qualify, seed), playoffSpecs(qualify, opts));
  return { ...base, phases: [gp, ko], champion: finalTie(ko) };
}
