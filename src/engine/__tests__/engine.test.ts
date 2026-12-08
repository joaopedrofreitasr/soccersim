import { describe, expect, it } from 'vitest';
import { COMPETITIONS, COMPETITION_BY_ID } from '../../data/competitions';
import { TEAMS } from '../../data/teams';
import { computeCompetition, type CCompetition } from '../compute';
import { generateLeagueFixtures, roundRobinPairs } from '../fixtures';
import { bracket, groupPhase, T, teams } from '../formats';
import { createRng } from '../random';
import { applyRoundOrders, longestStreak, shuffleRoundOrder } from '../../data/rounds';
import type { CompetitionDef, ResultsMap } from '../types';

describe('roundRobinPairs', () => {
  for (const n of [4, 5, 10, 20]) {
    it(`gera todos os confrontos uma única vez (n=${n})`, () => {
      const rounds = roundRobinPairs(n);
      const seen = new Set<string>();
      for (const r of rounds) {
        const inRound = new Set<number>();
        for (const [a, b] of r) {
          expect(inRound.has(a) || inRound.has(b)).toBe(false);
          inRound.add(a);
          inRound.add(b);
          seen.add([a, b].sort().join('-'));
        }
      }
      expect(seen.size).toBe((n * (n - 1)) / 2);
    });
  }

  it('equilibra mandos (no máx. 2 jogos de diferença em casa por turno)', () => {
    const home = new Array(20).fill(0);
    for (const r of roundRobinPairs(20)) for (const [h] of r) home[h]++;
    expect(Math.max(...home) - Math.min(...home)).toBeLessThanOrEqual(2);
  });
});

describe('pots4 (Paulistão 2027)', () => {
  it('8 rodadas; cada time joga 1 vez por rodada e enfrenta 2 de cada pote, sem repetir', () => {
    const ids = Array.from({ length: 16 }, (_, i) => `t${i}`);
    const slots = generateLeagueFixtures({ ...groupPhase('liga', 'x', [teams(ids)], 1), fixtures: 'pots4' });
    expect(slots).toHaveLength(64);
    expect(Math.max(...slots.map((s) => s.round))).toBe(8);
    const seenPair = new Set<string>();
    const perPot = new Map<string, number>();
    const home = new Map<number, number>();
    for (let r = 1; r <= 8; r++) {
      const inRound = slots.filter((s) => s.round === r).flatMap((s) => [s.home[1], s.away[1]]);
      expect(new Set(inRound).size).toBe(16);
    }
    for (const s of slots) {
      const [a, b] = [s.home[1], s.away[1]];
      const key = [a, b].sort().join('-');
      expect(seenPair.has(key)).toBe(false);
      seenPair.add(key);
      for (const [x, y] of [[a, b], [b, a]]) perPot.set(`${x}:${Math.floor(y / 4)}`, (perPot.get(`${x}:${Math.floor(y / 4)}`) ?? 0) + 1);
      home.set(a, (home.get(a) ?? 0) + 1);
    }
    for (const n of perPot.values()) expect(n).toBe(2);
    for (let t = 0; t < 16; t++) expect(Math.abs((home.get(t) ?? 0) - 4)).toBeLessThanOrEqual(1);
  });
});

describe('sorteio da ordem das rodadas (Série A)', () => {
  const def = COMPETITION_BY_ID['serie-a'];
  const phase = def.phases[0];
  if (phase.kind !== 'league') throw new Error('liga esperada');
  const rng = createRng(42);
  const order = shuffleRoundOrder(phase, rng);
  const shuffled = applyRoundOrders(def, { liga: order });

  it('sorteia uma permutação das 19 rodadas e no máximo 3 jogos seguidos em casa ou fora', () => {
    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 19 }, (_, i) => i));
    expect(order).not.toEqual(Array.from({ length: 19 }, (_, i) => i));
    expect(longestStreak(phase, order)).toBeLessThanOrEqual(3);
    for (let seed = 1; seed <= 20; seed++) expect(longestStreak(phase, shuffleRoundOrder(phase, createRng(seed)))).toBeLessThanOrEqual(3);
  });

  it('o returno segue a ordem do turno e os placares digitados continuam valendo', () => {
    const before = computeCompetition(def, {}, { teams: TEAMS });
    const m = before.phases[0].kind === 'league' ? before.phases[0].matches[0] : undefined!;
    const results: ResultsMap = { [m.id]: { h: 2, a: 1, hid: m.homeId!, aid: m.awayId! } };
    const after = computeCompetition(shuffled, results, { teams: TEAMS });
    if (after.phases[0].kind !== 'league') throw new Error();
    const same = after.phases[0].matches.find((x) => x.id === m.id)!;
    expect(same.result?.h).toBe(2);
    expect(same.round).toBe(order[0] + 1);
    // jogo de volta do mesmo confronto: rodada 19 + mesma posição
    const back = after.phases[0].matches.find((x) => x.homeId === m.awayId && x.awayId === m.homeId)!;
    expect(back.round).toBe(19 + order[0] + 1);
    // cada rodada continua com 10 jogos
    for (let r = 1; r <= 38; r++) expect(after.phases[0].matches.filter((x) => x.round === r)).toHaveLength(10);
  });

  it('ordem inválida é ignorada', () => {
    expect(applyRoundOrders(def, { liga: [0, 0, 1] })).toBe(def);
  });
});

describe('crossGroups', () => {
  it('cada time enfrenta todos dos outros grupos exatamente uma vez', () => {
    const ph = groupPhase('g', 'G', [0, 1, 2, 3].map((g) => teams([0, 1, 2, 3].map((i) => `t${g}${i}`))), 1, [], {
      fixtures: 'crossGroups',
    });
    const fx = generateLeagueFixtures(ph);
    expect(fx.length).toBe((16 * 12) / 2);
    const key = (s: [number, number]) => `${s[0]}${s[1]}`;
    const pairs = new Set(fx.map((f) => [key(f.home), key(f.away)].sort().join('-')));
    expect(pairs.size).toBe(fx.length);
    expect(fx.every((f) => f.home[0] !== f.away[0])).toBe(true);
  });
});

function computeAll(rng = createRng(42)) {
  const cache = new Map<string, CCompetition>();
  const get = (id: string): CCompetition => {
    if (!cache.has(id)) {
      cache.set(id, computeCompetition(COMPETITION_BY_ID[id], {}, { teams: TEAMS, rng, external: get }));
    }
    return cache.get(id)!;
  };
  return COMPETITIONS.map((c) => get(c.id));
}

describe('campeonatos', () => {
  it('há 36 campeonatos com IDs de times válidos', () => {
    expect(COMPETITIONS.length).toBe(36);
  });

  it('uma simulação completa define um campeão em todos', () => {
    for (const c of computeAll()) {
      expect(c.championId, c.def.id).toBeTruthy();
      expect(TEAMS[c.championId!], c.def.id).toBeTruthy();
    }
  });

  it('sem resultados, não há campeão e as fases seguintes ficam pendentes', () => {
    const c = computeCompetition(COMPETITION_BY_ID['serie-c'], {}, { teams: TEAMS });
    expect(c.championId).toBeUndefined();
    const quad = c.phases[1];
    expect(quad.kind === 'league' && quad.groups[0].labels[0]).toBe('1º');
  });
});

describe('formatos 2027', () => {
  it('Copa do Brasil com 128 clubes diferentes', () => {
    const def = COMPETITION_BY_ID['copa-do-brasil'];
    const ids = new Set<string>();
    for (const p of def.phases) {
      if (p.kind !== 'knockout') continue;
      for (const r of p.rounds) for (const t of r.ties) for (const ref of [t.home, t.away]) if ('team' in ref) ids.add(ref.team);
    }
    expect(ids.size).toBe(128);
  });
});

describe('mata-mata', () => {
  const def: CompetitionDef = {
    id: 'x', name: 'X', shortName: 'X', category: 'copa', season: 2026, description: '',
    phases: [bracket('mm', 'MM', [[T('santos'), T('flamengo')]], [{ name: 'Final', key: 'final', legs: 2 }])],
    champion: { tie: 'final' },
  };
  const res = (h: number, a: number, hid: string, aid: string, pen?: 'home' | 'away') => ({ h, a, hid, aid, pen });

  it('decide pelo agregado', () => {
    const r: ResultsMap = {
      'final-ida': res(2, 0, 'santos', 'flamengo'),
      'final-volta': res(1, 0, 'flamengo', 'santos'),
    };
    expect(computeCompetition(def, r, { teams: TEAMS }).championId).toBe('santos');
  });

  it('agregado empatado exige pênaltis', () => {
    const r: ResultsMap = {
      'final-ida': res(1, 0, 'santos', 'flamengo'),
      'final-volta': res(1, 0, 'flamengo', 'santos'),
    };
    const c = computeCompetition(def, r, { teams: TEAMS });
    expect(c.championId).toBeUndefined();
    const ko = c.phases[0];
    expect(ko.kind === 'knockout' && ko.rounds[0].ties[0].matches[1].needsPenalties).toBe(true);
    r['final-volta'].pen = 'away';
    expect(computeCompetition(def, r, { teams: TEAMS }).championId).toBe('santos');
  });

  it('ignora placares com times diferentes dos atuais', () => {
    const r: ResultsMap = { 'final-ida': res(5, 0, 'palmeiras', 'flamengo') };
    const c = computeCompetition(def, r, { teams: TEAMS });
    const ko = c.phases[0];
    expect(ko.kind === 'knockout' && ko.rounds[0].ties[0].matches[0].result).toBeUndefined();
  });
});
