/**
 * Grupos editados pelo usuário (salvos no navegador).
 *
 * Vale para fases de grupos cujos grupos são formados só por clubes fixos (não por classificados de
 * outra fase). A edição guarda os IDs dos clubes de cada grupo e só é aplicada se o conjunto de clubes
 * da fase continuar o mesmo — se os participantes mudarem de outro jeito, volta ao padrão.
 */
import type { CompetitionDef, LeaguePhaseDef } from '../engine/types';

/** compId → phaseId → grupos (IDs dos clubes). */
export type GroupOverrides = Record<string, Record<string, string[][]>>;

const KEY = 'soccersim:v1:groups';
export const GROUPS_EVENT = 'soccersim:groups';
let memory: GroupOverrides | null = null;

export function loadGroups(): GroupOverrides {
  if (memory) return memory;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (raw && typeof raw === 'object') return raw as GroupOverrides;
  } catch {
    // ignora dados corrompidos
  }
  return {};
}

function store(all: GroupOverrides) {
  memory = null;
  try {
    if (Object.keys(all).length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    memory = all;
  }
  window.dispatchEvent(new CustomEvent(GROUPS_EVENT));
}

/** Salva os grupos de um campeonato (`null` em uma fase volta ao padrão). */
export function saveGroups(compId: string, phases: Record<string, string[][] | null>) {
  const all = { ...loadGroups() };
  const comp = { ...(all[compId] ?? {}) };
  for (const [phaseId, groups] of Object.entries(phases)) {
    if (groups) comp[phaseId] = groups;
    else delete comp[phaseId];
  }
  if (Object.keys(comp).length) all[compId] = comp;
  else delete all[compId];
  store(all);
}

/**
 * Atualiza os grupos salvos depois de trocar clubes de um campeonato (ex.: um clube da Série D
 * substituído por outro): o novo clube herda o grupo do antigo.
 */
export function remapGroups(compId: string, mapping: Map<string, string>) {
  const comp = loadGroups()[compId];
  if (!comp || mapping.size === 0) return;
  const next = Object.fromEntries(
    Object.entries(comp).map(([phaseId, groups]) => [phaseId, groups.map((g) => g.map((t) => mapping.get(t) ?? t))]),
  );
  saveGroups(compId, next);
}

/** Fases de grupos editáveis: mais de um grupo e só clubes fixos. */
export function editableGroupPhases(def: CompetitionDef): LeaguePhaseDef[] {
  return def.phases.filter(
    (p): p is LeaguePhaseDef =>
      p.kind === 'league' && p.groups.length > 1 && p.groups.every((g) => g.teams.every((t) => 'team' in t)),
  );
}

/** IDs dos clubes de cada grupo de uma fase. */
export const groupIds = (phase: LeaguePhaseDef): string[][] =>
  phase.groups.map((g) => g.teams.map((t) => ('team' in t ? t.team : '')));

const key = (groups: string[][]) => groups.map((g) => [...g].sort().join()).join('|');
const sameSet = (a: string[][], b: string[][]) => [...a.flat()].sort().join() === [...b.flat()].sort().join();

/** Os grupos são válidos para a fase: mesmos tamanhos e mesmo conjunto de clubes. */
export function validGroupsFor(phase: LeaguePhaseDef, groups: unknown): groups is string[][] {
  const current = groupIds(phase);
  return (
    Array.isArray(groups) &&
    groups.length === current.length &&
    groups.every((g, i) => Array.isArray(g) && g.length === current[i].length && g.every((t) => typeof t === 'string')) &&
    sameSet(groups, current)
  );
}

/** Grupos iguais ao padrão (mesma divisão, em qualquer ordem dentro do grupo). */
export const sameGroups = (a: string[][], b: string[][]) => key(a) === key(b);

/** Aplica os grupos editados a uma definição. */
export function applyGroups(def: CompetitionDef, overrides: Record<string, string[][]> | undefined): CompetitionDef {
  if (!overrides) return def;
  let changed = false;
  const phases = def.phases.map((p) => {
    const groups = overrides[p.id];
    if (p.kind !== 'league' || !groups || !editableGroupPhases({ ...def, phases: [p] }).length) return p;
    if (!validGroupsFor(p, groups)) return p;
    changed = true;
    return { ...p, groups: p.groups.map((g, i) => ({ ...g, teams: groups[i].map((team) => ({ team })) })) };
  });
  return changed ? { ...def, phases } : def;
}
