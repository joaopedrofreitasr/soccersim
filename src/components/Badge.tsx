import { TEAMS } from '../data/teams';

/** Escudo genérico (círculo com as cores e a sigla do clube). */
export function Badge({ id, size = 22 }: { id?: string; size?: number }) {
  const t = id ? TEAMS[id] : undefined;
  if (!t) return <span className="badge badge-empty" style={{ width: size, height: size }} />;
  const [c1, c2] = t.colors ?? ['#64748b', '#ffffff'];
  return (
    <span
      className="badge"
      title={t.name}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.34,
        background: c1,
        boxShadow: `inset 0 0 0 ${Math.max(2, size / 10)}px ${c2}, 0 0 0 1px rgb(0 0 0 / 12%)`,
        color: contrast(c1),
      }}
    >
      {size >= 26 ? t.short : ''}
    </span>
  );
}

function contrast(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111' : '#fff';
}

export function TeamName({ id, label, short }: { id?: string; label: string; short?: boolean }) {
  const t = id ? TEAMS[id] : undefined;
  return (
    <span className={`team-name${t ? '' : ' placeholder'}`} title={t?.name ?? label}>
      {t ? (short ? t.short : t.name) : label}
    </span>
  );
}
