import { best, bracket, finalTie, groupPhase, pos, seededPairs, snakeGroups, teams, winner } from '../../engine/formats';
import type { CompetitionDef, TeamRef } from '../../engine/types';
import { TEAMS } from '../teams';
import { Z } from '../zones';

const byStrength = (ids: string[]) => [...ids].sort((a, b) => TEAMS[b].strength - TEAMS[a].strength);

// Classificados conhecidos em dez/2026 (os vencedores da pré-Libertadores entram como os mais prováveis).
const LIBERTADORES = byStrength([
  'flamengo', 'palmeiras', 'cruzeiro', 'fluminense', 'bahia', 'gremio', 'athletico-pr', 'santos',
  'belgrano', 'boca-juniors', 'rosario-central', 'argentinos-jrs', 'platense', 'independiente-rivadavia',
  'bolivar', 'always-ready', 'colo-colo', 'u-chile', 'coquimbo', 'atletico-nacional', 'junior',
  'ldu', 'idv', 'barcelona-sc', 'olimpia', 'cerro-porteno', 'libertad', 'universitario', 'alianza-lima',
  'penarol', 'carabobo', 'deportivo-tachira',
]);

const SULAMERICANA = byStrength([
  'bragantino', 'vasco', 'atletico-mg', 'sao-paulo', 'corinthians', 'coritiba',
  'river-plate', 'racing', 'velez', 'independiente', 'estudiantes', 'lanus', 'talleres', 'san-lorenzo', 'huracan',
  'nacional-uru', 'defensor', 'liverpool-uru', 'u-catolica', 'emelec', 'millonarios', 'santa-fe', 'america-cali',
  'medellin', 'guarani-par', 'sporting-cristal', 'melgar', 'cusco', 'the-strongest', 'blooming', 'ucv', 'monagas',
]);

const SPECS_TAIL = [
  { name: 'Quartas de final', key: 'qf', legs: 2 as const },
  { name: 'Semifinal', key: 'sf', legs: 2 as const },
  { name: 'Final (jogo único)', key: 'final', legs: 1 as const, neutral: true },
];

// ---------------- Libertadores ----------------
const libGroups = groupPhase('grupos', 'Fase de grupos', snakeGroups(LIBERTADORES, 8).map(teams), 2, [
  Z.next(1, 2, 'Oitavas'),
  Z.playoffs(3, 3, 'Sul-Americana'),
]);
// Oitavas: 1ºs colocados (ordenados por campanha) contra 2ºs, 1×16, 2×15...
const libKo = bracket(
  'mm',
  'Mata-mata',
  seededPairs(16, (s) => (s <= 8 ? best('grupos', 1, s) : best('grupos', 2, s - 8))),
  [{ name: 'Oitavas de final', key: 'of', legs: 2 }, ...SPECS_TAIL],
);

export const libertadores: CompetitionDef = {
  id: 'libertadores',
  name: 'CONMEBOL Libertadores',
  shortName: 'Libertadores',
  category: 'continental',
  season: 2027,
  description: '32 clubes em 8 grupos de 4 (ida e volta). Os 2 primeiros vão às oitavas; o 3º vai aos playoffs da Sul-Americana. Final em jogo único.',
  phases: [libGroups, libKo],
  champion: finalTie(libKo),
  notes: [
    'As fases preliminares não são simuladas. Grupos montados por força (sem sorteio) e participantes aproximados.',
    'Chaveamento das oitavas por campanha (1º melhor líder × 8º melhor 2º etc.), em vez de sorteio.',
  ],
};

// ---------------- Sul-Americana ----------------
const sulaGroups = groupPhase('grupos', 'Fase de grupos', snakeGroups(SULAMERICANA, 8).map(teams), 2, [
  Z.next(1, 1, 'Oitavas'),
  Z.playoffs(2, 2),
]);
const playoffPairs: [TeamRef, TeamRef][] = Array.from({ length: 8 }, (_, g) => [
  { comp: 'libertadores', ref: pos('grupos', 3, g) },
  pos('grupos', 2, g),
]);
const sulaPlayoffs = bracket('po', 'Playoffs', playoffPairs, [{ name: 'Playoffs das oitavas', key: 'po', legs: 2 }]);
const sulaKo = bracket(
  'mm',
  'Mata-mata',
  Array.from({ length: 8 }, (_, i): [TeamRef, TeamRef] => [winner(`po-${8 - i}`), best('grupos', 1, i + 1)]),
  [{ name: 'Oitavas de final', key: 'of', legs: 2 }, ...SPECS_TAIL],
);

export const sulamericana: CompetitionDef = {
  id: 'sul-americana',
  name: 'CONMEBOL Sul-Americana',
  shortName: 'Sul-Americana',
  category: 'continental',
  season: 2027,
  description: '32 clubes em 8 grupos de 4. Os líderes vão direto às oitavas; os 2ºs enfrentam os 3ºs da Libertadores nos playoffs. Final em jogo único.',
  phases: [sulaGroups, sulaPlayoffs, sulaKo],
  champion: finalTie(sulaKo),
  notes: [
    'Os 3ºs colocados dos grupos da Libertadores vêm da sua simulação da Libertadores.',
    'A 1ª fase (confrontos entre clubes do mesmo país) não é simulada. Participantes aproximados.',
  ],
};
