import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../components/Badge';
import { getCompetition, getCompetitionWithoutGroups } from '../data/competitions';
import { editableGroupPhases, groupIds, sameGroups, saveGroups } from '../data/groups';
import { TEAMS } from '../data/teams';
import { pruneStaleResults, useGroupOverrides, useParticipants } from '../lib/store';

type Draft = Record<string, string[][]>;

const clone = (d: Draft): Draft => Object.fromEntries(Object.entries(d).map(([k, g]) => [k, g.map((x) => [...x])]));

/** Sorteio com potes: os clubes são ordenados por força e cada pote manda um clube para cada grupo. */
function drawWithPots(groups: string[][]): string[][] {
  const sizes = groups.map((g) => g.length);
  const all = groups.flat().sort((a, b) => TEAMS[b].strength - TEAMS[a].strength);
  const out: string[][] = sizes.map(() => []);
  const shuffle = <T,>(l: T[]) => {
    for (let i = l.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [l[i], l[j]] = [l[j], l[i]];
    }
    return l;
  };
  for (let i = 0; i < all.length; i += groups.length) {
    const pot = shuffle(all.slice(i, i + groups.length));
    // grupos que ainda têm vaga, em ordem aleatória
    const open = shuffle(out.map((_, g) => g).filter((g) => out[g].length < sizes[g]));
    pot.forEach((t, k) => out[open[k % open.length]].push(t));
  }
  return out;
}

export function EditGroups() {
  const { id = '' } = useParams();
  return <GroupsEditor key={id} id={id} />;
}

function GroupsEditor({ id }: { id: string }) {
  // re-renderiza quando participantes/grupos mudam
  useParticipants();
  const overrides = useGroupOverrides();
  const def = getCompetition(id);
  const base = getCompetitionWithoutGroups(id);

  const phases = useMemo(() => (def ? editableGroupPhases(def) : []), [def]);
  const defaults: Draft = useMemo(
    () => Object.fromEntries((base ? editableGroupPhases(base) : []).map((p) => [p.id, groupIds(p)])),
    [base],
  );
  const saved: Draft = useMemo(() => Object.fromEntries(phases.map((p) => [p.id, groupIds(p)])), [phases]);

  const [draft, setDraft] = useState<Draft>(() => clone(saved));
  const [phaseId, setPhaseId] = useState(phases[0]?.id ?? '');
  const [sel, setSel] = useState<{ g: number; t: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  if (!def || phases.length === 0) {
    return (
      <div className="card">
        Este campeonato não tem fase de grupos editável. <Link to="/">Voltar</Link>
      </div>
    );
  }

  const phase = phases.find((p) => p.id === phaseId) ?? phases[0];
  const groups = draft[phase.id] ?? saved[phase.id];
  const isDirty = phases.some((p) => !sameGroups(draft[p.id], saved[p.id]));
  const isDefault = phases.every((p) => sameGroups(draft[p.id], defaults[p.id]));

  const setGroups = (next: string[][], note?: string) => {
    setDraft((d) => ({ ...d, [phase.id]: next }));
    setSel(null);
    setMsg(note ?? null);
  };

  const pick = (g: number, t: string) => {
    if (!sel) return setSel({ g, t });
    if (sel.t === t) return setSel(null);
    if (sel.g === g) return setSel({ g, t }); // mesmo grupo: só muda a seleção
    const next = groups.map((x) => [...x]);
    next[sel.g][next[sel.g].indexOf(sel.t)] = t;
    next[g][next[g].indexOf(t)] = sel.t;
    setGroups(next, `${TEAMS[sel.t].name} ⇄ ${TEAMS[t].name}`);
  };

  const save = () => {
    saveGroups(
      id,
      Object.fromEntries(phases.map((p) => [p.id, sameGroups(draft[p.id], defaults[p.id]) ? null : draft[p.id]])),
    );
    const removed = pruneStaleResults(id);
    setSel(null);
    setMsg(
      `Grupos salvos.${removed ? ` ${removed} placar${removed > 1 ? 'es' : ''} de jogos que mudaram ${removed > 1 ? 'foram apagados' : 'foi apagado'}.` : ''}`,
    );
  };

  const hasOverride = !!overrides[id];

  return (
    <div className="editor">
      <Link to={`/c/${id}`} className="back">← {def.name}</Link>
      <h1>Editar grupos — {def.shortName} {def.season}</h1>
      <p className="muted">
        Clique em um clube e depois em um clube de outro grupo para trocá-los de lugar. Você também pode fazer um sorteio
        com potes (os clubes mais fortes ficam em grupos diferentes).
      </p>

      {phases.length > 1 && (
        <div className="tabs">
          {phases.map((p) => (
            <button key={p.id} className={p.id === phase.id ? 'on' : ''} onClick={() => setPhaseId(p.id)}>
              {p.name}
            </button>
          ))}
        </div>
      )}

      <div className="editor-actions">
        <button className="btn" onClick={() => setGroups(drawWithPots(groups), 'Grupos sorteados (salve para confirmar).')}>
          🎲 Sortear com potes
        </button>
        <button
          className="btn"
          onClick={() => {
            setDraft(clone(defaults));
            setSel(null);
            setMsg('Grupos padrão restaurados (salve para confirmar).');
          }}
          disabled={isDefault}
        >
          Restaurar padrão
        </button>
        {hasOverride && !isDirty && <span className="muted small">Usando grupos editados por você.</span>}
      </div>

      {sel && (
        <div className="swap-bar">
          <span>
            Clique em um clube de outro grupo para trocar com <b>{TEAMS[sel.t].name}</b>.
          </span>
          <button className="btn small" onClick={() => setSel(null)}>Cancelar</button>
        </div>
      )}

      <div className="groups-editor">
        {groups.map((g, gi) => (
          <div key={gi} className={`card group-card${sel && sel.g !== gi ? ' target' : ''}`}>
            <h2 className="card-title">{phase.groups[gi]?.name ?? `Grupo ${gi + 1}`}</h2>
            <ul className="team-list">
              {g.map((t) => {
                const moved = !saved[phase.id][gi].includes(t);
                return (
                  <li key={t}>
                    <button
                      className={`team-pick${sel?.t === t ? ' on' : ''}${moved ? ' changed' : ''}`}
                      onClick={() => pick(gi, t)}
                    >
                      <Badge id={t} size={24} />
                      <span className="team-name">{TEAMS[t].name}</span>
                      <span className="uf">{TEAMS[t].region}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="save-bar">
        {msg && <span className="muted">{msg}</span>}
        <button
          className="btn"
          onClick={() => {
            setDraft(clone(saved));
            setSel(null);
            setMsg(null);
          }}
          disabled={!isDirty}
        >
          Descartar alterações
        </button>
        <button className="btn primary" onClick={save} disabled={!isDirty}>Salvar grupos</button>
      </div>
      {isDirty && (
        <p className="muted small right">Ao salvar, placares de jogos que deixarem de existir com os novos grupos são apagados.</p>
      )}
    </div>
  );
}
