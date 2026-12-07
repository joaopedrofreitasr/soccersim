import {
  bracket, finalTie, groupsThenPlayoffs, seededPairs, snakeGroups, T, winner,
} from '../../engine/formats';
import type { CompetitionDef, TeamRef } from '../../engine/types';
import { TEAMS } from '../teams';
import { Z } from '../zones';
import { SERIE_A, SERIE_B, SERIE_C, SERIE_D } from './brasileirao';

const byStrength = (ids: string[]) => [...ids].sort((a, b) => TEAMS[b].strength - TEAMS[a].strength);

// ---------------- Copa do Brasil ----------------
/** Campeões regionais/nacionais que entram na 3ª fase (Nordeste, Verde, Sul-Sudeste, Centro-Oeste, Séries C e D). */
const CDB_SPECIAL = ['sport', 'paysandu', 'anapolis', 'avai', 'maringa', 'uberlandia'];
const specialSet = new Set(CDB_SPECIAL);
/** Os demais 102 clubes vêm das vagas estaduais: aqui, Séries B e C e os 64 mais fortes da Série D. */
const cdbBC = [...SERIE_B, ...SERIE_C].filter((id) => !specialSet.has(id));
const cdbRest = byStrength([...cdbBC, ...byStrength(SERIE_D).slice(0, 102 - cdbBC.length)]);
const cdbP2 = cdbRest.slice(0, 66); // entram na 2ª fase
const cdbP1 = cdbRest.slice(66); // 36 piores no ranking: 1ª fase

/** Pares "mais forte × mais fraco" de uma lista ordenada por força: o mais fraco joga em casa. */
const strongVsWeak = (ids: TeamRef[]): [TeamRef, TeamRef][] =>
  Array.from({ length: ids.length / 2 }, (_, i) => [ids[ids.length - 1 - i], ids[i]]);
const winners = (key: string, n: number) => Array.from({ length: n }, (_, i) => winner(`${key}-${i + 1}`));
const single = (key: string, name: string, pairs: [TeamRef, TeamRef][]) =>
  bracket(key, name, pairs, [{ name, key, legs: 1 }]);

const cdb1 = single('f1', '1ª fase', strongVsWeak(cdbP1.map(T)));
// 2ª fase: os 18 vencedores da 1ª enfrentam (em casa) os 18 mais fracos entre os que estreiam; os outros 48 se cruzam.
const p2New = cdbP2.map(T);
const cdb2 = single('f2', '2ª fase', [
  ...winners('f1', 18).map((w, i): [TeamRef, TeamRef] => [w, p2New[48 + i]]),
  ...strongVsWeak(p2New.slice(0, 48)),
]);
// 3ª fase: os 6 clubes com vaga especial estreiam fora de casa.
const w2 = winners('f2', 42);
const cdb3 = single('f3', '3ª fase', [
  ...CDB_SPECIAL.map((id, i): [TeamRef, TeamRef] => [w2[i], T(id)]),
  ...Array.from({ length: 18 }, (_, i): [TeamRef, TeamRef] => [w2[6 + 2 * i], w2[7 + 2 * i]]),
]);
const w3 = winners('f3', 24);
const cdb4 = single('f4', '4ª fase', Array.from({ length: 12 }, (_, i) => [w3[2 * i], w3[2 * i + 1]]));
// 5ª fase: entram os 20 clubes da Série A. Os 12 mais fortes enfrentam os classificados da 4ª fase; os outros 8 se cruzam.
const cdbA = byStrength(SERIE_A);
const w4 = winners('f4', 12);
const cdbKo = bracket(
  'mm',
  'Mata-mata',
  [
    ...cdbA.slice(0, 12).map((id, i): [TeamRef, TeamRef] => [w4[i], T(id)]),
    ...strongVsWeak(cdbA.slice(12).map(T)),
  ],
  [
    { name: '5ª fase', key: 'f5', legs: 2 },
    { name: 'Oitavas de final', key: 'of', legs: 2 },
    { name: 'Quartas de final', key: 'qf', legs: 2 },
    { name: 'Semifinal', key: 'sf', legs: 2 },
    { name: 'Final (jogo único)', key: 'final', legs: 1, neutral: true },
  ],
);

export const copaDoBrasil: CompetitionDef = {
  id: 'copa-do-brasil',
  name: 'Copa do Brasil',
  shortName: 'Copa do Brasil',
  category: 'copa',
  season: 2027,
  description:
    '128 clubes em 9 fases. Da 1ª à 4ª fase, jogo único (empate vai para os pênaltis); os 6 campeões regionais e das Séries C e D estreiam na 3ª fase e os 20 clubes da Série A, na 5ª. Da 5ª fase à semifinal, ida e volta; final em jogo único.',
  phases: [cdb1, cdb2, cdb3, cdb4, cdbKo],
  champion: finalTie(cdbKo),
  notes: [
    'O regulamento de 2027 ainda não detalha quantos clubes entram em cada fase: a divisão 36 / 66 / 6 / 20 é uma aproximação que fecha os 128 participantes.',
    'Confrontos definidos por força (sem sorteio). Vagas estaduais aproximadas pelos clubes das Séries B, C e D.',
  ],
};

// ---------------- Copa do Nordeste ----------------
const NORDESTE = byStrength([
  'bahia', 'vitoria', 'fortaleza', 'ceara', 'sport', 'nautico', 'santa-cruz', 'crb', 'csa', 'abc', 'america-rn',
  'botafogo-pb', 'confianca', 'sampaio-correa', 'altos', 'juazeirense',
]);

export const copaNordeste: CompetitionDef = groupsThenPlayoffs(
  {
    id: 'copa-do-nordeste',
    name: 'Copa do Nordeste',
    shortName: 'Nordestão',
    category: 'regional',
    season: 2027,
    description: '16 clubes em 2 grupos de 8; cada time enfrenta os 8 do outro grupo. Os 4 melhores de cada grupo vão às quartas (jogo único); semifinal em jogo único e final em ida e volta.',
    notes: ['Participantes aproximados (a fase preliminar não é simulada).'],
  },
  snakeGroups(NORDESTE, 2),
  1,
  [Z.next(1, 4, 'Quartas')],
  { perGroup: 4, fixtures: 'crossGroups', qualify: 8, legs: [1, 1, 2] },
);

// ---------------- Copa Verde ----------------
const VERDE = byStrength([
  'paysandu', 'remo', 'cuiaba', 'vila-nova', 'goias', 'amazonas', 'manaus', 'aguia-maraba', 'gama', 'capital-df',
  'operario-ms', 'mixto', 'rio-branco-es', 'porto-velho', 'trem', 'sao-raimundo-rr',
]);
const verdeKo = bracket('mm', 'Mata-mata', seededPairs(16, (s) => T(VERDE[s - 1])), [
  { name: 'Oitavas de final', key: 'of', legs: 1, drawWinner: 'away' },
  { name: 'Quartas de final', key: 'qf', legs: 1 },
  { name: 'Semifinal', key: 'sf', legs: 2 },
  { name: 'Final', key: 'final', legs: 2 },
]);

export const copaVerde: CompetitionDef = {
  id: 'copa-verde',
  name: 'Copa Verde',
  shortName: 'Copa Verde',
  category: 'regional',
  season: 2027,
  description: '16 clubes do Norte, Centro-Oeste e Espírito Santo em mata-mata. Oitavas e quartas em jogo único; semifinal e final em ida e volta.',
  phases: [verdeKo],
  champion: finalTie(verdeKo),
  notes: ['Participantes e chaveamento aproximados.'],
};
