import {
  best, bracket, finalTie, groupPhase, groupsThenPlayoffs, leagueThenPlayoffs, seededPairs, snakeGroups, teams,
} from '../../engine/formats';
import type { CompetitionDef, UF, Zone } from '../../engine/types';
import { TEAMS, teamsOfState } from '../teams';
import { Z } from '../zones';

const byStrength = (ids: string[]) => [...ids].sort((a, b) => TEAMS[b].strength - TEAMS[a].strength);

interface StateInfo {
  uf: UF;
  name: string;
  shortName: string;
}

const base = (s: StateInfo, description: string): Omit<CompetitionDef, 'phases' | 'champion'> => ({
  id: `estadual-${s.uf.toLowerCase()}`,
  name: s.name,
  shortName: s.shortName,
  category: 'estadual',
  season: 2026,
  uf: s.uf,
  description,
  notes: ['Participantes e regulamento aproximados/simplificados — ajuste em src/data/competitions/estaduais.ts.'],
});

const relegation = (n: number, size: number): Zone[] => (n > 0 ? [Z.rebaixa(size - n + 1, size)] : []);

/** Turno único + semifinal e final em ida e volta. */
function top4(s: StateInfo, ids: string[], relegated = 1, legs: 1 | 2 = 1): CompetitionDef {
  return leagueThenPlayoffs(
    base(s, `${ids.length} clubes em ${legs === 1 ? 'turno único' : 'turno e returno'}. Os 4 primeiros disputam semifinal e final em ida e volta (melhor campanha decide em casa).${relegated ? ` ${relegated === 1 ? 'O último é rebaixado' : `Os ${relegated} últimos são rebaixados`}.` : ''}`),
    ids,
    legs,
    [Z.next(1, 4, 'Semifinal'), ...relegation(relegated, ids.length)],
    { qualify: 4, legs: [2, 2] },
  );
}

/** Turno único + quartas, semifinal e final. */
function top8(s: StateInfo, ids: string[], relegated = 2, qfLegs: 1 | 2 = 1): CompetitionDef {
  return leagueThenPlayoffs(
    base(s, `${ids.length} clubes em turno único. Os 8 primeiros vão às quartas (${qfLegs === 1 ? 'jogo único, melhor campanha joga em casa e avança com empate' : 'ida e volta'}); semifinal e final em ida e volta.${relegated ? ` ${relegated === 1 ? 'O último é rebaixado' : `Os ${relegated} últimos são rebaixados`}.` : ''}`),
    ids,
    1,
    [Z.next(1, 8, 'Quartas'), ...relegation(relegated, ids.length)],
    { qualify: 8, legs: [qfLegs, 2, 2], drawAdvantage: qfLegs === 1 },
  );
}

const st = (uf: UF, name: string, shortName: string): StateInfo => ({ uf, name, shortName });
const all = (uf: UF) => teamsOfState(uf);

// ---------------- São Paulo: 4 grupos, cada time enfrenta os dos outros grupos ----------------
const SP_TEAMS = byStrength([
  'palmeiras', 'corinthians', 'sao-paulo', 'santos', 'bragantino', 'mirassol', 'novorizontino', 'botafogo-sp',
  'ponte-preta', 'guarani', 'portuguesa', 'sao-bernardo', 'velo-clube', 'noroeste', 'primavera-sp', 'capivariano',
]);
const paulista = groupsThenPlayoffs(
  base(st('SP', 'Campeonato Paulista', 'Paulistão'), '16 clubes em 4 grupos de 4; cada time enfrenta os 12 dos outros grupos. Os 2 melhores de cada grupo vão às quartas (jogo único, melhor campanha em casa); semifinal em jogo único e final em ida e volta. Os 2 piores na classificação geral caem.'),
  snakeGroups(SP_TEAMS, 4),
  1,
  [Z.next(1, 2, 'Quartas')],
  { perGroup: 2, fixtures: 'crossGroups', qualify: 8, legs: [1, 1, 2], overallZones: [Z.rebaixa(15, 16)] },
);

// ---------------- Minas Gerais: 3 grupos de 4 cruzados; líderes + melhor 2º ----------------
const MG_TEAMS = byStrength([
  'atletico-mg', 'cruzeiro', 'america-mg', 'athletic', 'tombense', 'pouso-alegre', 'urt', 'betim', 'democrata-gv',
  'uberlandia', 'itabirito', 'north',
]);
const mgGroups = groupPhase('grupos', '1ª fase', snakeGroups(MG_TEAMS, 3).map(teams), 1, [Z.next(1, 1, 'Semifinal')], {
  fixtures: 'crossGroups',
  overallZones: [Z.rebaixa(11, 12)],
  showOverall: true,
});
const mgKo = bracket(
  'mm',
  'Mata-mata',
  seededPairs(4, (s) => (s <= 3 ? best('grupos', 1, s) : best('grupos', 2, 1))),
  [
    { name: 'Semifinal', key: 'sf', legs: 2 },
    { name: 'Final', key: 'final', legs: 2 },
  ],
);
const mineiro: CompetitionDef = {
  ...base(st('MG', 'Campeonato Mineiro', 'Mineiro'), '12 clubes em 3 grupos de 4; cada time enfrenta os 8 dos outros grupos. Os líderes e o melhor 2º vão à semifinal; semifinal e final em ida e volta. Os 2 piores na geral caem.'),
  phases: [mgGroups, mgKo],
  champion: finalTie(mgKo),
};

export const ESTADUAIS: CompetitionDef[] = [
  top4(st('AC', 'Campeonato Acreano', 'Acreano'), all('AC'), 1),
  top4(st('AL', 'Campeonato Alagoano', 'Alagoano'), all('AL'), 1),
  top4(st('AP', 'Campeonato Amapaense', 'Amapaense'), all('AP'), 1),
  top4(st('AM', 'Campeonato Amazonense', 'Barezão'), all('AM'), 2),
  top4(st('BA', 'Campeonato Baiano', 'Baianão'), all('BA'), 2),
  top4(st('CE', 'Campeonato Cearense', 'Cearense'), all('CE'), 2),
  top4(st('DF', 'Campeonato Brasiliense', 'Candangão'), all('DF'), 2),
  top4(st('ES', 'Campeonato Capixaba', 'Capixabão'), all('ES'), 2),
  top8(st('GO', 'Campeonato Goiano', 'Goianão'), all('GO'), 2),
  top4(st('MA', 'Campeonato Maranhense', 'Maranhense'), all('MA'), 1),
  top8(st('MT', 'Campeonato Mato-Grossense', 'Mato-Grossense'), all('MT'), 2),
  top8(st('MS', 'Campeonato Sul-Mato-Grossense', 'Sul-Mato-Grossense'), all('MS'), 2),
  mineiro,
  top8(st('PA', 'Campeonato Paraense', 'Parazão'), all('PA'), 2),
  top4(st('PB', 'Campeonato Paraibano', 'Paraibano'), all('PB'), 2),
  top8(st('PR', 'Campeonato Paranaense', 'Paranaense'), all('PR'), 2, 2),
  top8(st('PE', 'Campeonato Pernambucano', 'Pernambucano'), all('PE'), 2),
  top4(st('PI', 'Campeonato Piauiense', 'Piauiense'), all('PI'), 1),
  top4(st('RJ', 'Campeonato Carioca', 'Carioca'), all('RJ'), 1),
  top4(st('RN', 'Campeonato Potiguar', 'Potiguar'), all('RN'), 1),
  top8(st('RS', 'Campeonato Gaúcho', 'Gauchão'), all('RS'), 2),
  top4(st('RO', 'Campeonato Rondoniense', 'Rondoniense'), all('RO'), 1),
  top4(st('RR', 'Campeonato Roraimense', 'Roraimense'), all('RR'), 1),
  top8(st('SC', 'Campeonato Catarinense', 'Catarinense'), all('SC'), 2, 2),
  paulista,
  top4(st('SE', 'Campeonato Sergipano', 'Sergipano'), all('SE'), 1),
  top4(st('TO', 'Campeonato Tocantinense', 'Tocantinense'), all('TO'), 1),
];
