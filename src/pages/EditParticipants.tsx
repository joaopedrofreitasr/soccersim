import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/Badge';
import { remapGroups } from '../data/groups';
import {
  DEFAULT_PARTICIPANTS, EDITABLE, SERIES_LABEL, SIZE, saveParticipants, sameList, type EditableId, type Participants,
} from '../data/participants';
import { TEAMS } from '../data/teams';
import type { CCompetition } from '../engine/compute';
import { computeById, loadResults, pruneStaleResults, useParticipants } from '../lib/store';

const byName = (a: string, b: string) => TEAMS[a].name.localeCompare(TEAMS[b].name, 'pt-BR');
const byUf = (a: string, b: string) => TEAMS[a].region.localeCompare(TEAMS[b].region) || byName(a, b);
const same = (a: Participants, b: Participants) => EDITABLE.every((id) => sameList(a[id], b[id]));
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const matches = (id: string, q: string) => !q || norm(`${TEAMS[id].name} ${TEAMS[id].region}`).includes(norm(q));

// ---------------------------------------------------------------------------
// Acesso e rebaixamento a partir das simulações
// ---------------------------------------------------------------------------

const standings = (c: CCompetition, phase = 0) => {
  const p = c.phases[phase];
  return p.kind === 'league' && p.complete ? p.groups.map((g) => g.rows.map((r) => r.id)) : null;
};
const koWinners = (c: CCompetition, phase: number) => {
  const p = c.phases[phase];
  if (p?.kind !== 'knockout' || !p.complete) return null;
  const w = p.rounds[0].ties.map((t) => t.winnerId);
  return w.every(Boolean) ? (w as string[]) : null;
};

/** Quem cai da série de cima e quem sobe da de baixo, se as duas já terminaram (de verdade ou simuladas). */
function promotion(upper: EditableId): { down: string[]; up: string[] } | null {
  const calc = (id: EditableId) => computeById(id, loadResults(id));
  if (upper === 'serie-a') {
    const a = standings(calc('serie-a'));
    const bc = calc('serie-b');
    const b = standings(bc);
    const po = koWinners(bc, 1);
    if (!a || !b || !po) return null;
    return { down: a[0].slice(16), up: [...b[0].slice(0, 2), ...po] };
  }
  if (upper === 'serie-b') {
    const b = standings(calc('serie-b'));
    const c = standings(calc('serie-c'), 1);
    if (!b || !c) return null;
    return { down: b[0].slice(16), up: [...c[0].slice(0, 2), ...c[1].slice(0, 2)] };
  }
  return null;
}

// ---------------------------------------------------------------------------

export function EditParticipants() {
  const saved = useParticipants();
  const [draft, setDraft] = useState<Participants>(saved);
  const [left, setLeft] = useState<EditableId>('serie-a');
  const [right, setRight] = useState<EditableId>('serie-b');
  const [sel, setSel] = useState<{ left?: string; right?: string }>({});
  const [filter, setFilter] = useState({ left: '', right: '' });
  const [replaceQuery, setReplaceQuery] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const dirty = !same(draft, saved);
  const promoAB = useMemo(() => promotion('serie-a'), [saved]);
  const promoBC = useMemo(() => promotion('serie-b'), [saved]);

  const inDraft = new Set(EDITABLE.flatMap((id) => draft[id]));
  const outside = Object.values(TEAMS)
    .filter((t) => !inDraft.has(t.id) && t.region.length === 2) // só clubes brasileiros
    .filter((t) => matches(t.id, replaceQuery))
    .sort((x, y) => byUf(x.id, y.id));

  const update = (next: Participants, note?: string) => {
    setDraft(next);
    setSel({});
    setMsg(note ?? null);
  };

  const copy = (): Participants => ({
    'serie-a': [...draft['serie-a']],
    'serie-b': [...draft['serie-b']],
    'serie-c': [...draft['serie-c']],
    'serie-d': [...draft['serie-d']],
  });

  /** Troca dois clubes de série, cada um ocupando a "vaga" (posição na tabela e no grupo) do outro. */
  const swap = (sa: EditableId, a: string, sb: EditableId, b: string) => {
    const next = copy();
    next[sa][next[sa].indexOf(a)] = b;
    next[sb][next[sb].indexOf(b)] = a;
    update(next, `${TEAMS[a].name} → ${SERIES_LABEL[sb]} · ${TEAMS[b].name} → ${SERIES_LABEL[sa]}`);
  };

  const replace = (series: EditableId, oldId: string, newId: string) => {
    const next = { ...draft, [series]: draft[series].map((t) => (t === oldId ? newId : t)) };
    update(next, `${TEAMS[oldId].name} → ${TEAMS[newId].name} (${SERIES_LABEL[series]})`);
    setReplaceQuery('');
  };

  const applyPromotion = (upper: EditableId, lower: EditableId, promo: { down: string[]; up: string[] }) => {
    const next = copy();
    promo.down.forEach((d, i) => {
      const u = promo.up[i];
      const iu = next[upper].indexOf(d);
      const il = next[lower].indexOf(u);
      if (iu >= 0 && il >= 0) {
        next[upper][iu] = u;
        next[lower][il] = d;
      }
    });
    const names = (l: string[]) => l.map((t) => TEAMS[t].name).join(', ');
    update(next, `${SERIES_LABEL[upper]} ⇄ ${SERIES_LABEL[lower]} — sobem: ${names(promo.up)}. Caem: ${names(promo.down)}.`);
  };

  const save = () => {
    // clube que entrou numa vaga herda o grupo do clube que saiu (Série D)
    for (const id of EDITABLE) {
      const mapping = new Map<string, string>();
      saved[id].forEach((t, i) => t !== draft[id][i] && mapping.set(t, draft[id][i]));
      remapGroups(id, mapping);
    }
    saveParticipants(draft);
    const removed = EDITABLE.reduce((n, id) => n + pruneStaleResults(id), 0);
    setSel({});
    setMsg(
      `Participantes salvos.${removed ? ` ${removed} placar${removed > 1 ? 'es' : ''} de jogos com times trocados ${removed > 1 ? 'foram apagados' : 'foi apagado'}.` : ''}`,
    );
  };

  const changeSeries = (side: 'left' | 'right', id: EditableId) => {
    if (side === 'left') {
      if (id === right) setRight(left);
      setLeft(id);
    } else {
      if (id === left) setLeft(right);
      setRight(id);
    }
    setSel({});
  };

  const seriesOf = (side: 'left' | 'right') => (side === 'left' ? left : right);
  const selected = (['left', 'right'] as const).filter((s) => sel[s]);
  const one = selected.length === 1 ? selected[0] : null;

  const panel = (side: 'left' | 'right') => {
    const series = seriesOf(side);
    const list = [...draft[series]].sort(series === 'serie-d' ? byUf : byName).filter((id) => matches(id, filter[side]));
    return (
      <div className="card">
        <div className="panel-head">
          <select
            className="series-select"
            value={series}
            onChange={(e) => changeSeries(side, e.target.value as EditableId)}
            aria-label="Série"
          >
            {EDITABLE.map((id) => (
              <option key={id} value={id}>
                {SERIES_LABEL[id]} ({SIZE[id]} clubes)
              </option>
            ))}
          </select>
          <input
            className="panel-filter"
            placeholder="Filtrar…"
            value={filter[side]}
            onChange={(e) => setFilter((f) => ({ ...f, [side]: e.target.value }))}
          />
        </div>
        <ul className="team-list">
          {list.map((id) => {
            const isNew = !saved[series].includes(id);
            const t = TEAMS[id];
            return (
              <li key={id}>
                <button
                  className={`team-pick${sel[side] === id ? ' on' : ''}${isNew ? ' changed' : ''}`}
                  onClick={() => setSel((s) => ({ ...s, [side]: s[side] === id ? undefined : id }))}
                >
                  <Badge id={id} size={26} />
                  <span className="team-name">{t.name}</span>
                  <span className="uf">{t.region}</span>
                  {isNew && <span className="new-tag">novo</span>}
                </button>
              </li>
            );
          })}
          {list.length === 0 && <li className="muted small">Nenhum clube encontrado.</li>}
        </ul>
      </div>
    );
  };

  return (
    <div className="editor">
      <Link to="/" className="back">← Campeonatos</Link>
      <h1>Editar participantes — Séries A, B, C e D</h1>
      <p className="muted">
        Escolha duas séries e clique em um clube de cada lado para trocá-los de divisão, ou selecione um clube e
        substitua por qualquer outro clube brasileiro. Cada série mantém seu número de clubes (A e B: 20, C: 24, D: 96).
        As listas padrão são as da temporada 2027.
      </p>

      <div className="editor-actions">
        <button
          className="btn"
          onClick={() => promoAB && applyPromotion('serie-a', 'serie-b', promoAB)}
          disabled={!promoAB}
          title={promoAB ? '' : 'Termine (ou simule) a Série A e a Série B, incluindo o playoff de acesso'}
        >
          ⬆⬇ Acesso/rebaixamento A ⇄ B
        </button>
        <button
          className="btn"
          onClick={() => promoBC && applyPromotion('serie-b', 'serie-c', promoBC)}
          disabled={!promoBC}
          title={promoBC ? '' : 'Termine (ou simule) a Série B e a 2ª fase da Série C'}
        >
          ⬆⬇ Acesso/rebaixamento B ⇄ C
        </button>
        <button
          className="btn"
          onClick={() => update(DEFAULT_PARTICIPANTS, 'Listas padrão de 2027 restauradas (salve para confirmar).')}
          disabled={same(draft, DEFAULT_PARTICIPANTS)}
        >
          Restaurar padrão
        </button>
        {(!promoAB || !promoBC) && (
          <span className="muted small">
            Os botões de acesso usam as suas simulações: termine ou simule as séries envolvidas para liberá-los. Entre C e D
            não há troca automática (em 2027 caem 2 da C e sobem 6 da D, o que mudaria o tamanho das séries).
          </span>
        )}
      </div>

      {selected.length > 0 && (
        <div className="swap-bar">
          {sel.left && sel.right ? (
            <>
              <span>
                <b>{TEAMS[sel.left].name}</b> vai para a {SERIES_LABEL[right]} e <b>{TEAMS[sel.right].name}</b> vai para a{' '}
                {SERIES_LABEL[left]}
              </span>
              <button className="btn primary small" onClick={() => swap(left, sel.left!, right, sel.right!)}>
                ⇄ Trocar
              </button>
            </>
          ) : (
            <span>
              Selecione um clube da {SERIES_LABEL[seriesOf(one === 'left' ? 'right' : 'left')]} para trocar com{' '}
              <b>{TEAMS[sel[one!]!].name}</b>, ou substitua:
            </span>
          )}
          {one && (
            <span className="replace">
              <input placeholder="Buscar clube ou UF…" value={replaceQuery} onChange={(e) => setReplaceQuery(e.target.value)} />
              <select value="" onChange={(e) => e.target.value && replace(seriesOf(one), sel[one]!, e.target.value)}>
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
        {panel('left')}
        {panel('right')}
      </div>

      <div className="save-bar">
        {msg && <span className="muted">{msg}</span>}
        <button className="btn" onClick={() => update(saved)} disabled={!dirty}>Descartar alterações</button>
        <button className="btn primary" onClick={save} disabled={!dirty}>Salvar participantes</button>
      </div>
      {dirty && (
        <p className="muted small right">
          Ao salvar, placares de jogos que envolvem clubes trocados são apagados. Na Série D, o clube que entra fica no grupo
          do clube que saiu.
        </p>
      )}
    </div>
  );
}
