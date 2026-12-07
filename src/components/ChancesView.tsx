import { useEffect, useMemo, useRef, useState } from 'react';
import { COMPETITION_BY_ID, dependenciesOf } from '../data/competitions';
import { TEAMS } from '../data/teams';
import type { CCompetition } from '../engine/compute';
import { computeCompetition } from '../engine/compute';
import { emptyProbabilities, runMonteCarlo, type Probabilities } from '../engine/montecarlo';
import type { ResultsMap, Zone } from '../engine/types';
import { loadResults } from '../lib/store';
import { Badge } from './Badge';

const TOTAL = 4000;
const CHUNK = 250;

interface Column {
  key: string;
  label: string;
  value: (id: string, p: Probabilities) => number;
  color?: Zone['color'];
}

function buildColumns(comp: CCompetition): Column[] {
  const cols: Column[] = [{ key: 'champ', label: 'Título', value: (id, p) => (p.champion[id] ?? 0) / p.runs, color: 'gold' }];
  for (const ph of comp.phases) {
    if (ph.kind === 'league') {
      for (const z of ph.def.zones ?? []) {
        cols.push({
          key: `${ph.def.id}-${z.label}-${z.from}`,
          label: comp.phases.length > 1 ? `${z.label}` : z.label,
          color: z.color,
          value: (id, p) => {
            const arr = p.positions[ph.def.id]?.[id];
            if (!arr) return 0;
            let s = 0;
            for (let i = z.from - 1; i < z.to && i < arr.length; i++) s += arr[i];
            return s / p.runs;
          },
        });
      }
    } else {
      // chance de chegar a cada rodada do mata-mata (a partir da 2ª)
      ph.rounds.slice(1).slice(-4).forEach((r) =>
        cols.push({ key: r.def.id, label: r.def.name.replace(' de final', ''), value: (id, p) => (p.reached[r.def.id]?.[id] ?? 0) / p.runs }),
      );
    }
  }
  return cols;
}

/** Considera apenas os placares preenchidos pelo usuário (os simulados são ignorados). */
const userOnly = (r: ResultsMap): ResultsMap => Object.fromEntries(Object.entries(r).filter(([, x]) => !x.sim));

export function ChancesView({ compId, results: allResults }: { compId: string; results: ResultsMap }) {
  const results = useMemo(() => userOnly(allResults), [allResults]);
  const [probs, setProbs] = useState<Probabilities | null>(null);
  const [running, setRunning] = useState(false);
  const cancel = useRef(false);
  const def = COMPETITION_BY_ID[compId];

  const run = () => {
    cancel.current = false;
    setRunning(true);
    const acc = emptyProbabilities();
    const deps = Object.fromEntries(dependenciesOf(def).map((d) => [d, userOnly(loadResults(d))]));
    const step = () => {
      if (cancel.current) return;
      runMonteCarlo(def, results, {
        teams: TEAMS,
        runs: CHUNK,
        acc,
        makeExternal: (rng) => {
          const cache = new Map<string, CCompetition>();
          const ext = (id: string): CCompetition | undefined => {
            if (!COMPETITION_BY_ID[id]) return undefined;
            if (!cache.has(id)) cache.set(id, computeCompetition(COMPETITION_BY_ID[id], deps[id] ?? {}, { teams: TEAMS, rng, external: ext }));
            return cache.get(id);
          };
          return ext;
        },
      });
      setProbs({ ...acc });
      if (acc.runs < TOTAL) setTimeout(step, 0);
      else setRunning(false);
    };
    setTimeout(step, 0);
  };

  // recalcula ao abrir e quando os resultados mudam
  useEffect(() => {
    run();
    return () => {
      cancel.current = true;
    };
  }, [compId, results]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!probs || probs.runs === 0) return <div className="card muted">Calculando…</div>;

  const base = computeCompetition(def, results, { teams: TEAMS, external: () => undefined });
  const cols = buildColumns(base);
  const idSet = new Set<string>();
  for (const byTeam of [...Object.values(probs.positions), ...Object.values(probs.reached)]) Object.keys(byTeam).forEach((id) => idSet.add(id));
  const ids = [...idSet];
  const sortKey = (id: string) => cols.map((c) => c.value(id, probs));
  ids.sort((a, b) => {
    const ka = sortKey(a);
    const kb = sortKey(b);
    for (let i = 0; i < ka.length; i++) if (kb[i] !== ka[i]) return kb[i] - ka[i];
    return TEAMS[b].strength - TEAMS[a].strength;
  });

  const pct = (v: number) => (v === 0 ? '–' : v < 0.001 ? '<0,1%' : v > 0.999 && v < 1 ? '>99,9%' : `${(v * 100).toFixed(1).replace('.', ',')}%`);

  return (
    <div className="card chances">
      <p className="muted small">
        {running ? `Simulando… ${probs.runs} de ${TOTAL}` : `${probs.runs} simulações`} do restante do campeonato a partir dos placares
        preenchidos por você (placares gerados por "Simular" são ignorados). Jogos em aberto são sorteados com base na força estimada de
        cada time.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th className="team">Time</th>
              {cols.map((c) => (
                <th key={c.key} className={c.color ? `zone-${c.color}` : ''}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ids.map((id) => (
              <tr key={id}>
                <td className="team">
                  <div className="team-cell">
                    <Badge id={id} size={20} /> <span className="team-name">{TEAMS[id]?.name}</span>
                  </div>
                </td>
                {cols.map((c) => {
                  const v = c.value(id, probs);
                  return (
                    <td key={c.key} className="prob">
                      <span className="bar" style={{ width: `${v * 100}%` }} />
                      <span className="val">{pct(v)}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
