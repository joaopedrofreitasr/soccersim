import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORY_LABELS, COMPETITIONS } from '../data/competitions';
import type { Category, CompetitionDef } from '../engine/types';
import { filledCount } from '../lib/store';

const ORDER: Category[] = ['nacional', 'copa', 'continental', 'regional', 'estadual'];

const REGIONS: [string, string[]][] = [
  ['Norte', ['AC', 'AP', 'AM', 'PA', 'RO', 'RR', 'TO']],
  ['Nordeste', ['AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE']],
  ['Centro-Oeste', ['DF', 'GO', 'MT', 'MS']],
  ['Sudeste', ['ES', 'MG', 'RJ', 'SP']],
  ['Sul', ['PR', 'RS', 'SC']],
];

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function Home() {
  const [q, setQ] = useState('');
  const list = useMemo(
    () =>
      COMPETITIONS.filter((c) => !q || normalize(`${c.name} ${c.shortName} ${c.uf ?? ''}`).includes(normalize(q))),
    [q],
  );

  return (
    <div className="home">
      <section className="hero">
        <h1>Simule o seu campeonato</h1>
        <p>
          Preencha os placares que quiser, deixe o simulador sortear o resto e veja a classificação, o mata-mata e as
          chances de título, classificação e rebaixamento de cada time.
        </p>
        <input className="search" placeholder="Buscar campeonato ou UF…" value={q} onChange={(e) => setQ(e.target.value)} />
      </section>

      {ORDER.filter((cat) => cat !== 'estadual').map((cat) => {
        const items = list.filter((c) => c.category === cat);
        if (!items.length) return null;
        return (
          <section key={cat}>
            <h2>
              {CATEGORY_LABELS[cat]}
              {cat === 'nacional' && (
                <Link to="/editar" className="edit-link">✏️ Editar participantes (Séries A–D e estaduais SP, RJ, MG e RS)</Link>
              )}
            </h2>
            <div className="comp-grid">
              {items.map((c) => (
                <CompCard key={c.id} c={c} />
              ))}
            </div>
          </section>
        );
      })}

      {list.some((c) => c.category === 'estadual') && (
        <section>
          <h2>{CATEGORY_LABELS.estadual}</h2>
          {REGIONS.map(([region, ufs]) => {
            const items = list.filter((c) => c.category === 'estadual' && ufs.includes(c.uf!));
            if (!items.length) return null;
            return (
              <div key={region} className="region">
                <h3>{region}</h3>
                <div className="comp-grid small">
                  {items.map((c) => (
                    <CompCard key={c.id} c={c} />
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      )}
      {!list.length && <p className="muted">Nenhum campeonato encontrado.</p>}
    </div>
  );
}

function CompCard({ c }: { c: CompetitionDef }) {
  const n = filledCount(c.id);
  return (
    <Link to={`/c/${c.id}`} className={`comp-card cat-${c.category}`}>
      <span className="comp-icon">{c.uf ?? (c.category === 'continental' ? '🌎' : c.category === 'copa' ? '🏆' : c.category === 'regional' ? '🗺️' : '🇧🇷')}</span>
      <span className="comp-text">
        <strong>{c.shortName}</strong>
        <small>{c.uf ? c.name : `${c.name} ${c.season}`}</small>
      </span>
      {n > 0 && <span className="comp-progress" title="Placares preenchidos">{n}</span>}
    </Link>
  );
}
