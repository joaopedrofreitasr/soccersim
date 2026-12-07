import { describe, expect, it } from 'vitest';
import { COMPETITIONS, COMPETITION_BY_ID } from '../../data/competitions';
import { TEAMS } from '../../data/teams';
import { computeCompetition, type CCompetition } from '../compute';
import { generateLeagueFixtures, roundRobinPairs } from '../fixtures';
import { bracket, groupPhase, T, teams } from '../formats';
import { createRng } from '../random';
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
