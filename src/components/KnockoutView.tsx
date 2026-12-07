import { useEffect, useState } from 'react';
import type { CKnockout, CTie } from '../engine/compute';
import type { MatchResult } from '../engine/types';
import { TEAMS } from '../data/teams';
import { Badge } from './Badge';
import { MatchRow } from './MatchRow';

interface Props {
  phase: CKnockout;
  onResult: (id: string, r: MatchResult | undefined) => void;
  onSimulate: (matchIds: string[]) => void;
}

/** Primeira rodada com confronto em aberto. */
function currentRound(phase: CKnockout) {
  const i = phase.rounds.findIndex((r) => r.ties.some((t) => !t.winnerId));
  return i === -1 ? phase.rounds.length - 1 : i;
}

export function KnockoutView({ phase, onResult, onSimulate }: Props) {
  const [ri, setRi] = useState(() => currentRound(phase));
  useEffect(() => setRi(currentRound(phase)), [phase.def.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const round = phase.rounds[Math.min(ri, phase.rounds.length - 1)];
  // Jogo que só espera o time vindo de outro campeonato (ex.: 3º da Libertadores) também pode ser
  // simulado: o outro campeonato é simulado junto.
  const onlyExternalMissing = (t: CTie) =>
    ('comp' in t.def.home && !!t.awayId) || ('comp' in t.def.away && !!t.homeId);
  const open = round.ties.flatMap((t) =>
    t.matches.filter((m) => ((m.homeId && m.awayId) || onlyExternalMissing(t)) && (!m.result || m.needsPenalties)),
  );

  return (
    <>
      {phase.rounds.length > 1 && (
        <div className="chips">
          {phase.rounds.map((r, i) => (
            <button
              key={r.def.id}
              className={`chip${i === ri ? ' on' : ''}${r.ties.every((t) => t.winnerId) ? ' done' : ''}`}
              onClick={() => setRi(i)}
            >
              {r.def.name}
            </button>
          ))}
        </div>
      )}
      <div className="ties-grid">
        {round.ties.map((t) => (
          <TieCard key={t.def.id} tie={t} onResult={onResult} />
        ))}
      </div>
      <div className="card-actions center">
        <button className="btn" disabled={!open.length} onClick={() => onSimulate(open.map((m) => m.id))}>
          🎲 Simular {round.def.name.toLowerCase()}
        </button>
      </div>
    </>
  );
}

function TieCard({ tie, onResult }: { tie: CTie; onResult: Props['onResult'] }) {
  const two = tie.def.legs === 2;
  const played = tie.matches.some((m) => m.result);
  const winner = tie.winnerId ? TEAMS[tie.winnerId] : undefined;
  return (
    <div className={`card tie${winner ? ' decided' : ''}`}>
      <div className="tie-head">
        <span>{tie.label}</span>
        {tie.def.drawWinner && tie.homeId && tie.awayId && (
          <span className="hint" title="Avança com empate">
            empate: {TEAMS[tie.def.drawWinner === 'home' ? tie.homeId : tie.awayId]?.short}
          </span>
        )}
        {tie.def.neutral && <span className="hint">campo neutro</span>}
      </div>
      {tie.matches.map((m) => (
        <MatchRow key={m.id} match={m} onChange={onResult} tag={two ? (m.leg === 1 ? 'Ida' : 'Volta') : undefined} />
      ))}
      <div className="tie-foot">
        {two && played && (
          <span className="agg">
            Agregado {tie.aggHome} × {tie.aggAway}
          </span>
        )}
        {winner ? (
          <span className="qualified">
            <Badge id={winner.id} size={18} /> {winner.name} avança
            {tie.decidedBy === 'penalties' ? ' nos pênaltis' : tie.decidedBy === 'draw' ? ' pela vantagem do empate' : ''}
          </span>
        ) : tie.matches.some((m) => m.needsPenalties) ? (
          <span className="warn">Defina quem venceu nos pênaltis</span>
        ) : null}
      </div>
    </div>
  );
}
