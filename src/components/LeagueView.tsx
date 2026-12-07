import { useEffect, useMemo, useState } from 'react';
import type { CLeague, CMatch } from '../engine/compute';
import type { MatchResult } from '../engine/types';
import { MatchRow } from './MatchRow';
import { StandingsTable, ZoneLegend } from './StandingsTable';

interface Props {
  phase: CLeague;
  onResult: (id: string, r: MatchResult | undefined) => void;
  onSimulate: (matchIds: string[]) => void;
}

/** Primeira rodada com algum jogo sem placar (ou a última). */
function currentRound(matches: CMatch[], rounds: number) {
  const open = matches.filter((m) => !m.result && m.homeId && m.awayId);
  return open.length ? Math.min(...open.map((m) => m.round)) : Math.max(1, rounds);
}

export function LeagueView({ phase, onResult, onSimulate }: Props) {
  const multi = phase.groups.length > 1;
  const cross = phase.def.fixtures === 'crossGroups';

  if (!multi || cross) return <RoundsLayout phase={phase} onResult={onResult} onSimulate={onSimulate} />;
  return <GroupsLayout phase={phase} onResult={onResult} onSimulate={onSimulate} />;
}

function placeholderFor(phase: CLeague) {
  return (rowId: string) => {
    const [g, i] = rowId.slice(1).split('-').map(Number);
    return phase.groups[g]?.labels[i] ?? 'A definir';
  };
}

/** Um grupo (pontos corridos) ou grupos cruzados: tabela(s) + navegação por rodada. */
function RoundsLayout({ phase, onResult, onSimulate }: Props) {
  const [round, setRound] = useState(() => currentRound(phase.matches, phase.rounds));
  const [showOverall, setShowOverall] = useState(false);
  useEffect(() => setRound(currentRound(phase.matches, phase.rounds)), [phase.def.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const matches = phase.matches.filter((m) => m.round === round);
  const open = matches.filter((m) => !m.result && m.homeId && m.awayId);
  const letter = (g?: number) => (g === undefined ? '' : phase.groups[g].name.replace('Grupo ', ''));
  const groupName = (id?: string) => (id && phase.groupOf[id] !== undefined ? letter(phase.groupOf[id]) : '');

  return (
    <div className="league-layout">
      <div className="card">
        {phase.groups.length === 1 ? (
          <StandingsTable rows={phase.groups[0].rows} zones={phase.def.zones} placeholder={placeholderFor(phase)} />
        ) : (
          <>
            {phase.def.showOverall && (
              <div className="seg">
                <button className={!showOverall ? 'on' : ''} onClick={() => setShowOverall(false)}>Por grupo</button>
                <button className={showOverall ? 'on' : ''} onClick={() => setShowOverall(true)}>Classificação geral</button>
              </div>
            )}
            {showOverall ? (
              <StandingsTable
                rows={phase.overall}
                zones={phase.def.overallZones}
                groupOf={(id) => groupName(id)}
              />
            ) : (
              <div className="groups-grid">
                {phase.groups.map((g) => (
                  <StandingsTable key={g.name} title={g.name} rows={g.rows} zones={phase.def.zones} compact placeholder={placeholderFor(phase)} />
                ))}
              </div>
            )}
          </>
        )}
        <ZoneLegend zones={[...(phase.def.zones ?? []), ...(phase.def.overallZones ?? [])]} />
      </div>

      <div className="card matches-card">
        <div className="round-nav">
          <button aria-label="Rodada anterior" disabled={round <= 1} onClick={() => setRound(round - 1)}>‹</button>
          <select value={round} onChange={(e) => setRound(Number(e.target.value))}>
            {Array.from({ length: phase.rounds }, (_, i) => (
              <option key={i} value={i + 1}>{i + 1}ª rodada</option>
            ))}
          </select>
          <button aria-label="Próxima rodada" disabled={round >= phase.rounds} onClick={() => setRound(round + 1)}>›</button>
        </div>
        <div className="match-list">
          {matches.map((m) => (
            <MatchRow key={m.id} match={m} onChange={onResult} tag={phase.groups.length > 1 ? `${letter(m.group)}×${letter(m.awayGroup)}` : undefined} />
          ))}
        </div>
        <div className="card-actions">
          <button className="btn small" disabled={!open.length} onClick={() => onSimulate(open.map((m) => m.id))}>
            🎲 Simular rodada
          </button>
        </div>
      </div>
    </div>
  );
}

/** Vários grupos independentes (ex.: Libertadores, Série D): escolhe o grupo e vê todos os seus jogos. */
function GroupsLayout({ phase, onResult, onSimulate }: Props) {
  const [g, setG] = useState(0);
  const group = phase.groups[g];
  const groupMatches = useMemo(() => phase.matches.filter((m) => m.group === g), [phase, g]);
  const byRound = new Map<number, CMatch[]>();
  groupMatches.forEach((m) => byRound.set(m.round, [...(byRound.get(m.round) ?? []), m]));
  const open = groupMatches.filter((m) => !m.result && m.homeId && m.awayId);

  return (
    <>
      <div className="chips">
        {phase.groups.map((gr, i) => (
          <button key={gr.name} className={`chip${i === g ? ' on' : ''}${gr.complete ? ' done' : ''}`} onClick={() => setG(i)}>
            {gr.name.replace('Grupo ', '')}
          </button>
        ))}
      </div>
      <div className="league-layout">
        <div className="card">
          <StandingsTable title={group.name} rows={group.rows} zones={phase.def.zones} placeholder={placeholderFor(phase)} />
          <ZoneLegend zones={phase.def.zones} />
        </div>
        <div className="card matches-card">
          <div className="match-list">
            {[...byRound.entries()].map(([r, ms]) => (
              <div key={r} className="round-block">
                <div className="round-label">{r}ª rodada</div>
                {ms.map((m) => (
                  <MatchRow key={m.id} match={m} onChange={onResult} />
                ))}
              </div>
            ))}
          </div>
          <div className="card-actions">
            <button className="btn small" disabled={!open.length} onClick={() => onSimulate(open.map((m) => m.id))}>
              🎲 Simular {group.name}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
