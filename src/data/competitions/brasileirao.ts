import { bracket, chunk, finalTie, groupPhase, leaguePhase, loser, pos, teams } from '../../engine/formats';
import type { CompetitionDef, KnockoutPhaseDef, TeamRef } from '../../engine/types';
import { TEAMS } from '../teams';
import { Z } from '../zones';

const SEASON = 2027;

// Participantes de 2027, definidos ao fim da temporada de 2026.
export const SERIE_A = [
  'flamengo', 'palmeiras', 'cruzeiro', 'mirassol', 'fluminense', 'bahia', 'sao-paulo', 'corinthians', 'bragantino',
  'atletico-mg', 'vasco', 'gremio', 'santos', 'vitoria', 'athletico-pr', 'coritiba',
  // promovidos da Série B 2026
  'novorizontino', 'juventude', 'vila-nova', 'fortaleza',
];

export const SERIE_B = [
  'athletic', 'atletico-go', 'botafogo-sp', 'ceara', 'crb', 'criciuma', 'cuiaba', 'goias', 'nautico', 'operario-pr',
  'sao-bernardo', 'sport',
  // rebaixados da Série A 2026
  'botafogo', 'internacional', 'remo', 'chapecoense',
  // promovidos da Série C 2026
  'maringa', 'santa-cruz', 'ferroviaria', 'inter-limeira',
];

export const SERIE_C = [
  'amazonas', 'anapolis', 'barra-sc', 'botafogo-pb', 'brusque', 'caxias', 'figueirense', 'floresta', 'guarani',
  'ituano', 'maranhao', 'paysandu', 'volta-redonda', 'ypiranga-rs',
  // rebaixados da Série B 2026
  'avai', 'londrina', 'america-mg', 'ponte-preta',
  // promovidos da Série D 2026
  'uberlandia', 'asa', 'abc', 'gama', 'goiatuba', 'nacional-am',
];

/**
 * Série D 2027: 96 clubes em 16 grupos regionais de 6 (a ordem da lista define os grupos, de 6 em 6).
 * Lista montada a partir das vagas divulgadas pelas federações; estados sem confirmação completa foram
 * preenchidos com os clubes mais prováveis.
 */
export const SERIE_D = [
  // A — Norte
  'manaus', 'princesa-solimoes', 'bare', 'gas', 'humaita-ac', 'santa-cruz-ac',
  // B — Norte / Centro-Oeste
  'rio-branco-ac', 'rondoniense', 'guapore', 'porto-velho', 'mixto', 'luverdense',
  // C — Norte
  'aguia-maraba', 'tuna-luso', 'cameta', 'trem', 'ypiranga-ap', 'tocantinopolis',
  // D — Norte / Nordeste
  'uniao-to', 'iape', 'moto-club', 'sampaio-correa', 'imperatriz', 'river-pi',
  // E — Nordeste
  'fluminense-pi', 'altos', 'horizonte', 'ferroviario', 'iguatu', 'maracana-ce',
  // F — Nordeste
  'america-rn', 'potiguar-mossoro', 'campinense', 'sousa', 'serra-branca', 'treze',
  // G — Nordeste
  'retro', 'decisao', 'maguary', 'csa', 'murici', 'cse',
  // H — Nordeste
  'confianca', 'itabaiana', 'lagarto', 'juazeirense', 'jequie', 'jacuipense',
  // I — Nordeste / Sudeste
  'atletico-ba', 'rio-branco-es', 'porto-vitoria', 'vitoria-es', 'tombense', 'north',
  // J — Centro-Oeste
  'primavera-mt', 'operario-ms', 'costa-rica-ms', 'ivinhema', 'brasiliense', 'capital-df',
  // K — Centro-Oeste
  'ceilandia', 'sobradinho', 'agro', 'anapolina', 'aparecidense', 'crac',
  // L — Centro-Oeste / Sudeste
  'jataiense', 'pouso-alegre', 'urt', 'betim', 'madureira', 'bangu',
  // M — Sudeste
  'boavista-rj', 'portuguesa-rj', 'nova-iguacu', 'sao-jose-sp', 'velo-clube', 'xv-piracicaba',
  // N — Sudeste / Sul
  'capivariano', 'primavera-sp', 'portuguesa', 'sao-joseense', 'azuriz', 'cianorte',
  // O — Sul
  'foz-iguacu', 'cascavel', 'camboriu', 'santa-catarina', 'marcilio-dias', 'joinville',
  // P — Sul
  'guarany-bage', 'brasil-pelotas', 'sao-luiz', 'sao-jose-rs', 'novo-hamburgo', 'gramadense',
];

/** Quantidade de clubes de cada série (usada na edição de participantes). */
export const SERIES_SIZE = { 'serie-a': 20, 'serie-b': 20, 'serie-c': 24, 'serie-d': 96 } as const;

// ---------------- Série A ----------------
export const buildSerieA = (ids: string[]): CompetitionDef => ({
  id: 'serie-a',
  name: 'Campeonato Brasileiro Série A',
  shortName: 'Série A',
  category: 'nacional',
  season: SEASON,
  description: '20 clubes em pontos corridos, turno e returno (38 rodadas). Os 4 últimos caem para a Série B.',
  phases: [
    leaguePhase('liga', 'Pontos corridos', teams(ids), 2, [
      Z.libertadores(1, 4), Z.preLib(5, 6), Z.sula(7, 12), Z.rebaixa(17, 20),
    ]),
  ],
  champion: pos('liga', 1),
});

// ---------------- Série B ----------------
/** Playoff de acesso da Série B: 3º × 6º e 4º × 5º (ida e volta; a melhor campanha decide em casa e avança com empate). */
const bPlayoff: KnockoutPhaseDef = bracket(
  'po',
  'Playoff de acesso',
  [
    [pos('liga', 6), pos('liga', 3)],
    [pos('liga', 5), pos('liga', 4)],
  ],
  [{ name: 'Playoff de acesso (vencedores sobem)', key: 'po', legs: 2, drawWinner: 'away' }],
);

export const buildSerieB = (ids: string[]): CompetitionDef => ({
  id: 'serie-b',
  name: 'Campeonato Brasileiro Série B',
  shortName: 'Série B',
  category: 'nacional',
  season: SEASON,
  description:
    '20 clubes em pontos corridos, turno e returno. Os 2 primeiros sobem direto; do 3º ao 6º disputam um playoff (3º×6º e 4º×5º) por mais 2 vagas. Os 4 últimos caem.',
  phases: [
    leaguePhase('liga', 'Pontos corridos', teams(ids), 2, [
      Z.acesso(1, 2), Z.playoffs(3, 6, 'Playoff de acesso'), Z.rebaixa(17, 20),
    ]),
    bPlayoff,
  ],
  champion: pos('liga', 1),
});

// ---------------- Série C ----------------
export const buildSerieC = (ids: string[]): CompetitionDef => {
  const first = leaguePhase('liga', '1ª fase', teams(ids), 1, [Z.next(1, 8, '2ª fase'), Z.rebaixa(23, 24)]);
  const second = groupPhase(
    'quad',
    '2ª fase',
    [
      [pos('liga', 1), pos('liga', 4), pos('liga', 5), pos('liga', 8)],
      [pos('liga', 2), pos('liga', 3), pos('liga', 6), pos('liga', 7)],
    ],
    2,
    [Z.final(1, 1, 'Final + acesso'), Z.acesso(2, 2)],
  );
  const final = bracket('final', 'Final', [[pos('quad', 1, 1), pos('quad', 1, 0)]], [{ name: 'Final', key: 'final', legs: 2 }]);
  return {
    id: 'serie-c',
    name: 'Campeonato Brasileiro Série C',
    shortName: 'Série C',
    category: 'nacional',
    season: SEASON,
    description:
      '24 clubes em turno único (23 rodadas); os 8 melhores formam dois quadrangulares (ida e volta). Os 2 primeiros de cada grupo sobem e os líderes decidem o título. Os 2 últimos da 1ª fase caem.',
    phases: [first, second, final],
    champion: finalTie(final),
  };
};

// ---------------- Série D ----------------
export const buildSerieD = (ids: string[]): CompetitionDef => {
  const groups = groupPhase('grupos', '1ª fase', chunk(ids, 6).map(teams), 2, [Z.next(1, 4, '2ª fase')]);
  // Mata-mata regionalizado entre grupos vizinhos: 1º×4º e 2º×3º (a melhor campanha decide em casa).
  const entrants: [TeamRef, TeamRef][] = [];
  for (let g = 0; g < 16; g += 2) {
    entrants.push([pos('grupos', 4, g + 1), pos('grupos', 1, g)]);
    entrants.push([pos('grupos', 3, g + 1), pos('grupos', 2, g)]);
    entrants.push([pos('grupos', 4, g), pos('grupos', 1, g + 1)]);
    entrants.push([pos('grupos', 3, g), pos('grupos', 2, g + 1)]);
  }
  const ko = bracket('mm', 'Mata-mata', entrants, [
    { name: '2ª fase', key: 'f2', legs: 2 },
    { name: '3ª fase', key: 'f3', legs: 2 },
    { name: 'Oitavas de final', key: 'of', legs: 2 },
    { name: 'Quartas de final (vencedores sobem)', key: 'qf', legs: 2 },
    { name: 'Semifinal', key: 'sf', legs: 2 },
    { name: 'Final', key: 'final', legs: 2 },
  ]);
  // Os perdedores das quartas disputam as 2 vagas restantes.
  const rep = bracket(
    'rep',
    'Playoff de acesso',
    [
      [loser('qf-2'), loser('qf-1')],
      [loser('qf-4'), loser('qf-3')],
    ],
    [{ name: 'Playoff de acesso (vencedores sobem)', key: 'rep', legs: 2 }],
  );
  return {
    id: 'serie-d',
    name: 'Campeonato Brasileiro Série D',
    shortName: 'Série D',
    category: 'nacional',
    season: SEASON,
    description:
      '96 clubes em 16 grupos regionais de 6 (ida e volta). Os 4 melhores de cada grupo vão ao mata-mata. Os vencedores das quartas sobem e os perdedores das quartas disputam um playoff por mais 2 vagas (6 acessos).',
    phases: [groups, ko, rep],
    champion: finalTie(ko),
    notes: [
      'Participantes de alguns estados ainda sem confirmação oficial foram estimados — ajuste em "Editar participantes".',
      'Chaveamento do mata-mata simplificado (grupos vizinhos), sem sorteio.',
    ],
  };
};

export const serieA = buildSerieA(SERIE_A);
export const serieB = buildSerieB(SERIE_B);
export const serieC = buildSerieC(SERIE_C);
export const serieD = buildSerieD(SERIE_D);

// Garante que todos os IDs existem e não se repetem (falha cedo em desenvolvimento).
{
  const seen = new Set<string>();
  for (const id of [...SERIE_A, ...SERIE_B, ...SERIE_C, ...SERIE_D]) {
    if (!TEAMS[id]) throw new Error(`Time inexistente: ${id}`);
    if (seen.has(id)) throw new Error(`Time repetido nas séries: ${id}`);
    seen.add(id);
  }
}
