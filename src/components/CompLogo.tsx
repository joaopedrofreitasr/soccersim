import { useState } from 'react';
import type { CompetitionDef } from '../engine/types';
import { LOGOS } from '../data/logos';

const BASE = import.meta.env.BASE_URL;

const FALLBACK_ICON: Record<string, string> = { continental: '🌎', copa: '🏆', regional: '🗺️', nacional: '🇧🇷' };

/** Logo do campeonato (imagem quando disponível; senão, emblema com a UF ou um ícone da categoria). */
export function CompLogo({ c, size = 40 }: { c: Pick<CompetitionDef, 'id' | 'name' | 'uf' | 'category'>; size?: number }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };
  if (LOGOS.has(c.id) && !broken) {
    return (
      <span className="comp-logo" style={style}>
        <img
          src={`${BASE}logos/${c.id}.webp`}
          alt={`Logo ${c.name}`}
          title={c.name}
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
        />
      </span>
    );
  }
  return (
    <span className="comp-logo comp-logo-fallback" style={{ ...style, fontSize: size * 0.38 }} title={c.name}>
      {c.uf ?? FALLBACK_ICON[c.category] ?? '⚽'}
    </span>
  );
}
