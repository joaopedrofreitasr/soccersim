import { bracket, chunk, finalTie, groupPhase, leaguePhase, pointsLeague, pos, teams } from '../../engine/formats';
import type { CompetitionDef, TeamRef } from '../../engine/types';
import { TEAMS, teamsOfState } from '../teams';
import { Z } from '../zones';

export const SERIE_A = [
  'flamengo', 'palmeiras', 'cruzeiro', 'mirassol', 'fluminense', 'botafogo', 'bahia', 'sao-paulo', 'corinthians',
  'bragantino', 'atletico-mg', 'vasco', 'gremio', 'internacional', 'santos', 'vitoria', 'athletico-pr', 'coritiba',
  'chapecoense', 'remo',
];

export const SERIE_B = [
  'ceara', 'fortaleza', 'juventude', 'sport', 'america-mg', 'athletic', 'atletico-go', 'avai', 'botafogo-sp', 'crb',
  'criciuma', 'cuiaba', 'goias', 'novorizontino', 'operario-pr', 'vila-nova', 'londrina', 'nautico', 'ponte-preta',
  'sao-bernardo',
];

export const SERIE_C = [
  'amazonas', 'paysandu', 'ferroviaria', 'volta-redonda', 'abc', 'botafogo-pb', 'brusque', 'caxias', 'csa', 'figueirense',
  'floresta', 'guarani', 'itabaiana', 'maringa', 'retro', 'ypiranga-rs', 'barra-sc', 'santa-cruz', 'inter-limeira',
  'maranhao',
];

export const buildSerieA = (ids: string[]): CompetitionDef =>
  pointsLeague(
    {
      id: 'serie-a',
      name: 'Campeonato Brasileiro Série A',
      shortName: 'Série A',
      category: 'nacional',
      season: 2026,
      description: '20 clubes em pontos corridos, turno e returno (38 rodadas).',
    },
    ids,
    2,
    [Z.libertadores(1, 4), Z.preLib(5, 6), Z.sula(7, 12), Z.rebaixa(17, 20)],
  );

export const buildSerieB = (ids: string[]): CompetitionDef =>
  pointsLeague(
    {
      id: 'serie-b',
      name: 'Campeonato Brasileiro Série B',
      shortName: 'Série B',
      category: 'nacional',
      season: 2026,
      description: '20 clubes em pontos corridos, turno e returno. Os 4 primeiros sobem; os 4 últimos caem.',
    },
    ids,
    2,
    [Z.acesso(1, 4), Z.rebaixa(17, 20)],
  );

export const serieA = buildSerieA(SERIE_A);
export const serieB = buildSerieB(SERIE_B);

const cFirst = leaguePhase('liga', '1ª fase', teams(SERIE_C), 1, [Z.next(1, 8, '2ª fase'), Z.rebaixa(17, 20)]);
const cSecond = groupPhase(
  'quad',
  '2ª fase',
  [
    [pos('liga', 1), pos('liga', 4), pos('liga', 5), pos('liga', 8)],
    [pos('liga', 2), pos('liga', 3), pos('liga', 6), pos('liga', 7)],
  ],
  2,
  [Z.final(1, 1, 'Final + acesso'), Z.acesso(2, 2)],
);
const cFinal = bracket('final', 'Final', [[pos('quad', 1, 1), pos('quad', 1, 0)]], [{ name: 'Final', key: 'final', legs: 2 }]);

export const serieC: CompetitionDef = {
  id: 'serie-c',
  name: 'Campeonato Brasileiro Série C',
  shortName: 'Série C',
  category: 'nacional',
  season: 2026,
  description: '1ª fase em turno único com 20 clubes; os 8 melhores formam dois quadrangulares (ida e volta). Os 2 primeiros de cada grupo sobem e os líderes decidem o título.',
  phases: [cFirst, cSecond, cFinal],
  champion: finalTie(cFinal),
  notes: ['Lista de participantes aproximada — confira e ajuste em src/data/competitions/brasileirao.ts.'],
};

// ---------------- Série D ----------------
// 64 clubes em 16 grupos regionais. Os participantes são derivados automaticamente dos
// estaduais (clubes fora das Séries A, B e C), com uma cota por estado.
const REGION_ORDER: [string, number][] = [
  ['AM', 2], ['RR', 1], ['AC', 2], ['RO', 2], ['PA', 3], ['AP', 1], ['TO', 2],
  ['MA', 2], ['PI', 2], ['CE', 3], ['RN', 2], ['PB', 2], ['PE', 3], ['AL', 2], ['SE', 2], ['BA', 3],
  ['MT', 2], ['MS', 2], ['GO', 3], ['DF', 2],
  ['MG', 4], ['ES', 2], ['RJ', 3], ['SP', 3],
  ['PR', 3], ['SC', 3], ['RS', 3],
];
const ABC = new Set([...SERIE_A, ...SERIE_B, ...SERIE_C]);
export const SERIE_D = REGION_ORDER.flatMap(([uf, n]) =>
  teamsOfState(uf).filter((id) => !ABC.has(id)).slice(0, n),
);

const dGroups = groupPhase('grupos', '1ª fase', chunk(SERIE_D, 4).map(teams), 2, [Z.next(1, 2, '2ª fase')]);
// Mata-mata regionalizado: 1º do grupo X enfrenta o 2º do grupo vizinho.
const dEntrants: [TeamRef, TeamRef][] = [];
for (let g = 0; g < 16; g += 2) {
  dEntrants.push([pos('grupos', 2, g + 1), pos('grupos', 1, g)]);
  dEntrants.push([pos('grupos', 2, g), pos('grupos', 1, g + 1)]);
}
const dKo = bracket('mm', 'Mata-mata', dEntrants, [
  { name: '2ª fase', key: 'f2', legs: 2 },
  { name: 'Oitavas de final', key: 'of', legs: 2 },
  { name: 'Quartas de final (acesso)', key: 'qf', legs: 2 },
  { name: 'Semifinal', key: 'sf', legs: 2 },
  { name: 'Final', key: 'final', legs: 2 },
]);

export const serieD: CompetitionDef = {
  id: 'serie-d',
  name: 'Campeonato Brasileiro Série D',
  shortName: 'Série D',
  category: 'nacional',
  season: 2026,
  description: '64 clubes em 16 grupos regionais de 4 (ida e volta). Os 2 melhores de cada grupo vão ao mata-mata; os vencedores das quartas sobem para a Série C.',
  phases: [dGroups, dKo],
  champion: finalTie(dKo),
  notes: [
    'Formato simplificado (64 clubes). Participantes derivados dos estaduais — edite a lista em src/data/competitions/brasileirao.ts.',
  ],
};

// Garante que todos os IDs existem (falha cedo em desenvolvimento).
for (const id of [...SERIE_A, ...SERIE_B, ...SERIE_C, ...SERIE_D]) if (!TEAMS[id]) throw new Error(`Time inexistente: ${id}`);

