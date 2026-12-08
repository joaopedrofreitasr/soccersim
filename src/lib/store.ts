import { useCallback, useEffect, useState } from 'react';
import { computeCompetition, type CCompetition } from '../engine/compute';
import { createRng, type Rng } from '../engine/random';
import type { MatchResult, ResultsMap } from '../engine/types';
import { dependenciesOf, getCompetition } from '../data/competitions';
import { GROUPS_EVENT, loadGroups, type GroupOverrides } from '../data/groups';
import { loadRoundOrders, ROUNDS_EVENT, type RoundOrders } from '../data/rounds';
import { currentParticipants, PARTICIPANTS_EVENT, type Participants } from '../data/participants';
import { TEAMS } from '../data/teams';

const KEY = (id: string) => `soccersim:v1:${id}`;
const EVENT = 'soccersim:results';

export function loadResults(compId: string): ResultsMap {
  try {
    return JSON.parse(localStorage.getItem(KEY(compId)) ?? '{}') as ResultsMap;
  } catch {
    return {};
  }
}

export function saveResults(compId: string, results: ResultsMap) {
  try {
    if (Object.keys(results).length === 0) localStorage.removeItem(KEY(compId));
    else localStorage.setItem(KEY(compId), JSON.stringify(results));
  } catch {
    // armazenamento indisponível (modo privado, cota...): segue só em memória
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: compId }));
}

/** Quantos placares o usuário já preencheu em cada campeonato (para a página inicial). */
export function filledCount(compId: string): number {
  return Object.keys(loadResults(compId)).length;
}

/**
 * Calcula um campeonato, resolvendo dependências de outros campeonatos (ex.: Sul-Americana → Libertadores)
 * com os resultados salvos deles. Com `rng`, simula também as partidas em aberto das dependências.
 */
export function computeById(compId: string, results: ResultsMap, rng?: Rng): CCompetition {
  const cache = new Map<string, CCompetition>();
  const external = (id: string): CCompetition | undefined => {
    const def = getCompetition(id);
    if (!def) return undefined;
    if (!cache.has(id)) cache.set(id, computeCompetition(def, loadResults(id), { teams: TEAMS, rng, external }));
    return cache.get(id);
  };
  return computeCompetition(getCompetition(compId)!, results, { teams: TEAMS, rng, external });
}

function useStored<T>(read: () => T, events: string[]): T {
  const [v, setV] = useState(read);
  useEffect(() => {
    const on = () => setV(read());
    for (const e of [...events, 'storage']) window.addEventListener(e, on);
    return () => {
      for (const e of [...events, 'storage']) window.removeEventListener(e, on);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}

/**
 * Simula as partidas em aberto (todas ou só as de `only`) e devolve os placares com os simulados.
 * Sem `only`, repete até não sobrar nada: placares de uma fase liberam a seguinte.
 */
export function simulateOpen(compId: string, results: ResultsMap, only?: Set<string>): ResultsMap {
  let current = results;
  for (let i = 0; i < 15; i++) {
    const rng = createRng((Math.random() * 2 ** 32) >>> 0);
    const generated = computeById(compId, current, rng).generated;
    const picked = only ? Object.fromEntries(Object.entries(generated).filter(([mid]) => only.has(mid))) : generated;
    if (!Object.keys(picked).length) break;
    current = { ...current, ...picked };
    if (only) break;
  }
  return current;
}

/**
 * Simula e grava o que falta nos campeonatos dos quais `compId` depende (ex.: a Libertadores, que manda
 * os 3ºs colocados para os playoffs da Sul-Americana). Devolve os nomes dos campeonatos simulados.
 */
export function simulateDependencies(compId: string): string[] {
  const def = getCompetition(compId);
  if (!def) return [];
  const names: string[] = [];
  for (const dep of dependenciesOf(def)) {
    const before = loadResults(dep);
    const after = simulateOpen(dep, before);
    if (Object.keys(after).length !== Object.keys(before).length) {
      saveResults(dep, after);
      names.push(getCompetition(dep)?.shortName ?? dep);
    }
  }
  return names;
}

/** Participantes atuais das Séries A–D; re-renderiza quando são editados. */
export const useParticipants = (): Participants => useStored(currentParticipants, [PARTICIPANTS_EVENT]);

/** Ordem das rodadas sorteada; re-renderiza quando muda. */
export const useRoundOrders = (): RoundOrders => useStored(loadRoundOrders, [ROUNDS_EVENT]);

/** Grupos editados; re-renderiza quando mudam. */
export const useGroupOverrides = (): GroupOverrides => useStored(loadGroups, [GROUPS_EVENT]);

/**
 * Remove placares que deixaram de valer (times trocados) e devolve quantos foram apagados.
 * Chamar depois de salvar novos participantes.
 */
export function pruneStaleResults(compId: string): number {
  const results = loadResults(compId);
  const c = computeById(compId, results);
  const valid = new Set<string>();
  for (const ph of c.phases) {
    const matches = ph.kind === 'league' ? ph.matches : ph.rounds.flatMap((r) => r.ties.flatMap((t) => t.matches));
    for (const m of matches) if (m.result) valid.add(m.id);
  }
  const kept = Object.fromEntries(Object.entries(results).filter(([id]) => valid.has(id)));
  const removed = Object.keys(results).length - Object.keys(kept).length;
  if (removed) saveResults(compId, kept);
  return removed;
}

export function useResults(compId: string) {
  const [results, setResultsState] = useState<ResultsMap>(() => loadResults(compId));

  useEffect(() => {
    setResultsState(loadResults(compId));
    // atualiza quando outro campeonato/aba altera resultados (ex.: Libertadores → Sul-Americana)
    const onChange = () => setResultsState(loadResults(compId));
    window.addEventListener(EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(EVENT, onChange);
      window.removeEventListener('storage', onChange);
    };
  }, [compId]);

  const setResults = useCallback(
    (updater: (prev: ResultsMap) => ResultsMap) => {
      setResultsState((prev) => {
        const next = updater(prev);
        saveResults(compId, next);
        return next;
      });
    },
    [compId],
  );

  const setResult = useCallback(
    (matchId: string, r: MatchResult | undefined) =>
      setResults((prev) => {
        const next = { ...prev };
        if (r) next[matchId] = r;
        else delete next[matchId];
        return next;
      }),
    [setResults],
  );

  return { results, setResults, setResult };
}

// ---------------------------------------------------------------------------
// Compartilhamento por link: #/c/<id>?r=<base64url>
// ---------------------------------------------------------------------------

type Compact = Record<string, [number, number, string, string, ('h' | 'a')?]>;

const toB64Url = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64Url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

export const encodeJson = (v: unknown) => toB64Url(JSON.stringify(v));
export function decodeJson(s: string): unknown {
  try {
    return JSON.parse(fromB64Url(s));
  } catch {
    return null;
  }
}

export function encodeResults(results: ResultsMap): string {
  const compact: Compact = {};
  for (const [id, r] of Object.entries(results)) {
    compact[id] = r.pen ? [r.h, r.a, r.hid, r.aid, r.pen === 'home' ? 'h' : 'a'] : [r.h, r.a, r.hid, r.aid];
  }
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeResults(s: string): ResultsMap | null {
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const compact = JSON.parse(new TextDecoder().decode(bytes)) as Compact;
    const out: ResultsMap = {};
    for (const [id, [h, a, hid, aid, pen]] of Object.entries(compact)) {
      out[id] = { h, a, hid, aid, ...(pen ? { pen: pen === 'h' ? 'home' : 'away' } : {}) };
    }
    return out;
  } catch {
    return null;
  }
}
