import {
  bracket, finalTie, groupsThenPlayoffs, seededPairs, snakeGroups, T, winner,
} from '../../engine/formats';
import type { CompetitionDef, TeamRef } from '../../engine/types';
import { TEAMS } from '../teams';
import { Z } from '../zones';
import { SERIE_A, SERIE_B, SERIE_C, SERIE_D } from './brasileirao';

const byStrength = (ids: string[]) => [...ids].sort((a, b) => TEAMS[b].strength - TEAMS[a].strength);

// ---------------- Copa do Brasil ----------------
/** Clubes que entram direto na 3ª fase (Libertadores, campeões da Série B, Copa do Nordeste, Copa Verde...). */
const CDB_DIRECT = [
  'flamengo', 'palmeiras', 'cruzeiro', 'mirassol', 'fluminense', 'botafogo', 'bahia', 'corinthians', 'sao-paulo',
  'vasco', 'coritiba', 'paysandu',
];
const directSet = new Set(CDB_DIRECT);
const others = [...SERIE_A, ...SERIE_B, ...SERIE_C].filter((id) => !directSet.has(id));
const fromD = byStrength(SERIE_D).slice(0, 80 - others.length);
const firstPhase = byStrength([...others, ...fromD]);
const pot1 = firstPhase.slice(0, 40);
const pot2 = firstPhase.slice(40);
// Pote 1 (melhor ranqueado) joga fora e avança com empate.
const f1Pairs: [TeamRef, TeamRef][] = pot1.map((id, i) => [T(pot2[(i * 7) % 40]), T(id)]);
const f1 = bracket('f1', '1ª fase', f1Pairs, [{ name: '1ª fase', key: 'f1', legs: 1, drawWinner: 'away' }]);
const f2Pairs: [TeamRef, TeamRef][] = Array.from({ length: 20 }, (_, i) => [winner(`f1-${2 * i + 1}`), winner(`f1-${2 * i + 2}`)]);
const f2 = bracket('f2', '2ª fase', f2Pairs, [{ name: '2ª fase', key: 'f2', legs: 1 }]);
const f3Pairs: [TeamRef, TeamRef][] = [
  ...CDB_DIRECT.map((id, i): [TeamRef, TeamRef] => [winner(`f2-${i + 1}`), T(id)]),
  ...Array.from({ length: 4 }, (_, i): [TeamRef, TeamRef] => [winner(`f2-${13 + 2 * i}`), winner(`f2-${14 + 2 * i}`)]),
];
const cdbKo = bracket('mm', 'Mata-mata', f3Pairs, [
  { name: '3ª fase', key: 'f3', legs: 2 },
  { name: 'Oitavas de final', key: 'of', legs: 2 },
  { name: 'Quartas de final', key: 'qf', legs: 2 },
  { name: 'Semifinal', key: 'sf', legs: 2 },
  { name: 'Final', key: 'final', legs: 2 },
]);

export const copaDoBrasil: CompetitionDef = {
  id: 'copa-do-brasil',
  name: 'Copa do Brasil',
  shortName: 'Copa do Brasil',
  category: 'copa',
  season: 2026,
  description: '92 clubes. 1ª e 2ª fases em jogo único (na 1ª, o visitante melhor ranqueado avança com empate); da 3ª fase em diante, ida e volta. 12 clubes entram direto na 3ª fase.',
  phases: [f1, f2, cdbKo],
  champion: finalTie(cdbKo),
  notes: ['Chaveamento definido por força (não por sorteio) e participantes aproximados.'],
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
    season: 2026,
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
  season: 2026,
  description: '16 clubes do Norte, Centro-Oeste e Espírito Santo em mata-mata. Oitavas e quartas em jogo único; semifinal e final em ida e volta.',
  phases: [verdeKo],
  champion: finalTie(verdeKo),
  notes: ['Participantes e chaveamento aproximados.'],
};
