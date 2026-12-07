import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../components/Badge';
import { remapGroups } from '../data/groups';
import {
  DEFAULT_PARTICIPANTS, FAMILIES, FAMILY_BY_ID, saveParticipants, sameList, type DivisionDef, type Family,
  type Participants,
} from '../data/participants';
import { TEAMS } from '../data/teams';
import type { CCompetition } from '../engine/compute';
import { computeById, loadResults, pruneStaleResults, useParticipants } from '../lib/store';

const byName = (a: string, b: string) => TEAMS[a].name.localeCompare(TEAMS[b].name, 'pt-BR');
const byUf = (a: string, b: string) => TEAMS[a].region.localeCompare(TEAMS[b].region) || byName(a, b);
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const matches = (id: string, q: string) => !q || norm(`${TEAMS[id].name} ${TEAMS[id].region}`).includes(norm(q));
const sameFamily = (f: Family, a: Participants, b: Participants) => f.divisions.every((d) => sameList(a[d.id], b[d.id]));

// ---------------------------------------------------------------------------
// Acesso e rebaixamento a partir das simulações
// ---------------------------------------------------------------------------

const calc = (id: string) => computeById(id, loadResults(id));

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

/** Quem cai da série de cima e quem sobe da de baixo no Brasileirão, se as duas já terminaram. */
function promotion(upper: 'serie-a' | 'serie-b'): { down: string[]; up: string[] } | null {
  if (upper === 'serie-a') {
    const a = standings(calc('serie-a'));
    const bc = calc('serie-b');
    const b = standings(bc);
    const po = koWinners(bc, 1);
    if (!a || !b || !po) return null;
    return { down: a[0].slice(16), up: [...b[0].slice(0, 2), ...po] };
  }
  const b = standings(calc('serie-b'));
  const c = standings(calc('serie-c'), 1);
  if (!b || !c) return null;
  return { down: b[0].slice(16), up: [...c[0].slice(0, 2), ...c[1].slice(0, 2)] };
}

/** Rebaixados de um campeonato pelas zonas "Rebaixamento" das suas fases de pontos (null se não terminou). */
function relegated(compId: string): string[] | null {
  const c = calc(compId);
  const out: string[] = [];
  for (const p of c.phases) {
    if (p.kind !== 'league') continue;
    const zones = (p.def.zones ?? []).filter((z) => z.label === 'Rebaixamento');
    const overallZones = (p.def.overallZones ?? []).filter((z) => z.label === 'Rebaixamento');
    if (!zones.length && !overallZones.length) continue;
    if (!p.complete) return null;
    for (const z of zones) for (const g of p.groups) out.push(...g.rows.slice(z.from - 1, z.to).map((r) => r.id));
    for (const z of overallZones) out.push(...p.overall.slice(z.from - 1, z.to).map((r) => r.id));
  }
  return out;
}

// ---------------------------------------------------------------------------

export function EditParticipants() {
  const { family = 'brasileirao' } = useParams();
  const f = FAMILY_BY_ID[family] ?? FAMILIES[0];
  return <FamilyEditor key={f.id} family={f} />;
}

function FamilyEditor({ family }: { family: Family }) {
  const saved = useParticipants();
  const [draft, setDraft] = useState<Participants>(saved);
  const divs = family.divisions;
  const [left, setLeft] = useState(divs[0].id);
  const [right, setRight] = useState(divs[1].id);
  const [sel, setSel] = useState<{ left?: string; right?: string }>({});
  const [filter, setFilter] = useState({ left: '', right: '' });
  const [replaceQuery, setReplaceQuery] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const isBr = family.id === 'brasileirao';
  const dirty = !sameFamily(family, draft, saved);
  const promoAB = useMemo(() => (isBr ? promotion('serie-a') : null), [saved, isBr]);
  const promoBC = useMemo(() => (isBr ? promotion('serie-b') : null), [saved, isBr]);
  const down = useMemo(() => (isBr ? null : relegated(divs[0].id)), [saved, isBr, divs]);
  const label = (id: string) => divs.find((d) => d.id === id)!.label;

  const inFamily = new Set(divs.flatMap((d) => draft[d.id]));
  const outside = Object.values(TEAMS)
    .filter((t) => !inFamily.has(t.id) && t.region.length === 2) // só clubes brasileiros
    .filter((t) => !family.uf || t.region === family.uf)
    .filter((t) => matches(t.id, replaceQuery))
    .sort((x, y) => byUf(x.id, y.id));

  const update = (next: Participants, note?: string) => {
    setDraft(next);
    setSel({});
    setMsg(note ?? null);
  };

  const copy = (): Participants => ({ ...draft, ...Object.fromEntries(divs.map((d) => [d.id, [...draft[d.id]]])) });

  /** Troca dois clubes de divisão, cada um ocupando a "vaga" (posição na tabela, no grupo, no pote) do outro. */
  const swap = (sa: string, a: string, sb: string, b: string) => {
    const next = copy();
    next[sa][next[sa].indexOf(a)] = b;
    next[sb][next[sb].indexOf(b)] = a;
    update(next, `${TEAMS[a].name} → ${label(sb)} · ${TEAMS[b].name} → ${label(sa)}`);
  };

  const replace = (division: string, oldId: string, newId: string) => {
    const next = { ...draft, [division]: draft[division].map((t) => (t === oldId ? newId : t)) };
    update(next, `${TEAMS[oldId].name} → ${TEAMS[newId].name} (${label(division)})`);
    setReplaceQuery('');
  };

  const applyPromotion = (upper: string, lower: string, promo: { down: string[]; up: string[] }) => {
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
    update(next, `${label(upper)} ⇄ ${label(lower)} — sobem: ${names(promo.up)}. Caem: ${names(promo.down)}.`);
  };

  const save = () => {
    // clube que entrou numa vaga herda o grupo do clube que saiu
    for (const d of divs) {
      const mapping = new Map<string, string>();
      saved[d.id].forEach((t, i) => t !== draft[d.id][i] && mapping.set(t, draft[d.id][i]));
      remapGroups(d.id, mapping);
    }
    saveParticipants({ ...saved, ...Object.fromEntries(divs.map((d) => [d.id, draft[d.id]])) });
    const removed = divs.filter((d) => d.simulated).reduce((n, d) => n + pruneStaleResults(d.id), 0);
    setSel({});
    setMsg(
      `Participantes salvos.${removed ? ` ${removed} placar${removed > 1 ? 'es' : ''} de jogos com times trocados ${removed > 1 ? 'foram apagados' : 'foi apagado'}.` : ''}`,
    );
  };

  const changeDivision = (side: 'left' | 'right', id: string) => {
    if (side === 'left') {
      if (id === right) setRight(left);
      setLeft(id);
    } else {
      if (id === left) setLeft(right);
      setRight(id);
    }
    setSel({});
  };

  const divisionOf = (side: 'left' | 'right') => (side === 'left' ? left : right);
  const selected = (['left', 'right'] as const).filter((s) => sel[s]);
  const one = selected.length === 1 ? selected[0] : null;
  const defaults = Object.fromEntries(divs.map((d) => [d.id, d.defaults]));

  const panel = (side: 'left' | 'right') => {
    const division = divisionOf(side);
    const d: DivisionDef = divs.find((x) => x.id === division)!;
    const list = [...draft[division]].sort(division === 'serie-d' ? byUf : byName).filter((id) => matches(id, filter[side]));
    return (
      <div className="card">
        <div className="panel-head">
          <select
            className="series-select"
            value={division}
            onChange={(e) => changeDivision(side, e.target.value)}
            aria-label="Divisão"
          >
            {divs.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label} ({x.defaults.length} clubes)
              </option>
            ))}
          </select>
          <input
            className="panel-filter"
            placeholder="Filtrar…"
            value={filter[side]}
            onChange={(e) => setFilter((v) => ({ ...v, [side]: e.target.value }))}
          />
        </div>
        {!d.simulated && <p className="muted small panel-note">Divisão não simulada: serve de base para o acesso.</p>}
        <ul className="team-list">
          {list.map((id) => {
            const isNew = !saved[division].includes(id);
            const fell = d === divs[0] && down?.includes(id);
            const t = TEAMS[id];
            return (
              <li key={id}>
                <button
                  className={`team-pick${sel[side] === id ? ' on' : ''}${isNew ? ' changed' : ''}`}
                  onClick={() => setSel((s) => ({ ...s, [side]: s[side] === id ? undefined : id }))}
                >
                  <Badge id={id} size={26} />
                  <span className="team-name">{t.name}</span>
                  {fell && <span className="down-tag" title="Rebaixado na sua simulação">caiu</span>}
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
      <h1>Editar participantes</h1>

      <div className="tabs family-tabs">
        {FAMILIES.map((x) => (
          <Link key={x.id} to={`/editar/${x.id}`} className={`tab-link${x.id === family.id ? ' on' : ''}`}>
            {x.label}
          </Link>
        ))}
      </div>

      <p className="muted">
        {isBr
          ? 'Escolha duas séries e clique em um clube de cada lado para trocá-los de divisão, ou selecione um clube e substitua por qualquer outro clube brasileiro. Cada série mantém seu número de clubes (A e B: 20, C: 24, D: 96).'
          : `Clique em um clube da ${divs[0].label} e em um da ${divs[1].label} para trocá-los (acesso/rebaixamento), ou selecione um clube e substitua por outro clube do estado. O clube que entra herda a vaga, o grupo e o pote de quem saiu.`}{' '}
        As listas padrão são as da temporada 2027.
      </p>

      <div className="editor-actions">
        {isBr && (
          <>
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
          </>
        )}
        <button
          className="btn"
          onClick={() => update({ ...draft, ...defaults }, 'Listas padrão de 2027 restauradas (salve para confirmar).')}
          disabled={sameFamily(family, draft, DEFAULT_PARTICIPANTS)}
        >
          Restaurar padrão
        </button>
        {isBr && (!promoAB || !promoBC) && (
          <span className="muted small">
            Os botões de acesso usam as suas simulações: termine ou simule as séries envolvidas para liberá-los. Entre C e D
            não há troca automática (em 2027 caem 2 da C e sobem 6 da D, o que mudaria o tamanho das séries).
          </span>
        )}
        {!isBr && (
          <span className="muted small">
            {down
              ? `Rebaixados na sua simulação: ${down.map((t) => TEAMS[t].name).join(', ')} (marcados com "caiu"). Troque-os pelos clubes que sobem da ${divs[1].label}.`
              : `Termine ou simule o ${family.label} para ver quem cai (a ${divs[1].label} não é simulada, então você escolhe quem sobe).`}
          </span>
        )}
      </div>

      {selected.length > 0 && (
        <div className="swap-bar">
          {sel.left && sel.right ? (
            <>
              <span>
                <b>{TEAMS[sel.left].name}</b> vai para a {label(right)} e <b>{TEAMS[sel.right].name}</b> vai para a{' '}
                {label(left)}
              </span>
              <button className="btn primary small" onClick={() => swap(left, sel.left!, right, sel.right!)}>
                ⇄ Trocar
              </button>
            </>
          ) : (
            <span>
              Selecione um clube da {label(divisionOf(one === 'left' ? 'right' : 'left'))} para trocar com{' '}
              <b>{TEAMS[sel[one!]!].name}</b>, ou substitua:
            </span>
          )}
          {one && (
            <span className="replace">
              <input placeholder="Buscar clube ou UF…" value={replaceQuery} onChange={(e) => setReplaceQuery(e.target.value)} />
              <select value="" onChange={(e) => e.target.value && replace(divisionOf(one), sel[one]!, e.target.value)}>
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
          Ao salvar, placares de jogos que envolvem clubes trocados são apagados. O clube que entra fica no grupo do clube que
          saiu.
        </p>
      )}
    </div>
  );
}
