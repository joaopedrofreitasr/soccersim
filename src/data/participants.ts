/**
 * Participantes editáveis das Séries A e B (salvos no navegador).
 * As demais competições usam sempre as listas padrão.
 */
import { SERIE_A, SERIE_B } from './competitions/brasileirao';
import { TEAMS } from './teams';

export type EditableId = 'serie-a' | 'serie-b';
export type Participants = Record<EditableId, string[]>;

export const EDITABLE: EditableId[] = ['serie-a', 'serie-b'];
export const DEFAULT_PARTICIPANTS: Participants = { 'serie-a': SERIE_A, 'serie-b': SERIE_B };

const KEY = 'soccersim:v1:participants';
/** Fallback quando o localStorage não está disponível. */
let memory: Participants | null = null;
export const PARTICIPANTS_EVENT = 'soccersim:participants';

export const isEditable = (id: string): id is EditableId => (EDITABLE as string[]).includes(id);

/** 20 clubes por série, todos existentes e sem repetição entre as duas. */
export function validParticipants(p: unknown): p is Participants {
  if (!p || typeof p !== 'object') return false;
  const seen = new Set<string>();
  for (const id of EDITABLE) {
    const list = (p as Record<string, unknown>)[id];
    if (!Array.isArray(list) || list.length !== 20) return false;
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

export function isDefault(p: Participants) {
  return EDITABLE.every((id) => p[id].join() === DEFAULT_PARTICIPANTS[id].join());
}

export function saveParticipants(p: Participants) {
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
