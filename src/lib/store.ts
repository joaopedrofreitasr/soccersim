import { useCallback, useEffect, useState } from 'react';
import { computeCompetition, type CCompetition } from '../engine/compute';
import type { Rng } from '../engine/random';
import type { MatchResult, ResultsMap } from '../engine/types';
import { COMPETITION_BY_ID } from '../data/competitions';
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
    const def = COMPETITION_BY_ID[id];
    if (!def) return undefined;
    if (!cache.has(id)) cache.set(id, computeCompetition(def, loadResults(id), { teams: TEAMS, rng, external }));
    return cache.get(id);
  };
  return computeCompetition(COMPETITION_BY_ID[compId], results, { teams: TEAMS, rng, external });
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
