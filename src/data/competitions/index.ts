import type { Category, CompetitionDef } from '../../engine/types';
import { serieA, serieB, serieC, serieD } from './brasileirao';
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

export const COMPETITION_BY_ID: Record<string, CompetitionDef> = Object.fromEntries(COMPETITIONS.map((c) => [c.id, c]));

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
