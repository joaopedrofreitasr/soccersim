import type { Category, CompetitionDef } from '../../engine/types';
import { buildSerieA, buildSerieB, buildSerieC, buildSerieD, serieA, serieB, serieC, serieD } from './brasileirao';
import { currentParticipants, isEditable } from '../participants';
import { applyGroups, loadGroups } from '../groups';
import { applyRoundOrders, loadRoundOrders } from '../rounds';
import { copaDoBrasil, copaNordeste, copaVerde } from './copas';
import { libertadores, sulamericana } from './conmebol';
import { buildCarioca, buildGaucho, buildMineiro, buildPaulista, ESTADUAIS } from './estaduais';

export const COMPETITIONS: CompetitionDef[] = [
  serieA, serieB, serieC, serieD,
  copaDoBrasil,
  libertadores, sulamericana,
  copaNordeste, copaVerde,
  ...ESTADUAIS,
];

/** Definições padrão (sem as edições do usuário). */
export const COMPETITION_BY_ID: Record<string, CompetitionDef> = Object.fromEntries(COMPETITIONS.map((c) => [c.id, c]));

const editedCache = new Map<string, CompetitionDef>();

/** Campeonatos com participantes editáveis: como montar a definição a partir da lista de clubes. */
const BUILDERS: Record<string, (ids: string[]) => CompetitionDef> = {
  'serie-a': buildSerieA,
  'serie-b': buildSerieB,
  'serie-c': buildSerieC,
  'serie-d': buildSerieD,
  'estadual-sp': buildPaulista,
  'estadual-rj': buildCarioca,
  'estadual-mg': buildMineiro,
  'estadual-rs': buildGaucho,
};

/** Definição de um campeonato com as edições do usuário (participantes e grupos). */
export function getCompetition(id: string): CompetitionDef | undefined {
  if (!COMPETITION_BY_ID[id]) return undefined;
  const ids = isEditable(id) && BUILDERS[id] ? currentParticipants()[id] : null;
  const groups = loadGroups()[id];
  const rounds = loadRoundOrders()[id];
  if (!ids && !groups && !rounds) return COMPETITION_BY_ID[id];
  const key = `${id}:${ids?.join() ?? ''}:${groups ? JSON.stringify(groups) : ''}:${rounds ? JSON.stringify(rounds) : ''}`;
  let def = editedCache.get(key);
  if (!def) {
    const base = ids ? BUILDERS[id](ids) : COMPETITION_BY_ID[id];
    def = applyRoundOrders(applyGroups(base, groups), rounds);
    if (editedCache.size > 50) editedCache.clear();
    editedCache.set(key, def);
  }
  return def;
}

/** Definição só com os participantes editados (sem a edição de grupos) — base do editor de grupos. */
export function getCompetitionWithoutGroups(id: string): CompetitionDef | undefined {
  return isEditable(id) && BUILDERS[id] ? BUILDERS[id](currentParticipants()[id]) : COMPETITION_BY_ID[id];
}

export const CATEGORY_LABELS: Record<Category, string> = {
  nacional: 'Brasileirão',
  copa: 'Copa nacional',
  continental: 'Continentais',
  regional: 'Copas regionais',
  estadual: 'Estaduais',
};

/** IDs de outros campeonatos dos quais um campeonato depende (referências `comp`). */
export function dependenciesOf(def: CompetitionDef): string[] {
  const deps = new Set<string>();
  const visit = (ref: unknown) => {
    if (ref && typeof ref === 'object' && 'comp' in ref) deps.add((ref as { comp: string }).comp);
  };
  for (const p of def.phases) {
    if (p.kind === 'league') p.groups.forEach((g) => g.teams.forEach(visit));
    else p.rounds.forEach((r) => r.ties.forEach((t) => { visit(t.home); visit(t.away); }));
  }
  return [...deps];
}
