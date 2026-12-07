import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/Badge';
import {
  DEFAULT_PARTICIPANTS, EDITABLE, saveParticipants, type EditableId, type Participants,
} from '../data/participants';
import { TEAMS } from '../data/teams';
import { computeById, loadResults, pruneStaleResults, useParticipants } from '../lib/store';

const LABEL: Record<EditableId, string> = { 'serie-a': 'Série A', 'serie-b': 'Série B' };
const other = (id: EditableId): EditableId => (id === 'serie-a' ? 'serie-b' : 'serie-a');
const byName = (a: string, b: string) => TEAMS[a].name.localeCompare(TEAMS[b].name, 'pt-BR');
const same = (a: Participants, b: Participants) => EDITABLE.every((id) => a[id].join() === b[id].join());

/** Acesso e rebaixamento a partir das classificações atuais (só quando as duas séries terminaram). */
function promotionFromStandings(): { down: string[]; up: string[] } | null {
  const a = computeById('serie-a', loadResults('serie-a')).phases[0];
  const b = computeById('serie-b', loadResults('serie-b')).phases[0];
  if (a.kind !== 'league' || b.kind !== 'league' || !a.complete || !b.complete) return null;
  return { down: a.groups[0].rows.slice(16).map((r) => r.id), up: b.groups[0].rows.slice(0, 4).map((r) => r.id) };
}

export function EditParticipants() {
  const saved = useParticipants();
  const [draft, setDraft] = useState<Participants>(saved);
  const [sel, setSel] = useState<Partial<Record<EditableId, string>>>({});
  const [replaceQuery, setReplaceQuery] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const dirty = !same(draft, saved);
  const promo = useMemo(promotionFromStandings, [saved]);

  const inDraft = new Set([...draft['serie-a'], ...draft['serie-b']]);
  const outside = Object.values(TEAMS)
    .filter((t) => !inDraft.has(t.id) && t.region.length === 2) // só clubes brasileiros
    .filter((t) => !replaceQuery || norm(`${t.name} ${t.region}`).includes(norm(replaceQuery)))
    .sort((x, y) => x.region.localeCompare(y.region) || x.name.localeCompare(y.name, 'pt-BR'));

  const update = (next: Participants, note?: string) => {
    setDraft(next);
    setSel({});
    setMsg(note ?? null);
  };

  /** Troca dois clubes entre as séries, mantendo cada um na "vaga" (posição na tabela de jogos) do outro. */
  const swap = (a: string, b: string) => {
    const next = { 'serie-a': [...draft['serie-a']], 'serie-b': [...draft['serie-b']] };
    next['serie-a'][next['serie-a'].indexOf(a)] = b;
    next['serie-b'][next['serie-b'].indexOf(b)] = a;
    update(next, `${TEAMS[a].name} ⇄ ${TEAMS[b].name}`);
  };

  const replace = (series: EditableId, oldId: string, newId: string) => {
    const next = { ...draft, [series]: draft[series].map((t) => (t === oldId ? newId : t)) };
    update(next, `${TEAMS[oldId].name} → ${TEAMS[newId].name} (${LABEL[series]})`);
    setReplaceQuery('');
  };

  const applyPromotion = () => {
    if (!promo) return;
    const next = { 'serie-a': [...draft['serie-a']], 'serie-b': [...draft['serie-b']] };
    promo.down.forEach((d, i) => {
      const u = promo.up[i];
      const ia = next['serie-a'].indexOf(d);
      const ib = next['serie-b'].indexOf(u);
      if (ia >= 0 && ib >= 0) {
        next['serie-a'][ia] = u;
        next['serie-b'][ib] = d;
      }
    });
    update(next, `Sobem: ${promo.up.map((t) => TEAMS[t].name).join(', ')}. Caem: ${promo.down.map((t) => TEAMS[t].name).join(', ')}.`);
  };

  const save = () => {
    saveParticipants(draft);
    const removed = EDITABLE.reduce((n, id) => n + pruneStaleResults(id), 0);
    setSel({});
    setMsg(
      `Participantes salvos.${removed ? ` ${removed} placar${removed > 1 ? 'es' : ''} de jogos com times trocados ${removed > 1 ? 'foram apagados' : 'foi apagado'}.` : ''}`,
    );
  };

  const selected = EDITABLE.filter((id) => sel[id]);

  return (
    <div className="editor">
      <Link to="/" className="back">← Campeonatos</Link>
      <h1>Editar participantes — Séries A e B</h1>
      <p className="muted">
        Clique em um clube de cada série para trocá-los de divisão, ou selecione um clube e substitua por qualquer outro
        clube brasileiro. As mudanças valem para as simulações das Séries A e B (as demais competições não mudam).
      </p>

      <div className="editor-actions">
        <button className="btn" onClick={applyPromotion} disabled={!promo} title={promo ? '' : 'Termine (ou simule) as Séries A e B para usar'}>
          ⬆⬇ Aplicar acesso e rebaixamento da simulação
        </button>
        <button className="btn" onClick={() => update(DEFAULT_PARTICIPANTS, 'Listas padrão restauradas (salve para confirmar).')} disabled={same(draft, DEFAULT_PARTICIPANTS)}>
          Restaurar padrão
        </button>
        {!promo && <span className="muted small">Para trocar automaticamente os 4 últimos da A pelos 4 primeiros da B, termine ou simule as duas séries.</span>}
      </div>

      {selected.length > 0 && (
        <div className="swap-bar">
          {sel['serie-a'] && sel['serie-b'] ? (
            <>
              <span>
                <b>{TEAMS[sel['serie-a']].name}</b> vai para a Série B e <b>{TEAMS[sel['serie-b']].name}</b> vai para a Série A
              </span>
              <button className="btn primary small" onClick={() => swap(sel['serie-a']!, sel['serie-b']!)}>⇄ Trocar</button>
            </>
          ) : (
            <span>
              Selecione um clube da {LABEL[other(selected[0])]} para trocar com <b>{TEAMS[sel[selected[0]]!].name}</b>, ou substitua:
            </span>
          )}
          {selected.length === 1 && (
            <span className="replace">
              <input placeholder="Buscar clube ou UF…" value={replaceQuery} onChange={(e) => setReplaceQuery(e.target.value)} />
              <select
                value=""
                onChange={(e) => e.target.value && replace(selected[0], sel[selected[0]]!, e.target.value)}
              >
                <option value="">Substituir por… ({outside.length})</option>
                {outside.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.region} — {t.name}
                  </option>
                ))}
              </select>
            </span>
          )}
          <button className="btn small" onClick={() => setSel({})}>Cancelar</button>
        </div>
      )}

      <div className="editor-grid">
        {EDITABLE.map((series) => (
          <div key={series} className="card">
            <h2 className="card-title">
              {LABEL[series]} <span className="muted">({draft[series].length} clubes)</span>
            </h2>
            <ul className="team-list">
              {[...draft[series]].sort(byName).map((id) => {
                const isNew = !saved[series].includes(id);
                const t = TEAMS[id];
                return (
                  <li key={id}>
                    <button
                      className={`team-pick${sel[series] === id ? ' on' : ''}${isNew ? ' changed' : ''}`}
                      onClick={() => setSel((s) => ({ ...s, [series]: s[series] === id ? undefined : id }))}
                    >
                      <Badge id={id} size={26} />
                      <span className="team-name">{t.name}</span>
                      <span className="uf">{t.region}</span>
                      {isNew && <span className="new-tag">novo</span>}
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
        <button className="btn" onClick={() => update(saved)} disabled={!dirty}>Descartar alterações</button>
        <button className="btn primary" onClick={save} disabled={!dirty}>Salvar participantes</button>
      </div>
      {dirty && <p className="muted small right">Ao salvar, placares das Séries A e B de jogos que envolvem clubes trocados são apagados.</p>}
    </div>
  );
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
