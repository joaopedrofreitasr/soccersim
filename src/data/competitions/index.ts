import type { Category, CompetitionDef } from '../../engine/types';
import { buildSerieA, buildSerieB, serieA, serieB, serieC, serieD } from './brasileirao';
import { currentParticipants, isEditable } from '../participants';
import { copaDoBrasil, copaNordeste, copaVerde } from './copas';
import { libertadores, sulamericana } from './conmebol';
import { ESTADUAIS } from './estaduais';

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

/** Definição de um campeonato já com os participantes editados pelo usuário (Séries A e B). */
export function getCompetition(id: string): CompetitionDef | undefined {
  if (!isEditable(id)) return COMPETITION_BY_ID[id];
  const ids = currentParticipants()[id];
  const key = `${id}:${ids.join()}`;
  let def = editedCache.get(key);
  if (!def) {
    def = id === 'serie-a' ? buildSerieA(ids) : buildSerieB(ids);
    editedCache.set(key, def);
  }
  return def;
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
