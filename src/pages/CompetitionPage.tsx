import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Badge } from '../components/Badge';
import { ChancesView } from '../components/ChancesView';
import { CompLogo } from '../components/CompLogo';
import { KnockoutView } from '../components/KnockoutView';
import { LeagueView } from '../components/LeagueView';
import { getCompetition } from '../data/competitions';
import { editableGroupPhases, saveGroups, validGroupsFor } from '../data/groups';
import { ROUND_SHUFFLE_COMPS, saveRoundOrders, shufflablePhases, shuffleRoundOrder } from '../data/rounds';
import {
  currentParticipants, familyLists, FAMILY_OF, isDefaultFamily, isEditable, mergeParticipants, saveParticipants,
} from '../data/participants';
import { TEAMS } from '../data/teams';
import type { MatchResult } from '../engine/types';
import {
  computeById, decodeJson, decodeResults, encodeJson, encodeResults, simulateDependencies, simulateOpen, useGroupOverrides,
  useParticipants, useResults, useRoundOrders,
} from '../lib/store';

export function CompetitionPage() {
  const { id = '' } = useParams();
  const def = getCompetition(id);
  if (!def) {
    return (
      <div className="card">
        Campeonato não encontrado. <Link to="/">Voltar</Link>
      </div>
    );
  }
  return <Competition key={id} id={id} />;
}

function Competition({ id }: { id: string }) {
  const participants = useParticipants();
  const groupOverrides = useGroupOverrides();
  const roundOrders = useRoundOrders();
  const def = getCompetition(id)!;
  const { results, setResults, setResult } = useResults(id);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [toast, setToast] = useState<string | null>(null);

  // importa placares de um link compartilhado
  useEffect(() => {
    const r = params.get('r');
    if (!r) return;
    // participantes editados (Séries A–D) e grupos editados que vieram junto com o link
    const p = params.get('p');
    if (p) {
      const merged = mergeParticipants(currentParticipants(), decodeJson(p));
      saveParticipants(merged);
    }
    const g = params.get('g');
    if (g) {
      const groups = decodeJson(g) as Record<string, unknown> | null;
      const base = getCompetition(id)!;
      const valid = Object.fromEntries(
        editableGroupPhases(base)
          .filter((ph) => validGroupsFor(ph, groups?.[ph.id]))
          .map((ph) => [ph.id, groups![ph.id] as string[][]]),
      );
      if (Object.keys(valid).length) saveGroups(id, valid);
    }
    // ordem das rodadas sorteada (validada ao montar o campeonato)
    const o = params.get('o');
    if (o && ROUND_SHUFFLE_COMPS.has(id)) {
      const orders = decodeJson(o);
      if (orders && typeof orders === 'object') saveRoundOrders(id, orders as Record<string, number[]>);
    }
    const decoded = decodeResults(r);
    if (decoded) {
      setResults(() => decoded);
      flash('Placares do link compartilhado carregados.');
    }
    navigate(`/c/${id}`, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // `def` muda quando os participantes ou os grupos são editados
  const comp = useMemo(() => computeById(id, results), [id, results, def]); // eslint-disable-line react-hooks/exhaustive-deps

  // aba inicial: primeira fase ainda não concluída
  const firstOpen = Math.max(0, comp.phases.findIndex((p) => !p.complete));
  const [tab, setTab] = useState<number | 'chances'>(firstOpen === -1 ? comp.phases.length - 1 : firstOpen);

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  /** Simula partidas em aberto (todas ou só as indicadas) e grava os placares gerados. */
  const simulate = (only?: string[]) => {
    const set = only ? new Set(only) : undefined;
    // Campeonatos dos quais este depende (ex.: Libertadores → Sul-Americana) são simulados e gravados antes,
    // na simulação completa ou quando algum jogo pedido ainda espera times vindos deles.
    const waiting =
      !set ||
      comp.phases.some((p) =>
        (p.kind === 'league' ? p.matches : p.rounds.flatMap((r) => r.ties.flatMap((t) => t.matches))).some(
          (m) => set.has(m.id) && (!m.homeId || !m.awayId),
        ),
      );
    const deps = waiting ? simulateDependencies(id) : [];
    setResults((prev) => simulateOpen(id, prev, set));
    if (deps.length) flash(`${deps.join(', ')} também foi simulada para definir os classificados que vêm de lá.`);
  };

  const clearSimulated = () =>
    setResults((prev) => Object.fromEntries(Object.entries(prev).filter(([, r]) => !r.sim)));

  // "Limpar tudo" pede um segundo clique para confirmar
  const [confirmClear, setConfirmClear] = useState(false);
  useEffect(() => {
    if (!confirmClear) return;
    const t = setTimeout(() => setConfirmClear(false), 3000);
    return () => clearTimeout(t);
  }, [confirmClear]);
  const clearAll = () => {
    if (!confirmClear) return setConfirmClear(true);
    setConfirmClear(false);
    setResults(() => ({}));
    flash('Placares apagados.');
  };

  // sorteio da ordem das rodadas (Série A): o returno repete a ordem do turno
  const canShuffle = ROUND_SHUFFLE_COMPS.has(id) && shufflablePhases(def).length > 0;
  const shuffleRounds = () => {
    saveRoundOrders(id, Object.fromEntries(shufflablePhases(def).map((p) => [p.id, shuffleRoundOrder(p)])));
    flash('Ordem das rodadas sorteada! O returno segue a mesma ordem do turno e seus placares foram mantidos.');
  };
  const resetRounds = () => {
    saveRoundOrders(id, null);
    flash('Ordem original das rodadas restaurada.');
  };

  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const share = async () => {
    const family = FAMILY_OF[id];
    let extra =
      family && isEditable(id) && !isDefaultFamily(family, participants)
        ? `&p=${encodeJson(familyLists(family, participants))}`
        : '';
    if (groupOverrides[id]) extra += `&g=${encodeJson(groupOverrides[id])}`;
    if (roundOrders[id]) extra += `&o=${encodeJson(roundOrders[id])}`;
    const url = `${location.origin}${location.pathname}#/c/${id}?r=${encodeResults(results)}${extra}`;
    try {
      await navigator.clipboard.writeText(url);
      flash('Link copiado! Quem abrir verá os seus placares.');
    } catch {
      setShareUrl(url);
    }
  };

  const onResult = (mid: string, r: MatchResult | undefined) => setResult(mid, r);
  const hasSim = Object.values(results).some((r) => r.sim);
  const champion = comp.championId ? TEAMS[comp.championId] : undefined;

  return (
    <div className="competition">
      <div className="comp-header">
        <div>
          <Link to="/" className="back">← Campeonatos</Link>
          <h1 className="comp-title">
            <CompLogo c={def} size={56} />
            <span>
              {def.name} <span className="season">{def.season}</span>
            </span>
          </h1>
          <p className="muted">{def.description}</p>
        </div>
        <div className="toolbar">
          <button className="btn primary" onClick={() => simulate()}>🎲 Simular restante</button>
          {isEditable(id) && (
            <Link className="btn" to={`/editar/${FAMILY_OF[id].id}`}>✏️ Editar participantes</Link>
          )}
          {editableGroupPhases(def).length > 0 && (
            <Link className="btn" to={`/grupos/${id}`}>🗂️ Editar grupos</Link>
          )}
          {canShuffle && (
            <button className="btn" onClick={shuffleRounds} title="Sorteia em que rodada cada confronto acontece; os placares já digitados continuam valendo">
              🔀 Sortear ordem das rodadas
            </button>
          )}
          {canShuffle && roundOrders[id] && (
            <button className="btn" onClick={resetRounds}>↩ Ordem original</button>
          )}
          <button className="btn" onClick={clearSimulated} disabled={!hasSim}>Limpar simulados</button>
          <button className={`btn${confirmClear ? ' danger' : ''}`} onClick={clearAll} disabled={!Object.keys(results).length}>
            {confirmClear ? 'Confirmar limpeza?' : 'Limpar tudo'}
          </button>
          <button className="btn" onClick={share} disabled={!Object.keys(results).length}>🔗 Compartilhar</button>
        </div>
      </div>

      {shareUrl && (
        <div className="share-box">
          <span>Copie o link para compartilhar seus placares:</span>
          <input readOnly value={shareUrl} onFocus={(e) => e.target.select()} autoFocus />
          <button className="btn small" onClick={() => setShareUrl(null)}>Fechar</button>
        </div>
      )}

      {champion && (
        <div className="champion">
          <Badge id={champion.id} size={44} />
          <div>
            <small>Campeão {def.shortName} {def.season}</small>
            <strong>{champion.name}</strong>
          </div>
          <span className="trophy"><CompLogo c={def} size={48} /></span>
        </div>
      )}

      <div className="tabs">
        {comp.phases.map((p, i) => (
          <button key={p.def.id} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>
            {p.def.name}
            {p.complete && <span className="tick">✓</span>}
          </button>
        ))}
        <button className={tab === 'chances' ? 'on' : ''} onClick={() => setTab('chances')}>📊 Chances</button>
      </div>

      {tab === 'chances' ? (
        <ChancesView compId={id} results={results} />
      ) : (
        (() => {
          const p = comp.phases[tab];
          if (!p) return null;
          return p.kind === 'league' ? (
            <LeagueView key={p.def.id} phase={p} onResult={onResult} onSimulate={(ids) => simulate(ids)} />
          ) : (
            <KnockoutView key={p.def.id} phase={p} onResult={onResult} onSimulate={(ids) => simulate(ids)} />
          );
        })()
      )}

      {(
        <div className="notes">
          {(def.notes ?? []).map((n) => (
            <p key={n}>ℹ️ {n}</p>
          ))}
          <p>
            ℹ️ A tabela de jogos é gerada automaticamente (não segue a ordem oficial de rodadas). Critérios de desempate:
            pontos, vitórias, saldo de gols e gols pró.
          </p>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
