/**
 * Participantes editáveis das Séries A, B, C e D (salvos no navegador).
 * As demais competições usam sempre as listas padrão.
 */
import { SERIE_A, SERIE_B, SERIE_C, SERIE_D, SERIES_SIZE } from './competitions/brasileirao';
import { TEAMS } from './teams';

export type EditableId = 'serie-a' | 'serie-b' | 'serie-c' | 'serie-d';
export type Participants = Record<EditableId, string[]>;

export const EDITABLE: EditableId[] = ['serie-a', 'serie-b', 'serie-c', 'serie-d'];
export const SERIES_LABEL: Record<EditableId, string> = {
  'serie-a': 'Série A',
  'serie-b': 'Série B',
  'serie-c': 'Série C',
  'serie-d': 'Série D',
};
export const SIZE: Record<EditableId, number> = SERIES_SIZE;
export const DEFAULT_PARTICIPANTS: Participants = {
  'serie-a': SERIE_A,
  'serie-b': SERIE_B,
  'serie-c': SERIE_C,
  'serie-d': SERIE_D,
};

// v2: listas de 2027 (as edições salvas sobre as listas de 2026 são descartadas)
const KEY = 'soccersim:v2:participants';
/** Fallback quando o localStorage não está disponível. */
let memory: Participants | null = null;
export const PARTICIPANTS_EVENT = 'soccersim:participants';

export const isEditable = (id: string): id is EditableId => (EDITABLE as string[]).includes(id);

/** Tamanho certo em cada série, clubes existentes e nenhum clube em duas séries. */
export function validParticipants(p: unknown): p is Participants {
  if (!p || typeof p !== 'object') return false;
  const seen = new Set<string>();
  for (const id of EDITABLE) {
    const list = (p as Record<string, unknown>)[id];
    if (!Array.isArray(list) || list.length !== SIZE[id]) return false;
    for (const t of list) {
      if (typeof t !== 'string' || !TEAMS[t] || seen.has(t)) return false;
      seen.add(t);
    }
  }
  return true;
}

export function loadParticipants(): Participants {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (validParticipants(raw)) return raw;
  } catch {
    // ignora dados corrompidos
  }
  return DEFAULT_PARTICIPANTS;
}

export const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export function isDefault(p: Participants) {
  return EDITABLE.every((id) => sameList(p[id], DEFAULT_PARTICIPANTS[id]));
}

export function saveParticipants(p: Participants) {
  memory = null;
  try {
    if (isDefault(p)) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // sem armazenamento: a mudança vale só nesta sessão
    memory = p;
  }
  window.dispatchEvent(new CustomEvent(PARTICIPANTS_EVENT));
}

export const currentParticipants = (): Participants => memory ?? loadParticipants();
