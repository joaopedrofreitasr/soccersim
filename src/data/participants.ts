/**
 * Participantes editáveis (salvos no navegador), organizados em "famílias" de divisões ligadas por
 * acesso e rebaixamento: o Brasileirão (Séries A–D) e os estaduais de SP, RJ, MG e RS (1ª e 2ª divisões).
 * Um clube não pode estar em duas divisões da mesma família.
 */
import { SERIE_A, SERIE_B, SERIE_C, SERIE_D } from './competitions/brasileirao';
import { MG_A1, MG_A2, RJ_A1, RJ_A2, RS_A1, RS_A2, SP_A1, SP_A2 } from './competitions/estaduais';
import { TEAMS } from './teams';

export interface DivisionDef {
  /** ID da lista; quando é um campeonato simulável, é o próprio ID do campeonato. */
  id: string;
  label: string;
  defaults: string[];
  /** A lista é um campeonato do simulador (a 2ª divisão dos estaduais é só uma lista). */
  simulated: boolean;
}

export interface Family {
  id: string;
  label: string;
  /** UF dos clubes que podem entrar como substitutos (estaduais). */
  uf?: string;
  divisions: DivisionDef[];
}

const div = (id: string, label: string, defaults: string[], simulated = true): DivisionDef => ({
  id,
  label,
  defaults,
  simulated,
});

export const FAMILIES: Family[] = [
  {
    id: 'brasileirao',
    label: 'Brasileirão',
    divisions: [
      div('serie-a', 'Série A', SERIE_A),
      div('serie-b', 'Série B', SERIE_B),
      div('serie-c', 'Série C', SERIE_C),
      div('serie-d', 'Série D', SERIE_D),
    ],
  },
  {
    id: 'sp',
    label: 'Paulistão',
    uf: 'SP',
    divisions: [div('estadual-sp', 'Série A1', SP_A1), div('estadual-sp-2', 'Série A2', SP_A2, false)],
  },
  {
    id: 'rj',
    label: 'Carioca',
    uf: 'RJ',
    divisions: [div('estadual-rj', 'Série A', RJ_A1), div('estadual-rj-2', 'Série A2', RJ_A2, false)],
  },
  {
    id: 'mg',
    label: 'Mineiro',
    uf: 'MG',
    divisions: [div('estadual-mg', 'Módulo I', MG_A1), div('estadual-mg-2', 'Módulo II', MG_A2, false)],
  },
  {
    id: 'rs',
    label: 'Gauchão',
    uf: 'RS',
    divisions: [div('estadual-rs', 'Série A1', RS_A1), div('estadual-rs-2', 'Série A2', RS_A2, false)],
  },
];

export const DIVISIONS: Record<string, DivisionDef> = Object.fromEntries(
  FAMILIES.flatMap((f) => f.divisions.map((d) => [d.id, d])),
);
export const FAMILY_OF: Record<string, Family> = Object.fromEntries(
  FAMILIES.flatMap((f) => f.divisions.map((d) => [d.id, f])),
);
export const FAMILY_BY_ID: Record<string, Family> = Object.fromEntries(FAMILIES.map((f) => [f.id, f]));

/** Lista ID → clubes (todas as divisões de todas as famílias). */
export type Participants = Record<string, string[]>;

export const DEFAULT_PARTICIPANTS: Participants = Object.fromEntries(
  Object.values(DIVISIONS).map((d) => [d.id, d.defaults]),
);

// v2: listas de 2027 (as edições salvas sobre as listas de 2026 são descartadas)
const KEY = 'soccersim:v2:participants';
/** Fallback quando o localStorage não está disponível. */
let memory: Participants | null = null;
export const PARTICIPANTS_EVENT = 'soccersim:participants';

/** Campeonato cujos participantes podem ser editados. */
export const isEditable = (compId: string) => !!DIVISIONS[compId]?.simulated;

export const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** As divisões de uma família são válidas: mesmo tamanho do padrão, clubes existentes e sem repetição. */
export function validFamily(f: Family, p: unknown): boolean {
  if (!p || typeof p !== 'object') return false;
  const seen = new Set<string>();
  for (const d of f.divisions) {
    const list = (p as Record<string, unknown>)[d.id];
    if (!Array.isArray(list) || list.length !== d.defaults.length) return false;
    for (const t of list) {
      if (typeof t !== 'string' || !TEAMS[t] || seen.has(t)) return false;
      seen.add(t);
    }
  }
  return true;
}

export const validParticipants = (p: unknown): p is Participants => FAMILIES.every((f) => validFamily(f, p));

/** Usa as listas salvas de cada família válida e o padrão nas demais. */
export function mergeParticipants(base: Participants, raw: unknown): Participants {
  const out = { ...base };
  for (const f of FAMILIES) {
    if (!validFamily(f, raw)) continue;
    for (const d of f.divisions) out[d.id] = (raw as Participants)[d.id];
  }
  return out;
}

export function loadParticipants(): Participants {
  try {
    return mergeParticipants(DEFAULT_PARTICIPANTS, JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return DEFAULT_PARTICIPANTS;
  }
}

export const isDefaultFamily = (f: Family, p: Participants) =>
  f.divisions.every((d) => sameList(p[d.id], d.defaults));

export const isDefault = (p: Participants) => FAMILIES.every((f) => isDefaultFamily(f, p));

export function saveParticipants(p: Participants) {
  memory = null;
  // guarda só as famílias editadas
  const edited = Object.fromEntries(
    FAMILIES.filter((f) => !isDefaultFamily(f, p)).flatMap((f) => f.divisions.map((d) => [d.id, p[d.id]])),
  );
  try {
    if (Object.keys(edited).length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(edited));
  } catch {
    // sem armazenamento: a mudança vale só nesta sessão
    memory = p;
  }
  window.dispatchEvent(new CustomEvent(PARTICIPANTS_EVENT));
}

export const currentParticipants = (): Participants => memory ?? loadParticipants();

/** Listas de uma família (para o link compartilhado). */
export const familyLists = (f: Family, p: Participants): Participants =>
  Object.fromEntries(f.divisions.map((d) => [d.id, p[d.id]]));
