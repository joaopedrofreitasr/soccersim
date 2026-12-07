import {
  bracket, chunk, finalTie, groupPhase, groupsThenPlayoffs, leaguePhase, leagueThenPlayoffs, playoffSpecs, pos,
  seededPairs, teams,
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
  season: 2027,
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

// ===========================================================================
// Estaduais com participantes editáveis (1ª e 2ª divisões) — temporada 2027
// ===========================================================================

/** Paulistão 2027 (a ordem define os 4 potes, de 4 em 4). */
export const SP_A1 = byStrength([
  'palmeiras', 'corinthians', 'sao-paulo', 'santos', 'bragantino', 'mirassol', 'novorizontino', 'botafogo-sp',
  'guarani', 'portuguesa', 'sao-bernardo', 'ferroviaria', 'noroeste', 'primavera-sp', 'capivariano', 'juventus-sp',
]);
export const SP_A2 = byStrength([
  'ponte-preta', 'velo-clube', 'agua-santa', 'inter-limeira', 'ituano', 'linense', 'monte-azul', 'osasco-sporting',
  'santo-andre', 'sao-jose-sp', 'sertaozinho', 'taubate', 'votuporanguense', 'xv-piracicaba', 'marilia',
  'portuguesa-santista',
]);

/** Carioca 2027: os 6 primeiros formam o Grupo A e os 6 últimos o Grupo B. */
export const RJ_A1 = [
  'flamengo', 'vasco', 'volta-redonda', 'nova-iguacu', 'bangu', 'sampaio-correa-rj',
  'fluminense', 'botafogo', 'boavista-rj', 'madureira', 'portuguesa-rj', 'americano',
];
export const RJ_A2 = [
  'marica', 'america-rj', 'audax-rio', 'resende', 'olaria', 'bonsucesso', 'cabofriense', 'perolas-negras',
  'sao-goncalo', 'serrano-rj', 'araruama',
];

/** Mineiro 2027: Grupo A (6 primeiros) e Grupo B (6 últimos). */
export const MG_A1 = [
  'atletico-mg', 'tombense', 'pouso-alegre', 'north', 'betim', 'villa-nova',
  'cruzeiro', 'america-mg', 'uberlandia', 'urt', 'itabirito', 'democrata-sl',
];
export const MG_A2 = byStrength([
  'athletic', 'democrata-gv', 'ipatinga', 'guarani-mg', 'coimbra', 'mamore', 'uberaba', 'valeriodoce', 'aymores',
  'boa-esporte', 'patrocinense', 'caldense',
]);

/** Gauchão 2027: Grupo A (6 primeiros) e Grupo B (6 últimos). */
export const RS_A1 = [
  'gremio', 'caxias', 'sao-jose-rs', 'guarany-bage', 'monsoon', 'passo-fundo',
  'internacional', 'juventude', 'ypiranga-rs', 'brasil-pelotas', 'novo-hamburgo', 'sao-luiz',
];
export const RS_A2 = byStrength([
  'avenida', 'inter-sm', 'pelotas', 'esportivo', 'aimore', 'gloria', 'lajeadense', 'sao-paulo-rs', 'santa-cruz-rs',
  'gramadense', 'uniao-frederiquense', 'cruzeiro-rs',
]);

const editableNote = 'Troque participantes com a 2ª divisão em "Editar participantes".';

export function buildPaulista(ids: string[]): CompetitionDef {
  const liga = leaguePhase('liga', '1ª fase', teams(ids), 1, [Z.next(1, 8, 'Quartas'), Z.rebaixa(15, 16)]);
  liga.fixtures = 'pots4';
  const ko = bracket('mm', 'Mata-mata', seededPairs(8, (s) => pos('liga', s)), playoffSpecs(8, { qualify: 8, legs: [1, 1, 2] }));
  return {
    ...base(
      st('SP', 'Campeonato Paulista', 'Paulistão'),
      '16 clubes em tabela única: cada time faz 8 jogos, contra 2 adversários de cada um dos 4 potes. Os 8 primeiros vão às quartas (jogo único, melhor campanha em casa); semifinal em jogo único e final em ida e volta. Os 2 últimos caem para a A2.',
    ),
    phases: [liga, ko],
    champion: finalTie(ko),
    notes: [
      'Os potes seguem a ordem da lista de participantes (os 4 mais fortes no pote 1 etc.); os confrontos dentro de cada pote não seguem o sorteio oficial.',
      editableNote,
    ],
  };
}

export function buildCarioca(ids: string[]): CompetitionDef {
  return {
    ...groupsThenPlayoffs(
      base(
        st('RJ', 'Campeonato Carioca', 'Carioca'),
        '12 clubes em 2 grupos de 6; cada time enfrenta os 6 do outro grupo. Os 2 melhores de cada grupo vão à semifinal (jogo único, melhor campanha em casa) e a final é em jogo único. O último na classificação geral cai.',
      ),
      chunk(ids, 6),
      1,
      [Z.next(1, 2, 'Semifinal')],
      { perGroup: 2, fixtures: 'crossGroups', qualify: 4, legs: [1, 1], overallZones: [Z.rebaixa(12, 12)] },
    ),
    notes: ['Regulamento simplificado (sem Taça Rio nem repescagem do penúltimo).', editableNote],
  };
}

export function buildMineiro(ids: string[]): CompetitionDef {
  return {
    ...groupsThenPlayoffs(
      base(
        st('MG', 'Campeonato Mineiro', 'Mineiro'),
        '12 clubes em 2 grupos de 6; cada time enfrenta os 6 do outro grupo. Os 4 melhores de cada grupo vão às quartas; todo o mata-mata é em ida e volta. O último de cada grupo cai para o Módulo II.',
      ),
      chunk(ids, 6),
      1,
      [Z.next(1, 4, 'Quartas'), Z.rebaixa(6, 6)],
      { perGroup: 4, fixtures: 'crossGroups', qualify: 8, legs: [2, 2, 2], overallZones: [] },
    ),
    notes: [editableNote],
  };
}

export function buildGaucho(ids: string[]): CompetitionDef {
  const def = groupsThenPlayoffs(
    base(
      st('RS', 'Campeonato Gaúcho', 'Gauchão'),
      '12 clubes em 2 grupos de 6; cada time enfrenta os 6 do outro grupo. Os 4 melhores de cada grupo vão às quartas (mata-mata em ida e volta). Os 5º e 6º de cada grupo jogam um quadrangular (ida e volta) e os 2 piores caem para a A2.',
    ),
    chunk(ids, 6),
    1,
    [Z.next(1, 4, 'Quartas'), Z.playoffs(5, 6, 'Quadrangular do rebaixamento')],
    { perGroup: 4, fixtures: 'crossGroups', qualify: 8, legs: [2, 2, 2], overallZones: [] },
  );
  const quad = groupPhase(
    'rebaixamento',
    'Quadrangular do rebaixamento',
    [[pos('grupos', 5, 0), pos('grupos', 6, 1), pos('grupos', 5, 1), pos('grupos', 6, 0)]],
    2,
    [Z.rebaixa(3, 4)],
  );
  quad.groups[0].name = 'Quadrangular';
  return { ...def, phases: [...def.phases, quad], notes: [editableNote] };
}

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
  buildMineiro(MG_A1),
  top8(st('PA', 'Campeonato Paraense', 'Parazão'), all('PA'), 2),
  top4(st('PB', 'Campeonato Paraibano', 'Paraibano'), all('PB'), 2),
  top8(st('PR', 'Campeonato Paranaense', 'Paranaense'), all('PR'), 2, 2),
  top8(st('PE', 'Campeonato Pernambucano', 'Pernambucano'), all('PE'), 2),
  top4(st('PI', 'Campeonato Piauiense', 'Piauiense'), all('PI'), 1),
  buildCarioca(RJ_A1),
  top4(st('RN', 'Campeonato Potiguar', 'Potiguar'), all('RN'), 1),
  buildGaucho(RS_A1),
  top4(st('RO', 'Campeonato Rondoniense', 'Rondoniense'), all('RO'), 1),
  top4(st('RR', 'Campeonato Roraimense', 'Roraimense'), all('RR'), 1),
  top8(st('SC', 'Campeonato Catarinense', 'Catarinense'), all('SC'), 2, 2),
  buildPaulista(SP_A1),
  top4(st('SE', 'Campeonato Sergipano', 'Sergipano'), all('SE'), 1),
  top4(st('TO', 'Campeonato Tocantinense', 'Tocantinense'), all('TO'), 1),
];
